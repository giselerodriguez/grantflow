import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {openReaderPool} from '../connection.mjs';
import {openWriterPool} from '../writer-connection.mjs';
import {withAuthorizedRead,withAuthorizedWrite,withAuthorizedPreparation} from '../authority-transaction.mjs';
import {createWriter} from '../writer.mjs';
import {createReader} from '../reader.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';
import {encodeCanonical} from '../codec.mjs';
const a=randomUUID(),b=randomUUID(),token=randomUUID(),label=`GF-C3C:${token}`;
const p=`c3c:${token}:p`,q=`c3c:${token}:q`,z=`c3c:${token}:receipt`,absent=`c3c:${token}:absent`;
const tables=['workspace','origin','event_node','scenario','scenario_step','scenario_view','request_receipt'];
const ws=`workspace_id IN ('${a}','${b}')`,ps=`principal_id IN ('${p}','${q}','${z}')`;
const scope=(workspace,principal,capability)=>({workspace,principal,capability});
const env={...process.env,GF_POSTGRES_POOL_MAX:'1'};
let reader,writer,attempted=false,sa,sb,qa,qb,qpeer;const zkey=randomUUID();
function sql(text){return execFileSync('docker',['exec','-i','grantflow-postgres','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:text,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();}
const args=(id)=>({key:randomUUID(),genesis:exampleGenesis(),metadata:{id,label:id}});
const countState=()=>sql(`SELECT (SELECT count(*) FROM gf_lab.scenario WHERE ${ws}),(SELECT count(*) FROM gf_lab.origin WHERE ${ws}),(SELECT count(*) FROM gf_lab.event_node WHERE ${ws}),(SELECT count(*) FROM gf_lab.request_receipt WHERE ${ws}),(SELECT count(*) FROM gf_lab.scenario_step WHERE ${ws}),(SELECT count(*) FROM gf_lab.scenario_view WHERE ${ws});`);
const denied=e=>e.code==='42501';
async function allScopes(c){const result={};for(const table of tables)result[table]=(await c.query(`SELECT DISTINCT workspace_id::text AS workspace FROM gf_lab.${table} ORDER BY 1`)).rows.map(r=>r.workspace);return result;}
async function raw(pool,values,work,readOnly=true){const c=await pool.connect();try{await c.query(readOnly?'BEGIN READ ONLY':'BEGIN READ WRITE');if(values)await c.query("SELECT set_config('gf.workspace_id',$1,true),set_config('gf.principal_id',$2,true),set_config('gf.capability',$3,true)",values);return await work(c);}finally{try{await c.query('ROLLBACK');}finally{c.release(true);}}}
const emptyScopes=Object.fromEntries(tables.map(t=>[t,[]]));
const domainScopes=w=>Object.fromEntries(tables.map(t=>[t,t==='request_receipt'?[]:[w]]));
const writerScopes=w=>Object.fromEntries(tables.map(t=>[t,[w]]));
const insertReceipt=(c,w,actor,key,action='create')=>c.query(`INSERT INTO gf_lab.request_receipt(workspace_id,principal_id,request_key,request_digest,action,outcome,response) VALUES ($1,$2,$3,$4,$5,'Rejected',$6)`,[w,actor,key,'0'.repeat(64),action,encodeCanonical({test:true})]);
before(async()=>{
  assert.equal(sql('SELECT sha256 FROM gf_lab.schema_migration WHERE version=4;'),'3419eb31ced3a20e5530119e533e2a3b1543086bc3695edc937ba39c95de7e03');
  reader=await openReaderPool(env);writer=await openWriterPool(env);
  console.log(`FIXTURE token=${token} workspace_a=${a} workspace_b=${b}`);
  attempted=true;
  sql(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${a}','${label}'),('${b}','${label}'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${p}',true),('${q}',true),('${z}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${a}','${p}',true,true,true,true,true),('${b}','${p}',true,true,true,true,true),('${a}','${q}',true,true,true,false,true),('${a}','${z}',true,false,false,false,true); INSERT INTO gf_lab.request_receipt(workspace_id,principal_id,request_key,request_digest,action,outcome,response) VALUES ('${a}','${z}','${zkey}','${'0'.repeat(64)}','create','Rejected',decode('7b7d','hex')); COMMIT;`);
  qa=args('same-id');qb={...args('same-id'),key:qa.key};qpeer={...args('peer-id'),key:qa.key};
  sa=await createWriter(writer,a,p).create(qa);sb=await createWriter(writer,b,p).create(qb);const peer=await createWriter(writer,a,q).create(qpeer);
  for(const result of [sa,sb,peer])assert.equal(result.status,'Applied',result.reason);
});
after(async()=>{try{if(attempted){const filter=`workspace_id IN (SELECT workspace_id FROM gf_lab.workspace WHERE ${ws} AND label='${label}')`;sql(['BEGIN;','SET CONSTRAINTS ALL DEFERRED;',...['request_receipt','scenario_view','scenario_step','scenario','event_node','origin','auth_workspace_grant','workspace'].map(t=>`DELETE FROM gf_lab.${t} WHERE ${filter};`),`DELETE FROM gf_lab.auth_principal WHERE ${ps};`,'COMMIT;'].join('\n'));assert.equal(sql(`SELECT (SELECT count(*) FROM gf_lab.workspace WHERE ${ws})+(SELECT count(*) FROM gf_lab.auth_principal WHERE ${ps})+(SELECT count(*) FROM gf_lab.auth_workspace_grant WHERE ${ws} OR ${ps});`),'0');console.log('PASS C3C fixtures eliminados y ausencia verificada');}}finally{await Promise.all([reader,writer].filter(Boolean).map(x=>x.end()));}});

test('C3C SQL seven domain tables force RLS and operational roles cannot bypass ownership',async()=>{
  const list=tables.map(t=>`'${t}'`).join(',');
  const {rows}=await reader.query(`SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_has_role(current_user,c.relowner,'MEMBER') AS owner FROM pg_class c WHERE c.oid IN (SELECT oid FROM pg_class WHERE relnamespace='gf_lab'::regnamespace AND relname IN (${list}))`);
  assert.equal(rows.length,7);assert.ok(rows.every(r=>r.relrowsecurity&&r.relforcerowsecurity&&!r.owner));
  for(const pool of [reader,writer]){const {rows:[r]}=await pool.query(`SELECT rolsuper,rolbypassrls,rolcreaterole FROM pg_roles WHERE rolname=current_user`);assert.deepEqual(r,{rolsuper:false,rolbypassrls:false,rolcreaterole:false});}
  assert.equal(sql(`SELECT count(*) FROM pg_policies WHERE schemaname='gf_lab' AND tablename IN (${list});`),'15');
  assert.equal(sql(`SELECT count(*) FROM pg_policies WHERE schemaname='gf_lab' AND tablename IN (${list}) AND ('public'=ANY(roles) OR cmd IN ('ALL','DELETE'));`),'0');
});
test('C3C SQL missing malformed and unauthorized context exposes no domain rows',async()=>{
  for(const pool of [reader,writer])assert.deepEqual(await raw(pool,null,allScopes),emptyScopes);
  for(const values of [['not-a-uuid',p,'read'],[a,'bad actor','read'],[a,p,'bad'],[a,absent,'read'],[b,q,'read'],[a,p,'simulate'],[a,z,'read']])assert.deepEqual(await raw(reader,values,allScopes),emptyScopes);
  for(const values of [[a,p,'read'],[a,z,'simulate'],[b,q,'simulate']])assert.deepEqual(await raw(writer,values,allScopes),emptyScopes);
  await assert.rejects(raw(writer,[a,p,'simulate'],c=>c.query('SET LOCAL ROLE gf_lab_runtime')),denied);
  for(const pool of [reader,writer])for(const role of ['gf_admin','gf_lab_auth_guard'])await assert.rejects(raw(pool,null,c=>c.query(`SET LOCAL ROLE ${role}`)),denied);
});
test('C3C SQL omitted workspace filters remain scoped on all seven tables',async()=>{
  for(const w of [a,b]){
    assert.deepEqual(await withAuthorizedRead(reader,scope(w,p,'read'),allScopes),domainScopes(w));
    assert.deepEqual(await withAuthorizedPreparation(writer,scope(w,p,'simulate'),allScopes),writerScopes(w));
  }
  const first=await withAuthorizedRead(reader,scope(a,p,'read'),c=>c.query('SELECT pg_backend_pid() AS pid,workspace_id::text AS workspace FROM gf_lab.workspace'));
  const second=await withAuthorizedRead(reader,scope(b,p,'read'),c=>c.query('SELECT pg_backend_pid() AS pid,workspace_id::text AS workspace FROM gf_lab.workspace'));
  assert.equal(first.rows[0].pid,second.rows[0].pid);assert.equal(first.rows[0].workspace,a);assert.equal(second.rows[0].workspace,b);
  assert.equal((await reader.query('SELECT count(*)::int AS n FROM gf_lab.workspace')).rows[0].n,0);
});
test('C3C SQL receipt scope binds principal and requires current read permission',async()=>{
  for(const [w,actor,key] of [[a,p,qa.key],[a,q,qpeer.key],[b,p,qb.key]]){
    await withAuthorizedRead(reader,scope(w,actor,'own-receipt'),async c=>{
      const {rows}=await c.query('SELECT workspace_id::text AS workspace,principal_id,request_key::text AS key FROM gf_lab.request_receipt');
      assert.deepEqual(rows,[{workspace:w,principal_id:actor,key}]);
      const scopes=await allScopes(c);assert.deepEqual(scopes,{...emptyScopes,request_receipt:[w]});
    });
  }
  await assert.rejects(createReader(reader,a,z).receipt(zkey),{name:'AuthorityDenied'});
  assert.deepEqual(await raw(reader,[a,z,'own-receipt'],allScopes),emptyScopes);
  assert.deepEqual((await createReader(reader,a,p).receipt(qa.key)).response,sa);
  assert.deepEqual((await createReader(reader,b,p).receipt(qb.key)).response,sb);
});
test('C3C SQL writer cannot insert foreign workspace or principal receipts nor update foreign rows',async()=>{
  const state=countState(),key=randomUUID();
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'simulate'),c=>insertReceipt(c,b,p,key)),denied);
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'simulate'),c=>insertReceipt(c,a,q,key)),denied);
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'simulate'),c=>c.query(`INSERT INTO gf_lab.origin(workspace_id,origin_id,root,implementation_identity,genesis,genesis_snapshot_id) SELECT $1,origin_id,root,implementation_identity,genesis,genesis_snapshot_id FROM gf_lab.origin WHERE true ON CONFLICT (workspace_id,root) DO NOTHING`,[b])),denied);
  await withAuthorizedWrite(writer,scope(a,p,'simulate'),async c=>{
    assert.equal((await c.query('UPDATE gf_lab.scenario SET revision=revision WHERE workspace_id=$1 AND scenario_id=$2',[b,sb.scenarioId])).rowCount,0);
    assert.equal((await c.query('UPDATE gf_lab.scenario_view SET revision=revision WHERE workspace_id=$1 AND scenario_id=$2',[b,sb.scenarioId])).rowCount,0);
  });
  assert.equal(countState(),state);
});
test('C3C SQL reader cannot mutate and retire cannot insert economic nodes or simulate receipt',async()=>{
  const state=countState();
  await assert.rejects(raw(reader,[a,p,'read'],c=>c.query('UPDATE gf_lab.scenario SET revision=revision WHERE false'),false),denied);
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'retire'),c=>c.query('INSERT INTO gf_lab.event_node(workspace_id,origin_id,head,position,previous_head,snapshot_id,operation) SELECT workspace_id,origin_id,head,position,previous_head,snapshot_id,operation FROM gf_lab.event_node WHERE true ON CONFLICT DO NOTHING')),denied);
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'retire'),c=>insertReceipt(c,a,p,randomUUID(),'create')),denied);
  await assert.rejects(withAuthorizedWrite(writer,scope(a,p,'simulate'),c=>insertReceipt(c,a,p,randomUUID(),'remove')),denied);
  assert.equal(countState(),state);
});
test('C3C SQL revoked grants and row_security off fail closed for new statements',async()=>{
  sql(`UPDATE gf_lab.auth_workspace_grant SET can_read=false WHERE workspace_id='${a}' AND principal_id='${p}';`);
  try{assert.deepEqual(await raw(reader,[a,p,'read'],allScopes),emptyScopes);assert.deepEqual(await raw(writer,[a,p,'simulate'],allScopes),emptyScopes);assert.deepEqual(await raw(reader,[a,p,'own-receipt'],allScopes),emptyScopes);}
  finally{sql(`UPDATE gf_lab.auth_workspace_grant SET can_read=true WHERE workspace_id='${a}' AND principal_id='${p}';`);}
  sql(`UPDATE gf_lab.auth_principal SET active=false WHERE principal_id='${p}';`);
  try{assert.deepEqual(await raw(reader,[a,p,'own-receipt'],allScopes),emptyScopes);assert.deepEqual(await raw(writer,[b,p,'simulate'],allScopes),emptyScopes);}
  finally{sql(`UPDATE gf_lab.auth_principal SET active=true WHERE principal_id='${p}';`);}
  await assert.rejects(raw(reader,[a,p,'read'],async c=>{await c.query('SET LOCAL row_security=off');return c.query('SELECT workspace_id FROM gf_lab.workspace');}),denied);
});
test('C3C SQL authority predicate is uncorrelated initplan in representative history scan',async()=>{
  await withAuthorizedRead(reader,scope(a,p,'read'),async c=>{
    const {rows}=await c.query('EXPLAIN (ANALYZE, VERBOSE, FORMAT JSON, TIMING OFF) SELECT count(*) FROM gf_lab.scenario_step WHERE workspace_id=$1',[a]);
    const doc=rows[0]['QUERY PLAN'][0];const nodes=[];function visit(n){nodes.push(n);for(const child of n.Plans??[])visit(child);}visit(doc.Plan);
    const checks=nodes.filter(n=>n['Parent Relationship']==='InitPlan'&&JSON.stringify(n.Output??[]).includes('rls_workspace'));
    assert.ok(checks.length>0,'authority initplan not observed');assert.ok(checks.every(n=>n['Actual Loops']<=1),'authority predicate repeated');
    console.log('RLS_INITPLAN '+JSON.stringify(checks.map(n=>({name:n['Subplan Name'],loops:n['Actual Loops'],rows:n['Actual Rows']}))));
  });
});
