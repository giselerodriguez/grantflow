import test from 'node:test';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient,UnconfirmedWrite} from '../frontend-vue/src/api/client.ts';
import {prepareProjectDraft} from '../application/project-draft.mjs';
const win=(validFrom='0',validUntil='100')=>({validFrom,validUntil});
const draft=()=>({version:'hypothetical-project-draft/v1',metadata:{id:'propio',label:'Proyecto propio'},scope:{scenarioId:'contexto',projectId:'P-2027'},denomination:{currencyId:'ARS',unitId:'ARS-centavo'},at:'10',projectWindow:win(),openerId:'uni',closingAuthorities:['uni'],needs:[{needId:'N1',categoryId:'salud',beneficiaryId:'uni',recipientId:'prov',valuationAuthorityId:'uni',authorizationAuthorityId:'coop',coverage:'FULL_REQUIRED',valuation:{amount:'9007199254740993',window:win('1','70')},authorization:{limit:'100',window:win('2','80')}}],agreements:[{agreementId:'A',funderId:'uni',totalLimit:'500',window:win('3','90'),categories:[{categoryId:'salud',limit:'200'}],needs:[{needId:'N1',limit:'150'}]}],revisionPolicies:[]});
async function session(t){
 const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r)}));
 const url=`http://127.0.0.1:${server.address().port}`, actions=[];
 const transport=async(path,init)=>{actions.push(JSON.parse(init.body).action);return fetch(url+path,{...init,headers:{...init.headers,Origin:url}})};
 const raw=async(action,fields={},headers={})=>{const r=await fetch(url+'/api',{method:'POST',headers:{'Content-Type':'application/json','X-GrantFlow-Local':'1',Origin:url,...headers},body:JSON.stringify({action,...fields})});return {http:r.status,...await r.json()};};
 return {client:createClient(transport),raw,transport,actions};
}
const reverse=x=>Array.isArray(x)?x.map(reverse):x!==null&&typeof x==='object'?Object.fromEntries(Object.entries(x).reverse().map(([k,v])=>[k,reverse(v)])):x;
test('HTTP prepara borrador determinista sin constituir escenario ni entregar genesis',async t=>{
 const x=await session(t),d=draft(),p=await x.raw('prepareDraft',{draft:d});assert.equal(p.http,200);assert.equal(p.status,'PreparedGenesis');assert.equal(p.scope,'LocalTemporary');assert.equal(p.effectiveAuthorization,false);assert.equal(Object.hasOwn(p,'genesis'),false);assert.match(p.draftDigest,/^[a-f0-9]{64}$/);assert.equal(p.info.root,prepareProjectDraft(d).info.root);assert.equal(p.preview.economicDemand.$bigint,'9007199254740993');assert.deepEqual(await x.raw('prepareDraft',{draft:reverse(d)}),p);assert.deepEqual(await x.client.list(),[]);
});
test('HTTP confirma solo borrador revisado y vuelve a derivar genesis exacta',async t=>{
 const x=await session(t),d=draft(),p=await x.client.prepareDraft(d);const r=await x.client.confirmDraft(reverse(d),p);assert.deepEqual(r,p.info);const view=await x.client.inspect(r.id);assert.equal(view.totals.capital.$bigint,'0');assert.equal(view.needs[0].valuation.$bigint,'9007199254740993');assert.equal(view.needs[0].authorization.limit.$bigint,'100');const a=await x.client.exportArchive(r.id);assert.equal(JSON.parse(a.archive).body.root,p.info.root);assert.equal((await x.client.list()).length,1);
});
test('HTTP rechaza cambios economicos y de presentacion con huella anterior',async t=>{
 const x=await session(t),d=draft(),p=await x.client.prepareDraft(d);for(const edit of [d=>d.needs[0].authorization.limit='99',d=>d.metadata.label='Otro nombre',d=>d.metadata.id='otro',d=>d.projectWindow.validUntil='101']){const changed=structuredClone(d);edit(changed);const r=await x.raw('confirmDraft',{draft:changed,expectedDigest:p.draftDigest});assert.equal(r.reason,'draft_changed');assert.equal(r.http,400);assert.equal(r.status,'Rejected');}assert.deepEqual(await x.client.list(),[]);
});
test('HTTP rechaza campos inyectados ambito arbitrario y origen no local',async t=>{
 const x=await session(t),d=draft(),p=await x.client.prepareDraft(d);for(const fields of [{draft:d,expectedDigest:p.draftDigest,workspace:'otro'},{draft:d,expectedDigest:p.draftDigest,genesis:{}},{draft:{...d,capital:'5'},expectedDigest:p.draftDigest},{draft:d,expectedDigest:'0'},{draft:d,expectedDigest:p.draftDigest,principal:'otro'}])assert.equal((await x.raw('confirmDraft',fields)).status,'Rejected');assert.equal((await x.raw('prepareDraft',{draft:d},{Origin:'https://otro.invalid'})).http,403);const invalid=structuredClone(d);invalid.needs[0].valuation.amount='1e3';const r=await x.raw('prepareDraft',{draft:invalid});assert.equal(r.path,'$.needs[0].valuation.amount');await assert.rejects(x.client.prepareDraft(invalid),/valuation.amount/);assert.deepEqual(await x.client.list(),[]);
});
test('HTTP confirmaciones simultaneas reservan una sola identidad temporal',async t=>{
 const x=await session(t),d=draft(),p=await x.client.prepareDraft(d);const calls=await Promise.all([x.raw('confirmDraft',{draft:d,expectedDigest:p.draftDigest}),x.raw('confirmDraft',{draft:d,expectedDigest:p.draftDigest})]);assert.deepEqual(calls.map(r=>r.status).sort(),['Created','Rejected']);assert.equal(calls.find(r=>r.status==='Rejected').reason,'scenario_id');assert.equal((await x.client.list()).length,1);
});
test('cliente rechaza previsualizacion incompatible y acuse alterado sin repetir escritura',async t=>{
 const x=await session(t),d=draft();const alter=(action,fn)=>createClient(async(path,init)=>{const response=await x.transport(path,init);if(JSON.parse(init.body).action!==action)return response;const data=await response.json();fn(data);return new Response(JSON.stringify(data),{status:response.status});});
 await assert.rejects(alter('prepareDraft',r=>r.preview.totals.capital.$bigint='1').prepareDraft(d),/capital implicito|capital implícito/);const p=await x.client.prepareDraft(d);x.actions.length=0;await assert.rejects(alter('confirmDraft',r=>r.info.root='a'.repeat(64)).confirmDraft(d,p),UnconfirmedWrite);assert.deepEqual(x.actions,['confirmDraft']);assert.equal((await x.client.list()).length,1);
});
test('cliente distingue rechazo explicito y respuesta perdida de confirmacion',async t=>{
 const x=await session(t),d=draft(),p=await x.client.prepareDraft(d),changed=structuredClone(d);changed.needs[0].authorization.limit='101';await assert.rejects(x.client.confirmDraft(changed,p),e=>!(e instanceof UnconfirmedWrite)&&/cambió/.test(e.message));const lost=createClient(async(path,init)=>{await x.transport(path,init);throw Error('respuesta perdida');});x.actions.length=0;await assert.rejects(lost.confirmDraft(d,p),UnconfirmedWrite);assert.deepEqual(x.actions,['confirmDraft']);assert.equal((await x.client.list()).length,1);await assert.rejects(x.client.confirmDraft(d,p),e=>!(e instanceof UnconfirmedWrite)&&/identificador/.test(e.message));
});
