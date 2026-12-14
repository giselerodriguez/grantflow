import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { AuthorityDenied, withAuthorizedRead, withAuthorizedWrite } from '../authority-transaction.mjs';
import { CommitOutcomeUnknown } from '../writer-connection.mjs';
const scope = { workspace: '00000000-0000-0000-0000-000000000001', principal: 'user:1', capability: 'simulate' };
function fake({writing=false, denied=false, dirty=false, fail, badCommit=false, wrongRole=false}={}) {
  const calls=[];
  const client=new EventEmitter();
  client.query=async (sql,args)=>{
    const op=sql.startsWith('BEGIN')?'BEGIN':sql.includes('AS allowed')?'guard':sql.includes('set_config(')?'context':sql;
    calls.push([op,args]);
    if (fail===op || (Array.isArray(fail)&&fail.includes(op))) throw new Error(`failure_${op}`);
    if (op==='guard') return {rows:[{role:wrongRole?'gf_admin':writing?'gf_lab_writer':'gf_lab_reader',clean:!dirty,allowed:!denied}]};
    if (op==='context') return {rows:[{workspace:args[0],principal:args[1],capability:args[2]}]};
    return {command:op==='COMMIT'&&badCommit?'ROLLBACK':op};
  };
  client.release=destroy=>calls.push(['release',destroy]);
  return {client,calls,pool:{async connect(){calls.push(['connect']);return client;},query(){throw new Error('pool_query_forbidden');}}};
}
const ops=m=>m.calls.map(x=>x[0]);
test('authority read pins connection and binds parameters',async()=>{const m=fake();assert.equal(await withAuthorizedRead(m.pool,scope,async c=>{assert.equal(c,m.client);await c.query('WORK');return 7;}),7);assert.deepEqual(ops(m),['connect','BEGIN','guard','context','WORK','COMMIT','release']);assert.deepEqual(m.calls[2][1],Object.values(scope));assert.deepEqual(m.calls[3][1],Object.values(scope));assert.deepEqual(m.calls.at(-1),['release',false]);assert.equal(m.client.listenerCount('error'),0);});
test('authority write revalidates before work and confirms once',async()=>{const m=fake({writing:true});await withAuthorizedWrite(m.pool,scope,async c=>c.query('WORK'));assert.deepEqual(ops(m),['connect','BEGIN','guard','context','WORK','COMMIT','release']);assert.deepEqual(m.calls.at(-1),['release',false]);});
test('authority invalid scope never acquires connection',async()=>{const m=fake();for(const s of [{...scope,principal:'x\n'},{...scope,workspace:'bad'},{...scope,capability:'administer'},{...scope,capability:'read'}])await assert.rejects(withAuthorizedWrite(m.pool,s,()=>assert.fail()),AuthorityDenied);assert.deepEqual(m.calls,[]);});
test('authority denial rolls back without entering callback',async()=>{const m=fake({denied:true});await assert.rejects(withAuthorizedRead(m.pool,scope,()=>assert.fail()),AuthorityDenied);assert.deepEqual(ops(m),['connect','BEGIN','guard','ROLLBACK','release']);assert.deepEqual(m.calls.at(-1),['release',false]);});
test('authority dirty session and wrong role are discarded',async()=>{for(const options of [{dirty:true},{wrongRole:true}]){const m=fake(options);await assert.rejects(withAuthorizedRead(m.pool,scope,()=>assert.fail()),/context_invalid/);assert.deepEqual(m.calls.at(-1),['release',true]);}});
test('authority callback failure preserves original after confirmed rollback',async()=>{const m=fake({writing:true});const err=new Error('domain');await assert.rejects(withAuthorizedWrite(m.pool,scope,()=>{throw err;}),e=>e===err);assert.deepEqual(m.calls.at(-1),['release',false]);assert.ok(ops(m).includes('ROLLBACK'));});
test('authority failed rollback destroys connection and preserves error',async()=>{const m=fake({fail:'ROLLBACK'});await assert.rejects(withAuthorizedRead(m.pool,scope,()=>{throw new Error('domain');}),/domain/);assert.deepEqual(m.calls.at(-1),['release',true]);});
test('authority failed begin destroys connection without executing callback',async()=>{const m=fake({fail:'BEGIN'});await assert.rejects(withAuthorizedRead(m.pool,scope,()=>assert.fail()),/failure_BEGIN/);assert.deepEqual(ops(m),['connect','BEGIN','release']);assert.deepEqual(m.calls.at(-1),['release',true]);});
test('authority uncertain write commit discards without retry or rollback',async()=>{const m=fake({writing:true,fail:'COMMIT'});await assert.rejects(withAuthorizedWrite(m.pool,scope,()=>7),CommitOutcomeUnknown);assert.deepEqual(ops(m),['connect','BEGIN','guard','context','COMMIT','release']);assert.deepEqual(m.calls.at(-1),['release',true]);});
test('authority explicit rollback command never reports success',async()=>{const m=fake({writing:true,badCommit:true});await assert.rejects(withAuthorizedWrite(m.pool,scope,()=>7),/transaction_rolled_back/);assert.deepEqual(m.calls.at(-1),['release',false]);});
test('authority active client error destroys connection',async()=>{const m=fake({writing:true});await assert.rejects(withAuthorizedWrite(m.pool,scope,async c=>c.emit('error',new Error('socket'))),/connection_lost/);assert.ok(!ops(m).includes('COMMIT'));assert.deepEqual(m.calls.at(-1),['release',true]);});
test('authority snapshots scope before acquiring connection',async()=>{const m=fake();const s={...scope};const run=withAuthorizedRead(m.pool,s,()=>7);s.principal='changed';await run;assert.equal(m.calls[2][1][1],scope.principal);});
test('authority failed read commit discards without claiming financial uncertainty',async()=>{const m=fake({fail:'COMMIT'});await assert.rejects(withAuthorizedRead(m.pool,scope,()=>7),e=>e.message==='failure_COMMIT'&&!(e instanceof CommitOutcomeUnknown));assert.deepEqual(m.calls.at(-1),['release',true]);});
test('authority invalid installed context aborts before work and discards',async()=>{const m=fake();const query=m.client.query;m.client.query=async(sql,args)=>sql.includes('set_config(')?{rows:[{workspace:'wrong',principal:args[1],capability:args[2]}]}:query(sql,args);await assert.rejects(withAuthorizedRead(m.pool,scope,()=>assert.fail()),/context_invalid/);assert.deepEqual(m.calls.at(-1),['release',true]);});
test('authority unexpected commit response is unknown for writing',async()=>{const m=fake({writing:true});const query=m.client.query;m.client.query=async(sql,args)=>sql==='COMMIT'?{command:'SELECT'}:query(sql,args);await assert.rejects(withAuthorizedWrite(m.pool,scope,()=>7),CommitOutcomeUnknown);assert.deepEqual(m.calls.at(-1),['release',true]);});
test('authority connection acquisition failure never runs work',async()=>{await assert.rejects(withAuthorizedRead({async connect(){throw new Error('pool_timeout');}},scope,()=>assert.fail()),/pool_timeout/);});
