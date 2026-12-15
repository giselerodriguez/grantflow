import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as common from '../economic-contracts/dual-profile.mjs';
import * as legacyProfile from '../governance-model/dual-profile.mjs';
import {evaluateFinancialRule as legacyRule} from '../governance-model/financial-rule.mjs';
import {evaluateFinancialRule as sharedRule} from '../economic-contracts/financial-rule.mjs';
import {SCENARIO_IDENTITY} from '../application/scenario-lab.mjs';
import {dualGenesis} from '../conformance/dual-vector.mjs';
import {createCapitalWriter,createCapitalReader,createIncomeAttestor,createCapitalConfigurator} from '../settlement-postgres/capital-port.mjs';
const cmd={workspaceId:'W',projectId:'P-DUAL',requestId:'req1',operation:'CommitFunds',expectedHead:0n,at:0n,commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',commitmentVersion:0n,funderId:'uni',refundOwnerId:'refund',amount:10n,validFrom:0n,validUntil:30n,evidenceId:'I1'};
test('10A frontera económica: primitivas comunes no importan AE, GM ni SP',()=>{
 for(const path of ['../economic-contracts/financial-rule.mjs','../economic-contracts/dual-profile.mjs','../settlement-reference/v2.mjs']){
  const source=readFileSync(new URL(path,import.meta.url),'utf8');assert(!/from\s+['"][^'"]*(governance-model|allocation-engine|settlement-reference|settlement-postgres)\//.test(source));
 }
 assert.equal(legacyProfile.evaluateProfileRules,common.evaluateProfileRules);
 assert.equal(SCENARIO_IDENTITY.codeDigest,'4351f7eb81b308691646260b7a2971cfb1411af89169af2f920afd3579cf4be7');
});
test('10A reglas puras compartidas conservan resultado y no confieren autorización',()=>{
 const g=dualGenesis();for(const {rule,base} of g.financialRules)for(const at of [0n,19n,99n,100n]){
  const c={...g.context,at};assert.deepEqual(sharedRule(rule,base,c),legacyRule(rule,base,c));assert.equal(sharedRule(rule,base,c).effectiveAuthorization,false);
 }
 assert.deepEqual(common.evaluateProfileRules(g.financialRules,g.agreements,g.context).evaluations.map(e=>e.amount),[100n,100n]);
});
test('10A puerto de capital: una llamada parametrizada, BigInt exacto y roles separados',async()=>{
 const calls=[];const client={async query(sql,args){calls.push([sql,args]);return {rows:[{result:{status:'Accounted',externalTransfer:false}}]};}};
 const writer=createCapitalWriter(client);assert.deepEqual(Object.keys(writer),['applyIncome','readReceipt']);assert.deepEqual(Object.keys(createCapitalConfigurator(client)),['openProject']);assert.deepEqual(Object.keys(createIncomeAttestor(client)),['accreditIncome']);assert.deepEqual(Object.keys(createCapitalReader(client)),['readCapital','readIncome']);
 await writer.applyIncome({...cmd,amount:18446744073709551615n});assert.equal(calls.length,1);assert.equal(calls[0][0],'SELECT gf_fin.apply_income($1::jsonb) AS result');assert.equal(JSON.parse(calls[0][1][0]).amount,'18446744073709551615');
 await writer.readReceipt('W','P-DUAL','req1');assert.deepEqual(calls[1][1],['W','P-DUAL','req1']);
});
test('10A puerto rechaza coerciones, propiedades accesoras y campos extra antes de SQL',()=>{
 let calls=0;const w=createCapitalWriter({query(){calls++;}});
 for(const x of [{...cmd,amount:'10'},{...cmd,amount:10},{...cmd,amount:-1n},{...cmd,amount:1n<<256n},{...cmd,requestId:'x\n'},{...cmd,extra:true},{...cmd,get amount(){throw new Error('getter ejecutado');}}])assert.throws(()=>w.applyIncome(x),TypeError);
 assert.equal(calls,0);
});
test('10A pérdida de respuesta: no retry ni inferencia de rollback; consulta explícita',async()=>{
 let calls=0;const w=createCapitalWriter({async query(){calls++;if(calls===1)throw new Error('connection lost');return {rows:[{result:null}]};}});
 await assert.rejects(w.applyIncome(cmd),/connection lost/);assert.equal(calls,1);assert.equal(await w.readReceipt('W','P-DUAL','req1'),null);assert.equal(calls,2);
});
