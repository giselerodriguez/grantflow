// Sólo fixture descartable. Credenciales aleatorias por stdin; no imprimirlas.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pg from 'pg';
import {provider,freePort,read} from '../../institutional-http/tests/provider-fixture.mjs';
import {createInstitutionalServer} from '../../institutional-http/server.mjs';
import {createFinancialSessionGateway} from '../../settlement-postgres/session-gateway-v2.mjs';
import {validateFinancialPool} from '../../settlement-postgres/session-transaction.mjs';
import {institutionalPrincipal} from '../institutional-gateway.mjs';
import {encodeCanonical} from '../codec.mjs';
import {dualGenesis} from '../../conformance/dual-vector.mjs';
import {capitalAndTerms} from '../../conformance/postgres-vector.mjs';
const input=JSON.parse(readFileSync(0,'utf8'));
const cfg={host:'127.0.0.1',port:input.port,database:input.database,max:1,connectionTimeoutMillis:3000,statement_timeout:10000,lock_timeout:3000,idle_in_transaction_session_timeout:10000};
const pools=Object.fromEntries(['reader','writer','admin'].map(k=>[k,new pg.Pool({...cfg,user:input[k],password:input.passwords[k]})]));
for(const p of Object.values(pools))p.on('error',()=>{});
const p=await provider(),origin=`http://127.0.0.1:${await freePort()}`,oidc=await p.adapter(origin);
const financial=createFinancialSessionGateway({issuer:p.issuer,readerPool:pools.reader,writerPool:pools.writer}),app=createInstitutionalServer({origin,oidc,financial});
const principal=institutionalPrincipal(p.issuer,'user-a');
const admin=(name,args)=>pools.admin.query(`SELECT gf_fin.admin_${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})`,args);
const provision=async()=>{await admin('set_principal',[principal,true]);await admin('set_membership',[principal,'U1',true]);for(const [c,a] of [['Configure','promoter'],['Read','workspace'],['Execute','executor'],['Consent','val'],['OwnReceipt','workspace']])await admin('issue_grant',[principal,'U1','W',c,a]);};
const request=(path,opts={})=>fetch(origin+path,{redirect:'manual',...opts});
async function login(){const a=await request('/auth/login');assert.equal(a.status,303);const pending=a.headers.getSetCookie()[0].split(';')[0],b=await fetch(p.authorize(a.headers.get('location')),{redirect:'manual',headers:{Cookie:pending}});assert.equal(b.status,303);return b.headers.getSetCookie()[1].split(';')[0];}
const call=(cookie,action,args,scope='W')=>request(`/api/financial/v2/workspaces/${scope}/${action}`,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:encodeCanonical(args)});
const ok=async (r,status=200)=>{assert.equal(r.status,status);return read(r);};
const timeFields=new Set(['at','validFrom','validUntil','exigibleFrom','dueAt']);
function shift(x,base){if(Array.isArray(x))return x.map(v=>shift(v,base));if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,timeFields.has(k)?base+v*60000n:shift(v,base)]));return x;}
const now=async()=>BigInt((await pools.reader.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::text AS now')).rows[0].now);
const gucs=async pool=>(await pool.query("SELECT coalesce(current_setting('gf.fin_principal',true),'') AS p,coalesce(current_setting('gf.fin_workspace',true),'') AS w,coalesce(current_setting('gf.fin_accepted_at',true),'') AS a")).rows[0];
try{
 await validateFinancialPool(pools.reader,'reader');await validateFinancialPool(pools.writer,'writer');await provision();await app.listen();const a=await login(),base=await now()-1000n,{opening,config}=capitalAndTerms(shift(dualGenesis(),base),'W','HTTP-V2');
 assert.equal((await ok(await call(a,'openProject',[opening]))).status,'Configured');assert.equal((await ok(await call(a,'configureTerms',[config]))).status,'Configured');
 assert.equal((await ok(await call(a,'readCapital',['W','HTTP-V2']))).head,'0');assert.equal((await call(a,'readCapital',['W2','HTTP-V2'],'W2')).status,403);
 const at=await now(),command={workspaceId:'W',projectId:'HTTP-V2',executorId:'executor',requestId:'session-revision',operation:'ReviseValuation',expectedHead:0n,at,targetId:'N',after:{...config.needs[0].valuation,amount:98n,version:2n,evidenceId:'V-HTTP-2',validFrom:at}};
 await ok(await call(a,'registerConsent',[{actorId:'val',evidenceId:'E-HTTP-2',validFrom:at,validUntil:command.after.validUntil,command}]));
 const result=await ok(await call(a,'applyTransition',[command,['E-HTTP-2']]));assert.equal(result.successor,'1');assert.deepEqual(await ok(await call(a,'readReceipt',['W','HTTP-V2',command.requestId])),result);
 for(const k of ['reader','writer'])assert.deepEqual(await gucs(pools[k]),{p:'',w:'',a:''});
 // Force a session-level contaminant on the only idle connection: next checkout must destroy it.
 const pid=(await pools.reader.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
 await pools.reader.query("SELECT set_config('gf.fin_workspace','W2',false)");assert.equal((await call(a,'readCapital',['W','HTTP-V2'])).status,403);
 assert.equal((await ok(await call(a,'readCapital',['W','HTTP-V2']))).head,'1');assert.notEqual((await pools.reader.query('SELECT pg_backend_pid() AS pid')).rows[0].pid,pid);assert.deepEqual(await gucs(pools.reader),{p:'',w:'',a:''});
 await admin('set_principal',[principal,false]);assert.equal((await call(a,'readReceipt',['W','HTTP-V2',command.requestId])).status,403);await provision();assert.equal((await call(a,'applyTransition',[command,['E-HTTP-2']])).status,403);const b=await login();assert.deepEqual(await ok(await call(b,'readReceipt',['W','HTTP-V2',command.requestId])),result);assert.equal((await ok(await call(b,'readCapital',['W','HTTP-V2']))).head,'1');
 console.log('PASS 12B.1 sesión SQL 4 HTTP/OIDC/pg real, v2, recibo, contexto contaminado descartado y cookie antigua rechazada');
}catch(e){console.error('FAIL sesión financiera real',e.name,e.code??'',e.message);process.exitCode=1;}finally{await app.close();await p.close();await Promise.all(Object.values(pools).map(x=>x.end()));}
