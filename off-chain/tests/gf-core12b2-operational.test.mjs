import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createOperationalPort} from '../settlement-postgres/operational-port.mjs';
import {createCapitalConfigurator,createIncomeAttestor} from '../settlement-postgres/capital-port-v2.mjs';
import {createFinancialConfigurator,createFinancialConsenter,createFinancialWriter} from '../settlement-postgres/transition-port-v2.mjs';
import {createFinancialSessionGateway,financialRoutes} from '../settlement-postgres/session-gateway-v2.mjs';
import {validateFinancialPool} from '../settlement-postgres/session-transaction.mjs';
import {institutionalPrincipal} from '../persistence-postgres/institutional-gateway.mjs';
import {postgresVector} from '../conformance/postgres-vector.mjs';
import {createPartitionPlan} from '../economic-contracts/partition-plan.mjs';
const op='00000000-0000-4000-8000-000000000001',w='W';
const {opening,config,transitions}=postgresVector(),[command]=transitions[0];
const scope={workspaceId:w,projectId:opening.projectId};
const proof={...scope,evidenceId:'I',sourceId:'source',externalRef:'ref',commitmentId:'C',agreementId:'A',funderId:'uni',refundOwnerId:'refund',assetId:opening.assetId,amount:10n,creditedAt:0n,evidenceSha256:'a'.repeat(64)};
const m=createPartitionPlan({profile:'dual-adaptive/v2',scopeId:w,projectId:scope.projectId,unitId:opening.unitId,assetId:opening.assetId,at:'10',validUntil:'11',rateVersion:'1',rateEvidenceId:'R1'},[command.lines[0],{...command.lines[0],commitmentId:'D',needId:'E'}],[[{commitmentId:'C',needId:'N'}],[{commitmentId:'D',needId:'E'}]]);
const consent={actorId:'auth',evidenceId:'E1',validFrom:10n,validUntil:11n,command};
const partitionConsent={actorId:'auth',evidenceId:'E2',validFrom:10n,validUntil:11n,selection:{manifest:m,index:0n,expectedHead:2n,executorId:'executor'}};
const expire={...scope,executorId:'executor'},cancel={...scope,actorId:'auth',evidenceId:'E1'};
const response={status:'ExpiredBatch',expired:256,pending:1,externalTransfer:false},confirmed={status:'Confirmed',receipt:response};
test('12B.2 operaciones: siete codecs idénticos entre ejecución histórica, nueva y reconciliación',async()=>{
 const calls=[],c={query:async(q,args)=>{calls.push([q,args]);return {rows:[{result:q.includes('reconcile_operational')?confirmed:response}]};}};
 const port=createOperationalPort(c);
 for(const [action,p,old] of [['openProject',opening,createCapitalConfigurator(c)],['configureTerms',config,createFinancialConfigurator(c)],['accreditIncome',proof,createIncomeAttestor(c)],['registerConsent',consent,createFinancialConsenter(c)],['registerPartitionConsent',partitionConsent,createFinancialConsenter(c)],['cancelConsent',cancel,createFinancialConsenter(c)],['expireConsents',expire,createFinancialWriter(c)]]){
  await old[action](p);assert.deepEqual(await port.executeOperational(w,op,action,p),response);assert.deepEqual(await port.reconcileOperational(w,op,action,p),confirmed);
  const [original,execute,reconcile]=calls.splice(0);assert.deepEqual(execute[1],[w,op,action,...original[1]]);assert.deepEqual(reconcile[1],execute[1]);assert.match(execute[0],/gf_fin\.execute_operational\(/);assert.match(reconcile[0],/gf_fin\.reconcile_operational\(/);
 }
});
test('12B.2 operaciones: UUID estable, scope, estados cerrados y sin llamada por entrada inválida',async()=>{
 let calls=0,result={status:'NotObserved'};const port=createOperationalPort({query:async()=>{calls++;return {rows:[{result}]};}});
 for(const status of ['NotObserved','Conflict']){result={status};assert.deepEqual(await port.reconcileOperational(w,op,'expireConsents',expire),result);}
 for(const args of [[w,'invalid','expireConsents',expire],['W2',op,'expireConsents',expire],[w,op,'applyTransition',expire],[w,op,'registerConsent',{...consent,command:{...command,workspaceId:'W2'}}],[w,op,'registerPartitionConsent',{...partitionConsent,selection:{...partitionConsent.selection,manifest:{...m,scopeId:'W2'}}}],[w,op,'expireConsents',{...expire,extra:1}]])await assert.rejects(port.executeOperational(...args));assert.equal(calls,2);
 result={status:'Conflict',receipt:response};await assert.rejects(port.reconcileOperational(w,op,'expireConsents',expire));
});
const roles=['gf_fin_runtime_writer','gf_fin_config','gf_fin_attestor','gf_fin_writer','gf_fin_consenter'];
const functions='open_capital_project open_capital_project_v2 accredit_income apply_income read_receipt configure_terms register_consent apply_transition cancel_consent expire_consents register_partition_consent apply_partition read_session_epoch lock_session_epoch reconcile_mutation'.split(' ');
function pool(current=true){const calls=[],released=[];return {calls,released,async connect(){const c=new EventEmitter();c.release=x=>released.push(x);c.query=async(q,args)=>{calls.push([q,args]);if(q.includes('AS memberships'))return {rows:[{role:'login',login:'login',restricted:true,clean:true,memberships:roles}]};if(q.includes('AS functions'))return {rows:[{functions:current?[...functions,'execute_operational','reconcile_operational']:functions,restricted:true}]};if(q==='DISCARD ALL')return {command:'DISCARD'};if(q.startsWith('BEGIN'))return {command:'BEGIN'};if(q.includes('set_config'))return {rows:[{principal:args[0],workspace:args[1]}]};if(q.includes('read_session_epoch'))return {rows:[{epoch:'1'}]};if(q.includes('lock_session_epoch'))return {rows:[{}]};if(q==='COMMIT')return {command:'COMMIT'};if(q.includes('execute_operational'))return {rows:[{result:response}]};if(q.includes('reconcile_operational'))return {rows:[{result:confirmed}]};throw Error(q);};return c;}};}
test('12B.2 frontera operativa: ACL por versión, siete viajes, lectura sin lock, no rutas de escritura antiguas',async()=>{
 for(const [current,enabled,ok] of [[true,true,true],[false,true,false],[true,false,false],[false,false,true]]){const p=pool(current);if(ok)await validateFinancialPool(p,'writer',{recovery:true,operational:enabled});else await assert.rejects(validateFinancialPool(p,'writer',{recovery:true,operational:enabled}));assert.deepEqual(p.released,[!ok]);}
 const writer=pool(),reader={connect(){throw Error('wrong pool');}},issuer='https://id.test',who={subject:'a',principal:institutionalPrincipal(issuer,'a'),epoch:'1',expires:200};
 const gateway=createFinancialSessionGateway({issuer,readerPool:reader,writerPool:writer,recovery:true,operational:true,clock:()=>100});
 assert.equal(financialRoutes.executeOperational.count,4);assert.equal(financialRoutes.reconcileOperational.heavy,true);
 await assert.rejects(gateway.execute(who,w,'expireConsents',[expire]));await assert.rejects(gateway.execute(who,'W2','executeOperational',[w,op,'expireConsents',expire]));assert.equal(writer.calls.length,0);
 assert.deepEqual(await gateway.execute(who,w,'executeOperational',[w,op,'expireConsents',expire]),response);assert.equal(writer.calls.length,7);assert.match(writer.calls[2][0],/READ COMMITTED READ WRITE/);assert.match(writer.calls[4][0],/lock_session_epoch/);
 assert.deepEqual(await gateway.execute(who,w,'reconcileOperational',[w,op,'expireConsents',expire]),confirmed);assert.equal(writer.calls.length,14);assert.match(writer.calls[9][0],/REPEATABLE READ READ ONLY/);assert.match(writer.calls[11][0],/read_session_epoch/);assert.deepEqual(writer.released,[false,false]);
 const historical=createFinancialSessionGateway({issuer,readerPool:reader,writerPool:writer,recovery:true,clock:()=>100});await assert.rejects(historical.execute(who,w,'executeOperational',[w,op,'expireConsents',expire]));assert.equal(writer.calls.length,14);
});
