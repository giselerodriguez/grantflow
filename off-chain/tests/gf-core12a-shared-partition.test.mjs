import test from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v3.mjs';
import {createPartitionPlan,inspectPartitionPlan,referencePartitionOrder} from '../economic-contracts/partition-plan.mjs';
import {dualScope as scope} from '../conformance/dual-vector.mjs';
import {partitionGenesis} from '../conformance/partition-vector.mjs';
const read=sp.readSnapshot,head=s=>read(s).snapshotId;
const ok=r=>{assert.equal(r.status,'Applied',r.reason);return r.state;};
const ctx=(s,at=10n)=>({...scope,mode:'Hypothetical',expectedSnapshotId:head(s),at});
const contribution=(s,amount,extra={})=>({...ctx(s,0n),commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'income-C',actorId:'uni'},...extra});
function setup(n=2,amount=10n,limit=200n){const s=ok(sp.openProject(partitionGenesis(n,limit)));return ok(sp.commitFunds(s,contribution(s,amount)));}
function line(s,needId,amount){const z=read(s),c=z.commitments[0],a=z.agreements[0],n=z.needs.find(x=>x.needId===needId);return {commitmentId:c.commitmentId,needId,recipientId:n.recipientId,amount,recognizedQuanta:amount*6n,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId};}
const meta=s=>({profile:read(s).profile,scopeId:scope.scenarioId,projectId:scope.projectId,unitId:scope.unitId,assetId:read(s).assetId,at:'10',validUntil:'11',rateVersion:'1',rateEvidenceId:'R1'});
const pair=l=>({commitmentId:l.commitmentId,needId:l.needId});
const plan=(s,ls,groups=ls.map(l=>[pair(l)]))=>createPartitionPlan(meta(s),ls,groups);
const prep=(s,m,i)=>sp.preparePartition(s,m,i,head(s));
function ev(s,m,i){const p=prep(s,m,i);assert.equal(p.status,'Prepared',p.reason);return p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`${p.orderId}-${actorId}`,actorId,intentDigest:p.intentDigest}));}
const apply=(s,m,i,es)=>sp.settlePartition(s,m,i,head(s),es);
function check(s,capital,spent,returned,left,recognized,version){const c=read(s).commitments[0];assert.deepEqual([c.capital,c.disbursed,c.returned,c.remaining,c.recognized,c.version],[capital,spent,returned,left,recognized,version]);assert.equal(c.capital,c.disbursed+c.returned+c.remaining);assert.equal(read(s).agreements[0].spent,recognized);}
function ordinary(s,m,i,l){const x={...referencePartitionOrder(m,i,head(s)),orderId:'outside-plan',lines:[l]};const p=sp.prepareSettlement(s,x);assert.equal(p.status,'Prepared',p.reason);const e=p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:'outside-'+actorId,actorId,intentDigest:p.intentDigest}));return ok(sp.settle(s,x,e));}

test('12A compromiso compartido: ambos órdenes y consentimiento original, versión efectiva trazable',()=>{
 const s=setup(),m=plan(s,[line(s,'N',5n),line(s,'E',5n)]),es=[ev(s,m,0),ev(s,m,1)];
 for(const i of [0,1]){const t=ok(apply(s,m,i,es[i]));check(t,10n,5n,0n,5n,30n,2n);const j=1-i;assert.equal(prep(t,m,j).intentDigest,es[j][0].intentDigest);const r=apply(t,m,j,es[j]),u=ok(r);check(u,10n,10n,0n,0n,60n,3n);assert.equal(r.receipt.lines[0].commitmentVersion,1n);assert.deepEqual(r.receipt.commitmentExecutionVersions,[{commitmentId:'C',version:2n}]);assert.equal(apply(u,m,j,es[j]).reason,'order_replay');assert.equal(sp.readPartitionProgress(u,inspectPartitionPlan(m).planId).applied.length,2);}
 check(s,10n,0n,0n,10n,0n,1n);
});
test('12A compromiso compartido: 17 necesidades, 16+1, incremento por hijo no por línea',()=>{
 const s=setup(17,17n),ls=Array.from({length:17},(_,i)=>line(s,'N'+String(i).padStart(2,'0'),1n));const m=plan(s,ls,[ls.slice(0,16).map(pair),ls.slice(16).map(pair)]),es=[ev(s,m,0),ev(s,m,1)];const t=ok(apply(s,m,0,es[0]));check(t,17n,16n,0n,1n,96n,2n);const u=ok(apply(t,m,1,es[1]));check(u,17n,17n,0n,0n,102n,3n);assert.ok(read(u).needs.every(n=>n.paid===6n));assert.deepEqual(sp.readSettlements(u).map(r=>r.lines.length),[16,1]);
});
test('12A compromiso compartido: gasto ajeno y ampliación invalidan versión aunque exista saldo',()=>{
 const s=setup(17,10n),m=plan(s,[line(s,'N00',1n),line(s,'N01',1n)]),es=[ev(s,m,0),ev(s,m,1)],t=ok(apply(s,m,0,es[0]));
 const u=ordinary(t,m,1,line(t,'N02',1n));check(u,10n,2n,0n,8n,12n,3n);assert.equal(apply(u,m,1,es[1]).reason,'dual_line_binding_or_conversion');assert.equal(prep(u,m,1).status,'Rejected');
 const v=ok(sp.expandFunds(t,contribution(t,1n,{at:10n,commitmentVersion:2n,hypothesis:{kind:'HypotheticalContribution',id:'more-C',actorId:'uni'}})));check(v,11n,1n,0n,10n,6n,3n);assert.equal(apply(v,m,1,es[1]).reason,'dual_line_binding_or_conversion');
});
test('12A compromiso compartido: saldo y máximos no reservados, rechazo conserva primer hijo',()=>{
 for(const [amount,limit,reason] of [[5n,100n,'commitment_balance'],[10n,40n,'agreement_aggregate_limit']]){const s=setup(2,amount,limit),m=plan(s,[line(s,'N',5n),line(s,'E',5n)]),es=[ev(s,m,0),ev(s,m,1)],t=ok(apply(s,m,0,es[0]));assert.equal(apply(t,m,1,es[1]).reason,reason);check(t,amount,5n,0n,amount-5n,30n,2n);const u=ok(sp.retireCommitment(t,{...ctx(t,30n),commitmentId:'C'}));check(u,amount,5n,amount-5n,0n,30n,3n);}
});
test('12A compromiso compartido: versiones incoherentes, futuras, alteración del plan y ruta Atomic',()=>{
 const s=setup(),ls=[line(s,'N',5n),line(s,'E',5n)];assert.throws(()=>plan(s,[ls[0],{...ls[1],commitmentVersion:2n}]),TypeError);const future=plan(s,ls.map(l=>({...l,commitmentVersion:2n})));assert.equal(prep(s,future,0).reason,'dual_line_binding_or_conversion');const m=plan(s,ls),e=ev(s,m,0),other=structuredClone(m);other.lines[1].line.amount='4';other.lines[1].line.recognizedQuanta='24';assert.notEqual(inspectPartitionPlan(other).planId,inspectPartitionPlan(m).planId);assert.equal(apply(s,other,0,e).reason,'settlement_consent');assert.equal(sp.settle(s,referencePartitionOrder(m,0,head(s)),e).reason,'partition_manifest_required');
});
