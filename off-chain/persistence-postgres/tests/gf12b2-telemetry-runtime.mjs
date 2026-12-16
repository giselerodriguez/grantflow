// Fixture descartable. Se inyecta la pérdida de respuesta DESPUÉS de un COMMIT real.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pg from 'pg';
import {provider,freePort,read} from '../../institutional-http/tests/provider-fixture.mjs';
import {createInstitutionalServer} from '../../institutional-http/server.mjs';
import {createFinancialTelemetry} from '../../observability/financial-telemetry.mjs';
import {createFinancialSessionGateway,financialRoutes} from '../../settlement-postgres/session-gateway-v2.mjs';
import {validateFinancialPool} from '../../settlement-postgres/session-transaction.mjs';
import {institutionalPrincipal} from '../institutional-gateway.mjs';
import {encodeCanonical} from '../codec.mjs';
import {dualGenesis} from '../../conformance/dual-vector.mjs';
import {capitalAndTerms} from '../../conformance/postgres-vector.mjs';
const input=JSON.parse(readFileSync(0,'utf8'));
const cfg={host:'127.0.0.1',port:input.port,database:input.database,max:1,connectionTimeoutMillis:3000,statement_timeout:10000,lock_timeout:3000,idle_in_transaction_session_timeout:10000};
const pools=Object.fromEntries(['reader','writer','admin'].map(k=>[k,new pg.Pool({...cfg,user:input[k],password:input.passwords[k]})]));
for(const pool of Object.values(pools))pool.on('error',()=>{});
let loseCommit=false,lost=0,discarded=0,mutationCalls=0,writerCalls=0;
// Proxy estrecho sólo de prueba; la consulta y el COMMIT sí llegan a PostgreSQL.
const writer={async connect(){const c=await pools.writer.connect();return {on:(...a)=>c.on(...a),removeListener:(...a)=>c.removeListener(...a),release:destroy=>{if(destroy)discarded++;c.release(destroy);},async query(q,args){writerCalls++;if(q.includes('gf_fin.execute_operational('))mutationCalls++;const r=await c.query(q,args);if(q==='COMMIT'&&loseCommit){loseCommit=false;lost++;throw new Error('injected_lost_commit_response');}return r;}};}};
const p=await provider(),origin=`http://127.0.0.1:${await freePort()}`,oidc=await p.adapter(origin);
const financial=createFinancialSessionGateway({issuer:p.issuer,readerPool:pools.reader,writerPool:writer,recovery:true,operational:true}),telemetry=createFinancialTelemetry(Object.keys(financialRoutes)),app=createInstitutionalServer({origin,oidc,financial,telemetry});
const principal=institutionalPrincipal(p.issuer,'user-a');
const admin=(name,args)=>pools.admin.query(`SELECT gf_fin.admin_${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})`,args);
const provision=async()=>{await admin('set_principal',[principal,true]);await admin('set_membership',[principal,'U1',true]);for(const [c,a] of [['Configure','promoter'],['Read','workspace'],['Execute','executor'],['Consent','val'],['OwnReceipt','workspace']])await admin('issue_grant',[principal,'U1','W',c,a]);};
const request=(path,opts={})=>fetch(origin+path,{redirect:'manual',...opts});
async function login(){const a=await request('/auth/login');assert.equal(a.status,303);const pending=a.headers.getSetCookie()[0].split(';')[0],b=await fetch(p.authorize(a.headers.get('location')),{redirect:'manual',headers:{Cookie:pending}});assert.equal(b.status,303);return b.headers.getSetCookie()[1].split(';')[0];}
const call=(cookie,action,args,scope='W')=>request(`/api/financial/v2/workspaces/${scope}/${action}`,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:encodeCanonical(args)});
const ok=async(r,status=200)=>{assert.equal(r.status,status);return read(r);};
const timeFields=new Set(['at','validFrom','validUntil','exigibleFrom','dueAt']);
function shift(x,base){if(Array.isArray(x))return x.map(v=>shift(v,base));if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,timeFields.has(k)?base+v*60000n:shift(v,base)]));return x;}
const now=async()=>BigInt((await pools.reader.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::text AS now')).rows[0].now);
let step=1;
try{
 await validateFinancialPool(pools.reader,'reader');await validateFinancialPool(writer,'writer',{recovery:true,operational:true});await provision();await app.listen();const cookie=await login(),base=await now()-1000n,{opening}=capitalAndTerms(shift(dualGenesis(),base),'W','HTTP-METRICS');
 step=2;const key='00000000-0000-4000-8000-000000000201',open=['W',key,'openProject',opening];writerCalls=0;
 assert.equal((await call(cookie,'openProject',[opening])).status,403);assert.equal(writerCalls,0);
 step=3;loseCommit=true;assert.equal((await ok(await call(cookie,'executeOperational',open),503)).error,'commit_outcome_unknown');assert.equal(lost,1);assert.equal(discarded,1);assert.equal(mutationCalls,1);assert.equal(writerCalls,7);
 step=4;const recovered=await ok(await call(cookie,'reconcileOperational',open));assert.equal(recovered.status,'Confirmed');assert.equal(recovered.receipt.status,'Configured');assert.equal(writerCalls,14);assert.equal(mutationCalls,1);
 step=5;assert.equal((await call(cookie,'readCapital',['W','HTTP-METRICS'])).status,200);assert.equal((await request('/')).status,200);await app.close();
 step=6;const m=telemetry.snapshot().routes;assert.equal(m.callback.sqlCalls,6);assert.equal(m.openProject.sqlCalls,0);assert.equal(m.executeOperational.sqlCalls,7);assert.equal(m.executeOperational.connectionsDiscarded,1);assert.equal(m.executeOperational.outcome.commitUnknown,1);assert.equal(m.reconcileOperational.sqlCalls,7);assert.equal(m.reconcileOperational.outcome.Confirmed,1);assert.equal(m.readCapital.sqlCalls,7);assert.equal(m.public.sqlCalls,0);
 for(const stage of ['sqlGuard','sqlDiscard','sqlBegin','sqlContext','sqlEpoch','sqlPort','sqlCommit'])assert.equal(m.executeOperational.stages[stage].count,1);
 const bytes=JSON.stringify(m);for(const secret of [cookie,principal,key,'HTTP-METRICS',...Object.values(input.passwords)])assert(!bytes.includes(secret));
 console.log('PASS 12B.2 telemetría SQL 1 HTTP/OIDC/pg real, siete viajes, reconciliación y descarte medidos sin datos privados');
}catch(e){console.error('FAIL integración telemetría; paso',step,e.name==='AssertionError'?'assertion':'runtime');process.exitCode=1;}finally{await app.close();await p.close();await Promise.all(Object.values(pools).map(x=>x.end()));}
