// Integración dirigida: pg real + sesión institucional con proveedor OIDC simulado.
// Sólo recibe credenciales efímeras del contenedor de ensayo por stdin.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pg from 'pg';
import {createSessions} from '../../institutional-http/session.mjs';
import {createFinancialSessionDispatcher} from '../../settlement-postgres/institutional-gateway.mjs';
import {institutionalPrincipal} from '../institutional-gateway.mjs';
import {dualGenesis} from '../../conformance/dual-vector.mjs';
import {capitalAndTerms} from '../../conformance/postgres-vector.mjs';
const input=JSON.parse(readFileSync(0,'utf8')),issuer='https://financial-lab.example.test';
const options={host:'127.0.0.1',port:input.port,database:input.database,max:1,connectionTimeoutMillis:3000,statement_timeout:10000,lock_timeout:2000,idle_in_transaction_session_timeout:10000};
const reader=new pg.Pool({...options,user:'fin_shared_reader',password:input.readerPassword});const writer=new pg.Pool({...options,user:'fin_shared_writer',password:input.writerPassword});
for(const p of [reader,writer])p.on('error',()=>{});
const oidc={issuer,begin:()=>({url:issuer+'/login',state:'s',nonce:'n',verifier:'v'}),finish:async({code})=>({subject:code,expires:Math.floor(Date.now()/1000)+900})};
const sessions=createSessions({oidc}),dispatch=createFinancialSessionDispatcher({sessions,issuer,readerPool:reader,writerPool:writer});
const login=async(subject,old)=>{const p=sessions.begin();return sessions.finish(p.id,'s',subject,issuer,old);};
const call=(s,a,...args)=>dispatch(s,'W',a,args);
const dbNow=async()=>BigInt((await reader.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::text AS now')).rows[0].now);
const wire=v=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x);
const project='SERVER';
const timeFields=new Set(['at','validFrom','validUntil','exigibleFrom','dueAt']);
function shift(x,base){if(Array.isArray(x))return x.map(v=>shift(v,base));if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,timeFields.has(k)?base+v*10000n:shift(v,base)]));return x;}
async function main(){
 const cfg=await login('cfg'),source=await login('source'),uni=await login('uni'),exec=await login('executor'),auth=await login('auth'),r=await login('reader'),other=await login('other'),outsider=await login('outsider');
 const base=await dbNow()-1000n,g=shift(dualGenesis(),base);g.rate={...g.rate,p:7n,q:10n};const {opening,config}=capitalAndTerms(g,'W',project);
 await assert.rejects(call(outsider,'openProject',opening),{code:'42501'});
 await assert.rejects(call(cfg,'openProject',{...opening,at:base-61000n}));
 assert.equal((await call(cfg,'openProject',opening)).status,'Configured');assert.equal((await call(cfg,'configureTerms',config)).status,'Configured');
 await assert.rejects(reader.query("SELECT gf_fin.read_planning('W','SERVER')"),{code:'42501'});
 await assert.rejects(call(outsider,'readPlanning','W',project),{code:'42501'});
 assert.equal((await call(r,'readPlanning','W',project)).head,'0');
 await assert.rejects(call(r,'readPlanning','OTHER',project),{code:'42501'});
 await assert.rejects(reader.query('SELECT * FROM gf_fin.project'),{code:'42501'});
 console.log('PASS 10C ID 1 sesión institucional, roles SQL separados, contexto local y acceso directo restringido');
 const proof={workspaceId:'W',projectId:project,evidenceId:'I1',sourceId:'source',externalRef:'server-I1',commitmentId:'C',agreementId:'A',funderId:'uni',refundOwnerId:'refund',assetId:'lovelace',amount:20n,creditedAt:base,evidenceSha256:'a'.repeat(64)};
 const income={workspaceId:'W',projectId:project,requestId:'capital-1',operation:'CommitFunds',expectedHead:0n,at:base,commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',commitmentVersion:0n,funderId:'uni',refundOwnerId:'refund',amount:20n,validFrom:base,validUntil:base+300000n,evidenceId:'I1'};
 await assert.rejects(call(uni,'accreditIncome',proof),{code:'42501'});await assert.rejects(call(uni,'applyIncome',income));await call(source,'accreditIncome',proof);assert.equal((await call(r,'readCapital','W',project)).capital,'0');const rc=await call(uni,'applyIncome',income);assert.equal(rc.status,'Accounted');assert(BigInt(rc.acceptedAt)>=base);assert(BigInt(rc.acceptedAt)<=await dbNow());assert.equal(rc.externalTransfer,false);assert.deepEqual(await call(uni,'applyIncome',income),rc);assert.equal(await call(other,'readReceipt','W',project,'capital-1'),null);
 console.log('PASS 10C ID 2 ingreso acreditado por otro principal, reloj SQL y acuse propio sin duplicación');
 const at=await dbNow()-100n,request={workspaceId:'W',projectId:project,requestId:'settle-1',executorId:'executor',orderId:'O1',at,validUntil:at+60000n,selection:[]};const plan=await call(r,'prepareAllocation',request);assert.equal(plan.status,'PreparedFinancialProposal');assert.equal(plan.plan.recognizedTotal,98n);const cmd=plan.command;
 const future={...cmd,at:at+120000n,validUntil:at+121000n};const c=await writer.connect();try{await c.query('BEGIN');await c.query("SELECT set_config('gf.fin_principal',$1,true),set_config('gf.fin_workspace','W',true)",[institutionalPrincipal(issuer,'executor')]);await assert.rejects(c.query('SELECT gf_fin.apply_transition($1::jsonb,$2::jsonb)',[wire(future),'[]']),e=>e.code==='P0001'&&e.message==='server_settlement_window');}finally{await c.query('ROLLBACK');c.release();}
 await assert.rejects(call(exec,'applyTransition',cmd,[]));const ids=[];for(const [s,actor] of [[auth,'auth'],[uni,'uni']]){const e='cons-'+actor;ids.push(e);await call(s,'registerConsent',{actorId:actor,evidenceId:e,validFrom:base,validUntil:base+300000n,command:cmd});}
 const result=await call(exec,'applyTransition',cmd,ids);assert.equal(result.status,'Accounted');assert(BigInt(result.effects.acceptedAt)>=at&&BigInt(result.effects.acceptedAt)<cmd.validUntil);const after=await call(r,'readObservation','W',project);assert.equal(after.capital.disbursed,'14');assert.equal(after.terms.needs[0].paid,'98');assert.equal(await call(other,'readReceipt','W',project,'settle-1'),null);
 console.log('PASS 10C ID 3 AE/GM a SQL real, ventana de reloj, consentimientos y liquidación 14/98');
 const next=await login('executor',exec);await assert.rejects(call(exec,'readReceipt','W',project,'settle-1'));assert.deepEqual(await call(next,'readReceipt','W',project,'settle-1'),result);assert.deepEqual(await call(next,'applyTransition',cmd,ids),result);assert.equal((await call(r,'readObservation','W',project)).terms.orderCount,1);
 const gucs=await writer.query("SELECT coalesce(current_setting('gf.fin_principal',true),'') AS p,coalesce(current_setting('gf.fin_workspace',true),'') AS w,coalesce(current_setting('gf.fin_accepted_at',true),'') AS a");assert.deepEqual(gucs.rows[0],{p:'',w:'',a:''});
 console.log('PASS 10C ID 4 reautenticación, acuse durable y conexión reutilizada sin contexto residual');
}
try{await main();console.log('PASS 10C ID 4/4 grupos de identidad y reloj');}catch(e){console.error('FAIL 10C ID',e.name,e.code??'',e.message);process.exitCode=1;}finally{await reader.end();await writer.end();}
