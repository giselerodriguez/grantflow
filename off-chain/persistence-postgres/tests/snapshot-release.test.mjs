import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {fixture} from './reader-fixture.mjs';
import {createReader,prepareWriterRead,replayRestoreSnapshot} from '../reader.mjs';
const f=fixture(),{row,steps,ex}=f.base,pin={head:row.head,revision:row.revision};
const principal='e2:unit';
function fake({role='gf_lab_reader',corrupt=false,commitFailure=false,withheld=false,stale=false}={}){
  const calls=[];let released=false,decoded=0;
  const guarded=(obj,key,bad=false)=>{const value=obj[key];Object.defineProperty(obj,key,{enumerable:true,get(){assert.equal(released,true,`payload ${key} before release`);decoded++;return bad?Buffer.from('{}'):value;}});return obj;};
  const view=guarded({...row},'project_view',corrupt);
  const history=steps.map(s=>guarded({...row,...s,head:row.head,step_head:s.head,total_bytes:'100'},'operation'));
  const restore=steps.map(s=>guarded({...s,total_bytes:withheld?'999999999':'100'},'operation'));
  const c=new EventEmitter();c.release=d=>{released=true;calls.push(d?'discard':'release');};
  c.query=async(sql,args)=>{
    if(sql.startsWith('BEGIN')){calls.push('BEGIN');return {command:'BEGIN'};}
    if(sql==='COMMIT'||sql==='ROLLBACK'){calls.push(sql);if(sql==='COMMIT'&&commitFailure)throw Error('transport_lost');return {command:sql};}
    if(sql.includes('AS allowed')){calls.push('guard');return {rows:[{role,clean:true,allowed:true}]};}
    if(sql.includes('set_config(')){calls.push('context');return {rows:[{workspace:args[0],principal:args[1],capability:args[2]}]};}
    if(sql.includes('SELECT request_digest')){calls.push('receipt');return {rows:[]};}
    if(sql.includes('LATERAL')){calls.push('page');return {rows:history};}
    if(sql.includes('SELECT z.position')){calls.push('steps');return {rows:restore};}
    calls.push('view');if(stale)view.revision='0';return {rows:[view]};
  };return {pool:{async connect(){return c;}},calls,get decoded(){return decoded;}};
}
const reader=m=>createReader(m.pool,f.workspace,principal);
test('E2 inspect and history verify captured payload only after successful release',async()=>{
  const a=fake(),b=fake();assert.equal((await reader(a).inspect(row.scenario_id,pin)).verified,'DigestOnly');assert.equal((await reader(b).history(row.scenario_id,pin)).items.length,2);
  assert.equal(a.decoded,1);assert.equal(b.decoded,3);for(const [m,q] of [[a,'view'],[b,'page']])assert.deepEqual(m.calls,['BEGIN','guard','context',q,'COMMIT','release']);
});
test('E2 restore and writer preparation assemble exact archive after release',async()=>{
  const a=fake(),b=fake({role:'gf_lab_writer'});assert.equal((await reader(a).restore(row.scenario_id,pin)).archive,ex.archive);
  const p=await prepareWriterRead(b.pool,{workspace:f.workspace,principal,capability:'simulate'},f.key,{scenarioId:row.scenario_id,expected:pin});assert.equal(replayRestoreSnapshot(p.snapshot).archive,ex.archive);
  assert.equal(a.decoded,4);assert.equal(b.decoded,4);assert.deepEqual(a.calls,['BEGIN','guard','context','view','steps','COMMIT','release']);assert.deepEqual(b.calls,['BEGIN','guard','context','receipt','view','steps','COMMIT','release']);
});
test('E2 corrupt captured view fails closed after release and no write',async()=>{
  const a=fake({corrupt:true}),b=fake({role:'gf_lab_writer',corrupt:true});await assert.rejects(reader(a).inspect(row.scenario_id,pin),/stored_view_shape/);await assert.rejects(prepareWriterRead(b.pool,{workspace:f.workspace,principal,capability:'simulate'},f.key,{scenarioId:row.scenario_id,expected:pin}),/stored_view_shape/);for(const m of [a,b])assert.equal(m.calls.at(-1),'release');
});
test('E2 failed COMMIT cannot process or expose captured payload',async()=>{
  const a=fake({commitFailure:true}),b=fake({role:'gf_lab_writer',commitFailure:true});await assert.rejects(reader(a).restore(row.scenario_id,pin),/transport_lost/);await assert.rejects(prepareWriterRead(b.pool,{workspace:f.workspace,principal,capability:'simulate'},f.key,{scenarioId:row.scenario_id,expected:pin}),/transport_lost/);for(const m of [a,b]){assert.equal(m.decoded,0);assert.equal(m.calls.at(-1),'discard');}
});
test('E2 stale version and withheld payload rejected inside snapshot without decoding',async()=>{
  for(const [options,reason] of [[{stale:true},/stale_scenario/],[{withheld:true},/stored_archive_budget/]]){const a=fake(options);await assert.rejects(reader(a).restore(row.scenario_id,pin),reason);assert.equal(a.decoded,0);assert.deepEqual(a.calls.slice(-2),['ROLLBACK','release']);}
});
