import test from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v3.mjs';
import {createPartitionPlan,inspectPartitionPlan,referencePartitionOrder} from '../economic-contracts/partition-plan.mjs';
import {createFinancialWriter,createFinancialConsenter,createFinancialReader} from '../settlement-postgres/transition-port-v2.mjs';
import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {eligibilityGenesis} from '../conformance/eligibility-vector.mjs';
import {dualScope as scope} from '../conformance/dual-vector.mjs';
import {capitalAndTerms} from '../conformance/postgres-vector.mjs';
import {partitionGenesis,partitionCheckpoints} from '../conformance/partition-vector.mjs';
const read=sp.readSnapshot, head=s=>read(s).snapshotId;
const ok=r=>{assert.equal(r.status,'Applied',r.reason);return r.state;};
function genesis(full=true,limit=100n){const g=eligibilityGenesis();const a=g.agreements[0];a.totalLimit=limit;a.categories.push({categoryId:'education',limit:30n,spent:0n});a.needs.push({needId:'E',categoryId:'education',limit:30n,spent:0n});g.needs[0].valuation.amount=30n;g.needs[0].authorization.limit=30n;if(!full)g.needs[1].coverage='PARTIAL_ALLOWED';return g;}
function funded(full=true,limit=100n,amount=10n){let s=ok(sp.openProject(genesis(full,limit)));for(const c of ['C','D'])s=ok(sp.commitFunds(s,{...scope,mode:'Hypothetical',expectedSnapshotId:head(s),at:0n,commitmentId:c,agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'I-'+c,actorId:'uni'}}));return s;}
function line(s,cid,nid,amount=5n){const z=read(s),c=z.commitments.find(x=>x.commitmentId===cid),a=z.agreements[0],n=z.needs.find(x=>x.needId===nid);return {commitmentId:cid,needId:nid,recipientId:n.recipientId,amount,recognizedQuanta:amount*6n,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId};}
const meta=s=>({profile:read(s).profile,scopeId:scope.scenarioId,projectId:scope.projectId,unitId:scope.unitId,assetId:read(s).assetId,at:'10',validUntil:'11',rateVersion:'1',rateEvidenceId:'R1'});
const pair=l=>({commitmentId:l.commitmentId,needId:l.needId});
const groups=ls=>ls.map(l=>[pair(l)]);
const plan=(s,ls=[line(s,'C','N'),line(s,'D','E')],gs=groups(ls))=>createPartitionPlan(meta(s),ls,gs);
function evidence(s,m,i){const p=sp.preparePartition(s,m,i,head(s));assert.equal(p.status,'Prepared',p.reason);return p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`${p.orderId}-${actorId}`,actorId,intentDigest:p.intentDigest}));}
function apply(s,m,i,es){return sp.settlePartition(s,m,i,head(s),es);}
function totals(s){const z=sp.readReferenceInfo(s).totals;return [z.capital,z.disbursed,z.returned,z.remaining,read(s).agreements[0].spent];}
const wire=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v));

test('12A Partitionable: manifiesto canónico conserva cada línea, importes y asignación; sin omisiones ni duplicados',()=>{
 const s=funded(),ls=[line(s,'C','N'),line(s,'D','E')],m=plan(s,ls),d=inspectPartitionPlan(m);
 assert.equal(d.total,10n);assert.equal(d.recognizedTotal,60n);assert.equal(d.children.length,2);assert.deepEqual(d.children.flatMap(x=>x.lines),wire(ls));
 assert.deepEqual(plan(s,[...ls].reverse(),groups(ls).reverse()),m);
 for(const gs of [[],[groups(ls)[0]],[[pair(ls[0])],[pair(ls[0])]],[[pair(ls[0])],[{commitmentId:'missing',needId:'E'}]],[[pair(ls[0]),pair(ls[1])],[]]])assert.throws(()=>plan(s,ls,gs),TypeError);
 for(const mut of [x=>x.atomicity='Atomic',x=>x.lines[1].partition='2',x=>x.lines[1].line=x.lines[0].line,x=>x.lines.reverse(),x=>x.lines[0].line.amount='05',x=>x.lines[0].line.amount='5\n',x=>x.lines[0].line.amount='18446744073709551616',x=>x.lines[0].line.extra=true]){const bad=structuredClone(m);mut(bad);assert.throws(()=>inspectPartitionPlan(bad),TypeError);}
 const changed=structuredClone(m);changed.lines[1].line.amount='4';changed.lines[1].line.recognizedQuanta='24';assert.notEqual(inspectPartitionPlan(changed).planId,d.planId);
});
test('12A Partitionable: 17 líneas explícitas; necesidad indivisible y versión base común del compromiso',()=>{
 const s=funded(),base=line(s,'C','N'),ls=Array.from({length:17},(_,i)=>({...base,commitmentId:`C${String(i).padStart(2,'0')}`,needId:`N${i}`}));
 const m=plan(s,ls,[ls.slice(0,16).map(pair),ls.slice(16).map(pair)]);assert.deepEqual(inspectPartitionPlan(m).children.map(x=>x.lines.length),[16,1]);
 const sharedNeed=[base,{...base,commitmentId:'D'}],sharedCapital=[base,{...base,needId:'E'}];assert.throws(()=>plan(s,sharedNeed),TypeError);assert.equal(inspectPartitionPlan(plan(s,sharedCapital)).children.length,2);assert.throws(()=>plan(s,[base,{...sharedCapital[1],commitmentVersion:2n}]),TypeError);
 const many=Array.from({length:257},(_,i)=>({...base,commitmentId:`Z${i}`,needId:`Z${i}`}));assert.throws(()=>plan(s,many),TypeError);
});
test('12A Partitionable: dos hijos consentidos, orden independiente, FULL_REQUIRED y conservación; no ejecución Atomic encubierta',()=>{
 const s=funded(),m=plan(s),d=inspectPartitionPlan(m),e0=evidence(s,m,0),e1=evidence(s,m,1);
 assert.equal(sp.readPartitionProgress(s,d.planId),null);assert.equal(sp.prepareSettlement(s,referencePartitionOrder(m,0,head(s))).reason,'partition_manifest_required');assert.equal(sp.settle(s,referencePartitionOrder(m,0,head(s)),e0).reason,'partition_manifest_required');
 assert.equal(s.constructor.settle(s,referencePartitionOrder(m,0,head(s)),e0,{planId:d.planId}).reason,'partition_manifest_required');
 const r=apply(s,m,1,e1),t=ok(r);assert.equal(r.receipt.partitionPlanId,d.planId);assert.equal(r.receipt.partitionIndex,1);assert.deepEqual(totals(t),[20n,5n,0n,15n,30n]);
 assert.deepEqual(sp.readPartitionProgress(t,d.planId).applied.map(x=>x.index),[1]);assert.equal(sp.settlePartition(t,m,0,head(s),e0).status,'Rejected');
 const u=ok(apply(t,m,0,e0));assert.deepEqual(totals(u),[20n,10n,0n,10n,60n]);assert.deepEqual(read(u).needs.map(n=>n.paid),[30n,30n]);assert.equal(apply(u,m,1,e1).reason,'order_replay');assert.deepEqual(sp.readPartitionProgress(u,d.planId).applied.map(x=>x.index),[1,0]);assert.deepEqual(totals(s),[20n,0n,0n,20n,0n]);
});
test('12A Partitionable: evidencia ajena, plan alterado, ámbito y fragmento FULL_REQUIRED rechazados',()=>{
 const s=funded(),m=plan(s),e0=evidence(s,m,0),e1=evidence(s,m,1);assert.equal(apply(s,m,0,e1).reason,'settlement_consent');assert.equal(apply(s,m,0,e0.slice(0,1)).reason,'settlement_consent');
 const altered=structuredClone(m);altered.lines[1].line.amount='4';altered.lines[1].line.recognizedQuanta='24';assert.equal(apply(s,altered,0,e0).reason,'settlement_consent');assert.equal(sp.preparePartition(s,altered,1,head(s)).reason,'full_required');
 for(const k of ['scopeId','projectId','unitId','assetId'])assert.equal(sp.preparePartition(s,{...m,[k]:'other'},0,head(s)).status,'Rejected');
 assert.equal(sp.preparePartition(s,m,2,head(s)).status,'Rejected');assert.deepEqual(totals(s),[20n,0n,0n,20n,0n]);
});
test('12A Partitionable: no reserva global; máximo compartido vuelve a comprobarse y el hijo anterior no se revierte',()=>{
 const s=funded(true,40n),m=plan(s),e0=evidence(s,m,0),e1=evidence(s,m,1),t=ok(apply(s,m,0,e0));assert.equal(apply(t,m,1,e1).reason,'agreement_aggregate_limit');assert.deepEqual(totals(t),[20n,5n,0n,15n,30n]);assert.equal(sp.readPartitionProgress(t,inspectPartitionPlan(m).planId).applied.length,1);
});
test('12A Partitionable: cierre y devolución siguen disponibles tras ejecución parcial',()=>{
 const s=funded(),m=plan(s),t=ok(apply(s,m,0,evidence(s,m,0))),ctx=(x,at)=>({...scope,mode:'Hypothetical',expectedSnapshotId:head(x),at});
 const u=ok(sp.retireCommitment(t,{...ctx(t,30n),commitmentId:'D'}));assert.deepEqual(totals(u),[20n,5n,10n,5n,30n]);assert.equal(sp.preparePartition(u,m,1,head(u)).status,'Rejected');assert.equal(sp.readPartitionProgress(u,inspectPartitionPlan(m).planId).applied.length,1);
});
test('12A Partitionable: puerto cerrado y parametrizado, sin ejecutar ante selección inválida',async()=>{
 const s=funded(),m=plan(s),d=inspectPartitionPlan(m),calls=[],client={async query(sql,args){calls.push([sql,args]);return {rows:[{result:{status:'mock'}}]};}},c=createFinancialConsenter(client),w=createFinancialWriter(client),r=createFinancialReader(client),q={manifest:m,index:0n,expectedHead:2n,executorId:'executor'};
 await c.registerPartitionConsent({actorId:'auth',evidenceId:'E',validFrom:0n,validUntil:20n,selection:q});await w.applyPartition(q,['E']);await r.readPartitionProgress('W','P',d.planId);
 assert.match(calls[0][0],/register_partition_consent\(\$1::jsonb\)/);assert.match(calls[1][0],/apply_partition\(\$1::jsonb,\$2::jsonb\)/);assert.equal(JSON.parse(calls[1][1][0]).index,'0');assert.deepEqual(JSON.parse(calls[1][1][0]).manifest,m);
 assert.throws(()=>w.applyPartition({...q,index:256n},[]));assert.throws(()=>w.applyPartition({...q,manifest:{...m,atomicity:'Atomic'}},[]));assert.throws(()=>w.applyPartition({...q,authorized:true},[]));assert.equal(calls.length,3);
});
test('12A Partitionable: propuesta AE explícita preserva todas las líneas, nunca degrada Atomic',()=>{
 const g=genesis(false),{opening:o,config:c}=capitalAndTerms(g,'W','P'),s=funded(false,100n,5n),z=read(s);
 const obs=wire({workspaceId:o.workspaceId,projectId:o.projectId,profile:g.profile,unitId:o.unitId,assetId:o.assetId,Q:o.Q,head:2n,lastAt:0n,phase:'Open',validFrom:o.validFrom,validUntil:o.validUntil,rate:c.rate,commitments:z.commitments.map(({scenarioId,projectId,unitId,mode,...x})=>x),agreements:z.agreements.map(({scenarioId,projectId,unitId,categories,needs,...x})=>x),categories:c.categories.map(x=>({...x,spent:0n})),relations:c.relations.map(x=>({...x,spent:0n})),needs:c.needs.map(n=>({...n,paid:0n})),rules:c.rules.map(rule=>({rule,base:c.bases.find(x=>x.baseId===rule.baseId&&x.version===rule.baseVersion)})),eligibilityRestrictions:[]});
 const req={workspaceId:'W',projectId:'P',requestId:'r',executorId:'executor',orderId:'O',at:10n,validUntil:11n,selection:[]};
 const a=prepareFinancialAllocation(obs,req);assert.equal(a.status,'PreparedFinancialProposal',a.reason);assert.equal(a.command.atomicity,'Atomic');assert.equal(a.command.lines.length,2);
 const p=preparePartitionedFinancialAllocation(obs,req,groups(a.command.lines));assert.equal(p.status,'PreparedPartitionableProposal',p.reason);assert.equal(p.plan.total,a.plan.total);assert.equal(p.effectiveAuthorization,false);assert.deepEqual(inspectPartitionPlan(p.manifest).children.flatMap(x=>x.lines).sort((a,b)=>a.commitmentId.localeCompare(b.commitmentId)),wire(a.command.lines).sort((a,b)=>a.commitmentId.localeCompare(b.commitmentId)));assert.equal(preparePartitionedFinancialAllocation(obs,req,[]).status,'Rejected');
});

test('12A Partitionable: liquidación real hipotética de 17 líneas en hijos 16+1, checkpoint independiente',()=>{
 let s=ok(sp.openProject(partitionGenesis(17,200n)));const ls=[];
 for(let i=0;i<17;i++){const k=String(i).padStart(2,'0');s=ok(sp.commitFunds(s,{...scope,mode:'Hypothetical',expectedSnapshotId:head(s),at:0n,commitmentId:'C'+k,agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount:1n,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'I-'+k,actorId:'uni'}}));}
 for(let i=0;i<17;i++){const k=String(i).padStart(2,'0');ls.push(line(s,'C'+k,'N'+k,1n));}
 const m=plan(s,ls,[ls.slice(0,16).map(pair),ls.slice(16).map(pair)]),e0=evidence(s,m,0),e1=evidence(s,m,1);
 assert.equal(sp.prepareSettlement(s,{...referencePartitionOrder(m,0,head(s)),orderId:'ordinary-17',lines:ls}).status,'Rejected');
 const t=ok(apply(s,m,0,e0)),u=ok(apply(t,m,1,e1));assert.deepEqual(totals(u),partitionCheckpoints.seventeen);assert.deepEqual(sp.readSettlements(u).map(r=>r.lines.length),[16,1]);assert.ok(read(u).needs.every(n=>n.paid===6n));
});
