// Orquestador de ensayo: servidor HTTP real + pg real. Cliente en proceso separado.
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
import {fixture,funding,order,consent,op,checkFixture} from './gf12b3-baseline-fixture.mjs';
const input=JSON.parse(readFileSync(0,'utf8'));
assert(/^grantflow-fin10c-[0-9a-f]{32}$/.test(input.container));
assert(['http','planning','settlement'].includes(input.mode));
assert(Number.isInteger(input.port)&&input.port>0&&input.port<=65535);
assert.equal(input.database,'grantflow_fin_test');
assert.equal(input.reader,'b1_shared_reader');assert.equal(input.writer,'b1_shared_writer');assert.equal(input.admin,'b1_identity_admin');
const cfg={host:'127.0.0.1',port:input.port,database:input.database,max:4,connectionTimeoutMillis:3000,statement_timeout:15000,lock_timeout:3000,idle_in_transaction_session_timeout:10000};
const pools=Object.fromEntries(['reader','writer','admin'].map(k=>[k,new pg.Pool({...cfg,user:input[k],password:input.passwords[k],application_name:'gf-bench-'+k,options:`-c search_path=pg_catalog -c row_security=on -c default_transaction_read_only=${k==='reader'?'on':'off'}`})]));
for(const pool of Object.values(pools))pool.on('error',()=>{});
const clientFile=fileURLToPath(new URL('./gf12b3-baseline-client.mjs',import.meta.url));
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
const WARM=10,N=200,PROBE=10;
let p,app,telemetry=null,step='start',origin,cookies={};
const now=async()=>BigInt((await pools.reader.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::text AS now')).rows[0].now);
const call=async(who,action,args)=>{const r=await fetch(origin+`/api/financial/v2/workspaces/W/${action}`,{method:'POST',signal:AbortSignal.timeout(20000),headers:{Cookie:cookies[who],Origin:origin,'Content-Type':'application/json'},body:encodeCanonical(args)});const v=await read(r);assert.equal(r.status,200);return v;};
const operational=(who,kind,command)=>call(who,'executeOperational',op(kind,command));
const admin=(name,args)=>pools.admin.query(`SELECT gf_fin.admin_${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})`,args);
async function provision(subject,grants){const principal=institutionalPrincipal(p.issuer,subject);await admin('set_principal',[principal,true]);await admin('set_membership',[principal,'U1',true]);for(const [c,a] of grants)await admin('issue_grant',[principal,'U1','W',c,a]);}
async function login(subject,old=''){const a=await fetch(origin+'/auth/login',{redirect:'manual',headers:{Cookie:old}});assert.equal(a.status,303);const pending=a.headers.getSetCookie()[0].split(';')[0];const b=await fetch(p.authorize(a.headers.get('location'),subject),{redirect:'manual',headers:{Cookie:[pending,old].filter(Boolean).join('; ')}});assert.equal(b.status,303);return b.headers.getSetCookie()[1].split(';')[0];}
async function refresh(){cookies={main:await login('user-a',cookies.main),funder:await login('user-funder',cookies.funder),approver:await login('user-approver',cookies.approver)};}
async function seed(n,project,settlements=0){step='seed-'+n;const f=fixture(n,project,await now()-1000n,{settlements});checkFixture(f,await now());assert.equal((await operational('main','openProject',f.opening)).status,'Configured');assert.equal((await operational('main','configureTerms',f.config)).status,'Configured');const at=await now(),{proof,command}=funding(f,at);assert.equal((await operational('main','accreditIncome',proof)).status,'Accredited');const a=await call('funder','applyIncome',[command]);assert.equal(a.status,'Accounted');assert.equal(a.successor,'1');const c=await call('main','readCapital',['W',project]);assert.equal(c.capital,f.amount.toString());assert.equal(c.remaining,f.amount.toString());return f;}
const baseConfig=()=>({origin,cookies,probeMs:PROBE});
async function warm(c){await runClient({...baseConfig(),...c,count:WARM});}
function stageSummary(h){return {count:h.count,meanMs:h.count?h.sumMs/h.count:null,maxMs:h.maxMs,buckets:h.buckets};}
async function phase(name,c,{metrics=true}={}){
 step=name;console.log('GF_BASELINE_START '+name);await refresh();
 // Se aísla la estadística acumulada de esta fase: preparación y calentamiento excluidos.
 sql('SELECT public.pg_stat_statements_reset();');telemetry=metrics?createFinancialTelemetry(Object.keys(financialRoutes)):null;
 const loop=monitorEventLoopDelay({resolution:20});loop.enable();const cpu=process.cpuUsage(),elu=performance.eventLoopUtilization(),rss0=process.memoryUsage().rss;
 let result,ev;try{result=await runClient({...baseConfig(),...c});const d=performance.eventLoopUtilization(elu),u=process.cpuUsage(cpu);ev={resolutionMs:20,samples:Number(loop.count),p95Ms:loop.count>=20?loop.percentile(95)/1e6:null,p99Ms:loop.count>=200?loop.percentile(99)/1e6:null,maxMs:loop.count?loop.max/1e6:null,utilization:d.utilization,cpuUserMs:u.user/1000,cpuSystemMs:u.system/1000,rssBeforeBytes:rss0,rssAfterBytes:process.memoryUsage().rss,maxRssProcessKiB:process.resourceUsage().maxRSS};}finally{loop.disable();}
 const snap=telemetry?.snapshot();telemetry=null;
 if(snap){assert.equal(Object.values(snap.routes).reduce((n,r)=>n+r.requests,0),result.requests,'telemetry coverage');for(const [k,r] of Object.entries(snap.routes)){const calls=k==='public'?0:k==='session'?6:7;assert.equal(r.sqlCalls,calls*r.status['2xx'],k+' SQL count');assert.equal(r.connectionsDiscarded,0,k+' unexpected discard');assert.equal(r.status['4xx'],0);assert.equal(r.status.noResponse,0);if(c.mode==='saturation'){assert.equal(r.status['5xx'],r.outcome.busy);}else assert.equal(r.status['5xx'],0);}}
 const stat=pgStats();
 emit('GF_BASELINE_HTTP',{name,metrics,client:result,eventLoop:ev,server:snap?{boundsMs:snap.boundsMs,routes:Object.fromEntries(Object.entries(snap.routes).map(([k,r])=>[k,{...r,stages:Object.fromEntries(Object.entries(r.stages).map(([s,h])=>[s,stageSummary(h)]))}]))}:null});
 emit('GF_BASELINE_SQL',{name,requests:result.requests,...stat});
}
async function http(){
 const f=await seed(16,'BENCH-HTTP'),project=f.opening.projectId;
 await warm({mode:'idle'});await phase('idle-public',{mode:'idle',publicOnly:true,count:300});await phase('idle-public-session',{mode:'idle',count:300});
 const readSpec={mode:'fixed',name:'readCapital',action:'readCapital',args:['W',project],expectedHead:1,count:N};
 await warm(readSpec);await phase('capital-metrics-on',readSpec);await phase('capital-metrics-off',readSpec,{metrics:false});await phase('capital-saturation',{...readSpec,mode:'saturation',count:50,width:4});
 const command={workspaceId:'W',projectId:project,executorId:'executor'},expire={mode:'expire',name:'expireConsents',action:'executeOperational',command,expectedStatus:'ExpiredBatch',expectedExpired:0,count:N};
 await warm(expire);await phase('operational-empty-expire',expire);
 const key=op('expireConsents',command);assert.equal((await call('main','executeOperational',key)).status,'ExpiredBatch');
 const reconcile={mode:'fixed',name:'reconcileOperational',action:'reconcileOperational',args:key,expectedStatus:'Confirmed',count:N};await warm(reconcile);await phase('operational-reconcile',reconcile);
 const end=await call('main','readCapital',['W',project]);assert.equal(end.head,'1');assert.equal(end.remaining,f.amount.toString());
}
async function planning(){
 await warm({mode:'idle'});await phase('planning-idle-control',{mode:'idle',count:300});
 for(const n of [16,128,512]){
  const f=await seed(n,'BENCH-PLAN-'+n),project=f.opening.projectId,at=await now(),request={workspaceId:'W',projectId:project,requestId:'plan-'+n,executorId:'executor',orderId:'plan-'+n,at,validUntil:at+60000n,selection:f.selection};
  const readSpec={mode:'fixed',name:'readPlanning',action:'readPlanning',args:['W',project],expectedNeeds:n,count:N};await warm(readSpec);await phase('read-planning-'+n,readSpec);
  const planSpec={mode:'fixed',name:'prepareAllocation',action:'prepareAllocation',args:[request],expectedStatus:n<=16?'PreparedFinancialProposal':'Unsupported',expectedTotal:BigInt(n),...(n>16?{expectedReason:'atomic_line_limit'}:{}),count:N,mixed:true};
  await warm({...planSpec,mixed:false});await phase('prepare-'+n+'-with-probes',planSpec);
  const end=await call('main','readCapital',['W',project]);assert.equal(end.head,'1');assert.equal(end.remaining,f.amount.toString());
 }
}
async function settlement(){
 for(const n of [1,16]){
  const f=await seed(n,'BENCH-SETTLE-'+n,N+WARM+1),project=f.opening.projectId;
  const dbNow=await now(),offset=Number(dbNow)-Date.now();const spec={mode:'settle',fixture:f,start:0,count:N,clockOffset:offset,minAt:dbNow};
  await warm(spec);
  // Una aplicación aislada de la preparación y registro de los dos consentimientos.
  const at=await now(),p=order(f,WARM,at),a=consent(p,'auth'),b=consent(p,'uni');assert.equal((await operational('approver','registerConsent',a)).status,'Consented');assert.equal((await operational('funder','registerConsent',b)).status,'Consented');
  await phase('apply-isolated-'+n,{mode:'fixed',name:'applyTransition',action:'applyTransition',args:[p,[a.evidenceId,b.evidenceId]],expectedStatus:'Accounted',count:1});
  await phase('settlement-flow-'+n,{...spec,start:WARM+1,minAt:at});
  const c=await call('main','readCapital',['W',project]),spent=BigInt(n*(N+WARM+1));assert.equal(c.head,String(N+WARM+2));assert.equal(c.disbursed,spent.toString());assert.equal(c.remaining,'0');assert.equal(c.recognized,(spent*6n).toString());assert.equal(c.returned,'0');emit('GF_BASELINE_ORACLE',{name:'settlement-'+n,lines:n,confirmed:N+WARM+1,capital:c.capital,disbursed:c.disbursed,recognized:c.recognized,remaining:c.remaining});
 }
}
try{
 // No se usa configuración de producción, ni se abre el admin al servidor HTTP.
 step='preflight';await validateFinancialPool(pools.reader,'reader');await validateFinancialPool(pools.writer,'writer',{recovery:true,operational:true});p=await provider();origin=`http://127.0.0.1:${await freePort()}`;const oidc=await p.adapter(origin);
 await provision('user-a',[['Configure','promoter'],['Read','workspace'],['Execute','executor'],['OwnReceipt','workspace'],['Accredit','source']]);await provision('user-funder',[['Write','uni'],['Consent','uni']]);await provision('user-approver',[['Consent','auth']]);
 app=createInstitutionalServer({origin,oidc,financial:createFinancialSessionGateway({issuer:p.issuer,readerPool:pools.reader,writerPool:pools.writer,recovery:true,operational:true}),telemetry:{begin:()=>telemetry?.begin()}});await app.listen();await refresh();
 emit('GF_BASELINE_RUNTIME',{mode:input.mode,node:process.version,poolMax:cfg.max,heavyAdmission:1,lightAdmission:8,samples:N,warm:WARM,clientModel:'closed-loop separate process; probe after response+10ms',utilityTracked:false});
 await ({http,planning,settlement})[input.mode]();console.log('PASS 12B.3 BASELINE '+input.mode+'; medición local, no aceptación productiva');
}catch(e){const sub=e.message?.match(/client phase [A-Za-z-]+ (?:assertion|runtime)/)?.[0]??'';console.error('FAIL BASELINE '+step+' '+(e.name==='AssertionError'?'assertion':'runtime')+' '+sub);process.exitCode=1;}finally{await app?.close();await p?.close();await Promise.allSettled(Object.values(pools).map(x=>x.end()));}
