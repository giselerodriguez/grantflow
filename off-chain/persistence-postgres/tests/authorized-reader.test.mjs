import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {fixture} from './reader-fixture.mjs';
import {createReader} from '../reader.mjs';
import {AuthorityDenied} from '../authority-transaction.mjs';
import {encodeCanonical} from '../codec.mjs';
const f=fixture(), {row,steps,ex}=f.base, principal='local:reader', pin={head:row.head,revision:row.revision};
const historyRows=steps.map(x=>({...row,...x,head:row.head,step_head:x.head,total_bytes:'100'}));
const restoreRows=steps.map(x=>({...x,total_bytes:'100'}));
function mock(responses=[],allowed=true){
  const calls=[],client=new EventEmitter();
  client.query=async(sql,args)=>{
    const op=sql.startsWith('BEGIN')?'BEGIN':sql.includes('AS allowed')?'guard':sql.includes('set_config(')?'context':sql==='COMMIT'||sql==='ROLLBACK'?sql:'data';
    calls.push({op,sql,args});
    if(op==='guard')return {rows:[{role:'gf_lab_reader',clean:true,allowed}]};
    if(op==='context')return {rows:[{workspace:args[0],principal:args[1],capability:args[2]}]};
    if(op==='data'){assert.ok(responses.length);return {rows:responses.shift()};}
    return {command:op};
  };
  client.release=destroy=>calls.push({op:'release',destroy});
  return {calls,pool:{async connect(){calls.push({op:'connect'});return client;},query(){assert.fail('direct pool query');}}};
}
const reader=m=>createReader(m.pool,f.workspace,principal);
const ops=m=>m.calls.map(x=>x.op);
const receipt={request_digest:row.head,action:'apply',scenario_id:row.scenario_id,outcome:'Applied',response:encodeCanonical({amount:1n<<255n}),result_head:row.head,result_revision:'9223372036854775807'};
function assertPath(m,capability,dataCount){
  assert.deepEqual(ops(m),['connect','BEGIN','guard','context',...Array(dataCount).fill('data'),'COMMIT','release']);
  assert.deepEqual(m.calls[2].args,[f.workspace,principal,capability]);
  assert.deepEqual(m.calls[3].args,m.calls[2].args);
  assert.ok(m.calls[1].sql.includes('REPEATABLE READ READ ONLY'));
  assert.equal(m.calls.at(-1).destroy,false);
  for(const q of m.calls.filter(x=>x.op==='data'))assert.equal(q.args[0],f.workspace);
}
test('C3A all simple reader paths authorize once and preserve query shape',async()=>{
  for(const [fn,responses,check] of [
    [r=>r.list({pageSize:1}),[[f.alt.row,row]],x=>assert.equal(x.next,'alt')],
    [r=>r.head(row.scenario_id),[[row]],x=>assert.equal(x.head,row.head)],
    [r=>r.inspect(row.scenario_id,pin),[[row]],x=>assert.equal(x.project.totals.capital,500000000n)],
    [r=>r.history(row.scenario_id,pin,{pageSize:1}),[historyRows],x=>assert.equal(x.next,1)],
  ]){const m=mock(responses);check(await fn(reader(m)));assertPath(m,'read',1);}
});
test('C3A restore authorizes one snapshot and reproduces exact archive',async()=>{
  const m=mock([[row],restoreRows]);const a=await reader(m).restore(row.scenario_id,pin);assert.equal(a.archive,ex.archive);assert.equal(a.verified,'Replay');assertPath(m,'read',2);
});
test('C3A own receipt binds principal and preserves exact response',async()=>{
  const m=mock([[receipt]]);const x=await reader(m).receipt(f.key);assert.equal(x.response.amount,1n<<255n);assert.equal(x.result_revision,'9223372036854775807');assertPath(m,'own-receipt',1);assert.deepEqual(m.calls[4].args,[f.workspace,principal,f.key]);
});
test('C3A every operation denies without domain queries',async()=>{
  for(const fn of [r=>r.list(),r=>r.head(row.scenario_id),r=>r.inspect(row.scenario_id,pin),r=>r.history(row.scenario_id,pin),r=>r.restore(row.scenario_id,pin),r=>r.receipt(f.key)]){
    const m=mock([],false);await assert.rejects(fn(reader(m)),AuthorityDenied);assert.deepEqual(ops(m),['connect','BEGIN','guard','ROLLBACK','release']);
  }
});
test('C3A missing identity and principal override reject before SQL',()=>{
  const m=mock();for(const [w,p] of [[f.workspace,undefined],[f.workspace,'bad\n'],['bad',principal],[f.workspace+'\n',principal]])assert.throws(()=>createReader(m.pool,w,p),AuthorityDenied);
  const r=reader(m);assert.ok(Object.isFrozen(r));assert.throws(()=>r.receipt('other',f.key),/receipt_key/);assert.throws(()=>r.receipt(f.key,'other'),/receipt_key/);assert.throws(()=>r.receipt(f.key+'\n'),/receipt_key/);assert.throws(()=>r.head('bad'));assert.deepEqual(m.calls,[]);
});
test('C3A stale projection rejects and rolls back without retry',async()=>{
  const m=mock([[row]]);await assert.rejects(reader(m).inspect(row.scenario_id,{...pin,revision:'0'}),/stale_scenario/);assert.deepEqual(ops(m),['connect','BEGIN','guard','context','data','ROLLBACK','release']);
});
