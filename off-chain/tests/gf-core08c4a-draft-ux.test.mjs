import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newDraft, firstDraftIssue, newReview, prepareReview, takeReview, invalidateReview, draftSteps } from '../frontend-vue/src/api/draft-form.ts';
import { referenceChoices, firstReferenceIssue, pesosEnabled, pesosToCentavos, centavosToPesos, displayDraftAmount } from '../frontend-vue/src/api/draft-presentation.ts';
import { createClient } from '../frontend-vue/src/api/client.ts';
import { createLabServer } from '../frontend/server.mjs';
import { prepareProjectDraft } from '../application/project-draft.mjs';

const window = (validFrom='0',validUntil='100') => ({validFrom,validUntil});
function fixture() {
  return Object.assign(newDraft(), {
    metadata:{id:'ux-propio',label:'Proyecto UX'},scope:{scenarioId:'ctx-ux',projectId:'P-UX'},
    denomination:{currencyId:'ARS',unitId:'ARS-centavo'},at:'10',projectWindow:window(),
    openerId:'uni',closingAuthorities:['uni'],
    needs:[{needId:'N1',categoryId:'salud',beneficiaryId:'uni',recipientId:'prov',valuationAuthorityId:'uni',authorizationAuthorityId:'coop',coverage:'FULL_REQUIRED',valuation:{amount:'500000000',window:window('1','70')},authorization:{limit:'350000000',window:window('2','80')}}],
    agreements:[{agreementId:'A1',funderId:'uni',totalLimit:'300000000',window:window('3','90'),categories:[{categoryId:'salud',limit:'300000000'},{categoryId:'otra',limit:'100'}],needs:[{needId:'N1',limit:'300000000'}]}],
    revisionPolicies:[{agreementId:'A1',window:window('3','90'),requiredParties:['uni'],grants:[{partyId:'uni',actorId:'uni',window:window('4','80')}]}],
  });
}

test('referencias compartidas excluyen IDs inválidos y duplicados sin modificar el borrador', () => {
  const d=fixture();d.needs.push({...d.needs[0]},{...d.needs[0],needId:'N2',categoryId:'otro'},{...d.needs[0],needId:'mal\n',categoryId:''});
  const before=JSON.stringify(d);
  assert.deepEqual(referenceChoices(d),{needs:['N1','N2'],agreements:['A1'],categories:['salud','otro']});
  assert.equal(JSON.stringify(d),before);
});
test('renombrar o quitar necesidad deja referencia obsoleta explícita y no la sustituye', () => {
  const d=fixture();d.needs[0].needId='N2';
  assert.equal(firstReferenceIssue(d).path,'$.agreements[0].needs[0].needId');
  assert.equal(d.agreements[0].needs[0].needId,'N1');
  d.agreements[0].needs[0].needId='N2';assert.equal(firstReferenceIssue(d),null);
  d.needs=[];assert.equal(firstReferenceIssue(d).path,'$.agreements[0].needs[0].needId');
});
test('renombrar acuerdo no reasigna política ni sus representaciones', () => {
  const d=fixture();d.agreements[0].agreementId='A2';
  assert.equal(firstReferenceIssue(d).path,'$.revisionPolicies[0].agreementId');
  assert.equal(d.revisionPolicies[0].agreementId,'A1');
  d.revisionPolicies[0].agreementId='A2';assert.equal(firstReferenceIssue(d),null);
});
test('categoría adicional válida no se restringe a necesidades existentes', () => {
  const d=fixture();assert.equal(firstReferenceIssue(d),null);
  assert.equal(prepareProjectDraft(d).status,'PreparedGenesis');
  d.agreements[0].categories=[{categoryId:'otra',limit:'300000000'}];
  assert.equal(firstReferenceIssue(d),null);
  assert.equal(prepareProjectDraft(d).reason,'category_not_covered');
});
test('conversión exacta de pesos admite coma y punto decimal sin separador de miles', () => {
  for(const [input,expected] of [['0','0'],['0,01','1'],['1.2','120'],['1250,50','125050'],['90071992547409,93','9007199254740993']]) {
    assert.equal(pesosToCentavos(input),expected);
    assert.equal(pesosToCentavos(centavosToPesos(expected)),expected);
  }
});
test('conversión rechaza formatos ambiguos, cantidades negativas y redondeos', () => {
  for(const input of ['','01','1,','1.','1,234','1.234,50','1,234.50','1e3','-1','+1',' 1','1\n','NaN','1.23456789','0'.repeat(100)]) assert.equal(pesosToCentavos(input),null,input);
  for(const input of ['','01','1e3','-1','1.2','1\n']) assert.equal(centavosToPesos(input),null,input);
});
test('conversión conserva frontera exacta de 256 bits y rechaza su sucesor', () => {
  const max=(1n<<256n)-1n, next=max+1n;
  assert.equal(pesosToCentavos(centavosToPesos(String(max))),String(max));
  assert.equal(centavosToPesos(String(next)),null);
  assert.equal(pesosToCentavos(`${next/100n},${String(next%100n).padStart(2,'0')}`),null);
});
test('conversión y símbolo monetario requieren par explícito ARS y ARS-centavo', () => {
  const d=fixture();assert.equal(pesosEnabled(d.denomination),true);
  assert.equal(displayDraftAmount('125050',d.denomination),'$\u00a01.250,50');
  for(const denomination of [{currencyId:'USD',unitId:'ARS-centavo'},{currencyId:'ARS',unitId:'otra'}]) {
    assert.equal(pesosEnabled(denomination),false);
    assert.equal(displayDraftAmount('125050',denomination),`125.050 ${denomination.unitId}`);
  }
});
test('solo cantidades monetarias usan conversión; instantes permanecen enteros explícitos', () => {
  const marked=[];function walk(fields,path) {for(const f of fields) {if(f.money)marked.push(`${path}.${f.key}`);if(f.fields)walk(f.fields,`${path}.${f.key}`);}}
  walk(draftSteps.flatMap(s=>s.fields),'$');
  assert.deepEqual(marked,['$.needs.valuation.amount','$.needs.authorization.limit','$.agreements.totalLimit','$.agreements.categories.limit','$.agreements.needs.limit']);
  const d=fixture();d.needs[0].valuation.amount=pesosToCentavos('1,999')??'';
  assert.equal(firstDraftIssue(d).path,'$.needs[0].valuation.amount');
});

test('rechazo HTTP real explica categoría no cubierta y conserva código y ruta', async t => {
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const client=createClient((p,o)=>fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}}));
  const d=fixture();d.agreements[0].categories=[{categoryId:'otra',limit:'300000000'}];
  await assert.rejects(client.prepareDraft(d), e=>e.message.startsWith('$.agreements[0].needs[0].needId:') && e.message.includes('Añadí al acuerdo un límite para la categoría') && e.message.includes('category_not_covered'));
  assert.deepEqual(await client.list(),[]);
});
test('rechazo nuevo sin traducción conocida conserva diagnóstico sin asumir aceptación', async () => {
  const client=createClient(async()=>new Response(JSON.stringify({status:'Rejected',path:'$',reason:'future_reason',effectiveAuthorization:false})));
  await assert.rejects(client.prepareDraft(fixture()),/servidor rechazó.*future_reason/);
});
test('previsualización usa copia preparada y conserva exactamente importes convertidos', async t => {
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
  const origin=`http://127.0.0.1:${server.address().port}`, actions=[];
  const client=createClient((p,o)=>{actions.push(JSON.parse(o.body).action);return fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}});});
  const d=fixture(),r=newReview();d.needs[0].valuation.amount=pesosToCentavos('90071992547409,93');
  assert.equal(await prepareReview(r,d,client.prepareDraft),true);
  const prepared=JSON.parse(r.snapshot);assert.equal(prepared.needs[0].valuation.amount,'9007199254740993');
  assert.equal(r.preview.preview.economicDemand.$bigint,'9007199254740993');
  assert.equal(r.preview.preview.totals.capital.$bigint,'0');
  d.needs[0].authorization.limit='1';assert.equal(prepared.needs[0].authorization.limit,'350000000');
  assert.equal(takeReview(r,d),null);assert.deepEqual(actions,['prepareDraft']);
  assert.equal(await prepareReview(r,d,client.prepareDraft),true);invalidateReview(r);assert.equal(r.snapshot,null);assert.equal(takeReview(r,d),null);
});
test('cableado estático: listas únicas, revisión desde snapshot, edición exacta y sin HTML arbitrario', () => {
  const root=new URL('../frontend-vue/src/',import.meta.url), read=p=>readFileSync(new URL(p,root),'utf8');
  const v=read('views/ProjectDraftView.vue'), f=read('components/DraftFields.vue'), m=read('components/DraftMoneyField.vue'), review=read('components/DraftEconomicReview.vue');
  assert.match(v,/JSON\.parse\(review\.snapshot\)/);assert.match(v,/:snapshot="preparedDraft"/);
  assert.match(v,/firstReferenceIssue\(draft,references\.value\)/);assert.equal((v.match(/<datalist\b/g)||[]).length,1);
  assert.match(f,/:list="f\.reference/);assert.doesNotMatch(f,/<datalist\b/);
  assert.match(m,/emit\('update', pesosToCentavos\(value\) \?\? ''\)/);
  assert.match(review,/Máximo autorizado/);assert.match(review,/Límite total/);
  for(const s of [v,f,m,review])assert.doesNotMatch(s,/v-html|innerHTML|localStorage|sessionStorage|type="number"/);
});
