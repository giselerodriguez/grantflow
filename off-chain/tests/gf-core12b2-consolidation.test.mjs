import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import * as old from '../coordination/dual-arithmetic.mjs';
import * as math from '../economic-contracts/dual-arithmetic.mjs';
import {createFinancialTelemetry} from '../observability/financial-telemetry.mjs';
import {createFinancialSessionGateway,financialRoutes} from '../settlement-postgres/session-gateway-v2.mjs';
import {institutionalPrincipal} from '../persistence-postgres/institutional-gateway.mjs';
import {postgresVector} from '../conformance/postgres-vector.mjs';
import {prepareFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {createInstitutionalServer} from '../institutional-http/server.mjs';
import {provider,freePort,read} from '../institutional-http/tests/provider-fixture.mjs';
import {encodeCanonical} from '../persistence-postgres/codec.mjs';
const issuer='https://identity.invalid',who={subject:'private-subject',principal:institutionalPrincipal(issuer,'private-subject'),epoch:'1',expires:200};
const {opening}=postgresVector(),op='00000000-0000-4000-8000-000000000001',args=['W',op,'openProject',opening];
const roles={reader:['gf_fin_runtime_reader','gf_fin_reader'],writer:['gf_fin_runtime_writer','gf_fin_config','gf_fin_attestor','gf_fin_writer','gf_fin_consenter']};
function pool(mode,{dirty=false,commitFail=false}={}){const calls=[],released=[];return {calls,released,async connect(){const c=new EventEmitter();c.release=x=>released.push(x);c.query=async(q,a)=>{calls.push([q,a]);if(q.includes('AS memberships'))return {rows:[{role:'login',login:'login',restricted:true,clean:!dirty,memberships:roles[mode]}]};if(q==='DISCARD ALL')return {command:'DISCARD'};if(q.startsWith('BEGIN'))return {command:'BEGIN'};if(q.includes('set_config'))return {rows:[{principal:a[0],workspace:a[1]}]};if(q.includes('read_session_epoch'))return {rows:[{epoch:'1'}]};if(q.includes('lock_session_epoch'))return {rows:[{}]};if(q==='COMMIT'){if(commitFail)throw Error('SECRET socket');return {command:'COMMIT'};}if(q==='ROLLBACK')return {command:'ROLLBACK'};if(q.includes('execute_operational'))return {rows:[{result:{status:'Configured'}}]};if(q.includes('reconcile_operational'))return {rows:[{result:{status:'NotObserved'}}]};if(q.includes('read_planning'))return {rows:[{result:null}]};throw Error('unexpected query');};return c;}};}
const gateway=(r,w,iss=issuer,clock=()=>100)=>createFinancialSessionGateway({issuer:iss,readerPool:r,writerPool:w,recovery:true,operational:true,clock});
const recorder=()=>createFinancialTelemetry(Object.keys(financialRoutes));
test('12B.2 consolidación: única aritmética pura y API histórica idéntica',()=>{
 assert.deepEqual(Object.keys(old).sort(),Object.keys(math).map(x=>x==='fullRequiredSettlementUnits'?'fullRequiredLovelace':x).sort());
 for(const k of Object.keys(old))assert.equal(old[k],math[k==='fullRequiredLovelace'?'fullRequiredSettlementUnits':k]);
 assert.equal(math.fullRequiredSettlementUnits(7n,98n,98n),14n);assert.equal(math.fullRequiredSettlementUnits(7n,99n,100n),null);assert.equal(math.recognize(7n,14n),98n);
});
test('12B.2 consolidación: instrumentación conserva SQL, resultados y liberación previa a planificación',async()=>{
 const r=pool('reader'),w=pool('writer'),g=gateway(r,w),metrics=recorder(),trace=metrics.begin();trace.route('executeOperational');
 const expected=await g.execute(who,'W','executeOperational',args);const baseline=structuredClone(w.calls);w.calls.length=0;
 assert.deepEqual(await g.execute(who,'W','executeOperational',args,trace),expected);trace.finish(200,'other');assert.deepEqual(w.calls,baseline);assert.equal(w.calls.length,7);assert.deepEqual(w.released,[false,false]);
 const m=metrics.snapshot().routes.executeOperational;assert.equal(m.sqlCalls,7);assert.equal(m.maxSqlCalls,7);assert.equal(m.connectionsReleased,1);assert.equal(m.connectionsDiscarded,0);
 for(const stage of ['sqlGuard','sqlDiscard','sqlBegin','sqlContext','sqlEpoch','sqlPort','sqlCommit','pool','checkout','transaction','port','release'])assert.equal(m.stages[stage].count,1,stage);
 const request={workspaceId:'W',projectId:opening.projectId,requestId:'R',executorId:'executor',orderId:'O',at:10n,validUntil:11n,selection:[]};const t=metrics.begin();t.route('prepareAllocation');const originalStart=t.start;const observed={...t,start(stage){if(stage==='planningCpu')assert.deepEqual(r.released,[false]);return originalStart(stage);}};
 assert.deepEqual(await g.execute(who,'W','prepareAllocation',[request],observed),prepareFinancialAllocation(null,request));t.finish(200,'other');assert.equal(metrics.snapshot().routes.prepareAllocation.stages.planningCpu.count,1);assert.equal(r.calls.length,7);
});
test('12B.2 consolidación: errores, descarte, cardinalidad fija y ausencia de datos privados',async()=>{
 for(const [options,expectedCalls,outcome] of [[{dirty:true},2,'denied'],[{commitFail:true},7,'commitUnknown']]){const w=pool('writer',options),g=gateway(pool('reader'),w),metrics=recorder(),t=metrics.begin();t.route('executeOperational');await assert.rejects(g.execute(who,'W','executeOperational',args,t));t.finish(outcome==='denied'?403:503,outcome);t.finish(200,'other');const row=metrics.snapshot().routes.executeOperational;assert.equal(row.requests,1);assert.equal(row.sqlCalls,expectedCalls);assert.equal(row.outcome[outcome],1);assert.equal(row.connectionsDiscarded,1);assert.deepEqual(w.released,[true]);assert.equal(w.calls.filter(([q])=>q.includes('execute_operational')).length,options.commitFail?1:0);assert(!JSON.stringify(metrics.snapshot()).includes(who.principal));}
 const metrics=recorder();for(let i=0;i<1000;i++){const t=metrics.begin();t.route('secret-'+i);t.start('secret-stage')();t.finish(404,'SECRET error');}const snap=metrics.snapshot();assert.deepEqual(Object.keys(snap.routes),['unknown']);assert.equal(snap.routes.unknown.requests,1000);assert.deepEqual(Object.keys(snap.routes.unknown.stages),['total']);assert(!JSON.stringify(snap).includes('SECRET'));snap.routes.unknown.requests=0;assert.equal(metrics.snapshot().routes.unknown.requests,1000);
});
test('12B.2 consolidación: HTTP/OIDC real, rutas activas, telemetría acotada y reconciliación',async()=>{
 const p=await provider(),origin=`http://127.0.0.1:${await freePort()}`,oidc=await p.adapter(origin),r=pool('reader'),w=pool('writer'),financial=gateway(r,w,p.issuer,()=>Math.floor(Date.now()/1000)),telemetry=recorder(),app=createInstitutionalServer({origin,oidc,financial,telemetry});await app.listen();
 const request=(path,o={})=>fetch(origin+path,{redirect:'manual',...o});
 try{const a=await request('/auth/login'),pending=a.headers.getSetCookie()[0].split(';')[0];const b=await fetch(p.authorize(a.headers.get('location'),'SECRET-SUBJECT'),{redirect:'manual',headers:{Cookie:pending}});assert.equal(b.status,303);const cookie=b.headers.getSetCookie()[1].split(';')[0];const call=(action,body)=>request(`/api/financial/v2/workspaces/W/${action}`,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:encodeCanonical(body)});
 assert(!Object.hasOwn(financial.routes,'openProject'));assert(Object.hasOwn(financial.routes,'executeOperational'));assert.equal((await call('openProject',[opening])).status,403);assert.equal(w.calls.length,0);assert.equal((await call('secretUnknown',[])).status,404);assert.deepEqual(await read(await call('executeOperational',args)),{status:'Configured'});assert.deepEqual(await read(await call('reconcileOperational',args)),{status:'NotObserved'});assert.equal((await request('/')).status,200);await app.close();
 const m=telemetry.snapshot().routes;assert.equal(m.openProject.sqlCalls,0);assert.equal(m.unknown.status['4xx'],1);assert.equal(m.callback.sqlCalls,6);assert.equal(m.callback.stages.oidc.count,1);assert.equal(m.executeOperational.sqlCalls,7);assert.equal(m.executeOperational.stages.responseEncode.count,1);assert.equal(m.reconcileOperational.outcome.NotObserved,1);assert.equal(m.public.sqlCalls,0);assert.equal(w.calls.length,14);const bytes=JSON.stringify(m);for(const secret of [cookie,'SECRET-SUBJECT',op,opening.projectId,'secretUnknown'])assert(!bytes.includes(secret),secret);
 }finally{await app.close();await p.close();}
});
