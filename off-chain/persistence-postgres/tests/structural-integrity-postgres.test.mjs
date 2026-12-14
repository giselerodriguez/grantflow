import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {openReaderPool} from '../connection.mjs';
import {openWriterPool} from '../writer-connection.mjs';
import {withAuthorizedWrite} from '../authority-transaction.mjs';
import {createWriter} from '../writer.mjs';
import {createReader} from '../reader.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';
import {fixture} from './reader-fixture.mjs';

const workspace=randomUUID(),principal=`d2:${randomUUID()}`,label=`GF-D2:${workspace}`;
const genesis=exampleGenesis();
let wp,rp,writer,reader,root,left,right1,right2,origin,attempted=false;
const pin=r=>({head:r.head,revision:r.revision});
const scope=capability=>({workspace,principal,capability});
const sql=text=>execFileSync('docker',['exec','-i','grantflow-postgres','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:text,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
const domainTables=['request_receipt','scenario_view','scenario_step','scenario','event_node','origin'];
const state=()=>sql(`SELECT ${domainTables.map(t=>`(SELECT count(*) FROM gf_lab.${t} WHERE workspace_id='${workspace}')`).join(',')}; SELECT s.scenario_id,s.head,s.revision,s.operation_count,s.catalog_state,v.head,v.revision,v.view_digest FROM gf_lab.scenario s JOIN gf_lab.scenario_view v USING(workspace_id,scenario_id) WHERE s.workspace_id='${workspace}' ORDER BY s.scenario_id;`);
const rejected=(cap,work,code,msg)=>assert.rejects(withAuthorizedWrite(wp,scope(cap),work),e=>e.code===code&&(!msg||e.message.includes(msg)));
async function checked(work){const old=state();await work();assert.equal(state(),old,'rejected SQL changed committed state');}
async function create(id){const r=await writer.create({key:randomUUID(),genesis,metadata:{id,label:id}});assert.equal(r.status,'Applied',r.reason);return r;}
async function apply(r,id){const v=await reader.inspect(r.scenarioId,pin(r));const out=await writer.apply({key:randomUUID(),scenarioId:r.scenarioId,expected:pin(r),operation:{kind:'CommitFunds',command:{...genesis.context,mode:'Hypothetical',expectedSnapshotId:v.project.snapshot.snapshotId,commitmentId:id,agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG-A',funderId:'uni',refundOwnerId:'uni',amount:10000000n,validFrom:0n,validUntil:100n,hypothesis:{kind:'HypotheticalContribution',id:`H-${id}`,actorId:'uni'}}}});assert.equal(out.status,'Applied',out.reason);return out;}
const insertScenario=(c,id,head,count,{revision='0',state='Active',parent=null}={})=>c.query(`INSERT INTO gf_lab.scenario(workspace_id,scenario_id,origin_id,visible_id,label,head,revision,operation_count,catalog_state,parent_visible_id,parent_head,parent_count) VALUES ($1,$2,$3,$4::text,$4::text,$5,$6,$7,$8,$9,$10,$11)`,[workspace,id,origin,`d2-${id}`,head,revision,count,state,parent?.id??null,parent?.head??null,parent?.count??null]);
const steps=(c,id,positions,heads)=>c.query(`INSERT INTO gf_lab.scenario_step(workspace_id,scenario_id,origin_id,position,head) SELECT $1::uuid,$2::uuid,$3::uuid,x.position,x.head FROM unnest($4::int[],$5::text[]) x(position,head) ORDER BY x.position`,[workspace,id,origin,positions,heads]);
const update=(c,r,set,values=[])=>c.query(`UPDATE gf_lab.scenario SET ${set} WHERE workspace_id=$1 AND scenario_id=$2`,[workspace,r.scenarioId,...values]);
const updateView=(c,r,set,values=[])=>c.query(`UPDATE gf_lab.scenario_view SET ${set} WHERE workspace_id=$1 AND scenario_id=$2`,[workspace,r.scenarioId,...values]);

before(async()=>{
  assert.equal(sql('SELECT count(*) FROM gf_lab.schema_migration;'),'6');
  wp=await openWriterPool({...process.env,GF_POSTGRES_POOL_MAX:'2'});rp=await openReaderPool({...process.env,GF_POSTGRES_POOL_MAX:'1'});
  writer=createWriter(wp,workspace,principal);reader=createReader(rp,workspace,principal);
  attempted=true;console.log(`FIXTURE workspace=${workspace} principal=${principal}`);
  sql(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${workspace}','${label}'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${principal}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${workspace}','${principal}',true,true,true,true,true); COMMIT;`);
  root=await create('root');left=await apply(await create('left'),'L1');right1=await apply(await create('right'),'R1');right2=await apply(right1,'R2');
  origin=sql(`SELECT origin_id FROM gf_lab.scenario WHERE workspace_id='${workspace}' AND scenario_id='${root.scenarioId}';`);
  assert.notEqual(left.head,right1.head);assert.equal(right2.operationCount,2);assert.match(origin,/^[a-f0-9-]{36}$/);
});
after(async()=>{try{if(attempted){const filter=`workspace_id IN (SELECT workspace_id FROM gf_lab.workspace WHERE workspace_id='${workspace}' AND label='${label}')`;sql(['BEGIN;','SET CONSTRAINTS ALL DEFERRED;',...domainTables.map(t=>`DELETE FROM gf_lab.${t} WHERE ${filter};`),`DELETE FROM gf_lab.auth_workspace_grant WHERE ${filter};`,`DELETE FROM gf_lab.workspace WHERE ${filter};`,`DELETE FROM gf_lab.auth_principal WHERE principal_id='${principal}';`,'COMMIT;'].join('\n'));assert.equal(sql(`SELECT (SELECT count(*) FROM gf_lab.workspace WHERE workspace_id='${workspace}')+(SELECT count(*) FROM gf_lab.auth_principal WHERE principal_id='${principal}')+(SELECT count(*) FROM gf_lab.auth_workspace_grant WHERE workspace_id='${workspace}' OR principal_id='${principal}');`),'0');console.log('PASS D2 fixtures eliminados y ausencia verificada');}}finally{await Promise.all([wp,rp].filter(Boolean).map(p=>p.end()));}});

test('D2 SQL structural triggers and parent foreign key active without public execution',async()=>{
  assert.equal(sql(`SELECT count(*) FROM pg_trigger WHERE tgrelid IN ('gf_lab.event_node'::regclass,'gf_lab.scenario_step'::regclass,'gf_lab.scenario'::regclass,'gf_lab.scenario_view'::regclass) AND NOT tgisinternal AND tgenabled='O' AND tgname IN ('d2_event_batch','d2_step_batch','d2_scenario_transition','d2_view_transition');`),'4');
  assert.equal(sql(`SELECT count(*) FROM pg_constraint WHERE conrelid='gf_lab.scenario'::regclass AND conname='scenario_parent_step_fk' AND convalidated AND condeferrable AND condeferred;`),'1');
  assert.equal(sql(`SELECT count(*) FROM pg_proc p,LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.pronamespace='gf_lab'::regnamespace AND p.proname IN ('d2_event_batch','d2_step_batch','d2_scenario_transition','d2_view_transition') AND a.grantee=0 AND a.privilege_type='EXECUTE';`),'0');
});
test('D2 SQL genesis snapshot mismatch rolls back origin and event',()=>checked(async()=>{
  const id=randomUUID(),badHead='9'.repeat(64);
  await rejected('simulate',async c=>{
    await c.query(`INSERT INTO gf_lab.origin(workspace_id,origin_id,root,implementation_identity,genesis,genesis_snapshot_id) SELECT workspace_id,$2::uuid,$3::text,implementation_identity,genesis,genesis_snapshot_id FROM gf_lab.origin WHERE workspace_id=$1 AND origin_id=$4`,[workspace,id,badHead,origin]);
    await c.query(`INSERT INTO gf_lab.event_node(workspace_id,origin_id,head,position,previous_head,snapshot_id,operation) VALUES ($1,$2,$3,0,NULL,$4,NULL)`,[workspace,id,badHead,'spref-'+'f'.repeat(64)]);
  },'23514','d2_genesis_identity');
}));
test('D2 SQL initial revision and retired insertion are denied',()=>checked(async()=>{
  for(const options of [{revision:'1'},{state:'Retired'}])await rejected('simulate',c=>insertScenario(c,randomUUID(),root.head,0,options),'23514','d2_initial_scenario');
}));
test('D2 SQL batch rejects a splice and a gap even when all referenced events exist',()=>checked(async()=>{
  for(const [positions,heads] of [[[0,1,2],[root.head,left.head,right2.head]],[[0,2],[root.head,right2.head]]])await rejected('simulate',async c=>{const id=randomUUID();await insertScenario(c,id,right2.head,2);await steps(c,id,positions,heads);},'23514','d2_step_continuity_or_bound');
}));
test('D2 SQL unpublished step and inconsistent parent prefix are rejected',()=>checked(async()=>{
  await rejected('simulate',c=>steps(c,root.scenarioId,[1],[left.head]),'23514','d2_step_continuity_or_bound');
  await rejected('simulate',async c=>{const id=randomUUID();await insertScenario(c,id,left.head,1,{parent:{id:'right',head:right1.head,count:1}});await steps(c,id,[0,1],[root.head,left.head]);await c.query('SET CONSTRAINTS gf_lab.scenario_parent_step_fk IMMEDIATE');},'23503');
}));
test('D2 SQL revision jumps rewinds foreign successor and capability mixing are rejected',()=>checked(async()=>{
  await rejected('simulate',c=>update(c,left,'revision=revision+2'),'23514','d2_scenario_revision_or_retired');
  await rejected('simulate',c=>update(c,left,'revision=revision-1'),'23514','d2_scenario_revision_or_retired');
  await rejected('simulate',c=>update(c,left,'revision=revision+1,operation_count=0,head=$3',[root.head]),'23514','d2_append_transition');
  await rejected('simulate',c=>update(c,left,'revision=revision+1,operation_count=2,head=$3',[right2.head]),'23514','d2_append_predecessor');
  await rejected('simulate',c=>update(c,left,"revision=revision+1,catalog_state='Retired'"),'23514','d2_retire_transition');
  await rejected('retire',c=>update(c,root,'revision=revision+1,operation_count=1,head=$3',[left.head]),'23514','d2_append_transition');
}));
test('D2 SQL retirement view is immutable and publication cannot omit its selected step',()=>checked(async()=>{
  await rejected('simulate',c=>updateView(c,root,'revision=revision+2'),'23514','d2_view_revision');
  await rejected('retire',async c=>{await update(c,left,"revision=revision+1,catalog_state='Retired'");await updateView(c,left,'revision=revision+1,view_digest=$3',['0'.repeat(64)]);},'23514','d2_view_retirement_immutable');
  await rejected('retire',async c=>{await update(c,left,"revision=revision+1,catalog_state='Retired'");await updateView(c,left,'revision=revision+1,project_view=$3',[Buffer.from('{}')]);},'23514','d2_view_retirement_immutable');
  await rejected('simulate',async c=>{await update(c,root,'revision=revision+1,operation_count=1,head=$3',[left.head]);await c.query('SET CONSTRAINTS ALL IMMEDIATE');},'23503');
  await rejected('simulate',async c=>{await update(c,root,'revision=revision+1,operation_count=1,head=$3',[left.head]);await steps(c,root.scenarioId,[1],[left.head]);await c.query('SET CONSTRAINTS ALL IMMEDIATE');},'23503');
  await rejected('simulate',async c=>{const id=randomUUID();await insertScenario(c,id,root.head,0);await steps(c,id,[0],[root.head]);await c.query(`INSERT INTO gf_lab.scenario_view(workspace_id,scenario_id,head,revision,view_digest,project_view) SELECT workspace_id,$2::uuid,head,1,view_digest,project_view FROM gf_lab.scenario_view WHERE workspace_id=$1 AND scenario_id=$3`,[workspace,id,root.scenarioId]);},'23514','d2_initial_view');
}));
test('D2 SQL normal fork import replay and retirement preserve structure and retired state',async()=>{
  const fork=await writer.fork({key:randomUUID(),scenarioId:left.scenarioId,expected:pin(left),metadata:{id:'d2-fork',label:'D2 fork'}});
  assert.equal(fork.status,'Applied',fork.reason);assert.equal(fork.revision,'0');assert.equal(fork.head,left.head);
  const imported=fixture().alt.ex;const imp=await writer.import({key:randomUUID(),archive:imported.archive,expectedDigest:imported.archiveDigest});
  assert.equal(imp.status,'Applied',imp.reason);assert.equal((await reader.restore(imp.scenarioId,pin(imp))).archive,imported.archive);
  const next=await apply(fork,'L2');const before=await reader.restore(next.scenarioId,pin(next));assert.equal(before.verified,'Replay');
  const key=randomUUID(),retired=await writer.remove({key,scenarioId:next.scenarioId,expected:pin(next)});
  assert.equal(retired.status,'Applied',retired.reason);assert.equal(retired.head,next.head);assert.equal(retired.operationCount,next.operationCount);assert.equal(BigInt(retired.revision),BigInt(next.revision)+1n);assert.equal(await reader.head(next.scenarioId),null);assert.deepEqual((await reader.receipt(key)).response,retired);
  await checked(async()=>{await rejected('simulate',c=>update(c,retired,"revision=revision+1,catalog_state='Active'"),'23514','d2_scenario_revision_or_retired');await rejected('retire',c=>update(c,retired,'revision=revision+1'),'23514','d2_scenario_revision_or_retired');});
});
