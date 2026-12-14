// GF-CORE-08D3: límites completos del repositorio, sin bajar límites ni alterar timeouts.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {openReaderPool} from '../connection.mjs';
import {openWriterPool} from '../writer-connection.mjs';
import {createReader} from '../reader.mjs';
import {createWriter} from '../writer.mjs';
import {SCENARIO_LIMITS,forkScenario,exportScenario,createScenario,appendScenarioOperation} from '../../application/scenario-lab.mjs';
import {operationBoundary,byteBoundary,valuationOperation} from './limits-fixture.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';

const workspace=randomUUID(),principal=`d3:${randomUUID()}`,label=`GF-D3:${workspace}`;
const tables=['request_receipt','scenario_view','scenario_step','scenario','event_node','origin'];
const sql=text=>execFileSync('docker',['exec','-i','grantflow-postgres','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:text,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
let wp,rp,writer,reader,attempted=false;
const pin=r=>({head:r.head,revision:r.revision});
const req=e=>({key:randomUUID(),archive:e.archive,expectedDigest:e.archiveDigest});
const applied=r=>{assert.equal(r.status,'Applied',r.reason);assert.equal(r.effectiveAuthorization,false);return r;};
const count=t=>{assert.ok(tables.includes(t));return Number(sql(`SELECT count(*) FROM gf_lab.${t} WHERE workspace_id='${workspace}';`));};
// Captura sólo las filas económicas y las huellas de publicación. El acuse se verifica aparte.
const state=()=>sql(`SELECT ${tables.slice(1).map(t=>`(SELECT count(*) FROM gf_lab.${t} WHERE workspace_id='${workspace}')`).join(',')}; SELECT s.scenario_id,s.head,s.revision,s.operation_count,s.catalog_state,v.head,v.revision,v.view_digest FROM gf_lab.scenario s JOIN gf_lab.scenario_view v USING(workspace_id,scenario_id) WHERE s.workspace_id='${workspace}' ORDER BY s.scenario_id;`);
async function exact(r,e){const restored=await reader.restore(r.scenarioId,pin(r));assert.equal(restored.verified,'Replay');assert.ok(restored.archive===e.archive,'archivo restaurado distinto');assert.equal(restored.archiveDigest,e.archiveDigest);return restored;}
async function rejection(r,operation,reason){
  const q={key:randomUUID(),scenarioId:r.scenarioId,expected:pin(r),operation},old=state(),receipts=count('request_receipt');
  const out=await writer.apply(q);assert.deepEqual(out,{status:'Rejected',reason,effectiveAuthorization:false});
  assert.equal(state(),old);assert.equal(count('request_receipt'),receipts+1);
  const receipt=await reader.receipt(q.key);assert.equal(receipt.outcome,'Rejected');assert.equal(receipt.scenario_id,null);assert.equal(receipt.result_head,null);assert.equal(receipt.result_revision,null);assert.deepEqual(receipt.response,out);
  assert.deepEqual(await writer.apply(q),out);assert.equal(state(),old);assert.equal(count('request_receipt'),receipts+1);
  const current=await reader.head(r.scenarioId);assert.equal(current.head,r.head);assert.equal(current.revision,r.revision);assert.equal(current.operationCount,r.operationCount);
}
before(async()=>{
  assert.equal(sql('SELECT count(*) FROM gf_lab.schema_migration;'),'6');
  wp=await openWriterPool({...process.env,GF_POSTGRES_POOL_MAX:'1'});rp=await openReaderPool({...process.env,GF_POSTGRES_POOL_MAX:'1'});
  writer=createWriter(wp,workspace,principal);reader=createReader(rp,workspace,principal);
  attempted=true;console.log(`FIXTURE workspace=${workspace} principal=${principal}`);
  sql(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${workspace}','${label}'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${principal}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${workspace}','${principal}',true,true,true,true,true); COMMIT;`);
});
after(async()=>{try{if(attempted){
  const filter=`workspace_id IN (SELECT workspace_id FROM gf_lab.workspace WHERE workspace_id='${workspace}' AND label='${label}')`;
  sql(['BEGIN;','SET CONSTRAINTS ALL DEFERRED;',...tables.map(t=>`DELETE FROM gf_lab.${t} WHERE ${filter};`),`DELETE FROM gf_lab.auth_workspace_grant WHERE ${filter};`,`DELETE FROM gf_lab.workspace WHERE ${filter};`,`DELETE FROM gf_lab.auth_principal WHERE principal_id='${principal}';`,'COMMIT;'].join('\n'));
  assert.equal(sql(`SELECT (SELECT count(*) FROM gf_lab.workspace WHERE workspace_id='${workspace}')+(SELECT count(*) FROM gf_lab.auth_principal WHERE principal_id='${principal}')+(SELECT count(*) FROM gf_lab.auth_workspace_grant WHERE workspace_id='${workspace}' OR principal_id='${principal}');`),'0');
  console.log('PASS D3 fixtures eliminados y ausencia verificada');
}}finally{await Promise.all([wp,rp].filter(Boolean).map(p=>p.end()));}});

test('D3 SQL import 2047 append 2048 replay exact and reject 2049 atomically',async()=>{
  const b=operationBoundary(),prior=applied(await writer.import(req(b.prior)));assert.equal(prior.operationCount,2047);assert.equal(prior.revision,'0');
  const r=applied(await writer.apply({key:randomUUID(),scenarioId:prior.scenarioId,expected:pin(prior),operation:b.last}));assert.equal(r.operationCount,2048);assert.equal(r.revision,'1');
  await exact(r,b.final);await rejection(r,b.next,'operation_limit');
  console.log(`D3_COUNT_BOUNDARY operations=${r.operationCount} bytes=${Buffer.byteLength(b.final.archive)}`);
});
test('D3 SQL import near 16 MiB exact replay and reject successor without partial state',async()=>{
  const b=byteBoundary(),input=req(b.final),r=applied(await writer.import(input));assert.equal(r.operationCount,b.count);assert.equal(r.revision,'0');
  const restored=await exact(r,b.final);await rejection(r,b.next,'archive_size');
  assert.deepEqual(await writer.import(input),r);
  // Fork no duplica los payloads. El tamaño de su sobre cambia: verificar bytes reales.
  const metadata={id:'d3-near-fork',label:'D3 near fork'},expected=forkScenario(restored.scenario,metadata);assert.equal(expected.status,'Forked',expected.reason);
  const e=exportScenario(expected.scenario);assert.equal(e.status,'Exported',e.reason);
  const events=count('event_node'),child=applied(await writer.fork({key:randomUUID(),scenarioId:r.scenarioId,expected:pin(r),metadata}));assert.equal(child.operationCount,b.count);assert.equal(child.head,r.head);assert.equal(count('event_node'),events);await exact(child,e);
  console.log(`D3_BYTE_BOUNDARY operations=${r.operationCount} archive_bytes=${Buffer.byteLength(b.final.archive)} budget=${b.budget} next_budget=${b.nextBudget}`);
});
test('D3 SQL transport above byte limit leaves no domain or receipt',async()=>{
  const old=state(),receipts=count('request_receipt'),key=randomUUID();
  await assert.rejects(writer.import({key,archive:' '.repeat(SCENARIO_LIMITS.bytes+1),expectedDigest:'0'.repeat(64)}),/writer_archive/);
  assert.equal(state(),old);assert.equal(count('request_receipt'),receipts);assert.equal(await reader.receipt(key),null);
});
test('D3 SQL aggregate restore bound withholds oversized stored payloads before transfer',async()=>{
  // Corrupción deliberada por administrador confiable, sólo sobre origen de este fixture.
  const genesis=exampleGenesis();genesis.originSnapshotId='d3-corruption-fixture';
  let created=createScenario(genesis,{id:'d3-corrupt',label:'D3 corrupt'});assert.equal(created.status,'Created',created.reason);
  let scenario=created.scenario;for(let i=1;i<=2;i++){const next=appendScenarioOperation(scenario,valuationOperation(scenario,i));assert.equal(next.status,'Applied',next.reason);scenario=next.scenario;}
  const e=exportScenario(scenario);assert.equal(e.status,'Exported',e.reason);const r=applied(await writer.import(req(e)));
  const affected=sql(`WITH changed AS (UPDATE gf_lab.event_node e SET operation=convert_to(repeat('x',8388608),'UTF8') FROM gf_lab.scenario s WHERE s.workspace_id='${workspace}' AND s.scenario_id='${r.scenarioId}' AND e.workspace_id=s.workspace_id AND e.origin_id=s.origin_id AND e.position>0 RETURNING 1) SELECT count(*) FROM changed;`);
  assert.equal(affected,'2');let observed=false;
  const guarded={async connect(){const c=await rp.connect();return {on:(...a)=>c.on(...a),removeListener:(...a)=>c.removeListener(...a),release:d=>c.release(d),async query(s,a){const result=await c.query(s,a);if(s.includes('SELECT z.position')){observed=true;assert.equal(result.rows.length,3);assert.ok(result.rows.every(x=>x.operation===null&&BigInt(x.total_bytes)===16778240n));}return result;}};}};
  const protectedReader=createReader(guarded,workspace,principal);
  await assert.rejects(protectedReader.restore(r.scenarioId,pin(r)),/stored_archive_budget/);assert.equal(observed,true);
  assert.equal((await reader.head(r.scenarioId)).head,r.head);console.log('D3_WITHHELD_PAYLOAD rows=3 operation_bytes=0 budget_charge=16778240');
});
