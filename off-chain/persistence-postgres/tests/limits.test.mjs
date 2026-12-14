import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {randomUUID} from 'node:crypto';
import {SCENARIO_LIMITS,importScenario,appendScenarioOperation,exportScenario,inspectScenario} from '../../application/scenario-lab.mjs';
import {createReader} from '../reader.mjs';
import {createWriter} from '../writer.mjs';
import {fixture} from './reader-fixture.mjs';
import {operationBoundary,byteBoundary} from './limits-fixture.mjs';
const restore=e=>{const r=importScenario(e.archive,e.archiveDigest);assert.equal(r.status,'Restored',r.reason);return r.scenario;};
const exact=(s,e)=>{const r=exportScenario(s);assert.equal(r.status,'Exported',r.reason);assert.equal(r.archiveDigest,e.archiveDigest);assert.ok(r.archive===e.archive,'archivo canónico distinto');};
test('D3 core actual 2047 and 2048 operations export exactly and next is rejected',()=>{
  const b=operationBoundary(),prior=restore(b.prior);assert.equal(inspectScenario(prior).info.operationCount,2047);
  const appended=appendScenarioOperation(prior,b.last);assert.equal(appended.status,'Applied');exact(appended.scenario,b.final);
  const s=restore(b.final);assert.equal(inspectScenario(s).info.operationCount,SCENARIO_LIMITS.operations);assert.equal(appendScenarioOperation(s,b.next).reason,'operation_limit');exact(s,b.final);
  console.log(`D3_COUNT_BOUNDARY operations=2048 bytes=${Buffer.byteLength(b.final.archive)}`);
});
test('D3 core actual near 16 MiB archive roundtrips and next exceeds cumulative budget',()=>{
  const b=byteBoundary(),s=restore(b.final);exact(s,b.final);assert.equal(inspectScenario(s).info.operationCount,b.count);
  assert.equal(appendScenarioOperation(s,b.next).reason,'archive_size');exact(s,b.final);
  console.log(`D3_BYTE_BOUNDARY operations=${b.count} archive_bytes=${Buffer.byteLength(b.final.archive)} budget=${b.budget} next_budget=${b.nextBudget}`);
});
test('D3 restore budgets genesis and operations before decoding a withheld payload',async()=>{
  const f=fixture(),{row,steps}=f.base,calls=[];const client=new EventEmitter();
  client.release=()=>{};client.query=async(sql,args)=>{
    if(sql.startsWith('BEGIN'))return {command:'BEGIN'};if(sql==='ROLLBACK'||sql==='COMMIT')return {command:sql};
    if(sql.includes(' AS allowed'))return {rows:[{role:'gf_lab_reader',clean:true,allowed:true}]};
    if(sql.includes('set_config('))return {rows:[{workspace:args[0],principal:args[1],capability:args[2]}]};
    calls.push({sql,args});if(calls.length===1)return {rows:[row]};
    const cap=SCENARIO_LIMITS.bytes-8192-row.genesis.length;
    assert.equal(args[2],cap);assert.match(sql,/octet_length\(z.operation\)::bigint\+512/);assert.match(sql,/<= \$3::bigint THEN z.operation END/);
    return {rows:steps.map(x=>({...x,operation:null,total_bytes:String(cap+1)}))};
  };
  const r=createReader({connect:async()=>client},f.workspace,'local');
  await assert.rejects(r.restore(row.scenario_id,{head:row.head,revision:row.revision}),/stored_archive_budget/);assert.equal(calls.length,2);
});
test('D3 oversize transport is rejected before SQL and does not create a receipt',async()=>{
  const w=createWriter({async connect(){assert.fail('SQL for oversized transport');}},randomUUID(),'local');
  await assert.rejects(w.import({key:randomUUID(),archive:' '.repeat(SCENARIO_LIMITS.bytes+1),expectedDigest:'0'.repeat(64)}),/writer_archive/);
});
