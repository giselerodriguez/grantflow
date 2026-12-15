// Sólo PostgreSQL efímero E1. Las factories, roles, RLS y timeouts son los del producto.
import assert from 'node:assert/strict';
import {randomUUID,generateKeyPairSync,sign} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
import {readerConfig} from '../connection.mjs';import {writerConfig} from '../writer-connection.mjs';
import {createReader} from '../reader.mjs';import {createWriter} from '../writer.mjs';
import {withAuthorizedRead,AuthorityDenied} from '../authority-transaction.mjs';
import {createInstitutionalGateway,institutionalPrincipal} from '../institutional-gateway.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';
import {createScenario,appendScenarioOperation,exportScenario,importScenario} from '../../application/scenario-lab.mjs';
import {operationBoundary,byteBoundary,valuationOperation} from './limits-fixture.mjs';
import {instrument,measured,batch,summarize} from './performance-metrics.mjs';
const pin=r=>({head:r.head,revision:r.revision});const applied=r=>{assert.equal(r.status,'Applied',r.reason);assert.equal(r.effectiveAuthorization,false);return r;};
function history(n,id){let s=createScenario(exampleGenesis(),{id,label:id});assert.equal(s.status,'Created');s=s.scenario;for(let i=1;i<=n;i++){const r=appendScenarioOperation(s,valuationOperation(s,i));assert.equal(r.status,'Applied',r.reason);s=r.scenario;}const e=exportScenario(s);assert.equal(e.status,'Exported');return {scenario:s,exported:e};}
if(process.argv[2]==='self-check'){const h=history(32,'e1-self');assert.equal(importScenario(h.exported.archive,h.exported.archiveDigest).status,'Restored');console.log('PASS E1 fixture y archivo válido');process.exit(0);}
const {GF_E1_PORT,GF_E1_CONTAINER,GF_E1_WORKSPACE:workspace,GF_E1_RAW:raw}=process.env;
const port=Number(GF_E1_PORT);assert.ok(Number.isInteger(port)&&port>0&&port<=65535&&port!==55440);assert.match(GF_E1_CONTAINER,/^[a-f0-9]{64}$/);assert.match(workspace,/^[a-f0-9-]{36}$/);assert.ok(raw);
const issuer='grantflow-e1-lab',subject=workspace,audience='grantflow-e1',principal=institutionalPrincipal(issuer,subject);
const {privateKey,publicKey}=generateKeyPairSync('ed25519');const token=()=>{const now=Math.floor(Date.now()/1000),header=Buffer.from('{"alg":"EdDSA","typ":"grantflow-lab+jwt"}').toString('base64url'),payload=Buffer.from(JSON.stringify({iss:issuer,sub:subject,aud:audience,iat:now,exp:now+300})).toString('base64url');const body=header+'.'+payload;return body+'.'+sign(null,Buffer.from(body),privateKey).toString('base64url');};
const admin=sql=>execFileSync('docker',['exec','-i',GF_E1_CONTAINER,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:sql,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
const {default:pg}=await import('pg');const env={...process.env,GF_POSTGRES_POOL_MAX:'8'};
const rp=new pg.Pool({...readerConfig(env),port,application_name:'gf-e1-reader'}),wp=new pg.Pool({...writerConfig(env),port,application_name:'gf-e1-writer'});for(const p of [rp,wp])p.on('error',()=>{});
const reader=createReader(instrument(rp),workspace,principal),writer=createWriter(instrument(wp),workspace,principal);
const gateway=createInstitutionalGateway({readerPool:instrument(rp),writerPool:instrument(wp),issuer,audience,publicKey});
function record(kind,data){appendFileSync(raw,JSON.stringify({kind,...data})+'\n');}
const eventLoop=monitorEventLoopDelay({resolution:10});eventLoop.enable();
const cases=new Set();
async function measure(name,n,concurrency,fn,check,{warmup=0,plans=false,capability='read'}={}){
  assert.ok(!cases.has(name));cases.add(name);console.log(`E1_BEGIN ${name} n=${n} concurrency=${concurrency}`);
  for(let i=0;i<warmup;i++)check(await fn(i));
  const capture=new Map(),before=process.memoryUsage();let peakRss=before.rss;
  const {result,elapsedMs}=await batch(n,concurrency,async i=>{const {value,metric}=await measured(()=>fn(i),plans&&i===0?capture:undefined);check(value,i);peakRss=Math.max(peakRss,process.memoryUsage.rss());return metric;});
  const summary=summarize(result);const after=process.memoryUsage();
  record('case',{name,n,concurrency,warmup,elapsedMs,summary,before,after,peakRss,samples:result});
  console.log('E1_CASE '+JSON.stringify({name,n,c:concurrency,ms:summary.totalMs,queries:summary.queries,control_queries:summary.controlQueries.p50,advisory_p95:summary.advisoryMs.p95,row_lock_p95:summary.rowLockMs.p95,authority_lock_p95:summary.authorityLockMs.p95,outside_connection_p50:summary.outsideConnectionMs.p50,hold_non_sql_p50:summary.holdNonSqlMs.p50,sql_p50:summary.sqlMs.p50,acquire_p95:summary.acquireMs.p95,hold_p95:summary.holdMs.p95,rows_max:summary.rows.max,bytea_max:summary.bytea.max,ops_sec:n*1000/elapsedMs,peak_rss:peakRss}));
  let ordinal=0;for(const [sql,args] of capture){const row=await withAuthorizedRead(rp,{workspace,principal,capability},async c=>(await c.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+sql,args)).rows[0]['QUERY PLAN'][0]);
    const nodes=[];function walk(p){nodes.push({type:p['Node Type'],relation:p['Relation Name'],index:p['Index Name'],estimated:p['Plan Rows'],actual:p['Actual Rows'],loops:p['Actual Loops'],removed_filter:p['Rows Removed by Filter'],removed_join:p['Rows Removed by Join Filter'],shared_hit:p['Shared Hit Blocks'],shared_read:p['Shared Read Blocks'],temp_read:p['Temp Read Blocks'],temp_written:p['Temp Written Blocks'],subplan:p['Subplan Name']});for(const child of p.Plans??[])walk(child);}walk(row.Plan);record('plan',{name,ordinal:++ordinal,planning_ms:row['Planning Time'],execution_ms:row['Execution Time'],nodes});console.log('E1_PLAN '+JSON.stringify({name,ordinal,execution_ms:row['Execution Time'],nodes:nodes.map(x=>[x.type,x.index??x.relation??'',x.actual,x.loops,x.estimated])}));}
}
async function imported(e){const q={key:randomUUID(),archive:e.archive,expectedDigest:e.archiveDigest};return {r:applied(await writer.import(q)),q};}
const checkHead=r=>v=>assert.equal(v.head,r.head);const checkRestore=e=>v=>{assert.equal(v.verified,'Replay');assert.equal(v.archiveDigest,e.archiveDigest);assert.ok(v.archive===e.archive);};
const makeCreate=id=>({key:randomUUID(),genesis:exampleGenesis(),metadata:{id,label:id}});
const assertList=n=>r=>assert.equal(r.items.length,n);
try{
  assert.equal(admin('SELECT count(*) FROM gf_lab.schema_migration;'),'6');
  admin(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${workspace}','GF-E1'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${principal}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${workspace}','${principal}',true,true,true,true,true); COMMIT;`);
  const meta=admin("SELECT json_build_object('version',version(),'settings',(SELECT json_object_agg(name,setting) FROM pg_settings WHERE name IN ('shared_buffers','work_mem','max_connections','effective_cache_size','statement_timeout','lock_timeout','fsync','synchronous_commit','jit','track_io_timing')),'db',current_database());");record('environment',{node:process.version,postgres:JSON.parse(meta),pool_max:8,platform:process.platform,arch:process.arch});console.log('E1_ENV '+meta);
  const small=history(2,'e1-small'),s=await imported(small.exported);admin('ANALYZE;');
  await measure('list_catalog_1',100,1,()=>reader.list({}),assertList(1),{warmup:5,plans:true});
  const targets=[];await batch(256,4,async i=>{const q=makeCreate('e1-cat-'+String(i).padStart(4,'0')),r=applied(await writer.create(q));targets[i]=r;return true;});
  const h32=history(32,'e1-h32'),h256=history(256,'e1-h256'),b2048=operationBoundary(),near=byteBoundary();
  const archives=[['2',small.exported,s],['32',h32.exported,await imported(h32.exported)],['256',h256.exported,await imported(h256.exported)],['2048',b2048.final,await imported(b2048.final)],['near16m',near.final,await imported(near.final)]];
  admin('ANALYZE;');const counts=JSON.parse(admin("SELECT json_build_object('scenarios',(SELECT count(*) FROM gf_lab.scenario),'steps',(SELECT count(*) FROM gf_lab.scenario_step),'nodes',(SELECT count(*) FROM gf_lab.event_node),'receipts',(SELECT count(*) FROM gf_lab.request_receipt));"));record('cardinality',counts);console.log('E1_CARDINALITY '+JSON.stringify(counts));assert.equal(counts.scenarios,261);
  await measure('list_catalog_261',100,1,()=>reader.list({}),assertList(50),{warmup:5,plans:true});
  await measure('list_keyset_261',100,1,()=>reader.list({after:'e1-cat-0127'}),assertList(50),{warmup:5,plans:true});
  // Comparación de conexiones nuevas (no disco frío): pool nuevo por solicitud, misma instancia.
  await measure('head_new_connection',20,1,async()=>{const p=new pg.Pool({...readerConfig({...env,GF_POSTGRES_POOL_MAX:'1'}),port,application_name:'gf-e1-cold-connection'});p.on('error',()=>{});try{return await createReader(instrument(p),workspace,principal).head(s.r.scenarioId);}finally{await p.end();}},checkHead(s.r));
  for(const c of [1,4,8,16])await measure('head_c'+c,100,c,()=>reader.head(s.r.scenarioId),checkHead(s.r),{warmup:5,plans:c===1});
  const assertion=token();await measure('gateway_head_c1',100,1,()=>gateway.execute({assertion,workspace,action:'head',args:[s.r.scenarioId]}),checkHead(s.r),{warmup:5});
  await measure('denied_head_c1',100,1,async()=>{try{await createReader(instrument(rp),workspace,'e1-denied').head(s.r.scenarioId);}catch(e){assert.ok(e instanceof AuthorityDenied);return true;}return false;},v=>assert.equal(v,true),{warmup:5});
  await measure('receipt_c1',100,1,()=>reader.receipt(s.q.key),v=>assert.deepEqual(v.response,s.r),{warmup:5,plans:true,capability:'own-receipt'});
  for(const [label,e,{r}] of archives){
    console.log('E1_ARCHIVE '+JSON.stringify({label,operations:r.operationCount,bytes:Buffer.byteLength(e.archive)}));record('archive',{label,operations:r.operationCount,bytes:Buffer.byteLength(e.archive)});
    await measure('inspect_'+label,100,1,()=>reader.inspect(r.scenarioId,pin(r)),v=>assert.equal(v.header.head,r.head),{warmup:3,plans:true});
    await measure('history_'+label,label==='near16m'?10:100,1,()=>reader.history(r.scenarioId,pin(r),{after:0,pageSize:50}),v=>assert.equal(v.items.length,Math.min(50,r.operationCount)),{warmup:2,plans:true});
    await measure('restore_'+label,label==='2'?100:label==='32'?100:label==='256'?30:10,1,()=>reader.restore(r.scenarioId,pin(r)),checkRestore(e),{warmup:1,plans:true});
  }
  const createdGroups=[];for(const c of [1,4,8]){const qs=Array.from({length:100},(_,i)=>makeCreate(`e1-create-${c}-${i}`)),group=[];await measure('create_c'+c,100,c,async i=>{const r=applied(await writer.create(qs[i]));group[i]=r;return r;},applied);createdGroups.push(group);}
  // Todas las aplicaciones empiezan con 0 operaciones y actúan sobre ramas distintas;
  // mismo sucesor deduplicado, sin variar longitud del historial en la muestra.
  const initial=history(0,'e1-op-base').scenario,op=valuationOperation(initial,1);
  for(const [j,c] of [1,4,8].entries()){
    const group=createdGroups[j],requests=group.map(r=>({key:randomUUID(),scenarioId:r.scenarioId,expected:pin(r),operation:op}));
    await measure('apply_shared_successor_c'+c,100,c,i=>writer.apply(requests[i]),applied);
    for(const [i,q] of requests.entries()){const rec=await reader.receipt(q.key);assert.equal(rec.response.operationCount,1);assert.equal(rec.response.scenarioId,group[i].scenarioId);}
  }
  // Contención real sobre una misma clave: las 100 solicitudes recuperan un solo efecto por par.
  const pairs=Array.from({length:50},(_,i)=>makeCreate('e1-samekey-'+i)),out=new Map();
  await measure('same_key_pairs_c8',100,8,async i=>{const p=Math.floor(i/2),r=applied(await writer.create(pairs[p]));const prev=out.get(p);if(prev)assert.deepEqual(r,prev);else out.set(p,r);return r;},applied);
  assert.equal(out.size,50);assert.equal(new Set([...out.values()].map(r=>r.scenarioId)).size,50);
  assert.equal(admin("SELECT count(*) FROM gf_lab.scenario WHERE visible_id LIKE 'e1-samekey-%';"),'50');
  // Misma fila, claves distintas, versión fijada. 16 pares independientes; un efecto por par.
  const pairRows=targets.slice(240),pairRequests=pairRows.flatMap(r=>[0,1].map(()=>({key:randomUUID(),scenarioId:r.scenarioId,expected:pin(r),operation:op}))),outcomes=new Map();
  await measure('same_row_pairs_c8',32,8,async i=>{const v=await writer.apply(pairRequests[i]);outcomes.set(i,v);return v;},v=>assert.ok(v.status==='Applied'||v.status==='Rejected'&&v.reason==='stale_scenario'));
  for(let i=0;i<pairRows.length;i++){assert.deepEqual([outcomes.get(2*i).status,outcomes.get(2*i+1).status].sort(),['Applied','Rejected']);assert.equal((await reader.head(pairRows[i].scenarioId)).operationCount,1);}
  const final=JSON.parse(admin("SELECT json_build_object('scenarios',(SELECT count(*) FROM gf_lab.scenario),'steps',(SELECT count(*) FROM gf_lab.scenario_step),'nodes',(SELECT count(*) FROM gf_lab.event_node),'receipts',(SELECT count(*) FROM gf_lab.request_receipt),'dbstats',(SELECT row_to_json(x) FROM (SELECT blks_read,blks_hit,temp_files,temp_bytes,deadlocks FROM pg_stat_database WHERE datname=current_database()) x));"));record('final',{...final,cases:cases.size,event_loop_delay_ms:{p95:eventLoop.percentile(95)/1e6,p99:eventLoop.percentile(99)/1e6},memory:process.memoryUsage()});console.log('E1_FINAL '+JSON.stringify({...final,cases:cases.size}));console.log('PASS E1 medición y controles de efectos');
}catch(e){console.error('E1_ERROR '+JSON.stringify({name:e.name,code:e.code??null,message:e.message?.slice(0,200)}));process.exitCode=1;}finally{eventLoop.disable();await Promise.all([rp.end(),wp.end()]);}
