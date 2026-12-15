// E3: comparación E2 frente a aislamiento computacional. Mismo calendario de llegadas.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
import {readerConfig} from '../connection.mjs';
import {writerConfig} from '../writer-connection.mjs';
import {createReader} from '../reader.mjs';
import {createWriter} from '../writer.mjs';
import {decodeCanonical} from '../codec.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';
import {createScenario,appendScenarioOperation,exportScenario,importScenario,forkScenario,inspectScenario} from '../../application/scenario-lab.mjs';
import {operationBoundary,byteBoundary,valuationOperation} from './limits-fixture.mjs';
import {instrument,measured,batch,summarize,distribution} from './performance-metrics.mjs';
const pin=r=>({head:r.head,revision:r.revision});
const ok=(r,status)=>{assert.equal(r.status,status,r.reason);assert.equal(r.effectiveAuthorization,false);return r;};
const importedScenario=e=>ok(importScenario(e.archive,e.archiveDigest),'Restored').scenario;
function history(n){let s=ok(createScenario(exampleGenesis(),{id:`e2-h${n}`,label:`E2 ${n}`}),'Created').scenario;for(let i=1;i<=n;i++)s=ok(appendScenarioOperation(s,valuationOperation(s,i)),'Applied').scenario;return s;}
const exported=s=>ok(exportScenario(s),'Exported');
const {GF_E3_PORT,GF_E3_CONTAINER,GF_E3_WORKSPACE:workspace,GF_E3_RAW:raw,GF_E3_VARIANT:variant}=process.env;
const port=Number(GF_E3_PORT);assert.ok(Number.isInteger(port)&&port>0&&port<=65535&&port!==55440);assert.match(GF_E3_CONTAINER,/^[a-f0-9]{64}$/);assert.match(workspace,/^[a-f0-9-]{36}$/);assert.ok(raw);assert.ok(['baseline','candidate'].includes(variant));
const principal='e3:'+workspace;
const admin=sql=>execFileSync('docker',['exec','-i',GF_E3_CONTAINER,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:sql,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
const {default:pg}=await import('pg');const env={...process.env,GF_POSTGRES_POOL_MAX:'8'};
const rp=new pg.Pool({...readerConfig(env),port,application_name:'gf-e3-reader'}),wp=new pg.Pool({...writerConfig(env),port,application_name:'gf-e3-writer'});for(const p of [rp,wp])p.on('error',()=>{});
const compute=variant==='candidate'?(await import('../compute-executor.mjs')).createComputeExecutor({size:1}):null;
const reader=createReader(instrument(rp),workspace,principal,{compute}),writer=createWriter(instrument(wp),workspace,principal,{compute});
const restore=(id,p)=>compute?reader.restoreArchive(id,p):reader.restore(id,p).then(r=>{if(!r)return null;const {scenario,...dto}=r;return dto;});
function record(kind,data){appendFileSync(raw,JSON.stringify({kind,variant,...data})+'\n');}
const cases=new Set();
function save(name,samples,elapsedMs,extra={}){assert.ok(!cases.has(name));cases.add(name);const summary=summarize(samples);record('case',{name,n:samples.length,elapsedMs,summary,samples,...extra});console.log('E3_CASE '+JSON.stringify({variant,name,n:samples.length,ms:summary.totalMs,hold:summary.holdMs,sql:summary.sqlMs,queries:summary.queries,extra:extra.arrival??null}));}
async function measure(name,n,fn){console.log(`E3_BEGIN ${variant} ${name} n=${n}`);const r=await batch(n,1,async i=>(await measured(()=>fn(i))).metric);save(name,r.result,r.elapsedMs);}
async function imp(e){const q={key:randomUUID(),archive:e.archive,expectedDigest:e.archiveDigest};return {r:ok(await writer.import(q),'Applied'),q};}
function checkRestore(v,e){assert.equal(v.verified,'Replay');assert.equal(v.archiveDigest,e.archiveDigest);assert.ok(v.archive===e.archive,'archivo distinto');}
function forkArchive(s,id){return exported(ok(forkScenario(s,{id,label:id}),'Forked').scenario);}
// Arribos ofrecidos con reloj monotónico. Incluye retraso del timer en la latencia
// desde llegada programada; la métrica del repositorio empieza al despachar.
async function mixed(name,light,heavy=null){
  const n=100,interval=10;console.log(`E3_BEGIN ${variant} ${name} n=${n}`);
  const eventLoop=monitorEventLoopDelay({resolution:10});eventLoop.enable();await new Promise(r=>setTimeout(r,30));
  let rss=process.memoryUsage().rss;const sampling=setInterval(()=>{rss=Math.max(rss,process.memoryUsage().rss);},10);
  const t=performance.now(),timers=Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>setTimeout(async()=>{try{const due=t+i*interval,started=performance.now();const {metric}=await measured(light);resolve({metric,delayMs:Math.max(0,started-due),arrivalMs:performance.now()-due});}catch(e){reject(e);}},i*interval)));
  const jobs=heavy?[...timers,new Promise((resolve,reject)=>setTimeout(async()=>{try{resolve(await measured(heavy));}catch(e){reject(e);}},25))]:timers;
  const results=await Promise.allSettled(jobs);clearInterval(sampling);rss=Math.max(rss,process.memoryUsage().rss);eventLoop.disable();const failed=results.find(x=>x.status==='rejected');if(failed)throw failed.reason;
  const all=results.map(x=>x.value),values=all.slice(0,n),heavyMetric=heavy?all.at(-1).metric:null;
  const arrival={delay:distribution(values.map(x=>x.delayMs)),end_to_end:distribution(values.map(x=>x.arrivalMs))};
  save(name,values.map(x=>x.metric),performance.now()-t,{arrival,arrival_samples:values.map(({delayMs,arrivalMs})=>({delayMs,arrivalMs})),heavy:heavyMetric,event_loop_ms:{p95:eventLoop.percentile(95)/1e6,p99:eventLoop.percentile(99)/1e6},interval_ms:interval,rss_sampled_max:rss});
}
try{
  assert.equal(admin('SELECT count(*) FROM gf_lab.schema_migration;'),'6');
  admin(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${workspace}','GF-E3'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${principal}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${workspace}','${principal}',true,true,true,true,true); COMMIT;`);
  record('environment',{node:process.version,pool_max:8,worker_slots:compute?1:0,platform:process.platform,arch:process.arch,postgres:admin('SELECT version();')});
  const small=await imp(exported(history(2))),c=operationBoundary(),b=byteBoundary();
  const long=await imp(c.final),near=await imp(b.final),states=[['2048',c.final,long],['near16m',b.final,near]];
  admin('ANALYZE;');
  for(const [label,e,{r}] of states){record('archive',{label,operations:r.operationCount,bytes:Buffer.byteLength(e.archive),digest:e.archiveDigest});
    await measure('restore_'+label,5,async()=>{const v=await restore(r.scenarioId,pin(r));checkRestore(v,e);return v;});
  }
  await measure('inspect_near16m',20,async()=>{const v=await reader.inspect(near.r.scenarioId,pin(near.r));assert.equal(v.header.head,near.r.head);return v;});
  await measure('history_near16m',5,async()=>{const v=await reader.history(near.r.scenarioId,pin(near.r));assert.equal(v.items.length,50);return v;});
  const head=async()=>{const v=await reader.head(small.r.scenarioId);assert.equal(v.head,small.r.head);return v;};
  const list=async()=>{const v=await reader.list({});assert.ok(v.items.length>0);return v;};
  const inspect=async()=>{const v=await reader.inspect(small.r.scenarioId,pin(small.r));assert.equal(v.header.head,small.r.head);return v;};
  const receipt=async()=>{const v=await reader.receipt(small.q.key);assert.deepEqual(v.response,small.r);return v;};
  const finalHead=decodeCanonical(Buffer.from(c.final.archive)).body.head;
  for(let round=1;round<=2;round++){
    const suffix='_'+round;
    const largeImport=forkArchive(importedScenario(b.final),'e3-mix-import'+suffix),appendTarget=await imp(forkArchive(importedScenario(c.prior),'e3-mix-append'+suffix));
    const q={key:randomUUID(),scenarioId:appendTarget.r.scenarioId,expected:pin(appendTarget.r),operation:c.last};
    await Promise.all([head(),list(),inspect(),receipt()]);
    await mixed('head_control'+suffix,head);await mixed('head_with_restore_2048'+suffix,head,async()=>{const v=await restore(long.r.scenarioId,pin(long.r));checkRestore(v,c.final);return v;});
    await mixed('list_control'+suffix,list);await mixed('list_with_restore_near16m'+suffix,list,async()=>{const v=await restore(near.r.scenarioId,pin(near.r));checkRestore(v,b.final);return v;});
    await mixed('inspect_control'+suffix,inspect);let imported;await mixed('inspect_with_import_near16m'+suffix,inspect,async()=>{imported=await imp(largeImport);return imported;});
    assert.deepEqual((await reader.receipt(imported.q.key)).response,imported.r);assert.equal((await restore(imported.r.scenarioId,pin(imported.r))).archive,largeImport.archive);
    await mixed('receipt_control'+suffix,receipt);await mixed('receipt_with_append_2047'+suffix,receipt,async()=>{const v=ok(await writer.apply(q),'Applied');assert.equal(v.operationCount,2048);assert.equal(v.head,finalHead);return v;});
    assert.equal((await reader.head(appendTarget.r.scenarioId)).operationCount,2048);
    assert.equal((await reader.receipt(q.key)).response.operationCount,2048);
  }
  const deadlocks=Number(admin('SELECT deadlocks FROM pg_stat_database WHERE datname=current_database();'));assert.equal(deadlocks,0);
  record('final',{cases:cases.size,deadlocks,memory:process.memoryUsage()});console.log('E3_FINAL '+JSON.stringify({variant,cases:cases.size,deadlocks}));console.log('PASS E3 mediciones y efectos '+variant);
}catch(e){console.error('E3_ERROR '+JSON.stringify({name:e.name,code:e.code??null,message:e.message?.slice(0,200)}));process.exitCode=1;}finally{await Promise.all([rp.end(),wp.end(),compute?.close()]);}
