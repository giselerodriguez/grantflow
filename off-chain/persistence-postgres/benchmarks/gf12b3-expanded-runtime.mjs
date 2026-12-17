// Extensión experimental del orquestador baseline, preservado byte a byte.
// Mismo instrumento de medición y PG; sólo cambian escenarios y cliente.
// Exclusivamente contenedor de laboratorio creado por benchmark-financial-baseline.py.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {monitorEventLoopDelay,performance} from 'node:perf_hooks';
import pg from 'pg';
import {provider,freePort,read} from '../../institutional-http/tests/provider-fixture.mjs';
import {createInstitutionalServer} from '../../institutional-http/server.mjs';
import {createFinancialTelemetry} from '../../observability/financial-telemetry.mjs';
import {createFinancialSessionGateway,financialRoutes} from '../../settlement-postgres/session-gateway-v2.mjs';
import {validateFinancialPool} from '../../settlement-postgres/session-transaction.mjs';
import {institutionalPrincipal} from '../institutional-gateway.mjs';
import {encodeCanonical} from '../codec.mjs';
import {createComputeExecutor} from '../compute-executor.mjs';
import {funding,checkFixture} from './gf12b3-baseline-fixture.mjs';
import {denseFixture,denseFunding,actor,subject,fixture,op,planningRequest,partitionGroups,partitionSteps} from './gf12b3-expanded-fixture.mjs';
const computeMode=process.env.GF_BENCH_FINANCIAL_COMPUTE??'direct';
assert(['direct','worker'].includes(computeMode),'benchmark compute mode');
const planningObservation=process.env.GF_BENCH_FINANCIAL_OBSERVATION??'object';
assert(['object','text'].includes(planningObservation),'benchmark observation format');
assert(computeMode==='worker'||planningObservation==='object','text requires worker');
const input=JSON.parse(readFileSync(0,'utf8'));
assert(/^grantflow-fin10c-[0-9a-f]{32}$/.test(input.container));
assert(['dense','partition','history','integrated'].includes(input.mode));
assert(Number.isInteger(input.port)&&input.port>0&&input.port<=65535);
assert.equal(input.database,'grantflow_fin_test');
if(input.mode==='integrated'){assert(['control','final'].includes(input.variant));assert.equal(computeMode,input.variant==='final'?'worker':'direct');assert.equal(planningObservation,'object');}
assert.equal(input.reader,'b1_shared_reader');assert.equal(input.writer,'b1_shared_writer');assert.equal(input.admin,'b1_identity_admin');
const cfg={host:'127.0.0.1',port:input.port,database:input.database,max:4,connectionTimeoutMillis:3000,statement_timeout:15000,lock_timeout:3000,idle_in_transaction_session_timeout:10000};
const pools=Object.fromEntries(['reader','writer','admin'].map(k=>[k,new pg.Pool({...cfg,user:input[k],password:input.passwords[k],application_name:'gf-bench-'+k,options:`-c search_path=pg_catalog -c row_security=on -c default_transaction_read_only=${k==='reader'?'on':'off'}`})]));
for(const pool of Object.values(pools))pool.on('error',()=>{});
const clientFile=fileURLToPath(new URL('./gf12b3-expanded-client.mjs',import.meta.url));
const emit=(tag,x)=>console.log(tag+' '+JSON.stringify(x));
function sql(query){const p=spawnSync('docker',['exec','-i',input.container,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d',input.database],{input:query,encoding:'utf8',timeout:30000,maxBuffer:16*1024*1024});if(p.status!==0)throw Error('stats sql failed');return p.stdout.trim();}
function pgStats(){
 const rows=JSON.parse(sql(`SELECT coalesce(jsonb_agg(jsonb_build_object('queryId',queryid::text,'top',toplevel,'query',left(query,500),'calls',calls,'rowsReturnedOrAffected',rows,'execMs',total_exec_time,'hits',shared_blks_hit,'reads',shared_blks_read,'dirtied',shared_blks_dirtied,'tempRead',temp_blks_read,'tempWritten',temp_blks_written,'walBytes',wal_bytes) ORDER BY total_exec_time DESC),'[]'::jsonb) FROM public.pg_stat_statements WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database()) AND (NOT toplevel OR userid IN (SELECT oid FROM pg_roles WHERE rolname IN ('${input.reader}','${input.writer}'))) AND query NOT LIKE 'SELECT pg_stat_statements_reset%';`));
 const sums=rs=>Object.fromEntries(['calls','rowsReturnedOrAffected','hits','reads','dirtied','tempRead','tempWritten','walBytes'].map(k=>[k,rs.reduce((a,r)=>a+Number(r[k]),0)]));
 const nested=rows.filter(x=>!x.top),top=rows.filter(x=>x.top),dealloc=Number(sql('SELECT dealloc FROM public.pg_stat_statements_info;'));
 assert.equal(dealloc,0,'pg_stat_statements evictions');return {top:sums(top),nested:sums(nested),distinctTop:top.length,distinctNested:nested.length,dealloc,topStatements:top.slice(0,15),nestedStatements:nested.slice(0,30)};
}
function runClient(c){return new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,[clientFile],{stdio:['pipe','pipe','pipe']});let out='',err='',done=false;
 const timeout=setTimeout(()=>{child.kill('SIGKILL');},180000);
 function fail(e){if(!done){done=true;clearTimeout(timeout);reject(e);}}
 child.on('error',()=>fail(Error('client spawn')));child.stdin.on('error',()=>fail(Error('client stdin')));
 child.stdout.on('data',x=>{out+=x;if(out.length>16*1024*1024)child.kill('SIGKILL');});child.stderr.on('data',x=>{if(err.length<1000)err+=x;});
 child.on('close',code=>{if(done)return;clearTimeout(timeout);if(code!==0){const msg=err.match(/client phase [A-Za-z-]+ (?:runtime|assertion)/)?.[0]??'client failed';fail(Error(msg));return;}try{const data=JSON.parse(out);done=true;resolve(data);}catch{fail(Error('client output'));}});
 child.stdin.end(encodeCanonical(c));
});}
const WARM=10,N=200,PROBE=20;
let p,app,compute,telemetry=null,step='start',origin,cookies={};
const now=async()=>BigInt((await pools.reader.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::text AS now')).rows[0].now);
const call=async(who,action,args,status=200,scope='W')=>{const r=await fetch(origin+`/api/financial/v2/workspaces/${scope}/${action}`,{method:'POST',signal:AbortSignal.timeout(20000),headers:{Cookie:cookies[who],Origin:origin,'Content-Type':'application/json'},body:encodeCanonical(args)});const v=await read(r);assert.equal(r.status,status);return v;};
const operational=(who,kind,command)=>call(who,'executeOperational',op(kind,command));
// Sólo final integrado: pérdida de respuesta DESPUÉS de COMMIT real, activación dirigida.
let recoveryTracking=false,faultArmed=false,faultLost=0,faultDiscarded=0,faultMutations=0;
const faultWriter={async connect(){const c=await pools.writer.connect();if(!recoveryTracking)return c;let target=false;return {
 on:(...a)=>c.on(...a),removeListener:(...a)=>c.removeListener(...a),release:destroy=>{if(target&&destroy)faultDiscarded++;c.release(destroy);},
 async query(q,args){if(q.includes('gf_fin.apply_partition(')){const x=JSON.parse(args[0]);if(x.manifest.projectId==='BENCH-RECOVERY-32'&&x.index==='0'){faultMutations++;target=faultArmed;}}
  const r=await c.query(q,args);if(target&&q==='COMMIT'){assert(faultArmed);faultArmed=false;faultLost++;throw Error('injected_lost_commit_response');}return r;}
};}};

const admin=(name,args)=>pools.admin.query(`SELECT gf_fin.admin_${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})`,args);
async function provision(subject,grants){const principal=institutionalPrincipal(p.issuer,subject);await admin('set_principal',[principal,true]);await admin('set_membership',[principal,'U1',true]);for(const [c,a] of grants)await admin('issue_grant',[principal,'U1','W',c,a]);}
async function login(subject,old=''){const a=await fetch(origin+'/auth/login',{redirect:'manual',headers:{Cookie:old}});assert.equal(a.status,303);const pending=a.headers.getSetCookie()[0].split(';')[0];const b=await fetch(p.authorize(a.headers.get('location'),subject),{redirect:'manual',headers:{Cookie:[pending,old].filter(Boolean).join('; ')}});assert.equal(b.status,303);return b.headers.getSetCookie()[1].split(';')[0];}
async function refresh(){cookies={main:await login('user-a',cookies.main),funder:await login('user-funder',cookies.funder),approver:await login('user-approver',cookies.approver)};}
async function seed(n,project,settlements=0){step='seed-'+n;const f=fixture(n,project,await now()-1000n,{settlements});checkFixture(f,await now());assert.equal((await operational('main','openProject',f.opening)).status,'Configured');assert.equal((await operational('main','configureTerms',f.config)).status,'Configured');const at=await now(),{proof,command}=funding(f,at);assert.equal((await operational('main','accreditIncome',proof)).status,'Accredited');const a=await call('funder','applyIncome',[command]);assert.equal(a.status,'Accounted');assert.equal(a.successor,'1');const c=await call('main','readCapital',['W',project]);assert.equal(c.capital,f.amount.toString());assert.equal(c.remaining,f.amount.toString());return f;}
const baseConfig=()=>({origin,cookies,periodMs:PROBE});
async function warm(c){await runClient({...baseConfig(),...c,count:WARM});}
function stageSummary(h){return {count:h.count,meanMs:h.count?h.sumMs/h.count:null,maxMs:h.maxMs,buckets:h.buckets};}
async function phase(name,c,{metrics=true}={}){
 step=name;console.log('GF_EXPANDED_START '+name);await refresh();
 // Se aísla la estadística acumulada de esta fase: preparación y calentamiento excluidos.
 sql('SELECT public.pg_stat_statements_reset();');telemetry=metrics?createFinancialTelemetry(Object.keys(financialRoutes)):null;
 const loop=monitorEventLoopDelay({resolution:20});loop.enable();const cpu=process.cpuUsage(),elu=performance.eventLoopUtilization(),rss0=process.memoryUsage().rss;
 let result,ev;try{result=await runClient({...baseConfig(),...c});const d=performance.eventLoopUtilization(elu),u=process.cpuUsage(cpu);ev={resolutionMs:20,samples:Number(loop.count),p95Ms:loop.count>=20?loop.percentile(95)/1e6:null,p99Ms:loop.count>=200?loop.percentile(99)/1e6:null,maxMs:loop.count?loop.max/1e6:null,utilization:d.utilization,cpuUserMs:u.user/1000,cpuSystemMs:u.system/1000,rssBeforeBytes:rss0,rssAfterBytes:process.memoryUsage().rss,maxRssProcessKiB:process.resourceUsage().maxRSS};}finally{loop.disable();}
 const snap=telemetry?.snapshot();telemetry=null;
 if(snap){assert.equal(Object.values(snap.routes).reduce((n,r)=>n+r.requests,0),result.requests,'telemetry coverage');for(const [k,r] of Object.entries(snap.routes)){const calls=k==='public'?0:k==='session'?6:7;assert.equal(r.sqlCalls,calls*r.status['2xx'],k+' SQL count');assert.equal(r.connectionsDiscarded,0,k+' unexpected discard');assert.equal(r.status['4xx'],0);assert.equal(r.status.noResponse,0);if(c.rate){assert.equal(r.status['5xx'],r.outcome.busy);}else assert.equal(r.status['5xx'],0);}}
 if(c.rate){for(const k of ['public','session']){const x=result.schedule[k];assert.equal(x.slots,x.sent+x.droppedLate+x.droppedFull);assert.equal(x.sent,Object.entries(result.series).filter(([name])=>name.startsWith(k+':')).reduce((sum,[,v])=>sum+v.n,0));}}
 const stat=pgStats();
 emit('GF_EXPANDED_HTTP',{name,metrics,client:result,eventLoop:ev,server:snap?{boundsMs:snap.boundsMs,routes:Object.fromEntries(Object.entries(snap.routes).map(([k,r])=>[k,{...r,stages:Object.fromEntries(Object.entries(r.stages).map(([s,h])=>[s,stageSummary(h)]))}]))}:null});
 emit('GF_EXPANDED_SQL',{name,requests:result.requests,...stat});
 return result;
}
async function seedDense(n,m,project){
 const f=denseFixture(n,m,project,await now()-1000n);step='dense-seed-'+n;
  assert.equal((await operational('main','openProject',f.opening)).status,'Configured');assert.equal((await operational('main','configureTerms',f.config)).status,'Configured');
  for(let i=0;i<m;i++){
   const who=i?'funder-'+i:'funder';if(i){if(n===64||i>=4||input.mode==='integrated')await provision(subject(i),[['Write',actor(i)],['Consent',actor(i)]]);cookies[who]=await login(subject(i));}
   const {proof,command}=denseFunding(f,i,await now());assert.equal((await operational('main','accreditIncome',proof)).status,'Accredited');assert.equal((await call(who,'applyIncome',[command])).status,'Accounted');
  }
 return f;
}
async function dense(){
 await phase('rate-idle-control',{mode:'rate-idle',rate:true,durationMs:6000});
 for(const [n,m] of [[64,4],[128,16]]){
  const project=`BENCH-DENSE-${n}-${m}`,f=await seedDense(n,m,project);
  const r={mode:'fixed',name:'readPlanning',action:'readPlanning',args:['W',project],expectedNeeds:n,expectedFunders:m,count:N};await warm(r);await phase(`dense-read-${n}-${m}`,r);
  const q=planningRequest(f,await now()),p={mode:'fixed',name:'prepareAllocation',action:'prepareAllocation',args:[q],expectedStatus:'Unsupported',expectedReason:'atomic_line_limit',expectedTotal:BigInt(n),expectedPairs:n*m,count:N};await warm(p);await phase(`dense-prepare-${n}-${m}`,{...p,rate:true});
  const end=await call('main','readCapital',['W',project]);assert.equal(end.head,String(m));assert.equal(end.remaining,String(n));assert.equal(end.disbursed,'0');emit('GF_EXPANDED_ORACLE',{project,needs:n,funders:m,eligiblePairs:n*m,capital:end.capital,head:end.head,remaining:end.remaining});
 }
}
async function partition(){
 for(const n of [64,256]){
  const f=await seed(n,'BENCH-PART-'+n),project=f.opening.projectId,groups=partitionGroups(f),request=planningRequest(f,await now());
  const p={mode:'fixed',name:'preparePartitionedAllocation',action:'preparePartitionedAllocation',args:[request,groups],expectedStatus:'PreparedPartitionableProposal',expectedTotal:BigInt(n),expectedChildren:n/16,count:N};await warm(p);await phase('partition-prepare-'+n,{...p,rate:true});
  // Propuesta nueva justo antes de los efectos; ningún lock sobrevive a la planificación.
  const proposal=await call('main','preparePartitionedAllocation',[planningRequest(f,await now()),groups]);assert.equal(proposal.status,'PreparedPartitionableProposal');assert.equal(proposal.plan.total,BigInt(n));
  const steps=partitionSteps(proposal.manifest,1);await phase('partition-apply-'+n,{mode:'steps',steps});
  const progress=await call('main','readPartitionProgress',['W',project,proposal.planId]);assert.equal(progress.planId,proposal.planId);assert.deepEqual(progress.manifest,proposal.manifest);assert.equal(progress.applied.length,n/16);assert.deepEqual(progress.applied.map(x=>x.index),Array.from({length:n/16},(_,i)=>String(i)));
  const c=await call('main','readCapital',['W',project]);assert.equal(c.capital,String(n));assert.equal(c.disbursed,String(n));assert.equal(c.recognized,String(6*n));assert.equal(c.remaining,'0');assert.equal(c.head,String(1+n/16));assert.equal(c.returned,'0');emit('GF_EXPANDED_ORACLE',{project,lines:n,children:n/16,capital:c.capital,disbursed:c.disbursed,recognized:c.recognized,remaining:c.remaining});
 }
}
async function history(){
 const f=await seed(1,'BENCH-HISTORY',1),project=f.opening.projectId;
 const expire={workspaceId:'W',projectId:project,executorId:'executor'},key=op('expireConsents',expire);assert.equal((await call('main','executeOperational',key)).status,'ExpiredBatch');
 const samples=async n=>{await phase('history-reconcile-'+n,{mode:'fixed',name:'reconcileOperational',action:'reconcileOperational',args:key,expectedStatus:'Confirmed',count:N});await phase('history-read-'+n,{mode:'fixed',name:'readCapital',action:'readCapital',args:['W',project],expectedHead:1,count:N});await phase('history-expire-'+n,{mode:'expire',name:'expireConsents',action:'executeOperational',command:expire,expectedStatus:'ExpiredBatch',count:50});};
 await samples(0);
 for(const [start,count] of [[0,512],[512,512],[1024,512],[1536,512]]){
  const dbNow=await now(),offset=Number(dbNow)-Date.now();await phase('history-grow-'+(start+count),{mode:'history',fixture:f,start,count,clockOffset:offset,minAt:dbNow});
  const rows=JSON.parse(sql("SELECT jsonb_build_object('consents',count(*),'cancelled',count(*) FILTER (WHERE retired_reason='Cancelled'),'pending',count(*) FILTER (WHERE retired_reason IS NULL AND used_at IS NULL)) FROM gf_fin.consent WHERE workspace_id='W' AND project_id='BENCH-HISTORY';"));assert.deepEqual(rows,{consents:start+count,cancelled:start+count,pending:0});
  const c=await call('main','readCapital',['W',project]);assert.equal(c.remaining,'1');assert.equal(c.disbursed,'0');assert.equal(c.head,'1');emit('GF_EXPANDED_ORACLE',{project,...rows,remaining:c.remaining,head:c.head});
  if(start+count===512||start+count===2048){emit('GF_EXPANDED_HISTORY_STORAGE',JSON.parse(sql("SELECT jsonb_object_agg(relname,jsonb_build_object('heapBytes',pg_relation_size(relid),'indexBytes',pg_indexes_size(relid),'totalBytes',pg_total_relation_size(relid),'deadEstimate',n_dead_tup,'vacuum',vacuum_count,'autovacuum',autovacuum_count)) FROM pg_stat_user_tables WHERE schemaname='gf_fin' AND relname IN ('consent','operational_receipt','version_evidence');")));await samples(start+count);}
 }
}

async function integrated(){
 const dense=await seedDense(128,16,'BENCH-DENSE-128-16');
 const hist=await seed(1,'BENCH-HISTORY',1),hp=hist.opening.projectId;
 const part=await seed(256,'BENCH-PART-256'),pp=part.opening.projectId;
 const expire={workspaceId:'W',projectId:hp,executorId:'executor'};
 const expired={status:'ExpiredBatch',expired:0,pending:0,externalTransfer:false};
 // 512 registros y cancelaciones reales, excluidos de los tiempos medidos.
 const dbNow=await now();await runClient({...baseConfig(),mode:'history',fixture:hist,start:0,count:512,clockOffset:Number(dbNow)-Date.now(),minAt:dbNow});
 const historyRows=JSON.parse(sql("SELECT jsonb_build_object('consents',count(*),'cancelled',count(*) FILTER (WHERE retired_reason='Cancelled'),'pending',count(*) FILTER (WHERE retired_reason IS NULL AND used_at IS NULL)) FROM gf_fin.consent WHERE workspace_id='W' AND project_id='BENCH-HISTORY';"));
 assert.deepEqual(historyRows,{consents:512,cancelled:512,pending:0});
 emit('GF_INTEGRATED_HISTORY',historyRows);
 await phase('integrated-idle',{mode:'rate-idle',rate:true,durationMs:6000});
 // Calentamiento idéntico, separado de la medición. Nuevas identidades por expiración.
 const denseSpec={name:'prepareAllocation',action:'prepareAllocation',args:[planningRequest(dense,await now())],who:'main',expectedStatus:'Unsupported',expectedReason:'atomic_line_limit',expectedTotal:128n,expectedPairs:2048};
 await warm({...denseSpec,mode:'fixed'});
 const proposal=await call('main','preparePartitionedAllocation',[planningRequest(part,await now()),partitionGroups(part)]);
 assert.equal(proposal.status,'PreparedPartitionableProposal');assert.equal(proposal.plan.total,256n);assert.equal(proposal.partitions.length,16);
 const childSteps=partitionSteps(proposal.manifest,1);
 await phase('integrated-partition',{mode:'steps',rate:true,steps:childSteps});
 const progress=await call('main','readPartitionProgress',['W',pp,proposal.planId]);assert.equal(progress.planId,proposal.planId);assert.deepEqual(progress.manifest,proposal.manifest);assert.deepEqual(progress.applied.map(x=>x.index),Array.from({length:16},(_,i)=>String(i)));
 const partCapital=await call('main','readCapital',['W',pp]);assert.equal(partCapital.capital,'256');assert.equal(partCapital.disbursed,'256');assert.equal(partCapital.recognized,'1536');assert.equal(partCapital.remaining,'0');assert.equal(partCapital.head,'17');assert.equal(partCapital.returned,'0');
 emit('GF_INTEGRATED_PARTITION',{children:16,capital:'256',disbursed:'256',recognized:'1536',remaining:'0',head:'17'});
 const last=childSteps.at(-1);const recovered=await call('main','reconcileMutation',['W','applyPartition',last.args]);assert.equal(recovered.status,'Confirmed');assert.equal(recovered.receipt.successor,'17');assert.equal(recovered.receipt.externalTransfer,false);
 // 200 ciclos mixtos: una solicitud pesada admitida por vez, probes a tasa abierta.
 denseSpec.args=[planningRequest(dense,await now())];const steps=[];
 for(let i=0;i<N;i++){const key=op('expireConsents',expire);steps.push(denseSpec,{name:'expireConsents',action:'executeOperational',args:key,who:'main',expectedStatus:'ExpiredBatch',expectedExpired:0},{name:'reconcileOperational',action:'reconcileOperational',args:key,who:'main',expectedStatus:'Confirmed',expectedReceipt:expired});}
 await phase('integrated-mixed',{mode:'steps',rate:true,steps});
 // Saturación con operaciones de identidad única. Sin reenviar ninguna solicitud.
 const waveSteps=Array.from({length:N},()=>({name:'expireConsents',action:'executeOperational',args:op('expireConsents',expire),who:'main',expectedStatus:'ExpiredBatch',expectedExpired:0}));
 const wave=await phase('integrated-saturation',{mode:'waves',rate:true,width:4,steps:waveSteps});
 assert.equal(wave.dispositions.length,N);assert(wave.dispositions.every(x=>x===200||x===503));const admitted=wave.dispositions.filter(x=>x===200).length;assert(admitted>0&&admitted<N);
 for(let i=0;i<N;i++){const v=await call('main','reconcileOperational',waveSteps[i].args);assert.deepEqual(v,wave.dispositions[i]===200?{status:'Confirmed',receipt:expired}:{status:'NotObserved'});}
 const h=await call('main','readCapital',['W',hp]),d=await call('main','readCapital',['W',dense.opening.projectId]);assert.equal(h.head,'1');assert.equal(h.remaining,'1');assert.equal(h.disbursed,'0');assert.equal(d.head,'16');assert.equal(d.remaining,'128');assert.equal(d.disbursed,'0');
 emit('GF_INTEGRATED_ORACLE',{admitted,busy:N-admitted,confirmed:admitted,notObserved:N-admitted,historyRemaining:h.remaining,denseRemaining:d.remaining,historyHead:h.head,denseHead:d.head});
 if(input.variant==='final')await integratedRecovery();
}
async function integratedRecovery(){
 step='integrated-recovery';
 const f=await seed(32,'BENCH-RECOVERY-32'),project=f.opening.projectId;
 const proposal=await call('main','preparePartitionedAllocation',[planningRequest(f,await now()),partitionGroups(f)]);assert.equal(proposal.status,'PreparedPartitionableProposal');assert.equal(proposal.partitions.length,2);
 const steps=partitionSteps(proposal.manifest,1),first=steps[2];
 for(const s of steps.slice(0,2))assert.equal((await call(s.who,s.action,s.args)).status,'Consented');
 const lookup=['W','applyPartition',first.args];assert.deepEqual(await call('main','reconcileMutation',lookup),{status:'NotObserved'});
 recoveryTracking=true;faultArmed=true;assert.equal((await call('main',first.action,first.args,503)).error,'commit_outcome_unknown');assert.equal(faultLost,1);assert.equal(faultDiscarded,1);assert.equal(faultMutations,1);assert(!faultArmed);
 const result=await call('main','reconcileMutation',lookup);assert.equal(result.status,'Confirmed');assert.equal(result.receipt.successor,'2');assert.equal(result.receipt.externalTransfer,false);
 assert.deepEqual(await call('main','reconcileMutation',['W','applyPartition',[{...first.args[0],expectedHead:2n},first.args[1]]]),{status:'Conflict'});
 assert.equal((await call('main','reconcileMutation',lookup,403,'W2')).error,'authority_denied');
 for(const s of steps.slice(3))assert.equal((await call(s.who,s.action,s.args)).status,s.expectedStatus);
 const c=await call('main','readCapital',['W',project]);assert.equal(c.head,'3');assert.equal(c.remaining,'0');assert.equal(c.disbursed,'32');assert.equal(c.recognized,'192');
 const principal=institutionalPrincipal(p.issuer,'user-a');await admin('revoke_grant',[principal,'W','OwnReceipt','workspace']);await call('main','reconcileMutation',lookup,403);
 await admin('set_principal',[principal,false]);await provision('user-a',[['Configure','promoter'],['Read','workspace'],['Execute','executor'],['OwnReceipt','workspace'],['Accredit','source']]);await call('main','reconcileMutation',lookup,403);cookies.main=await login('user-a');assert.deepEqual(await call('main','reconcileMutation',lookup),result);assert.equal(faultMutations,1);
 emit('GF_INTEGRATED_RECOVERY',{commitLost:faultLost,discarded:faultDiscarded,mutationCalls:faultMutations,confirmed:true,conflict:true,wrongScopeDenied:true,revocationDenied:true,oldEpochDenied:true,restoredReceipt:true,head:c.head,disbursed:c.disbursed,recognized:c.recognized});
}

try{
 // No se usa configuración de producción, ni se abre el admin al servidor HTTP.
 step='preflight';
 if(input.mode==='integrated'&&input.variant==='final'){
  sql('GRANT SELECT ON gf_fin.project TO b1_shared_reader;');
  try{await assert.rejects(()=>validateFinancialPool(pools.reader,'reader'),e=>e?.constructor?.name==='AuthorityDenied');}finally{sql('REVOKE SELECT ON gf_fin.project FROM b1_shared_reader;');}
  emit('GF_INTEGRATED_PREFLIGHT_NEGATIVE',{directTableGrantDenied:true});
 }
 await validateFinancialPool(pools.reader,'reader');await validateFinancialPool(pools.writer,'writer',{recovery:true,operational:true});if(input.mode==='integrated')emit('GF_INTEGRATED_PREFLIGHT',{reader:true,writer:true,recovery:true,operational:true});p=await provider();origin=`http://127.0.0.1:${await freePort()}`;const oidc=await p.adapter(origin);
 await provision('user-a',[['Configure','promoter'],['Read','workspace'],['Execute','executor'],['OwnReceipt','workspace'],['Accredit','source']]);await provision('user-funder',[['Write','uni'],['Consent','uni']]);await provision('user-approver',[['Consent','auth']]);
 if(computeMode==='worker')compute=createComputeExecutor({profile:'financial',size:1});
 app=createInstitutionalServer({origin,oidc,financial:createFinancialSessionGateway({issuer:p.issuer,readerPool:pools.reader,writerPool:input.mode==='integrated'&&input.variant==='final'?faultWriter:pools.writer,recovery:true,operational:true,compute:compute??null,planningObservation}),telemetry:{begin:()=>telemetry?.begin()}});await app.listen();await refresh();
 emit('GF_EXPANDED_RUNTIME',{mode:input.mode,computeMode,planningObservation,node:process.version,poolMax:cfg.max,heavyAdmission:1,lightAdmission:8,samples:N,warm:WARM,clientModel:'closed-loop financial; scheduled public/session probes 50/s each, cap 4 pending per route, drops explicit',utilityTracked:false,...(input.mode==='integrated'?{variant:input.variant}: {})});
 await ({dense,partition,history,integrated})[input.mode]();console.log('PASS 12B.3 EXPANDED '+input.mode+'; medición local, no aceptación productiva');
}catch(e){const sub=e.message?.match(/client phase [A-Za-z-]+ (?:assertion|runtime)/)?.[0]??'';console.error('FAIL EXPANDED '+step+' '+(e.name==='AssertionError'?'assertion':'runtime')+' '+sub);process.exitCode=1;}finally{try{await app?.close();}finally{await compute?.close();await p?.close();await Promise.allSettled(Object.values(pools).map(x=>x.end()));}}
