import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createComputeExecutor,ComputeUnavailable} from '../persistence-postgres/compute-executor.mjs';
import {createFinancialPlanningReader} from '../settlement-postgres/planning-port.mjs';
import {createFinancialSessionGateway,financialRoutes} from '../settlement-postgres/session-gateway-v2.mjs';
import {institutionalPrincipal} from '../persistence-postgres/institutional-gateway.mjs';
import {fixture,denseFixture,observation,planningRequest,partitionGroups} from '../persistence-postgres/benchmarks/gf12b3-expanded-fixture.mjs';
import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {encodeCanonical} from '../persistence-postgres/codec.mjs';
import {createFinancialTelemetry} from '../observability/financial-telemetry.mjs';
import {createInstitutionalServer} from '../institutional-http/server.mjs';
import {provider,freePort,read} from '../institutional-http/tests/provider-fixture.mjs';
const issuer='https://id.example/realm';
const identity=(iss=issuer,epoch='1')=>({subject:'alice',principal:institutionalPrincipal(iss,'alice'),epoch,expires:Math.floor(Date.now()/1000)+300});
const make=(n=1)=>fixture(n,'FIN-COMPUTE',100000n);
const request=f=>planningRequest(f,101000n);
const task=(compute,action,args)=>compute.withSlot(run=>run(action,args));
async function using(fn,options={}){const compute=createComputeExecutor({profile:'financial',...options});try{await fn(compute);}finally{await compute.close();}}
const wait=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function reader(f,{denied=false,commitFail=false,textPadding=0}={}){
 const state={epoch:'1',denied,active:0,calls:[],releases:[],connects:0};
 return {state,pool:{async connect(){state.connects++;state.active++;const c=new EventEmitter();c.release=x=>{state.releases.push(x);state.active--;};c.query=async(q,args)=>{state.calls.push(q);
  if(q.startsWith('SELECT current_user'))return {rows:[{role:'login',login:'login',restricted:true,clean:true,memberships:['gf_fin_runtime_reader','gf_fin_reader']}]};
  if(q==='DISCARD ALL')return {command:'DISCARD'};
  if(q.startsWith('BEGIN'))return {command:'BEGIN'};
  if(q.startsWith('SELECT set_config'))return {rows:[{principal:args[0],workspace:args[1]}]};
  if(q.includes('read_session_epoch'))return {rows:[{epoch:state.epoch}]};
  if(q.includes('read_planning')){if(state.denied)throw Object.assign(Error('private'),{code:'42501'});return {rows:[{result:q.includes(')::text AS result')?' '.repeat(textPadding)+JSON.stringify(observation(f)):observation(f)}]};}
  if(q==='COMMIT'){if(commitFail)throw Error('private');return {command:'COMMIT'};}
  if(q==='ROLLBACK')return {command:'ROLLBACK'};
  throw Error('unexpected query');};return c;}}};
}
const writer={connect(){throw Error('unexpected writer');}};
function gateway(r,compute,iss=issuer,planningObservation){return createFinancialSessionGateway({issuer:iss,readerPool:r.pool,writerPool:writer,recovery:true,operational:true,compute,planningObservation});}
function same(a,b){assert.deepEqual(encodeCanonical(a),encodeCanonical(b));}
test('worker financiero: paridad canónica de Atomic, densos, Partitionable y rechazos',()=>using(async compute=>{
 const cases=[];
 for(const f of [make(),denseFixture(64,4,'DENSE64',100000n),denseFixture(128,16,'DENSE128',100000n)])cases.push(['prepareAllocation',[observation(f),request(f)],prepareFinancialAllocation]);
 for(const n of [64,256]){const f=make(n);cases.push(['preparePartitionedAllocation',[observation(f),request(f),partitionGroups(f)],preparePartitionedFinancialAllocation]);}
 const f=make(),bad={...request(f),workspaceId:'OTHER'};cases.push(['prepareAllocation',[observation(f),bad],prepareFinancialAllocation]);cases.push(['prepareAllocation',[null,request(f)],prepareFinancialAllocation]);
 const joint=make(64),groups=partitionGroups(joint);[groups[0][1],groups[1][0]]=[groups[1][0],groups[0][1]];cases.push(['preparePartitionedAllocation',[observation(joint),request(joint),groups],preparePartitionedFinancialAllocation]);
 for(const [action,args,direct] of cases){const expected=direct(...args),actual=await task(compute,action,args),textual=await task(compute,action,[JSON.stringify(args[0]),...args.slice(1)]);same(actual,expected);same(textual,expected);assert.equal(actual.effectiveAuthorization,false);}
 assert.equal(cases[0][2](...cases[0][1]).status,'PreparedFinancialProposal');assert.equal(cases[2][2](...cases[2][1]).status,'Unsupported');assert.equal(cases[4][2](...cases[4][1]).status,'PreparedPartitionableProposal');assert.equal(cases[7][2](...cases[7][1]).reason,'joint_partition_split');
}));
test('worker financiero: perfiles cerrados y acción histórica no accesible',()=>using(async compute=>{
 assert.throws(()=>createComputeExecutor({profile:'arbitrary'}),/compute_configuration/);
 await assert.rejects(task(compute,'query',{}),/compute_action/);
 await assert.rejects(task(compute,'prepareAllocation',[]),/compute_action/);
 const f=make();same(await task(compute,'prepareAllocation',[observation(f),request(f)]),prepareFinancialAllocation(observation(f),request(f)));
}));
test('worker financiero: un slot, cero cola y reutilización después de liberar',()=>using(async compute=>{
 const gate=wait(),entered=wait(),f=make();const first=compute.withSlot(async run=>{entered.resolve();await gate.promise;return run('prepareAllocation',[observation(f),request(f)]);});
 await entered.promise;try{await assert.rejects(task(compute,'prepareAllocation',[]),e=>e instanceof ComputeUnavailable&&e.message==='compute_busy');}finally{gate.resolve();await first;}
 same(await task(compute,'prepareAllocation',[observation(f),request(f)]),prepareFinancialAllocation(observation(f),request(f)));
}));
test('worker financiero: timeout cerrado y cierre idempotente sin fallback',async()=>{
 const compute=createComputeExecutor({profile:'financial',timeoutMs:1});const f=make();try{await assert.rejects(task(compute,'prepareAllocation',[observation(f),request(f)]),e=>e instanceof ComputeUnavailable&&e.message==='compute_timeout');}finally{await compute.close();}
 await compute.close();await assert.rejects(task(compute,'prepareAllocation',[]),e=>e instanceof ComputeUnavailable&&e.message==='compute_closed');
});
test('gateway: COMMIT y release antes del cálculo, DTO sin sesión ni cliente, siete llamadas',()=>using(async compute=>{
 const f=make(64),r=reader(f),trace=createFinancialTelemetry(Object.keys(financialRoutes)),t=trace.begin();t.route('preparePartitionedAllocation');
 const instrument={withSlot(fn){return compute.withSlot(run=>fn((action,args)=>{assert.equal(r.state.active,0);assert.equal(r.state.calls.at(-1),'COMMIT');assert.deepEqual(r.state.releases,[false]);assert.equal(action,'preparePartitionedAllocation');same(args,[JSON.stringify(observation(f)),request(f),partitionGroups(f)]);return run(action,args);}));}};
 const result=await gateway(r,instrument,issuer,'text').execute(identity(),'W','preparePartitionedAllocation',[request(f),partitionGroups(f)],t);t.finish(200,'other');same(result,preparePartitionedFinancialAllocation(observation(f),request(f),partitionGroups(f)));
 const m=trace.snapshot().routes.preparePartitionedAllocation;assert.equal(m.sqlCalls,7);assert.equal(m.stages.planningWorker.count,1);assert(!Object.hasOwn(m.stages,'planningCpu'));
}));
test('gateway: rechazo por scope, epoch, SQL o COMMIT impide despachar; no retry',async()=>{
 const f=make();let dispatched=0;const compute={withSlot:fn=>fn(()=>{dispatched++;throw Error('must not dispatch');})};
 const r=reader(f);await assert.rejects(gateway(r,compute).execute(identity(),'OTHER','prepareAllocation',[request(f)]),{name:'AuthorityDenied'});assert.equal(r.state.connects,0);
 for(const opts of [{denied:true},{commitFail:true},{}]){const r=reader(f,opts);if(!opts.denied&&!opts.commitFail)r.state.epoch='2';await assert.rejects(gateway(r,compute).execute(identity(),'W','prepareAllocation',[request(f)]));assert.equal(r.state.connects,1);assert.equal(r.state.active,0);assert.deepEqual(r.state.releases,[true]);}
 assert.equal(dispatched,0);
});
test('gateway: slot saturado no abre SQL; lectura capturada puede terminar tras revocación, nueva no',()=>using(async compute=>{
 const f=make(),r=reader(f),entered=wait(),gate=wait();const instrument={withSlot:fn=>compute.withSlot(run=>fn(async(...args)=>{assert.equal(r.state.active,0);entered.resolve();await gate.promise;return run(...args);}))};const g=gateway(r,instrument),old=identity();const first=g.execute(old,'W','prepareAllocation',[request(f)]);await entered.promise;
 try{const before=r.state.connects;await assert.rejects(g.execute(old,'W','prepareAllocation',[request(f)]),{name:'ComputeUnavailable'});assert.equal(r.state.connects,before);r.state.epoch='2';}finally{gate.resolve();}
 same(await first,prepareFinancialAllocation(observation(f),request(f)));await assert.rejects(g.execute(old,'W','prepareAllocation',[request(f)]),{name:'AuthorityDenied'});
}));
test('HTTP/OIDC local: pública y sesión progresan durante trabajo pendiente, worker ocupado responde 503',()=>using(async compute=>{
 const f=make(),r=reader(f),p=await provider(),origin=`http://127.0.0.1:${await freePort()}`,oidc=await p.adapter(origin),financial=gateway(r,compute,p.issuer),app=createInstitutionalServer({origin,oidc,financial});await app.listen();
 const req=(path,opts={})=>fetch(origin+path,{redirect:'manual',...opts});const gate=wait(),entered=wait();let held;
 try{const a=await req('/auth/login'),pending=a.headers.getSetCookie()[0].split(';')[0];const b=await fetch(p.authorize(a.headers.get('location'),'alice'),{redirect:'manual',headers:{Cookie:pending}});assert.equal(b.status,303);const cookie=b.headers.getSetCookie()[1].split(';')[0];const call=()=>req('/api/financial/v2/workspaces/W/prepareAllocation',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:encodeCanonical([request(f)])});
  held=compute.withSlot(async()=>{entered.resolve();await gate.promise;});await entered.promise;
  const before=r.state.connects;const bad=await call();assert.equal(bad.status,503);assert.deepEqual(await read(bad),{error:'compute_unavailable'});assert.equal(r.state.connects,before);assert.equal((await req('/')).status,200);assert.equal((await req('/api/institutional/v1/session',{headers:{Cookie:cookie}})).status,200);gate.resolve();await held;
  const good=await call();assert.equal(good.status,200);same(await read(good),prepareFinancialAllocation(observation(f),request(f)));
 }finally{gate.resolve();await held?.catch(()=>{});await app.close();await p.close();}
}));

test('observación textual: mismo puerto autorizado, parámetros, nulo y rechazo de tipo',async()=>{
 const f=make(),v=observation(f),calls=[];let bad=false;
 const port=createFinancialPlanningReader({async query(q,a){calls.push([q,a]);return {rows:[{result:bad?42:q.includes(')::text AS result')?JSON.stringify(v):v}]};}});
 same(await port.readPlanning('W',f.opening.projectId),v);assert.equal(await port.readPlanningText('W',f.opening.projectId),JSON.stringify(v));
 assert.deepEqual(calls.map(x=>x[1]),[['W',f.opening.projectId],['W',f.opening.projectId]]);assert.equal(calls[0][0].replace(' AS result','::text AS result'),calls[1][0]);
 bad=true;await assert.rejects(port.readPlanningText('W',f.opening.projectId),/SQL result unknown/);await assert.rejects(port.readPlanningText('W;SELECT','X'),/identifier/);assert.equal(calls.length,3);
 const empty=createFinancialPlanningReader({async query(){return {rows:[{result:null}]};}});assert.equal(await empty.readPlanningText('W','X'),null);
});
test('observación textual: JSON corrupto falla cerrado, control objeto y recuperación de slot',()=>using(async compute=>{
 const f=make(),args=[observation(f),request(f)];await assert.rejects(task(compute,'prepareAllocation',['{',args[1]]));
 for(const format of [undefined,'object']){const r=reader(f);const g=createFinancialSessionGateway({issuer,readerPool:r.pool,writerPool:writer,recovery:true,operational:true,compute,...(format===undefined?{}:{planningObservation:format})});
 same(await g.execute(identity(),'W','prepareAllocation',[args[1]]),prepareFinancialAllocation(...args));assert.equal(r.state.calls.filter(q=>q.includes('read_planning')).length,1);assert(!r.state.calls.find(q=>q.includes('read_planning')).includes(')::text AS result'));}
 const r=reader(f);
 assert.throws(()=>createFinancialSessionGateway({issuer,readerPool:r.pool,writerPool:writer,compute,planningObservation:'invalid'}),/financial_observation_format/);
}));

test('observación excepcionalmente grande conserva codificación objeto sin retry ni cálculo síncrono',async()=>{
 const f=make(),r=reader(f,{textPadding:8*1024*1024});let calls=0;
 const compute={withSlot:fn=>fn((kind,args)=>{calls++;assert.equal(r.state.active,0);assert.equal(kind,'prepareAllocation');same(args,[observation(f),request(f)]);return {status:'fixture'};})};
 assert.deepEqual(await gateway(r,compute,issuer,'text').execute(identity(),'W','prepareAllocation',[request(f)]),{status:'fixture'});assert.equal(calls,1);assert.equal(r.state.calls.length,7);
});
