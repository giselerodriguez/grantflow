import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createComputeExecutor,ComputeUnavailable} from '../compute-executor.mjs';
import {createReader} from '../reader.mjs';
import {createWriter} from '../writer.mjs';
import {computeTask} from '../scenario-compute.mjs';
import {fixture} from './reader-fixture.mjs';
import {decodeCanonical} from '../codec.mjs';
import {exportScenario} from '../../application/scenario-lab.mjs';
const f=fixture(),{row,steps,ex}=f.base,pin={head:row.head,revision:row.revision},principal='e3:unit';
const capture=()=>({r:row,h:{scenarioId:row.scenario_id,id:row.visible_id,label:row.label,root:row.root,head:row.head,revision:row.revision,operationCount:row.operation_count,parent:null,catalogState:'Active'},rows:steps});
const lease=(p,kind,input)=>p.withSlot(task=>task(kind,input));
async function using(fn,opts){const p=createComputeExecutor(opts);try{return await fn(p);}finally{await p.close();}}
function fake({role='gf_lab_reader',commitFailure=false,corrupt=false}={}){
  const calls=[];let released=false;
  const r={...row,project_view:corrupt?Buffer.from('{}'):row.project_view};
  const c=new EventEmitter();c.release=d=>{released=true;calls.push(d?'discard':'release');};
  c.query=async(s,a)=>{calls.push(s);if(s.startsWith('BEGIN'))return {command:'BEGIN'};if(s==='COMMIT'||s==='ROLLBACK'){if(s==='COMMIT'&&commitFailure)throw Error('transport_lost');return {command:s};}if(s.includes('AS allowed'))return {rows:[{role,clean:true,allowed:true}]};if(s.includes('set_config('))return {rows:[{workspace:a[0],principal:a[1],capability:a[2]}]};if(s.includes('SELECT request_digest'))return {rows:[]};if(s.includes('SELECT z.position'))return {rows:steps.map(x=>({...x,total_bytes:'100'}))};return {rows:[r]};};
  return {pool:{async connect(){return c;}},calls,get released(){return released;}};
}
test('E3 worker returns exact archive DTO, legacy private handle stays valid',()=>using(async p=>{
  const m=fake(),reader=createReader(m.pool,f.workspace,principal,{compute:p});const actual=await reader.restoreArchive(row.scenario_id,pin);assert.deepEqual(actual,computeTask('restore',capture()));assert.equal(actual.archive,ex.archive);assert.ok(!Object.hasOwn(actual,'scenario'));assert.equal(actual.verified,'Replay');assert.ok(m.released);const legacy=await reader.restore(row.scenario_id,pin);assert.equal(exportScenario(legacy.scenario).archive,ex.archive);
}));
test('E3 worker mutation preparation preserves BigInt, Buffer, archive and deterministic outcome',()=>using(async p=>{
  const body=decodeCanonical(Buffer.from(ex.archive)).body;
  for(const [action,q,initial] of [['create',{genesis:body.genesis,metadata:body.metadata},{}],['import',{archive:ex.archive,expectedDigest:ex.archiveDigest},{}],['fork',{metadata:{id:'fork',label:'Fork'}},{snapshot:capture()}],['apply',{expected:pin,operation:{}},{snapshot:capture()}]]){
    const input={action,q,initial};const out=await lease(p,'mutation',input);assert.deepEqual(out,computeTask('mutation',input));if(!out.rejected)assert.ok(Buffer.isBuffer(out.view));if(action==='import')assert.ok(out.operations.slice(1).every(Buffer.isBuffer));
  }
}));
test('E3 saturation rejects before acquiring SQL; no queue or implicit retry',()=>using(async p=>{
  let unblock;const gate=new Promise(r=>unblock=r);const held=p.withSlot(async()=>gate);try{const m=fake();const reader=createReader(m.pool,f.workspace,principal,{compute:p});await assert.rejects(reader.restoreArchive(row.scenario_id,pin),ComputeUnavailable);assert.equal(m.calls.length,0);const w=fake({role:'gf_lab_writer'}),writer=createWriter(w.pool,f.workspace,principal,{compute:p});await assert.rejects(writer.import({key:f.key,archive:ex.archive,expectedDigest:ex.archiveDigest}),ComputeUnavailable);assert.equal(w.calls.length,0);}finally{unblock();await held;}
  assert.equal((await lease(p,'restore',capture())).archive,ex.archive);
}));
test('E3 failed read COMMIT never dispatches task; corruption fails closed after release',()=>using(async p=>{
  let dispatched=0;const wrapped={withSlot(fn){return p.withSlot(task=>fn((...a)=>{dispatched++;return task(...a);}));}};
  const a=fake({commitFailure:true});await assert.rejects(createReader(a.pool,f.workspace,principal,{compute:wrapped}).restoreArchive(row.scenario_id,pin),/transport_lost/);assert.equal(dispatched,0);assert.equal(a.calls.at(-1),'discard');
  const b=fake({corrupt:true});await assert.rejects(createReader(b.pool,f.workspace,principal,{compute:wrapped}).restoreArchive(row.scenario_id,pin),/stored_view_shape/);assert.equal(dispatched,1);assert.equal(b.calls.at(-1),'release');assert.equal((await lease(p,'restore',capture())).archive,ex.archive);
}));
test('E3 timeout discards work without retry and executor close is idempotent',async()=>{
  const p=createComputeExecutor({timeoutMs:1});try{await assert.rejects(lease(p,'restore',capture()),e=>e instanceof ComputeUnavailable&&e.message==='compute_timeout');}finally{await p.close();await p.close();}await assert.rejects(lease(p,'restore',capture()),/compute_closed/);
});
test('E3 bounded executor rejects invalid configuration and expired or repeated lease',()=>using(async p=>{
  assert.throws(()=>createComputeExecutor({size:3}),/compute_configuration/);let saved;await p.withSlot(async task=>{saved=task;await task('restore',capture());assert.throws(()=>task('restore',capture()),/compute_lease/);});assert.throws(()=>saved('restore',capture()),/compute_lease/);
}));
test('E3 closing an active worker rejects the job and does not reopen executor',async()=>{
  const p=createComputeExecutor();const pending=lease(p,'restore',capture());const closed=p.close();
  await assert.rejects(pending,e=>e instanceof ComputeUnavailable&&e.message==='compute_closed');await closed;
  await assert.rejects(lease(p,'restore',capture()),/compute_closed/);
});
