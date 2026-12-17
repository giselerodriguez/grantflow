// Recorrido de integración: Vue compilado + HTTP/OIDC + PostgreSQL real.
// No inicia un despliegue ni un navegador; sólo recibe el fixture descartable por stdin.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import pg from 'pg';
import {provider,freePort} from '../../institutional-http/tests/provider-fixture.mjs';
import {createInstitutionalServer} from '../../institutional-http/server.mjs';
import {addProfileEntry} from '../../frontend-vue/profile-entry.mjs';
import {createVueLabServer} from '../../frontend-vue/server.mjs';
import {runIdentityOperator} from '../identity-operator.mjs';
import {loadBuiltAssets} from '../../frontend-vue/assets.mjs';
import {termsCommand} from '../../frontend-vue/src/api/financial-terms-form.ts';
import {capitalCommand} from '../../frontend-vue/src/api/financial-capital-form.ts';
import {termsFixture} from '../../frontend-vue/src/api/financial-terms-fixture.mjs';
import {createFinancialClient,financialSession} from '../../frontend-vue/src/api/financial-institutional.ts';
import {institutionalPrincipal} from '../institutional-gateway.mjs';
import {validateFinancialPool} from '../../settlement-postgres/session-transaction.mjs';
import {createFinancialSessionGateway} from '../../settlement-postgres/session-gateway-v2.mjs';
import {createComputeExecutor} from '../compute-executor.mjs';
const input=JSON.parse(readFileSync(0,'utf8'));const demo=input.demo===true;
assert.equal(input.database,'grantflow_fin_test');assert(Number.isInteger(input.port)&&input.port>0&&input.port<=65535);assert.equal(input.reader,'b1_shared_reader');assert.equal(input.writer,'b1_shared_writer');assert.equal(input.admin,'b1_identity_admin');
const cfg={host:'127.0.0.1',port:input.port,database:input.database,max:2,connectionTimeoutMillis:3000,statement_timeout:5000,lock_timeout:2000,idle_in_transaction_session_timeout:10000};
const pools=Object.fromEntries(['reader','writer','admin'].map(k=>[k,new pg.Pool({...cfg,user:input[k],password:input.passwords[k],options:`-c search_path=pg_catalog -c row_security=on -c default_transaction_read_only=${k==='reader'?'on':'off'}`})]));
for(const pool of Object.values(pools))pool.on('error',()=>{});
const rows=new Map(),journal={get:async s=>rows.get(s)??null,reserve:async p=>{assert(!rows.has(p.scope));rows.set(p.scope,structuredClone(p));},clear:async(s,k)=>{if(rows.get(s)?.key===k)rows.delete(s);}};
let p,app,compute,nominal,stage='preflight';
try{
 await assert.rejects(validateFinancialPool(pools.reader,'reader')); // 024 must be explicitly enabled
 await validateFinancialPool(pools.reader,'reader',{catalog:true,directory:demo||input.directory===true});await validateFinancialPool(pools.writer,'writer',{recovery:true,operational:true});
 stage='identity';p=await provider(demo?{demoSubject:'gf-ui'}:{});const origin=`http://127.0.0.1:${await freePort()}`,oidc=await p.adapter(origin),principal=institutionalPrincipal(p.issuer,'gf-ui');
 const admin=(name,args)=>pools.admin.query(`SELECT gf_fin.admin_${name}(${args.map((_,i)=>'$'+(i+1)).join(',')})`,args);
 await admin('set_principal',[principal,true]);await admin('set_membership',[principal,'U1',true]);for(const [c,a] of [['Read','workspace'],['OwnReceipt','workspace'],['Configure','promoter']])await admin('issue_grant',[principal,'U1','W',c,a]);
 compute=createComputeExecutor({size:1,profile:'financial'});
 const financial=createFinancialSessionGateway({issuer:p.issuer,readerPool:pools.reader,writerPool:pools.writer,recovery:true,operational:true,catalog:true,compute});
 let nominalOrigin=null;
 if(demo&&existsSync(fileURLToPath(new URL('../../frontend-vue/dist/index.html',import.meta.url)))){nominal=createVueLabServer(undefined,'localhost');await new Promise((resolve,reject)=>{nominal.once('error',reject);nominal.listen(0,'127.0.0.1',resolve);});nominalOrigin=`http://localhost:${nominal.address().port}`;}
 const staticFiles=addProfileEntry(loadBuiltAssets(fileURLToPath(new URL('../../frontend-vue/build/financial/',import.meta.url))),nominalOrigin);
 assert.throws(()=>createInstitutionalServer({origin,oidc,financial,financialUI:true,staticFiles:new Map([['/',{bytes:Buffer.from('wrong build'),type:'text/html'}]])}));
 app=createInstitutionalServer({origin,oidc,financial,financialUI:true,staticFiles});await app.listen();
 if(demo||input.capital===true){
  stage='capital-provision';
  const sourcePrincipal=institutionalPrincipal(p.issuer,'gf-source');assert.notEqual(sourcePrincipal,principal);
  await admin('set_principal',[sourcePrincipal,true]);await admin('set_membership',[sourcePrincipal,'U1',true]);
  for(const [c,a] of [['Read','workspace'],['OwnReceipt','workspace'],['Accredit','SOURCE-ENSAYO'],...(demo?[]:[['Write','F']])])await admin('issue_grant',[sourcePrincipal,'U1','W',c,a]);
  for(const a of ['F','F2'])await admin('issue_grant',[principal,'U1','W','Write',a]);
  let lost=false,applyCalls=0,lastApply='',lastRecovery='',lastStatus=0;
  async function logged(subject){const a=await fetch(origin+'/auth/login',{redirect:'manual'}),pc=a.headers.getSetCookie()[0].split(';')[0];const b=await fetch(p.authorize(a.headers.get('location'),subject),{redirect:'manual',headers:{Cookie:pc}});assert.equal(b.status,303);const cookie=b.headers.getSetCookie()[1].split(';')[0];
   const transport=async(path,init)=>{const r=await fetch(origin+path,{...init,headers:{...init?.headers,Cookie:cookie,Origin:origin}});lastStatus=r.status;if(path.endsWith('/applyIncome')){applyCalls++;lastApply=init.body;if(lost&&r.ok){await r.arrayBuffer();throw Error('lost-capital-response');}}if(path.endsWith('/reconcileMutation'))lastRecovery=init.body;return r;};const user=await financialSession(transport);assert.equal(user.principal,institutionalPrincipal(p.issuer,subject));return createFinancialClient({principal:user.principal,workspace:'W',journal,transport});}
  const writer=await logged('gf-ui'),source=await logged('gf-source'),project='CONFIG-ENSAYO';
  stage='capital-terms';let obs=await writer.observe(project);const d=termsFixture();d.rate.p='1';d.rate.q='1';d.bases=[];d.rules=[];d.agreements[0].totalLimit='10000000';for(const [i,n] of d.needs.entries()){n.valuation.amount=String(150000-i*50000);n.authorization.limit=n.valuation.amount;}
  for(const x of [...d.categories,...d.relations])x.limit='10000000';await writer.configure(termsCommand('W',obs,d,(await writer.listProjects()).configureActors,Date.now()));obs=await writer.observe(project);assert.equal(obs.capital.capital,'0');
  const form=(agreementId,commitmentId,refundOwnerId,evidenceId,amount)=>({agreementId,commitmentId,refundOwnerId,evidenceId,amount,sourceId:'SOURCE-ENSAYO',externalRef:'EXT-'+evidenceId,evidenceSha256:'a'.repeat(64),creditedAt:new Date(Date.now()-100).toISOString(),validUntil:new Date(Date.now()+1800000).toISOString()});
  const first=form('A','C1','F','DEMO-I1','15000'),second=form('B','C2','F2','DEMO-I2','10000'),extra=form('A','C1','F','DEMO-EXTRA','5000');
  stage='capital-accredit';await assert.rejects(writer.accredit(capitalCommand('W',obs,'accredit',first,Date.now())));assert.equal(lastStatus,403);assert.equal(await writer.pending(),null);
  await source.accredit(capitalCommand('W',obs,'accredit',first,Date.now()));assert.equal((await writer.observe(project)).capital.capital,'0');
  if(!demo){await assert.rejects(source.applyIncome(capitalCommand('W',obs,'commit',first,Date.now())));assert.equal(lastStatus,422);assert.equal(await source.pending(),null);assert.equal((await writer.observe(project)).capital.capital,'0');}
  stage='capital-first';await writer.applyIncome(capitalCommand('W',obs,'commit',first,Date.now()));obs=await writer.observe(project);assert.equal(obs.capital.capital,'15000');assert.equal(obs.capital.head,'1');
  stage='capital-second';await source.accredit(capitalCommand('W',obs,'accredit',second,Date.now()));const c2=capitalCommand('W',obs,'commit',second,Date.now());
  if(demo)await writer.applyIncome(c2);else{lost=true;await assert.rejects(writer.applyIncome(c2),/lost-capital-response/);lost=false;assert(await writer.pending());const sent=lastApply,beforeCalls=applyCalls;assert.equal((await writer.reconcile()).status,'Confirmed');assert.equal(applyCalls,beforeCalls);assert.deepEqual(JSON.parse(lastRecovery),['W','applyIncome',JSON.parse(sent)]);assert.equal(await writer.pending(),null);}
  obs=await writer.observe(project);assert.equal(obs.capital.capital,'25000');assert.equal(obs.capital.head,'2');assert.equal(obs.commitments.length,2);assert.equal(obs.capital.disbursed,'0');
  stage='capital-expand';await source.accredit(capitalCommand('W',obs,'accredit',extra,Date.now()));
  if(!demo){await writer.applyIncome(capitalCommand('W',obs,'expand',extra,Date.now()));obs=await writer.observe(project);assert.equal(obs.capital.capital,'30000');assert.equal(obs.capital.head,'3');assert.equal(obs.commitments[0].version,'2');assert.equal(obs.commitments[0].capital,'20000');assert.equal(obs.capital.remaining,'30000');assert.equal(obs.capital.recognized,'0');await assert.rejects(writer.applyIncome(capitalCommand('W',obs,'expand',extra,Date.now())));assert.equal(lastStatus,422);assert.equal(await writer.pending(),null);await admin('revoke_grant',[principal,'W','Write','F']);await assert.rejects(writer.applyIncome(capitalCommand('W',obs,'expand',extra,Date.now())));assert.equal(lastStatus,403);assert.equal(await writer.pending(),null);assert.deepEqual(await writer.observe(project),obs);console.log('PASS 12C.1 capital HTTP/pg: acreditación separada, rechazo principal propio, dos compromisos, pérdida de respuesta, reconciliación exacta, ampliación, replay y revocación');}
 }
 if(demo){
  console.log('LABORATORIO DESCARTABLE · identidad OIDC de ensayo, PostgreSQL real.');
  console.log('Abrí '+origin+'/profiles en el navegador. Elegí contabilidad, iniciá sesión y usá el workspace W.');
  if(nominalOrigin)console.log('Simulación nominal aislada: '+nominalOrigin+'/');
  console.log('CONFIG-ENSAYO: condiciones configuradas, C1=15000, C2=10000, evidencia DEMO-EXTRA de 5000 acreditada por otra identidad para ampliar C1 (acuerdo A).');
  console.log('Ctrl+C termina el servidor y elimina el contenedor y volumen de ensayo.');
  await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);});
 }else if(input.capital!==true){
 stage='static-assets';const landing=await fetch(origin+'/');assert.equal(landing.status,200);const html=await landing.text();assert(html.includes('name="grantflow-profile" content="financial-v2"'));assert(landing.headers.get('content-security-policy').includes("script-src 'self'"));
 for(const url of [...staticFiles.keys()].filter(k=>k!=='/'))assert.equal((await fetch(origin+url)).status,200);
 const path='/api/financial/v2/workspaces/W/listProjects';assert.equal((await fetch(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'["W",null]'})).status,401);
 stage='login';const a=await fetch(origin+'/auth/login',{redirect:'manual'});const pending=a.headers.getSetCookie()[0].split(';')[0];const b=await fetch(p.authorize(a.headers.get('location'),'gf-ui'),{redirect:'manual',headers:{Cookie:pending}});assert.equal(b.status,303);const cookie=b.headers.getSetCookie()[1].split(';')[0];
 let lost=false,mutations=0,lastStatus=0,lastMutationBody='',lastReconcileBody='';
 const transport=async(path,init)=>{const r=await fetch(origin+path,{...init,headers:{...init?.headers,Cookie:cookie,Origin:origin}});lastStatus=r.status;if(path.endsWith('/reconcileOperational'))lastReconcileBody=init.body;if(path.endsWith('/executeOperational')){lastMutationBody=init.body;mutations++;if(lost&&r.ok){await r.arrayBuffer();throw Error('injected_lost_http_response');}}return r;};
 const user=await financialSession(transport);assert.equal(user.principal,principal);const client=createFinancialClient({principal,workspace:'W',journal,transport});
 if(input.directory===true){
  stage='directory-operator';const operator=await pools.admin.connect();const denied=await pools.reader.connect();
  try{
   await assert.rejects(runIdentityOperator(denied,['directory','organizations']),/operator_role_denied/);
   const run=async(...args)=>runIdentityOperator(operator,args);
   stage='directory-profile';const profilePage=await fetch(origin+'/profiles');assert.equal(profilePage.status,200);const html=await profilePage.text();assert(html.includes('dual-adaptive/v2')&&html.includes('nominal-absolute/v1')&&!html.includes('href="http://'));
   stage='directory-pagination';const orgPage=await run('directory','organizations');assert.equal(orgPage.result.items.length,50);assert.equal(orgPage.result.next,orgPage.result.items.at(-1).id);const orgNext=await run('directory','organizations',orgPage.result.next);assert.equal(orgNext.result.items.length,2);assert.equal(orgNext.result.next,null);assert.equal(new Set([...orgPage.result.items,...orgNext.result.items].map(x=>x.id)).size,52);
   stage='directory-own-faculties';const baseline=await client.listProjects();assert.deepEqual(new Set(baseline.ownFaculties.map(f=>f.capability)),new Set(['Read','OwnReceipt','Configure']));
   stage='directory-principal';const newcomer=institutionalPrincipal(p.issuer,'gf-newcomer');await run('set-principal',newcomer,'true');await run('set-principal',newcomer,'false');assert((await run('directory','principals')).result.items.some(x=>x.id===newcomer&&!x.active));
   stage='directory-organization-workspace';await run('add-organization','DIR-ORG');await run('add-workspace','DIR-W');await run('set-membership',principal,'DIR-ORG','true');await run('set-workspace-org','DIR-W','DIR-ORG','true');
   const scoped=createFinancialClient({principal,workspace:'DIR-W',journal,transport});await assert.rejects(scoped.listProjects());
   stage='directory-grant';await run('issue-grant',principal,'DIR-ORG','DIR-W','Read','workspace');await run('issue-grant',principal,'DIR-ORG','DIR-W','Accredit','DIR-SOURCE');
   const directory=await run('directory','grants',principal,'DIR-W','Accredit');assert.equal(directory.result.items[0].id,'DIR-SOURCE');
   const members=await run('directory','memberships',principal);assert(members.result.items.some(x=>x.id==='DIR-ORG'&&x.active));
   const links=await run('directory','workspaceOrganizations','DIR-W');assert.deepEqual(links.result.items,[{id:'DIR-ORG',active:true}]);
   const read=await scoped.listProjects();assert.deepEqual(new Set(read.ownFaculties.map(f=>f.actorId)),new Set(['DIR-SOURCE','workspace']));assert.equal(read.items.length,0);assert.deepEqual((await client.listProjects()).ownFaculties,baseline.ownFaculties);
   stage='directory-revoke';await run('revoke-grant',principal,'DIR-W','Accredit','DIR-SOURCE');assert.deepEqual((await run('directory','grants',principal,'DIR-W','Accredit')).result.items,[]);assert(!(await scoped.listProjects()).ownFaculties.some(f=>f.capability==='Accredit'));
   stage='directory-membership-revoke';await run('set-membership',principal,'DIR-ORG','false');await assert.rejects(scoped.listProjects());
   await run('set-membership',principal,'DIR-ORG','true');await assert.rejects(scoped.listProjects());
   assert.deepEqual((await client.listProjects()).ownFaculties,baseline.ownFaculties);
   console.log('PASS 12C.1 operador separado, directorio HTTP, ámbito, altas, revocación, no resurrección y perfiles explícitos');
  }finally{operator.release(true);denied.release(true);}
 }else if(input.terms===true){
  stage='terms-opening';const list=await client.listProjects();assert(list.ownReceipt&&list.configureActors[0].actorId==='promoter');
  const draft={projectId:'UI-TERMS',openerId:'promoter',currencyId:'ARS',unitId:'ARS-centavo',assetId:'institutional-unit',Q:'10',validUntil:new Date(Date.now()+86400000).toISOString(),agreementId:'A',funderId:'F',agreementEvidenceId:'AG-A',agreementValidUntil:new Date(Date.now()+3600000).toISOString(),totalLimit:'900719925474099301'};
  await client.open(draft);const before=await client.observe('UI-TERMS');assert.equal(before.terms.termsReady,false);assert.equal(before.capital.capital,'0');
  const now=Date.now(),command=termsCommand('W',before,termsFixture(now),list.configureActors,now);
  stage='terms-rejection';const invalid=structuredClone(command);invalid.needs[1].valuation.evidenceId=invalid.needs[0].valuation.evidenceId;invalid.needs[1].authorization.valuationEvidenceId=invalid.needs[0].valuation.evidenceId;
  await assert.rejects(client.configure(invalid));assert.equal(lastStatus,422);assert.equal(await client.pending(),null);assert.deepEqual(await client.observe('UI-TERMS'),before);assert.equal(mutations,2);
  stage='terms-recovery';lost=true;await assert.rejects(client.configure(command),/injected_lost_http_response/);assert(await client.pending());assert.equal(mutations,3);const saved=lastMutationBody;
  const restored=createFinancialClient({principal,workspace:'W',journal,transport});assert.equal((await restored.reconcile()).status,'Confirmed');assert.equal(lastReconcileBody,saved);assert.equal(mutations,3);assert.equal(await restored.pending(),null);
  stage='terms-observation';const obs=await restored.observe('UI-TERMS');assert.equal(obs.capital.capital,'0');assert.equal(obs.capital.head,'0');assert.equal(obs.terms.termsReady,true);assert.deepEqual(obs.agreements.map(x=>x.agreementId),['A','B']);assert.equal(obs.needs.length,2);assert.equal(obs.needs[0].valuation.amount,'900719925474099301');assert.equal(obs.needs[0].authorization.limit,'900719925474099300');assert.equal(obs.commitments.length,0);assert.equal(obs.terms.rate.k,'15');assert.equal(obs.terms.rules.length,2);assert.deepEqual(obs.terms.jointObligations,[{groupId:'J',needIds:['N1','N2']}]);assert.equal(obs.terms.relations.length,4);assert.equal(obs.terms.policies.length,1);
  stage='terms-revoke';await admin('revoke_grant',[principal,'W','Configure','promoter']);lost=false;await assert.rejects(restored.configure(command));assert.equal(lastStatus,403);assert.equal(await restored.pending(),null);assert.deepEqual(await restored.observe('UI-TERMS'),obs);assert.equal(mutations,4);
  console.log('PASS 12C.1 configuración HTTP/pg: rollback 422, dos acuerdos, dos necesidades, reglas, representación, cobertura conjunta, recibo exacto sin reenvío, revocación y capital cero');
 }else{
 stage='catalog';const list=await client.listProjects();assert(list.items.length===50&&list.next);const next=await client.listProjects(list.next);assert(next.items.length===2&&next.next===null);assert.equal(list.configureActors[0].actorId,'promoter');assert(list.ownReceipt);
 const other=createFinancialClient({principal,workspace:'W2',journal,transport});await assert.rejects(other.listProjects());
 const scoped=await client.observe('B1-SERVER');assert.equal(scoped.capital.projectId,'B1-SERVER');assert(scoped.terms.termsReady);
 stage='opening';const draft={projectId:'UI-NEW',openerId:'promoter',currencyId:'ARS',unitId:'ARS-centavo',assetId:'institutional-unit',Q:'10',validUntil:new Date(Date.now()+86400000).toISOString(),agreementId:'UI-A',funderId:'F',agreementEvidenceId:'UI-AG-1',agreementValidUntil:new Date(Date.now()+3600000).toISOString(),totalLimit:'90071992547409931234'};
 lost=true;await assert.rejects(client.open(draft),/injected_lost_http_response/);assert(await client.pending());assert.equal(mutations,1);
 const restored=createFinancialClient({principal,workspace:'W',journal,transport});assert.equal((await restored.reconcile()).status,'Confirmed');assert.equal(mutations,1);assert.equal(await restored.pending(),null);
 const obs=await restored.observe('UI-NEW');assert.equal(obs.capital.head,'0');assert.equal(obs.capital.capital,'0');assert.equal(obs.terms.termsReady,false);assert.equal(obs.agreements[0].totalLimit,draft.totalLimit);assert.equal(obs.agreements[0].funderId,'F');assert.equal(obs.commitments.length,0);
 stage='revoke';await admin('revoke_grant',[principal,'W','Read','workspace']);await assert.rejects(restored.listProjects());await assert.rejects(restored.observe('UI-NEW'));
 console.log('PASS 12C.1 HTTP/OIDC/pg: build financiero, catálogo 50+2, ámbito, apertura exacta, recuperación sin reenvío, revocación');
 }
 }
}catch(e){console.error('FAIL 12C.1 runtime '+stage+' '+(e?.name==='AssertionError'?'assertion':'runtime'));process.exitCode=1;}
finally{if(nominal)await new Promise(resolve=>nominal.close(resolve));await app?.close();await compute?.close();await p?.close();await Promise.allSettled(Object.values(pools).map(pool=>pool.end()));}
