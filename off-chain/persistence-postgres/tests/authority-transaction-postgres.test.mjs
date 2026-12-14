import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { openReaderPool } from '../connection.mjs';
import { openWriterPool } from '../writer-connection.mjs';
import { AuthorityDenied, withAuthorizedRead, withAuthorizedWrite } from '../authority-transaction.mjs';
const a=randomUUID(), b=randomUUID(), token=randomUUID(), p=`c2b:${token}:a`, q=`c2b:${token}:b`, label=`GF-C2B:${token}`;
let reader, writer, parallel, inserted=false;
const env={...process.env,GF_POSTGRES_POOL_MAX:'1'};
function sql(text) {
  return execFileSync('docker',['exec','-i','grantflow-postgres','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:text,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
}
const ws=`workspace_id IN ('${a}','${b}')`, ps=`principal_id IN ('${p}','${q}')`;
before(async()=>{
  assert.equal(sql(`SELECT sha256 FROM gf_lab.schema_migration WHERE version=3;`),'6efb7f61d794ff43c11dd391a3c65aebc9ece8e8b8be52472793081671200714');
  reader=await openReaderPool(env); writer=await openWriterPool(env); parallel=await openReaderPool({...env,GF_POSTGRES_POOL_MAX:'2'});
  // Only these randomly generated rows are inserted/removed. No economic fixtures.
  inserted=true; // también limpiar si se pierde la respuesta del COMMIT de preparación.
  sql(`BEGIN;
INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${a}','${label}'),('${b}','${label}');
INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${p}',true),('${q}',true);
INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${a}','${p}',true,true,true,false,true),('${b}','${q}',true,true,false,false,false);
COMMIT;`);
  console.log(`FIXTURE token=${token} workspace_a=${a} workspace_b=${b}`);
});
after(async()=>{
  try {
    if(inserted){
      sql(`BEGIN; DELETE FROM gf_lab.auth_workspace_grant WHERE ${ws} AND ${ps}; DELETE FROM gf_lab.auth_principal WHERE ${ps}; DELETE FROM gf_lab.workspace WHERE ${ws} AND label='${label}'; COMMIT;`);
      assert.equal(sql(`SELECT (SELECT count(*) FROM gf_lab.auth_workspace_grant WHERE ${ws} OR ${ps})+(SELECT count(*) FROM gf_lab.auth_principal WHERE ${ps})+(SELECT count(*) FROM gf_lab.workspace WHERE ${ws});`),'0');
      console.log('PASS C2B fixtures eliminados y ausencia verificada');
    }
  } finally { await Promise.all([reader,writer,parallel].filter(Boolean).map(pool=>pool.end())); }
});
const scope=(workspace,principal,capability='read')=>({workspace,principal,capability});
async function state(c){return (await c.query(`SELECT pg_backend_pid() AS pid,current_user::text AS role,coalesce(current_setting('gf.workspace_id',true),'') AS workspace,coalesce(current_setting('gf.principal_id',true),'') AS principal,coalesce(current_setting('gf.capability',true),'') AS capability`)).rows[0];}
const empty=x=>assert.deepEqual([x.workspace,x.principal,x.capability],['','','']);
function scopedState(x,s,role){assert.equal(x.role,role);for(const k of ['workspace','principal','capability'])assert.equal(x[k],s[k]);}
test('C2B SQL reader pool one alternates workspace and principal on same backend',async()=>{
  const first=scope(a,p),second=scope(b,q);
  const x=await withAuthorizedRead(reader,first,state);scopedState(x,first,'gf_lab_reader');
  const idle=await state(reader);empty(idle);assert.equal(idle.pid,x.pid);
  const y=await withAuthorizedRead(reader,second,state);scopedState(y,second,'gf_lab_reader');assert.equal(x.pid,y.pid);empty(await state(reader));
});
test('C2B SQL denial and own receipt capability use effective authenticated reader role',async()=>{
  await assert.rejects(withAuthorizedRead(reader,scope(b,p),()=>assert.fail()),AuthorityDenied);
  await assert.rejects(withAuthorizedRead(reader,scope(b,q,'own-receipt'),()=>assert.fail()),AuthorityDenied);
  const s=scope(a,p,'own-receipt');scopedState(await withAuthorizedRead(reader,s,state),s,'gf_lab_reader');empty(await state(reader));
});
test('C2B SQL writer guard and rollback clear scope on reused backend',async()=>{
  const s=scope(a,p,'simulate');let pid;
  await assert.rejects(withAuthorizedWrite(writer,s,async c=>{const x=await state(c);scopedState(x,s,'gf_lab_writer');pid=x.pid;throw new Error('fixture_rollback');}),/fixture_rollback/);
  const idle=await state(writer);empty(idle);assert.equal(idle.pid,pid);
  const committed=await withAuthorizedWrite(writer,s,state);assert.equal(committed.pid,pid);empty(await state(writer));
  await assert.rejects(withAuthorizedWrite(writer,scope(b,q,'simulate'),()=>assert.fail()),AuthorityDenied);
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'retire'),()=>assert.fail()),AuthorityDenied);
});
test('C2B SQL aborted transaction cannot return success on COMMIT',async()=>{
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'simulate'),async c=>{try{await c.query('SELECT 1/0');}catch(e){assert.equal(e.code,'22012');}return 'not-success';}),/transaction_rolled_back/);empty(await state(writer));
});
test('C2B SQL contaminated session is rejected and physically discarded',async()=>{
  const c=await reader.connect();let pid;
  try{pid=(await state(c)).pid;await c.query("SELECT set_config('gf.workspace_id',$1,false)",[a]);}finally{c.release();}
  await assert.rejects(withAuthorizedRead(reader,scope(b,q),()=>assert.fail()),/context_invalid/);
  const next=await withAuthorizedRead(reader,scope(b,q),state);assert.notEqual(next.pid,pid);empty(await state(reader));
});
test('C2B SQL parallel contexts remain independent on distinct connections',async()=>{
  let count=0,release;const ready=new Promise(r=>{release=r;});
  let timeout;const deadline=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('parallel_barrier_timeout')),3000);});
  deadline.catch(()=>{}); // evita rechazo no observado si falla la adquisición.
  async function work(c,s){const first=await state(c);scopedState(first,s,'gf_lab_reader');if(++count===2)release();await Promise.race([ready,deadline]);const second=await state(c);assert.deepEqual(second,first);return first.pid;}
  try{const results=await Promise.allSettled([scope(a,p),scope(b,q)].map(s=>withAuthorizedRead(parallel,s,c=>work(c,s))));assert.ok(results.every(r=>r.status==='fulfilled'),String(results.map(r=>r.reason)));assert.notEqual(results[0].value,results[1].value);}
  finally{clearTimeout(timeout);}
  assert.equal(parallel.totalCount,parallel.idleCount);assert.equal(parallel.waitingCount,0);
});
test('C2B SQL definitive write rejects revocation after authorized preparation',async()=>{
  const s=scope(a,p,'simulate');scopedState(await withAuthorizedRead(reader,s,state),s,'gf_lab_reader');
  sql(`UPDATE gf_lab.auth_workspace_grant SET can_simulate=false WHERE workspace_id='${a}' AND principal_id='${p}';`);
  try{await assert.rejects(withAuthorizedWrite(writer,s,()=>assert.fail()),AuthorityDenied);empty(await state(writer));}
  finally{sql(`UPDATE gf_lab.auth_workspace_grant SET can_simulate=true WHERE workspace_id='${a}' AND principal_id='${p}';`);}
});
