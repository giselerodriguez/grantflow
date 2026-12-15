import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {openWriterPool} from '../writer-connection.mjs';
import {openReaderPool} from '../connection.mjs';
import {AuthorityDenied} from '../authority-transaction.mjs';
import {createWriter} from '../writer.mjs';
import {createReader} from '../reader.mjs';
import {createComputeExecutor,ComputeUnavailable} from '../compute-executor.mjs';
import {fixture} from './reader-fixture.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';
import {createScenario,appendScenarioOperation,exportScenario,forkScenario} from '../../application/scenario-lab.mjs';
import {valuationOperation} from './limits-fixture.mjs';
const workspace=randomUUID(),principal='e3:'+workspace,label='GF-E3:'+workspace;
const pool=await openWriterPool(),readPool=await openReaderPool(),compute=createComputeExecutor();
const writer=createWriter(pool,workspace,principal,{compute}),reader=createReader(readPool,workspace,principal,{compute});
const sql=text=>execFileSync('docker',['exec','-i','grantflow-postgres','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:text,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
const pin=r=>({head:r.head,revision:r.revision});const applied=r=>{assert.equal(r.status,'Applied',r.reason);assert.equal(r.effectiveAuthorization,false);return r;};
const grant=value=>sql(`UPDATE gf_lab.auth_workspace_grant SET can_simulate=${value} WHERE workspace_id='${workspace}' AND principal_id='${principal}';`);
const count=()=>sql(`SELECT (SELECT count(*) FROM gf_lab.scenario WHERE workspace_id='${workspace}'),(SELECT count(*) FROM gf_lab.event_node WHERE workspace_id='${workspace}'),(SELECT count(*) FROM gf_lab.request_receipt WHERE workspace_id='${workspace}');`);
const request=id=>({key:randomUUID(),genesis:exampleGenesis(),metadata:{id,label:id}});
let started=false;
before(()=>{started=true;sql(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${workspace}','${label}'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${principal}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${workspace}','${principal}',true,true,true,true,true); COMMIT;`);console.log('E3_FIXTURE '+workspace);});
after(async()=>{try{if(started){const where=`workspace_id IN (SELECT workspace_id FROM gf_lab.workspace WHERE workspace_id='${workspace}' AND label='${label}')`;sql(['BEGIN;','SET CONSTRAINTS ALL DEFERRED;',...['request_receipt','scenario_view','scenario_step','scenario','event_node','origin','auth_workspace_grant','workspace'].map(t=>`DELETE FROM gf_lab.${t} WHERE ${where};`),`DELETE FROM gf_lab.auth_principal WHERE principal_id='${principal}';`,'COMMIT;'].join('\n'));assert.equal(sql(`SELECT count(*) FROM gf_lab.workspace WHERE workspace_id='${workspace}';`),'0');assert.equal(sql(`SELECT count(*) FROM gf_lab.auth_principal WHERE principal_id='${principal}';`),'0');console.log('PASS E3 fixtures eliminados y ausencia verificada');}}finally{await Promise.all([compute.close(),pool.end(),readPool.end()]);}});
test('E3 SQL worker create apply fork import exact archives and receipts; legacy handle remains valid',async()=>{
 const q=request('e3-created'),a=applied(await writer.create(q)),base=createScenario(q.genesis,q.metadata).scenario;
 const operation=valuationOperation(base,1),next=appendScenarioOperation(base,operation);assert.equal(next.status,'Applied');
 const aq={key:randomUUID(),scenarioId:a.scenarioId,expected:pin(a),operation},b=applied(await writer.apply(aq));const ex=exportScenario(next.scenario);
 const restored=await reader.restoreArchive(a.scenarioId,pin(b));assert.equal(restored.archive,ex.archive);assert.equal(restored.archiveDigest,ex.archiveDigest);assert.equal(restored.verified,'Replay');assert.ok(!Object.hasOwn(restored,'scenario'));
 assert.equal(exportScenario((await reader.restore(a.scenarioId,pin(b))).scenario).archive,ex.archive);assert.deepEqual(await writer.apply(aq),b);
 const metadata={id:'e3-fork',label:'e3-fork'},fq={key:randomUUID(),scenarioId:a.scenarioId,expected:pin(b),metadata},fr=applied(await writer.fork(fq));assert.equal((await reader.restoreArchive(fr.scenarioId,pin(fr))).archive,exportScenario(forkScenario(next.scenario,metadata).scenario).archive);
 const imp=fixture().alt.ex,iq={key:randomUUID(),archive:imp.archive,expectedDigest:imp.archiveDigest},ir=applied(await writer.import(iq));assert.equal((await reader.restoreArchive(ir.scenarioId,pin(ir))).archive,imp.archive);
 for(const [input,out] of [[q,a],[aq,b],[fq,fr],[iq,ir]])assert.deepEqual((await reader.receipt(input.key)).response,out);
 const rq={key:randomUUID(),scenarioId:ir.scenarioId,expected:pin(ir)},rr=applied(await writer.remove(rq));assert.equal(await reader.restoreArchive(ir.scenarioId,pin(rr)),null);assert.deepEqual((await reader.receipt(rq.key)).response,rr);
});
test('E3 SQL revocation after real worker preparation blocks definitive write and receipt',async()=>{
 const q=request('e3-revoked'),before=count();let ran=false;
 const wrapped={withSlot(fn){return compute.withSlot(task=>fn(async(...args)=>{const result=await task(...args);ran=true;grant(false);return result;}));}};
 try{await assert.rejects(createWriter(pool,workspace,principal,{compute:wrapped}).create(q),AuthorityDenied);assert.ok(ran);assert.equal(count(),before);assert.equal(await reader.receipt(q.key),null);}finally{grant(true);}
 const r=applied(await writer.create(q));assert.deepEqual((await reader.receipt(q.key)).response,r);
});
test('E3 SQL overload is transient without receipt; explicit retry and stale version are durable',async()=>{
 const q=request('e3-overload'),before=count();let release;const gate=new Promise(r=>release=r),held=compute.withSlot(()=>gate);
 try{await assert.rejects(writer.create(q),ComputeUnavailable);assert.equal(count(),before);assert.equal(await reader.receipt(q.key),null);}finally{release();await held;}
 const r=applied(await writer.create(q));const s=createScenario(q.genesis,q.metadata).scenario,op=valuationOperation(s,1),aq={key:randomUUID(),scenarioId:r.scenarioId,expected:pin(r),operation:op};const a=applied(await writer.apply(aq));const stale={...aq,key:randomUUID()};const rejected=await writer.apply(stale);assert.equal(rejected.reason,'stale_scenario');assert.deepEqual((await reader.receipt(stale.key)).response,rejected);assert.deepEqual(pin(await reader.head(r.scenarioId)),pin(a));
});
test('E3 SQL two independent worker slots racing the same key publish one exact effect',async()=>{
 const two=createComputeExecutor({size:2});try{
  const w=createWriter(pool,workspace,principal,{compute:two}),q=request('e3-race'),before=count().split('|').map(Number);
  const [a,b]=await Promise.all([w.create(q),w.create(q)]);applied(a);assert.deepEqual(a,b);
  const after=count().split('|').map(Number);assert.equal(after[0],before[0]+1);assert.equal(after[2],before[2]+1);assert.deepEqual((await reader.receipt(q.key)).response,a);
  assert.equal((await reader.restoreArchive(a.scenarioId,pin(a))).archive,exportScenario(createScenario(q.genesis,q.metadata).scenario).archive);
 }finally{await two.close();}
});
