import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {loadBuiltAssets} from '../../frontend-vue/assets.mjs';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createOIDC} from '../oidc.mjs';
import {createInstitutionalServer} from '../server.mjs';
import {createSessionGateway} from '../session.mjs';
import {openReaderPool} from '../../persistence-postgres/connection.mjs';
import {openWriterPool} from '../../persistence-postgres/writer-connection.mjs';
import {createComputeExecutor} from '../../persistence-postgres/compute-executor.mjs';
import {encodeCanonical,decodeCanonical} from '../../persistence-postgres/codec.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';
import {createScenario,exportScenario} from '../../application/scenario-lab.mjs';
import {fixture} from '../../persistence-postgres/tests/reader-fixture.mjs';
const cfg=JSON.parse(readFileSync(process.env.GF_F1_OIDC_FIXTURE_FILE,'utf8'));
const {issuer,origin,clientId,clientSecret}=cfg;
const workspace=randomUUID(),foreign=randomUUID(),label='GF-F1:'+workspace;
const sql=text=>execFileSync('docker',['exec','-i','grantflow-postgres','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'],{input:text,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();
const f2=process.env.GF_F2_INTEGRATION==='1';
let app,reader,writer,compute,a,b,created=false,scenario;
const cookies=r=>r.headers.getSetCookie().map(c=>c.split(';')[0]);
const request=(path,options={})=>fetch(origin+path,{redirect:'manual',...options});
const read=async r=>decodeCanonical(Buffer.from(await r.arrayBuffer()));
const expect=async(r,status)=>{assert.equal(r.status,status);return read(r);};
// Sólo automatización del formulario de la imagen fijada; no direct grant ni password en la aplicación.
// Nunca seguir un action fuera del IdP ni imprimir HTML, tokens o credenciales.
const entity=s=>s.replace(/&amp;/g,'&').replace(/&#38;/g,'&').replace(/&#x26;/gi,'&').replace(/&quot;/g,'"');
async function login(user){
 const begin=await request('/auth/login');assert.equal(begin.status,303);const pending=cookies(begin)[0],url=new URL(begin.headers.get('location'));assert.equal(url.origin,new URL(issuer).origin);assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 const jar=new Map();const collect=r=>{for(const c of cookies(r)){const i=c.indexOf('=');if(i>0)jar.set(c.slice(0,i),c.slice(i+1));}};
 const headers=()=>({Cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')});
 let r=await fetch(url,{redirect:'manual'});collect(r);assert.equal(r.status,200);const html=await r.text();assert.ok(html.length<512*1024);
 const form=[...html.matchAll(/<form\b[^>]*>/gi)].map(m=>m[0]).find(s=>/\bid=["']kc-form-login["']/i.test(s));assert.ok(form,'formulario de login esperado');const attr=/\baction=["']([^"']+)["']/i.exec(form);assert.ok(attr,'action de login esperado');const action=new URL(entity(attr[1]),url);assert.equal(action.origin,url.origin);assert.ok(action.pathname.startsWith(new URL(issuer).pathname+'/login-actions/'));
 r=await fetch(action,{method:'POST',redirect:'manual',headers:{...headers(),'Content-Type':'application/x-www-form-urlencoded',Origin:url.origin},body:new URLSearchParams({username:user.username,password:user.password,credentialId:''})});collect(r);
 for(let i=0;i<6;i++){
  assert.ok([302,303].includes(r.status),'login no produjo redirect');const next=new URL(r.headers.get('location'),action);
  if(next.origin===origin){assert.equal(next.pathname,'/auth/callback');assert.ok(next.searchParams.has('code'));r=await fetch(next,{redirect:'manual',headers:{Cookie:pending}});assert.equal(r.status,303);const cookie=cookies(r).find(c=>c.startsWith('gf_institutional_session='));assert.ok(cookie);const who=await expect(await request('/api/institutional/v1/session',{headers:{Cookie:cookie}}),200);assert.match(who.principal,/^iss-v1:[a-f0-9]{64}$/);assert.equal(who.effectiveAuthorization,false);return {cookie,principal:who.principal};}
  assert.equal(next.origin,url.origin);assert.ok(next.pathname.startsWith(new URL(issuer).pathname+'/'));r=await fetch(next,{redirect:'manual',headers:headers()});collect(r);
 }
 assert.fail('exceso de redirects OIDC');
}
const api=(who,w,action,args,extra={})=>request(`/api/institutional/v1/workspaces/${w}/${action}`,{method:'POST',headers:{Cookie:who.cookie,Origin:origin,'Content-Type':'application/json',...extra.headers},body:extra.body??encodeCanonical(args)});
const pin=r=>({head:r.head,revision:r.revision});
const count=()=>sql(`SELECT (SELECT count(*) FROM gf_lab.scenario WHERE workspace_id='${workspace}'),(SELECT count(*) FROM gf_lab.request_receipt WHERE workspace_id='${workspace}');`);
before(async()=>{reader=await openReaderPool();writer=await openWriterPool();compute=createComputeExecutor();const oidc=await createOIDC({issuer,clientId,clientSecret,redirectURI:origin+'/auth/callback',local:true});app=createInstitutionalServer({origin,oidc,...(f2?{staticFiles:loadBuiltAssets(fileURLToPath(new URL('../../frontend-vue/build/institutional/',import.meta.url)))}:{}),execute:createSessionGateway({issuer,readerPool:reader,writerPool:writer,compute})});await app.listen();a=await login(cfg.users[0]);b=await login(cfg.users[1]);assert.notEqual(a.principal,b.principal);
 sql(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${workspace}','${label}'),('${foreign}','${label}'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${a.principal}',true),('${b.principal}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${workspace}','${a.principal}',true,true,true,true,true),('${foreign}','${b.principal}',true,true,true,true,true); COMMIT;`);created=true;console.log('PASS F1 dos identidades OIDC reales y concesiones explicitas');});
after(async()=>{try{await app?.close();if(created){const where=`workspace_id IN (SELECT workspace_id FROM gf_lab.workspace WHERE workspace_id IN ('${workspace}','${foreign}') AND label='${label}')`;sql(['BEGIN;','SET CONSTRAINTS ALL DEFERRED;',...['request_receipt','scenario_view','scenario_step','scenario','event_node','origin','auth_workspace_grant','workspace'].map(t=>`DELETE FROM gf_lab.${t} WHERE ${where};`),`DELETE FROM gf_lab.auth_principal WHERE principal_id IN ('${a.principal}','${b.principal}');`,'COMMIT;'].join('\n'));assert.equal(sql(`SELECT count(*) FROM gf_lab.workspace WHERE workspace_id IN ('${workspace}','${foreign}');`),'0');assert.equal(sql(`SELECT count(*) FROM gf_lab.auth_principal WHERE principal_id IN ('${a.principal}','${b.principal}');`),'0');console.log('PASS F1 fixtures SQL eliminados y ausencia verificada');}}finally{await Promise.allSettled([compute?.close(),reader?.end(),writer?.end()]);}});
test('F1 Keycloak authorization code + PKCE maps stable principal; workspace isolation',async()=>{assert.equal((await expect(await api(a,workspace,'list',[{after:null,pageSize:50}]),200)).items.length,0);assert.equal((await api(b,workspace,'list',[{after:null,pageSize:50}])).status,403);assert.equal((await api(a,foreign,'list',[{after:null,pageSize:50}])).status,403);assert.equal((await expect(await api(b,foreign,'list',[{after:null,pageSize:50}]),200)).items.length,0);const again=await login(cfg.users[0]);assert.equal(again.principal,a.principal);});
test('F1 HTTP real durable creation, exact archive, idempotent receipt and cross principal denial',async()=>{const q={key:randomUUID(),genesis:exampleGenesis(),metadata:{id:'f1-created',label:'F1'}};scenario=await expect(await api(a,workspace,'create',[q]),200);assert.equal(scenario.status,'Applied');assert.equal(scenario.effectiveAuthorization,false);assert.deepEqual(await expect(await api(a,workspace,'create',[q]),200),scenario);assert.equal(count(),'1|1');const rec=await expect(await api(a,workspace,'receipt',[q.key]),200);assert.deepEqual(rec.response,scenario);assert.equal((await api(b,workspace,'receipt',[q.key])).status,403);const ex=exportScenario(createScenario(q.genesis,q.metadata).scenario);const r=await api(a,workspace,'restoreArchive',[scenario.scenarioId,pin(scenario)]);assert.equal(r.status,200);assert.equal(r.headers.get('x-gf-archive-digest'),ex.archiveDigest);assert.equal(await r.text(),ex.archive);const imp=fixture().alt.ex,k=randomUUID();const imported=await expect(await api(a,workspace,'import',null,{headers:{'Content-Type':'application/vnd.grantflow.archive+json','Idempotency-Key':k,'X-GF-Archive-Digest':imp.archiveDigest},body:imp.archive}),200);assert.equal(imported.status,'Applied');const ir=await api(a,workspace,'restoreArchive',[imported.scenarioId,pin(imported)]);assert.equal(await ir.text(),imp.archive);assert.equal(count(),'2|2');});
// Additional F2 tests run only in the explicit F2 campaign; F1 default count stays three.
if(f2){
 function journal(){const entries=new Map();return {get:async s=>entries.get(s)??null,reserve:async p=>{if(entries.has(p.scope))throw Error('occupied');entries.set(p.scope,p);},clear:async(s,k)=>{if(entries.get(s)?.key===k)entries.delete(s);}};}
 const transport=who=>(url,init={})=>request(url,{...init,headers:{...init.headers,Cookie:who.cookie,...(init.method==='POST'?{Origin:origin}:{})}});
 test('F2 real UI client guided draft, contribution, query, branch, paged history, archive and retirement',async()=>{
   const {createInstitutionalClient,institutionalSession}=await import('../../frontend-vue/src/api/institutional.ts');
   const {contribution,needRevision}=await import('../../frontend-vue/src/api/financial.ts');
   const {allocationRequest}=await import('../../frontend-vue/src/api/simulation.ts');
   const {comparisonRequest,closingCommand}=await import('../../frontend-vue/src/api/lifecycle.ts');
   const page=await request('/');assert.equal(page.status,200);assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);const html=await page.text();assert.match(html,/\/assets\/.+\.js/);
   const who=await institutionalSession(transport(a));assert.equal(who.principal,a.principal);
   const client=createInstitutionalClient({principal:a.principal,workspace,journal:journal(),transport:transport(a)});
   const draft={version:'hypothetical-project-draft/v1',metadata:{id:'f2-draft',label:'Proyecto propio'},scope:{scenarioId:'scope',projectId:'p'},denomination:{currencyId:'ARS',unitId:'ARS-centavo'},at:'0',projectWindow:{validFrom:'0',validUntil:'100'},openerId:'uni',closingAuthorities:['uni'],needs:[],agreements:[],revisionPolicies:[]};
   const preview=await client.prepareDraft(draft);assert.equal(preview.scope,'InstitutionalHypothetical');assert.equal((await client.confirmDraft(draft,preview)).head,preview.info.head);
   const created=await client.createExample('f2-base','F2 base');let v=await client.inspect(created.id);assert.equal(v.totals.capital.$bigint,'0');
   await client.applyOperation(v.info,contribution(v,v.agreements[0],{at:'0',until:'100',amount:'100',refundOwner:'uni',confirmed:true}));v=await client.inspect(created.id);assert.equal(v.totals.capital.$bigint,'10000');
   assert.equal((await client.plan(v,allocationRequest(v,'0',[]))).status,'PreparedAllocation');
   const cmd=needRevision(v,v.needs[0],'Valuation','0','100');assert.ok((await client.prepareRevision(v.info,cmd)).intentDigest);
   const branch=await client.fork(v.info,'f2-branch','Rama F2');v=await client.inspect(created.id);const other=(await client.list()).find(x=>x.id===branch.id);assert.ok(other);v=await client.inspect(created.id);
   assert.equal((await client.compare(v,other,comparisonRequest(v,other,'0',[]))).commonPrefix.operationCount,1);
   assert.equal((await client.prepareClosing(v,closingCommand(v,'100'))).reason,'ProjectExpired');
   const pageHistory=await client.historyPage(v.info,0);assert.equal(pageHistory.items.length,1);assert.equal(pageHistory.next,null);assert.ok((await client.exportVerified(v)).archive.length>0);
   const branchView=await client.inspect(branch.id);await client.remove(branchView.info);assert.ok(!(await client.list()).some(x=>x.id===branch.id));
   console.log('PASS F2 cliente institucional sobre API real y recursos Vue compilados');
 });
 test('F2 real lost HTTP response, recovery after client restart and stale identity rejection',async()=>{
   const {createInstitutionalClient}=await import('../../frontend-vue/src/api/institutional.ts');const j=journal();let sent=0;
   const base=transport(a),lost=async(url,init)=>{const response=await base(url,init);if(url.endsWith('/create')){sent++;assert.equal(response.status,200);await response.arrayBuffer();throw Error('simulated_response_loss');}return response;};
   const client=createInstitutionalClient({principal:a.principal,workspace,journal:j,transport:lost});const before=count();await assert.rejects(client.createExample('f2-recovery','F2 recovery'));assert.equal(sent,1);const pending=await client.pending();assert.ok(pending);
   const fresh=createInstitutionalClient({principal:a.principal,workspace,journal:j,transport:base});assert.equal((await fresh.pending()).key,pending.key);const done=await fresh.reconcile();assert.equal(done.status,'Applied');assert.equal(await fresh.pending(),null);const after=count();assert.deepEqual(after.split('|').map(Number),before.split('|').map(x=>Number(x)+1));
   const wrong=createInstitutionalClient({principal:a.principal,workspace,journal:j,transport:transport(b)});await assert.rejects(wrong.list());assert.equal((await api(b,workspace,'list',[{after:null,pageSize:50}],{headers:{'X-GF-Principal':a.principal}})).status,409);
   console.log('PASS F2 reconciliacion durable sin nueva escritura');
 });
}
test('F1 HTTP real current grants, no unauthorized receipt, logout revokes application session',async()=>{const q={key:randomUUID(),genesis:exampleGenesis(),metadata:{id:'f1-denied',label:'F1 denied'}};const before=count();sql(`UPDATE gf_lab.auth_workspace_grant SET can_simulate=false WHERE workspace_id='${workspace}' AND principal_id='${a.principal}';`);assert.equal((await api(a,workspace,'create',[q])).status,403);assert.equal(count(),before);assert.equal((await api(a,workspace,'receipt',[q.key])).status,404);assert.equal((await api(a,workspace,'head',[scenario.scenarioId])).status,200);sql(`UPDATE gf_lab.auth_workspace_grant SET active=false WHERE workspace_id='${workspace}' AND principal_id='${a.principal}';`);assert.equal((await api(a,workspace,'head',[scenario.scenarioId])).status,403);assert.equal((await request('/auth/logout',{method:'POST',headers:{Cookie:a.cookie,Origin:origin}})).status,200);assert.equal((await api(a,workspace,'head',[scenario.scenarioId])).status,401);});
