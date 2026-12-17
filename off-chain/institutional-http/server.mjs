import {measure,measureSync} from '../observability/financial-telemetry.mjs';
import {createServer} from 'node:http';
import {createServer as createTLSServer} from 'node:https';
import {decodeCanonical,encodeCanonical} from '../persistence-postgres/codec.mjs';
import {AuthorityDenied} from '../persistence-postgres/authority-transaction.mjs';
import {ComputeUnavailable} from '../persistence-postgres/compute-executor.mjs';
import {CommitOutcomeUnknown} from '../persistence-postgres/writer-connection.mjs';
import {HTTPError,createSessions} from './session.mjs';
import {financialRoutes,FinancialConfigurationRejected,FinancialCapitalRejected} from '../settlement-postgres/session-gateway-v2.mjs';
const MAX=16*1024*1024;
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const shape=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const text=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n;
const pin=p=>shape(p,['head','revision'])&&hash(p.head)&&typeof p.revision==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(p.revision)&&BigInt(p.revision)<=9223372036854775807n;
const page=n=>Number.isInteger(n)&&n>=1&&n<=50;
const id=s=>typeof s==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(s);
const meta=m=>shape(m,['id','label'])&&id(m.id)&&text(m.label,256);
const fail=(status,code)=>{throw new HTTPError(status,code);};
const routes=Object.freeze({list:'light',head:'light',receipt:'light',inspect:'page',history:'page',restoreArchive:'heavy',create:'heavy',apply:'heavy',fork:'heavy',import:'heavy',remove:'heavy',example:'heavy',prepareDraft:'heavy',plan:'heavy',revision:'heavy',closing:'heavy',compare:'heavy'});
const writes=new Set(['create','apply','fork','import','remove']);
const fields={create:['key','genesis','metadata'],apply:['key','scenarioId','expected','operation'],fork:['key','scenarioId','expected','metadata'],remove:['key','scenarioId','expected']};
function validArgs(action,a){
 if(!Array.isArray(a))return false;
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const target=t=>shape(t,['scenarioId','expected'])&&uuid(t.scenarioId)&&pin(t.expected);
 if(action==='example')return a.length===0;
 if(action==='prepareDraft')return a.length===1&&obj(a[0]);
 if(['plan','revision','closing'].includes(action))return a.length===2&&target(a[0])&&obj(a[1]);
 if(action==='compare')return a.length===3&&target(a[0])&&target(a[1])&&a[0].scenarioId!==a[1].scenarioId&&obj(a[2]);
 if(action==='list')return a.length===1&&shape(a[0],['after','pageSize'])&&(a[0].after===null||id(a[0].after))&&page(a[0].pageSize);
 if(['head','receipt'].includes(action))return a.length===1&&uuid(a[0]);
 if(['inspect','restoreArchive'].includes(action))return a.length===2&&uuid(a[0])&&pin(a[1]);
 if(action==='history')return a.length===3&&uuid(a[0])&&pin(a[1])&&shape(a[2],['after','pageSize'])&&Number.isInteger(a[2].after)&&a[2].after>=0&&a[2].after<=2048&&page(a[2].pageSize);
 if(!Object.hasOwn(fields,action)||a.length!==1)return false;const q=a[0];
 if(!shape(q,fields[action])||!uuid(q.key))return false;
 if(action==='create')return meta(q.metadata)&&q.genesis!==null&&typeof q.genesis==='object'&&!Array.isArray(q.genesis);
 if(!uuid(q.scenarioId)||!pin(q.expected))return false;
 return action==='remove'||(action==='fork'?meta(q.metadata):q.operation!==null&&typeof q.operation==='object'&&!Array.isArray(q.operation));
}
function cookie(req,name){const vals=(req.headers.cookie??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'=')).map(x=>x.slice(name.length+1));return vals.length===1?vals[0]:null;}
function boundedBody(req,limit,type){
 if(req.headers['content-type']!==type||req.headers['content-encoding']||req.headers['transfer-encoding'])fail(415,'unsupported_body');
 const l=req.headers['content-length'];if(typeof l!=='string'||!/^(0|[1-9][0-9]{0,8})$/.test(l))fail(411,'length_required');
 const n=Number(l);if(n===0)fail(400,'invalid_body');if(n>limit)fail(413,'body_limit');
 return new Promise((resolve,reject)=>{let count=0;const chunks=[];const timer=setTimeout(()=>finish(new HTTPError(408,'body_timeout')),10000);
   const cleanup=()=>{clearTimeout(timer);req.off('data',data);req.off('end',end);req.off('aborted',aborted);req.off('error',aborted);};
   function finish(error){cleanup();if(error){req.pause();reject(error);}else resolve(Buffer.concat(chunks,count));}
   function data(b){count+=b.length;if(count>n||count>limit)finish(new HTTPError(413,'body_limit'));else chunks.push(b);}
   function end(){finish(count===n?null:new HTTPError(400,'invalid_body'));}
   function aborted(){finish(new HTTPError(400,'invalid_body'));}
   req.on('data',data);req.once('end',end);req.once('aborted',aborted);req.once('error',aborted);
 });
}
const security={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const landing=Buffer.from('<!doctype html><html lang="es"><meta charset="utf-8"><title>GrantFlow institucional</title><h1>GrantFlow — laboratorio institucional</h1><p>Sin liquidación financiera efectiva.</p><p><a href="/auth/login">Iniciar sesión</a> · <a href="/api/institutional/v1/session">Consultar sesión</a></p></html>');
// Perfil exclusivamente loopback. TLS directo opcional; no confianza en cabeceras de proxy.
export const INSTITUTIONAL_ADMISSION_LIMITS=Object.freeze({light:8,page:4,heavy:1});
export function createInstitutionalServer({origin,oidc,execute,staticFiles=new Map([['/',{bytes:landing,type:'text/html; charset=utf-8'}]]),limits=INSTITUTIONAL_ADMISSION_LIMITS,clock,tls,financial=null,financialUI=false,telemetry=null}){
 const url=new URL(origin),secure=url.protocol==='https:';if(url.origin!==origin||url.hostname!=='127.0.0.1'||!url.port||(!secure&&url.protocol!=='http:')||secure!==!!tls)throw Error('institutional_loopback_required');
 if(secure&&(!shape(tls,['key','cert'])||!Buffer.isBuffer(tls.key)||!Buffer.isBuffer(tls.cert)))throw Error('institutional_tls_configuration');
 const prefix=secure?'__Host-':'',sessionName=prefix+'gf_institutional_session',pendingName=prefix+'gf_institutional_login';
 const cookieValue=(name,value,maxAge)=>`${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure?'; Secure':''}`;
 for(const k of ['light','page','heavy'])if(!Number.isInteger(limits[k])||limits[k]<1||limits[k]>INSTITUTIONAL_ADMISSION_LIMITS[k])throw Error('admission_configuration');
 if(financialUI&&(!financial?.routes?.listProjects||!staticFiles.get('/')?.bytes?.toString('utf8').includes('name="grantflow-profile" content="financial-v2"')||![...staticFiles.keys()].some(k=>k.startsWith('/assets/')&&k.endsWith('.js'))))throw Error('financial_ui_configuration');
 if(financial&&(!financial.bindPrincipal||!financial.validateSession||!financial.execute))throw Error('financial_gateway_required');
 const session=createSessions({oidc,...(clock?{clock}:{}),...(financial?{bindPrincipal:financial.bindPrincipal}:{})}),active={light:0,page:0,heavy:0},jobs=new Set();let closing=false;
 function send(res,status,bytes,headers={}){if(res.destroyed)return Promise.resolve();return new Promise(resolve=>{res.once('finish',resolve);res.once('close',resolve);res.writeHead(status,{...security,'Content-Length':bytes.length,...headers});res.end(bytes);});}
 const json=(res,status,value,headers={})=>send(res,status,encodeCanonical(value),{'Content-Type':'application/json; charset=utf-8',...headers});
 const redirect=(res,target,cookies)=>send(res,303,Buffer.alloc(0),{Location:target,'Set-Cookie':cookies});
 function error(res,e){const [status,code]=e instanceof HTTPError?[e.status,e.code]:e instanceof AuthorityDenied?[403,'authority_denied']:e instanceof ComputeUnavailable?[503,'compute_unavailable']:e instanceof CommitOutcomeUnknown?[503,'commit_outcome_unknown']:e instanceof FinancialConfigurationRejected?[422,'configuration_rejected']:e instanceof FinancialCapitalRejected?[422,'capital_rejected']:[500,'institutional_request_failed'];return json(res,status,{error:code},{Connection:'close'});}
 async function handle(req,res){let kind=null;const trace=financial?telemetry?.begin():undefined;let outcome='other';
  const respond=(status,value,headers)=>{const bytes=measureSync(trace,'responseEncode',()=>encodeCanonical(value));return measure(trace,'responseSend',()=>send(res,status,bytes,{'Content-Type':'application/json; charset=utf-8',...headers}));};
  try{
   if(closing)fail(503,'server_draining');
   if(req.headers.host!==url.host||typeof req.url!=='string'||req.url.length>8192||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))fail(400,'invalid_target');
   const target=new URL(req.url,origin);if(target.origin!==origin||target.hash)fail(400,'invalid_target');
   const method=req.method,path=target.pathname;if(req.url.split('?')[0]!==path)fail(400,'invalid_target');
   if(method==='POST'&&req.headers.origin!==origin)fail(403,'origin_denied');
   if(method==='GET'&&(req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0))fail(400,'unexpected_body');
   const sid=cookie(req,sessionName),pid=cookie(req,pendingName);
   if(method==='GET'&&path==='/auth/login'&&!target.search){trace?.route('login');const p=session.begin(pid);return await redirect(res,p.url,[cookieValue(pendingName,p.id,180)]);}
   if(method==='GET'&&path==='/auth/callback'){trace?.route('callback');
     const one=k=>{const values=target.searchParams.getAll(k);if(values.length>1)fail(401,'login_invalid');return values[0]??null;};
     const state=one('state'),code=one('code'),iss=one('iss');if(!state||!code||target.searchParams.has('error'))fail(401,'login_invalid');
     let fresh;try{fresh=await session.finish(pid,state,code,iss,sid,trace);}catch(e){if(e instanceof HTTPError)throw e;fail(401,'login_invalid');}
     return await redirect(res,'/',[cookieValue(pendingName,'',0),cookieValue(sessionName,fresh,900)]);
   }
   if(target.search)fail(400,'unexpected_query');
   if(method==='POST'&&path==='/auth/logout'){trace?.route('logout');if(req.headers['x-gf-principal']!==undefined&&session.get(sid)?.principal!==req.headers['x-gf-principal'])fail(409,'session_changed');if(req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0)fail(400,'unexpected_body');session.logout(sid,pid);return await json(res,200,{status:'logged_out'},{'Set-Cookie':[cookieValue(sessionName,'',0),cookieValue(pendingName,'',0)]});}
   if(method==='GET'&&staticFiles.has(path)){trace?.route('public');const file=financial&&!financialUI&&path==='/'?{bytes:Buffer.from('<!doctype html><html lang="es"><meta charset="utf-8"><title>GrantFlow financiero</title><h1>GrantFlow — contabilidad institucional</h1><p>Sin prueba de transferencia externa.</p><p><a href="/auth/login">Iniciar sesión</a> · <a href="/api/institutional/v1/session">Consultar sesión</a></p></html>'),type:'text/html; charset=utf-8'}:staticFiles.get(path);return await send(res,200,file.bytes,{'Content-Type':file.type});}
   if(method==='GET'&&path==='/api/institutional/v1/session'){trace?.route('session');const who=measureSync(trace,'sessionLookup',()=>session.get(sid));if(!who)fail(401,'authentication_required');if(financial){if(active.light>=limits.light)fail(503,'admission_busy');active.light++;kind='light';try{await financial.validateSession(who,trace);}catch(e){if(e instanceof AuthorityDenied){session.logout(sid,pid);fail(401,'authentication_required');}throw e;}if(session.get(sid)!==who)fail(401,'authentication_required');}return await json(res,200,{principal:who.principal,expires:who.expires,mode:financial?'InstitutionalAccounting':'Hypothetical',effectiveAuthorization:false});}
   if(financial){
     const match=/^\/api\/financial\/v2\/workspaces\/([A-Za-z0-9._:-]{1,128})\/([A-Za-z]+)$/.exec(path);
     if(!match||!Object.hasOwn(financialRoutes,match[2]))fail(404,'route_not_found');
     trace?.route(match[2]);
     if(method!=='POST')fail(405,'method_not_allowed');
     const who=measureSync(trace,'sessionLookup',()=>session.get(sid));if(!who)fail(401,'authentication_required');
     if(req.headers['x-gf-principal']!==undefined&&req.headers['x-gf-principal']!==who.principal)fail(409,'session_changed');
     const [,workspace,action]=match,route=(financial.routes??financialRoutes)[action];if(!route)fail(403,'authority_denied');const k=route.heavy?'heavy':'light';
     if(active[k]>=limits[k])fail(503,'admission_busy');active[k]++;kind=k;
     let args;try{const bytes=await measure(trace,'body',()=>boundedBody(req,route.heavy?MAX:4096,'application/json'));args=measureSync(trace,'bodyDecode',()=>decodeCanonical(bytes));}catch(e){if(e instanceof HTTPError)throw e;fail(400,'invalid_body');}
     if(!Array.isArray(args)||args.length!==route.count)fail(400,'invalid_request');
     if(session.get(sid)!==who)fail(401,'authentication_required');
     if(req.aborted||res.destroyed)fail(400,'request_aborted');
     const result=await measure(trace,'gateway',()=>financial.execute(who,workspace,action,args,trace));
     if(action==='reconcileMutation'||action==='reconcileOperational')outcome=['Confirmed','Conflict','NotObserved'].includes(result?.status)?result.status:'other';
     return await respond(result===null?404:200,result===null?{error:'not_found'}:result);
   }
   const match=/^\/api\/institutional\/v1\/workspaces\/([a-f0-9-]{36})\/([A-Za-z]+)$/.exec(path);
   if(!match||!uuid(match[1])||!Object.hasOwn(routes,match[2]))fail(404,'route_not_found');
   if(method!=='POST')fail(405,'method_not_allowed');
   const who=measureSync(trace,'sessionLookup',()=>session.get(sid));if(!who)fail(401,'authentication_required');
   if(req.headers['x-gf-principal']!==undefined&&req.headers['x-gf-principal']!==who.principal)fail(409,'session_changed');
   const [,workspace,action]=match,k=routes[action];if(active[k]>=limits[k])fail(503,'admission_busy');active[k]++;kind=k;
   let args;
   if(action==='import'){
     const key=req.headers['idempotency-key'],expectedDigest=req.headers['x-gf-archive-digest'];if(!uuid(key)||!hash(expectedDigest))fail(400,'invalid_request');
     const bytes=await boundedBody(req,MAX,'application/vnd.grantflow.archive+json');let archive;try{archive=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch{fail(400,'invalid_body');}
     args=[{key,expectedDigest,archive}];
   }else{
     const bytes=await boundedBody(req,['create','apply','prepareDraft','revision','closing','plan','compare'].includes(action)?MAX:4096,'application/json');try{args=decodeCanonical(bytes);}catch{fail(400,'invalid_body');}
     if(!validArgs(action,args))fail(400,'invalid_request');
   }
   // Revalidación de sesión después de recibir el body y antes de gateway/SQL.
   if(session.get(sid)!==who)fail(401,'authentication_required');
   // No abandonar admisión si el navegador se desconecta durante una escritura.
   if(req.aborted||res.destroyed)fail(400,'request_aborted');
   const result=await execute(who,workspace,action,args);
   if(result===null)return await json(res,404,{error:'not_found'});
   if(action==='restoreArchive'){
     if(result.verified!=='Replay'||!hash(result.archiveDigest)||typeof result.archive!=='string'||Buffer.byteLength(result.archive)>MAX)fail(500,'archive_response_invalid');
     return await send(res,200,Buffer.from(result.archive),{'Content-Type':'application/vnd.grantflow.archive+json','X-GF-Archive-Digest':result.archiveDigest,'X-GF-Verified':'Replay'});
   }
   if(writes.has(action)&&(!['Applied','Rejected'].includes(result.status)||result.effectiveAuthorization!==false))fail(500,'mutation_response_invalid');
   return await json(res,200,result);
  }catch(e){outcome=e instanceof CommitOutcomeUnknown?'commitUnknown':e instanceof AuthorityDenied?'denied':e instanceof HTTPError&&e.code==='admission_busy'?'busy':'other';if(!res.headersSent&&!res.destroyed)await error(res,e);else if(!res.destroyed)res.destroy();}
  finally{if(kind!==null)active[kind]--;trace?.finish(res.headersSent?res.statusCode:0,outcome);}
 }
 const makeServer=secure?createTLSServer:createServer;
 const server=makeServer({...(secure?{...tls,minVersion:'TLSv1.2'}:{}),maxHeaderSize:16384,headersTimeout:10000,requestTimeout:15000,keepAliveTimeout:3000,connectionsCheckingInterval:1000},(req,res)=>{
   const job=handle(req,res);jobs.add(job);job.catch(()=>{res.destroy();}).finally(()=>jobs.delete(job));
 });
 server.maxConnections=64;server.maxRequestsPerSocket=100;server.setTimeout(75000,s=>s.destroy());
 server.on('checkContinue',(_req,res)=>{void json(res,417,{error:'expectation_failed'},{Connection:'close'});});
 let stopping;
 return Object.freeze({server,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(Number(url.port),'127.0.0.1',()=>{server.off('error',reject);resolve();});}),close(){if(stopping)return stopping;closing=true;stopping=(async()=>{await new Promise((resolve,reject)=>server.close(e=>e&&e.code!=='ERR_SERVER_NOT_RUNNING'?reject(e):resolve()));await Promise.allSettled([...jobs]);})();return stopping;}});
}
