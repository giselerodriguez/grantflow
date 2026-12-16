import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createFinancialRecoveryReader} from '../settlement-postgres/recovery-port.mjs';
import {createCapitalWriter} from '../settlement-postgres/capital-port-v2.mjs';
import {createFinancialWriter} from '../settlement-postgres/transition-port-v2.mjs';
import {createFinancialSessionGateway,financialRoutes} from '../settlement-postgres/session-gateway-v2.mjs';
import {validateFinancialPool} from '../settlement-postgres/session-transaction.mjs';
import {institutionalPrincipal} from '../persistence-postgres/institutional-gateway.mjs';
import {postgresVector} from '../conformance/postgres-vector.mjs';
import {createPartitionPlan} from '../economic-contracts/partition-plan.mjs';
const income={workspaceId:'W',projectId:'P-DUAL',requestId:'R',operation:'CommitFunds',expectedHead:0n,at:0n,commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',commitmentVersion:0n,funderId:'uni',refundOwnerId:'refund',amount:10n,validFrom:0n,validUntil:30n,evidenceId:'I'};
const [command,ids]=postgresVector().transitions[0];
const m=createPartitionPlan({profile:'dual-adaptive/v2',scopeId:'W',projectId:'P-DUAL',unitId:'U',assetId:'X',at:'10',validUntil:'11',rateVersion:'1',rateEvidenceId:'R1'},[command.lines[0],{...command.lines[0],commitmentId:'D',needId:'E'}],[[{commitmentId:'C',needId:'N'}],[{commitmentId:'D',needId:'E'}]]);
const partition={manifest:m,index:0n,expectedHead:2n,executorId:'executor'};
const response={status:'Confirmed',receipt:{status:'Accounted',workspaceId:'W',projectId:'P-DUAL'}};
test('12B.2 reconciliación: mismos bytes de puerto para ingreso, transición y partición; sin escritura',async()=>{
 const calls=[],c={query:async(q,args)=>{calls.push({q,args});return {rows:[{result:response}]};}};
 const recovery=createFinancialRecoveryReader(c);
 for(const [action,raw,write] of [['applyIncome',[income],createCapitalWriter(c)],['applyTransition',[command,ids],createFinancialWriter(c)],['applyPartition',[partition,ids],createFinancialWriter(c)]]){
  await write[action](...raw);assert.deepEqual(await recovery.reconcileMutation('W',action,raw),response);
  const [original,check]=calls.splice(0);assert.match(check.q,/^SELECT gf_fin\.reconcile_mutation\(/);assert.deepEqual(check.args,['W',action,...original.args,...(action==='applyIncome'?[null]:[])]);
 }
});
test('12B.2 reconciliación: estados explícitos, alcance y rutas no soportadas',async()=>{
 let calls=0,result;const r=createFinancialRecoveryReader({query:async()=>{calls++;return {rows:[{result}]};}});
 for(const status of ['Conflict','NotObserved']){result={status};assert.deepEqual(await r.reconcileMutation('W','applyIncome',[income]),result);}
 await assert.rejects(r.reconcileMutation('W2','applyIncome',[income]));await assert.rejects(r.reconcileMutation('W','expireConsents',[income]));await assert.rejects(r.reconcileMutation('W','applyIncome',[{...income,amount:'10'}]));assert.equal(calls,2);
 result={status:'Conflict',receipt:response.receipt};await assert.rejects(r.reconcileMutation('W','applyIncome',[income]));
});
const roles=['gf_fin_runtime_writer','gf_fin_config','gf_fin_attestor','gf_fin_writer','gf_fin_consenter'];
const functions='open_capital_project open_capital_project_v2 accredit_income apply_income read_receipt configure_terms register_consent apply_transition cancel_consent expire_consents register_partition_consent apply_partition read_session_epoch lock_session_epoch'.split(' ');
function pool(extra=true){const calls=[],released=[];return {calls,released,async connect(){const c=new EventEmitter();c.release=x=>released.push(x);c.query=async(q,args)=>{calls.push([q,args]);if(q.includes('AS memberships'))return {rows:[{role:'login',login:'login',restricted:true,clean:true,memberships:roles}]};if(q.includes('AS functions'))return {rows:[{functions:extra?[...functions,'reconcile_mutation']:functions,restricted:true}]};if(q==='DISCARD ALL')return {command:'DISCARD'};if(q.startsWith('BEGIN'))return {command:'BEGIN'};if(q.includes('set_config'))return {rows:[{principal:args[0],workspace:args[1]}]};if(q.includes('read_session_epoch'))return {rows:[{epoch:'1'}]};if(q==='COMMIT')return {command:'COMMIT'};if(q.includes('reconcile_mutation'))return {rows:[{result:response}]};throw Error(q);};return c;}};}
test('12B.2 frontera: ACL exacta por versión, lectura en pool escritor sin lock de mutación ni retry',async()=>{
 for(const [newSchema,enabled,ok] of [[true,true,true],[false,true,false],[true,false,false],[false,false,true]]){const p=pool(newSchema);if(ok)await validateFinancialPool(p,'writer',{recovery:enabled});else await assert.rejects(validateFinancialPool(p,'writer',{recovery:enabled}));assert.deepEqual(p.released,[!ok]);}
 const w=pool(),issuer='https://id.test',who={subject:'a',principal:institutionalPrincipal(issuer,'a'),epoch:'1',expires:200},g=createFinancialSessionGateway({issuer,readerPool:{connect(){throw Error('wrong pool');}},writerPool:w,recovery:true,clock:()=>100});
 assert.equal(financialRoutes.reconcileMutation.heavy,true);assert.deepEqual(await g.execute(who,'W','reconcileMutation',['W','applyIncome',[income]]),response);assert.equal(w.calls.length,7);assert.match(w.calls[2][0],/REPEATABLE READ READ ONLY/);assert(!w.calls.some(([q])=>q.includes('lock_session_epoch')||q.includes('apply_income(')));assert.deepEqual(w.released,[false]);
 await assert.rejects(g.execute(who,'W2','reconcileMutation',['W','applyIncome',[income]]));assert.equal(w.calls.length,7);
});
