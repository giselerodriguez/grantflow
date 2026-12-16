import test from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v3.mjs';
import {jointGenesis,postgresJointVector,jointExpected} from '../conformance/joint-obligation-vector.mjs';
import {dualScope as scope} from '../conformance/dual-vector.mjs';
import {planAllocation} from '../application/allocation-projection-v3.mjs';
import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {createPartitionPlan,referencePartitionOrder} from '../economic-contracts/partition-plan.mjs';
import {createFinancialConfigurator} from '../settlement-postgres/transition-port-v2.mjs';
const ok=r=>{assert.equal(r.status,'Applied',r.reason);return r.state;};
const read=sp.readSnapshot,head=s=>read(s).snapshotId;
const ctx=(s,at=10n)=>({...scope,mode:'Hypothetical',expectedSnapshotId:head(s),at});
function funded(n=2,amount=10n,all=false){const s=ok(sp.openProject(jointGenesis(n,all)));return ok(sp.commitFunds(s,{...ctx(s,0n),commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'I-C',actorId:'uni'}}));}
function line(s,nid,amount){const z=read(s),c=z.commitments[0],a=z.agreements[0],n=z.needs.find(n=>n.needId===nid);return {commitmentId:c.commitmentId,needId:nid,recipientId:n.recipientId,amount,recognizedQuanta:6n*amount,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId};}
const order=(s,lines,id='O')=>({...ctx(s),atomicity:'Atomic',orderId:id,validUntil:11n,rateVersion:1n,rateEvidenceId:'R1',lines});
const pair=l=>({commitmentId:l.commitmentId,needId:l.needId});
const plan=(s,ls,gs)=>createPartitionPlan({profile:read(s).profile,scopeId:scope.scenarioId,projectId:scope.projectId,unitId:scope.unitId,assetId:read(s).assetId,at:'10',validUntil:'11',rateVersion:'1',rateEvidenceId:'R1'},ls,gs);
function evidence(p){assert.equal(p.status,'Prepared',p.reason);return p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`${p.intentDigest}-${actorId}`,actorId,intentDigest:p.intentDigest}));}
const wire=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v));
function observation(s,n=2,all=false){const z=read(s),{opening:o,config:c}=postgresJointVector(n,all);return wire({workspaceId:o.workspaceId,projectId:o.projectId,profile:z.profile,unitId:o.unitId,assetId:o.assetId,Q:o.Q,head:1n,lastAt:z.context.at,phase:z.project.phase,validFrom:o.validFrom,validUntil:o.validUntil,rate:z.rate,commitments:z.commitments.map(({scenarioId,projectId,unitId,mode,...x})=>x),agreements:z.agreements.map(({scenarioId,projectId,unitId,categories,needs,...x})=>x),categories:c.categories.map(x=>({...x,spent:0n})),relations:c.relations.map(x=>({...x,spent:0n})),needs:c.needs.map(x=>({...x,paid:0n})),rules:c.rules.map(rule=>({rule,base:c.bases.find(x=>x.baseId===rule.baseId&&x.version===rule.baseVersion)})),eligibilityRestrictions:[],jointObligations:z.jointObligations});}
const request=selection=>({workspaceId:'W',projectId:'JOINT',requestId:'r',executorId:'executor',orderId:'O',at:10n,validUntil:11n,selection});
test('12A grupos: constitución cerrada, identidad, pertenencia exclusiva y cobertura íntegra',()=>{
 const g=jointGenesis(),s=ok(sp.openProject(g));assert.deepEqual(read(s).jointObligations,g.jointObligations);
 for(const groups of [null,[{groupId:'G',needIds:['E']}],[{groupId:'G',needIds:['E','E']}],[{groupId:'G',needIds:['N','E']}],[{groupId:'G',needIds:['E','missing']}],[...g.jointObligations,{groupId:'H',needIds:['E','N']}],[{groupId:'G',needIds:['E','N'],nested:true}]])assert.equal(sp.openProject({...g,jointObligations:groups}).status,'Rejected');
 const partial=structuredClone(g);partial.needs[0].coverage='PARTIAL_ALLOWED';assert.equal(sp.openProject(partial).reason,'joint_obligations');
});
test('12A grupos: selección explícita conjunta, insuficiencia y distinción de capacidad económica',()=>{
 const s=funded();assert.equal(planAllocation(read(s),['E']).reason,'joint_selection_incomplete');assert.equal(planAllocation(read(s),[]).total,0n);
 const p=planAllocation(read(s),['E','N']);assert.equal(p.status,'OptimalProjected');assert.equal(p.total,jointExpected.paid);assert.equal(p.recognizedTotal,jointExpected.recognized);assert.equal(p.globalSelectionOptimality,false);
 assert.equal(planAllocation(read(funded(2,9n)),['E','N']).status,'SelectionInfeasible');
});
test('12A grupos: SP rechaza orden parcial directa incluso sin AE, y aplica íntegra con recibo',()=>{
 const s=funded(),ls=['E','N'].map(n=>line(s,n,5n)),x=order(s,ls);assert.equal(sp.prepareSettlement(s,order(s,[ls[0]])).reason,'joint_obligation_incomplete');assert.equal(sp.settle(s,order(s,[ls[0]]),[]).reason,'joint_obligation_incomplete');
 const p=sp.prepareSettlement(s,x),e=evidence(p),u=ok(sp.settle(s,x,e));assert.deepEqual(read(u).needs.map(n=>n.paid),[30n,30n]);assert.equal(read(u).commitments[0].remaining,0n);assert.equal(read(s).commitments[0].remaining,10n);assert.equal(sp.settle(u,{...x,expectedSnapshotId:head(u)},e).status,'Rejected');
});
test('12A grupos: Partitionable rechaza división y omisión; hijo conjunto e independiente aplicables',()=>{
 const s=funded(17,3n),ls=['N00','N01','N02'].map(n=>line(s,n,1n));const split=plan(s,ls,ls.map(l=>[pair(l)]));assert.equal(sp.preparePartition(s,split,2,head(s)).status,'Rejected');
 const omitted=plan(s,[ls[0],ls[2]],[[pair(ls[0])],[pair(ls[2])]]);assert.equal(sp.preparePartition(s,omitted,0,head(s)).reason,'joint_obligation_incomplete');
 const m=plan(s,ls,[[pair(ls[0]),pair(ls[1])],[pair(ls[2])]]);const p0=sp.preparePartition(s,m,0,head(s)),p1=sp.preparePartition(s,m,1,head(s)),e0=evidence(p0),e1=evidence(p1);const t=ok(sp.settlePartition(s,m,1,head(s),e1));const u=ok(sp.settlePartition(t,m,0,head(t),e0));assert.equal(read(u).commitments[0].remaining,0n);assert.equal(read(u).agreements[0].spent,18n);assert.equal(sp.readSettlements(u).length,2);
});
test('12A grupos: 17 miembros factibles pero no ejecutables en 16 líneas; no degradación',()=>{
 const s=funded(17,17n,true),obs=observation(s,17,true),ns=read(s).needs.map(n=>n.needId),p=planAllocation(read(s),ns);assert.equal(p.status,'OptimalProjected');assert.equal(p.total,17n);
 const a=prepareFinancialAllocation(obs,request(ns));assert.equal(a.reason,'atomic_line_limit');assert.equal(a.plan.total,17n);
 const l=p.solution.allocations.map(x=>({commitmentId:x.sourceId,needId:x.demandId})),q=preparePartitionedFinancialAllocation(obs,request(ns),[l.slice(0,16),l.slice(16)]);assert.equal(q.reason,'joint_atomic_line_limit');assert.equal(q.plan.total,17n);assert.equal(q.effectiveAuthorization,false);
});
test('12A grupos: lectura institucional conserva relación y propuesta no admite dividirla',()=>{
 const s=funded(17,3n),obs=observation(s,17),req=request(['N00','N01','N02']);assert.equal(prepareFinancialAllocation(obs,request(['N00'])).reason,'joint_selection_incomplete');const p=prepareFinancialAllocation(obs,req);assert.equal(p.status,'PreparedFinancialProposal',p.reason);const ls=p.command.lines;
 assert.equal(preparePartitionedFinancialAllocation(obs,req,ls.map(x=>[pair(x)])).reason,'joint_partition_split');assert.equal(preparePartitionedFinancialAllocation(obs,req,[ls.filter(x=>x.needId!=='N02').map(pair),ls.filter(x=>x.needId==='N02').map(pair)]).status,'PreparedPartitionableProposal');
});
test('12A grupos: puerto parametrizado conserva definición; no afecta recuperación',async()=>{
 const calls=[],port=createFinancialConfigurator({async query(sql,args){calls.push([sql,args]);return {rows:[{result:{status:'Configured'}}]};}}),{config}=postgresJointVector();await port.configureTerms(config);assert.deepEqual(JSON.parse(calls[0][1][0]).jointObligations,config.jointObligations);assert.match(calls[0][0],/configure_terms\(\$1::jsonb\)/);assert.throws(()=>port.configureTerms({...config,jointObligations:[{...config.jointObligations[0],extra:1}]}));assert.equal(calls.length,1);
 const s=funded(2,9n),u=ok(sp.retireCommitment(s,{...ctx(s,30n),commitmentId:'C'}));assert.equal(read(u).commitments[0].returned,9n);assert.equal(read(u).commitments[0].remaining,0n);
});
test('12A grupos: residual cero conserva pertenencia y términos; revisión invalida consentimiento',()=>{
 function revise(s,eid){const n=read(s).needs.find(x=>x.needId==='N'),x={...ctx(s,9n),kind:'Valuation',targetId:'N',after:{...n.valuation,amount:0n,version:n.valuation.version+1n,evidenceId:eid,validFrom:9n}};const p=sp.prepareFinancialRevision(s,x);assert.equal(p.status,'Prepared',p.reason);return ok(sp.reviseFinancialTerms(s,x,[{kind:'HypotheticalNeedRevisionConsent',id:'cons-'+eid,actorId:'val',intentDigest:p.intentDigest}]));}
 const s=revise(funded(),'zero-1'),x=order(s,[line(s,'E',5n)]),p=sp.prepareSettlement(s,x),e=evidence(p);assert.equal(planAllocation(read(s),['E']).total,5n);const t=revise(s,'zero-2'),next={...x,expectedSnapshotId:head(t)};assert.equal(sp.settle(t,next,e).reason,'settlement_consent');const np=sp.prepareSettlement(t,next);assert.notEqual(np.intentDigest,p.intentDigest);const result=sp.settle(t,next,evidence(np)),u=ok(result);assert.equal(read(u).commitments[0].remaining,5n);assert.equal(read(u).needs.find(n=>n.needId==='N').paid,0n);assert.deepEqual(result.receipt.jointObligations[0].needIds,['E','N']);
});
