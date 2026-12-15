import test from 'node:test';
import assert from 'node:assert/strict';
import {dualGenesis} from '../conformance/dual-vector.mjs';
import {capitalAndTerms} from '../conformance/postgres-vector.mjs';
import {planFinancialProject,prepareFinancialAllocation} from '../application/financial-planning.mjs';
import {createFinancialPlanningReader} from '../settlement-postgres/planning-port.mjs';
import {createFinancialWriter} from '../settlement-postgres/transition-port.mjs';
const wire=x=>JSON.parse(JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v));
function fixture(coverage='PARTIAL_ALLOWED',value=100n,limit=value){
 const g=dualGenesis(),{opening,config}=capitalAndTerms(g);const {workspaceId,projectId,unitId,assetId,Q,validFrom,validUntil}=opening;
 const c={commitmentId:'C',agreementId:'A',funderId:'uni',refundOwnerId:'refund',version:1n,status:'Live',validFrom:0n,validUntil:30n,capital:20n,disbursed:0n,returned:0n,remaining:20n,recognized:0n};
 const n=config.needs[0];n.coverage=coverage;n.valuation.amount=value;n.authorization.limit=limit;
 return wire({workspaceId,projectId,profile:g.profile,unitId,assetId,Q,head:1n,lastAt:0n,phase:'Open',validFrom,validUntil,rate:{...config.rate,p:7n,q:10n,validUntil:100n},commitments:[c],agreements:[{agreementId:'A',funderId:'uni',version:1n,evidenceId:'AG1',validFrom,validUntil,totalLimit:100n,spent:0n}],categories:config.categories.map(x=>({...x,spent:0n})),relations:config.relations.map(x=>({...x,spent:0n})),needs:[{...n,paid:0n}],rules:config.rules.map(rule=>({rule,base:config.bases.find(x=>x.baseId===rule.baseId&&x.version===rule.baseVersion)}))});
}
const req=(selection=[])=>({workspaceId:'W',projectId:'P-DUAL',requestId:'prepare-1',executorId:'executor',orderId:'P1',at:10n,validUntil:11n,selection});
test('10C proyección AE/GM de lectura financiera y 100/7 exacto, no autorización',()=>{
 const x=prepareFinancialAllocation(fixture(),req());assert.equal(x.status,'PreparedFinancialProposal');assert.equal(x.plan.total,14n);assert.equal(x.plan.recognizedTotal,98n);assert.equal(x.command.expectedHead,1n);assert.deepEqual(x.consentActors,['auth','uni']);assert.equal(x.effectiveAuthorization,false);assert.equal(x.externalTransfer,false);assert.equal(x.command.lines[0].recipientId,'supplier');
});
test('10C FULL_REQUIRED, representabilidad y autorización no intercambiables',()=>{
 assert.equal(prepareFinancialAllocation(fixture('FULL_REQUIRED'),req(['N'])).status,'SelectionInfeasible');
 assert.equal(prepareFinancialAllocation(fixture('FULL_REQUIRED',98n,97n),req(['N'])).status,'SelectionInfeasible');
 const x=prepareFinancialAllocation(fixture('FULL_REQUIRED',98n),req(['N']));assert.equal(x.status,'PreparedFinancialProposal');assert.equal(x.command.lines[0].recognizedQuanta,98n);
});
test('10C intervalo completo, regla y compromiso no admiten vencimiento dentro de orden',()=>{
 for(const change of [o=>o.commitments[0].validUntil='11',o=>o.needs[0].authorization.validUntil='11',o=>o.rules[1].rule.validUntil='11',o=>o.rate.validUntil='11',o=>o.validUntil='11']){
  const o=fixture();change(o);assert.equal(prepareFinancialAllocation(o,{...req(),validUntil:12n}).status,'Rejected');
 }
});
test('10C lectura vinculada a ámbito, predecesor, representación y estado',()=>{
 for(const change of [o=>o.workspaceId='else',o=>o.lastAt='11',o=>o.head='01',o=>o.commitments[0].status='Retired',o=>o.commitments[0].version='1\n',o=>o.categories[0].agreementId='else']){
  const o=fixture();change(o);assert.notEqual(prepareFinancialAllocation(o,req()).status,'PreparedFinancialProposal');
 }
 const o=fixture();o.commitments[0].status='Retired';o.commitments[0].returned='20';o.commitments[0].remaining='0';assert.equal(prepareFinancialAllocation(o,req()).status,'NoAllocation');
});
test('10C read port una consulta y comando exacto compatible con writer, sin ejecución implícita',async()=>{
 const seen=[];const reader=createFinancialPlanningReader({async query(sql,args){seen.push([sql,args]);return {rows:[{result:fixture()}]};}});
 const result=await planFinancialProject(reader,req());assert.equal(seen.length,1);assert.deepEqual(seen[0][1],['W','P-DUAL']);assert.match(seen[0][0],/read_planning/);
 const writer=createFinancialWriter({async query(sql,args){seen.push([sql,args]);return {rows:[{result:{status:'Accounted',externalTransfer:false}}]};}});
 await writer.applyTransition(result.command,['c1','c2']);assert.equal(seen.length,2);assert.equal(JSON.parse(seen[1][1][0]).lines[0].recognizedQuanta,'98');
});
test('10C copia solicitud antes del await, entrada inválida y pérdida de lectura no ejecutan nada',async()=>{
 const r=req();let n=0;const reader={async readPlanning(){n++;r.at=99n;r.selection.push('other');return fixture();}};const result=await planFinancialProject(reader,r);assert.equal(result.command.at,10n);assert.equal(n,1);
 assert.equal((await planFinancialProject(reader,{...req(),at:'10'})).status,'Rejected');assert.equal(n,1);
 await assert.rejects(planFinancialProject({async readPlanning(){throw new Error('network');}},req()),/network/);
});
