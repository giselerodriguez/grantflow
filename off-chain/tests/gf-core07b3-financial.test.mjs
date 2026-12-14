import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from '../frontend-vue/src/api/client.ts';
import {parseMoney,moneyInput,displayResidual,contribution,needRevision,agreementDraft,agreementRevision,revisionOperation,readPrepared} from '../frontend-vue/src/api/financial.ts';
import {view} from '../frontend-vue/src/api/contracts.ts';
const bi=n=>({$bigint:String(n)}), q=n=>bi(BigInt(n)*100000000n);
async function session(t){
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r)}));
  const url=`http://127.0.0.1:${server.address().port}`, actions=[];
  const transport=(p,o)=>{actions.push(JSON.parse(o.body).action);return fetch(url+p,{...o,headers:{...o.headers,Origin:url}})};
  const client=createClient(transport);
  const raw=async(action,fields={})=>(await transport('/api',{method:'POST',headers:{'Content-Type':'application/json','X-GrantFlow-Local':'1'},body:JSON.stringify({action,...fields})})).json();
  await client.createExample('base','Proyecto');
  const inspect=()=>client.inspect('base');
  const fund=async(text='3000000',index=0)=>{const v=await inspect();await client.applyOperation(v.info,contribution(v,v.agreements[index],{at:v.context.at.$bigint,until:'100',amount:text,refundOwner:'refund-owner',confirmed:true}));return inspect();};
  const settle=async()=>{const v=await inspect(), r=await raw('plan',{id:'base',request:{at:v.context.at,orderId:'O1',selection:[]}});assert.equal(r.status,'PreparedAllocation',r.reason);await client.applyOperation(v.info,{kind:'Settlement',command:r.order,evidence:r.prepared.requiredActors.map((actorId,i)=>({kind:'HypotheticalSettlementConsent',id:`SET-${i}`,actorId,intentDigest:r.prepared.intentDigest}))});return inspect();};
  return {client,raw,actions,inspect,fund,settle};
}
const consent=(p,confirmed=true)=>p.requiredParties.map(partyId=>({partyId,confirmed,actorId:'',grantId:''}));
function grants(p){return p.requiredParties.map(partyId=>({partyId,confirmed:true,actorId:partyId==='uni'?'rep-uni':'rep-partner',grantId:partyId==='uni'?'g1':'g2'}));}
test('pesos a centavos exactos y límites de entrada sin coma flotante',()=>{
  assert.deepEqual(displayResidual(q(2),q(3)),q(0));assert.deepEqual(displayResidual(q(3),q(2)),q(1));assert.deepEqual(parseMoney('3000000'),q(3));assert.deepEqual(parseMoney('3000000,01'),bi(300000001));assert.deepEqual(parseMoney('0.1'),bi(10));assert.deepEqual(parseMoney('9007199254740993,01'),bi('900719925474099301'));assert.equal(moneyInput(bi('900719925474099301')),'9007199254740993,01');
  const max=(1n<<256n)-1n;assert.deepEqual(parseMoney(moneyInput(bi(max))),bi(max));assert.throws(()=>parseMoney(moneyInput(bi(max+1n))));
  for(const bad of ['','-1','1e6','1.000,00','1,000','01','1.',' 1','1,001','NaN','Infinity']) assert.throws(()=>parseMoney(bad),bad);
});
test('vista agrupada conserva versiones ámbitos titulares y vigencias',async t=>{
  const x=await session(t);x.actions.length=0;const v=await x.inspect();assert.deepEqual(x.actions,['inspect']);assert.equal(v.agreements[0].version.$bigint,'1');assert.deepEqual(v.agreements[0].totalLimit,q(5));assert.equal(v.needs[0].authorization.valuationEvidenceId,v.needs[0].valuationRecord.evidenceId);assert.equal(v.context.scenarioId,'s1');assert.equal(v.projectWindow.validUntil.$bigint,'100');assert.deepEqual(v.commitments,[]);
});
test('constituye tres millones desde formulario y refresca sin recalcular AE',async t=>{
  const x=await session(t);const v=await x.inspect();const operation=contribution(v,v.agreements[0],{at:'0',until:'100',amount:'3000000,00',refundOwner:'uni',confirmed:true});x.actions.length=0;await x.client.applyOperation(v.info,operation);const next=await x.inspect();assert.deepEqual(x.actions,['apply','inspect']);assert.deepEqual(next.totals.capital,q(3));assert.deepEqual(next.totals.remaining,q(3));assert.deepEqual(next.totals.disbursed,q(0));assert.equal(next.commitments[0].refundOwnerId,'uni');assert.equal(next.info.operationCount,1);
});
test('aporte requiere hipótesis y unidad soportada; SP rechaza aporte cero',async t=>{
  const x=await session(t);const v=await x.inspect(),a=v.agreements[0],input={at:'0',until:'100',amount:'0',refundOwner:'uni',confirmed:false};assert.throws(()=>contribution(v,a,input),/hipótesis/);assert.throws(()=>contribution({...v,unitId:'OTRA'},a,{...input,confirmed:true}),/ARS/);await assert.rejects(x.client.applyOperation(v.info,contribution(v,a,{...input,confirmed:true})));assert.deepEqual(await x.inspect(),v);
});
test('revaloración y autorización son dos transiciones con consentimiento explícito',async t=>{
  const x=await session(t);const before=await x.fund();const v=await x.settle();assert.deepEqual(v.totals.disbursed,q(3));const n=v.needs[0];const command=needRevision(v,n,'Valuation','1','2000000');const p=await x.client.prepareRevision(v.info,command);assert.deepEqual(p.requiredParties,['val']);assert.throws(()=>revisionOperation(command,p,consent(p,false)),/consentimiento/);assert.deepEqual(await x.inspect(),v);await x.client.applyOperation(v.info,revisionOperation(command,p,consent(p)));const revised=await x.inspect();assert.deepEqual(revised.needs[0].paid,q(3));assert.deepEqual(revised.historicalExcess,q(1));assert.deepEqual(revised.totals,v.totals);assert.equal(revised.needs[0].authorization.valuationVersion.$bigint,'1');assert.equal(revised.needs[0].valuationRecord.version.$bigint,'2');const auth=needRevision(revised,revised.needs[0],'Authorization','1','2000000');const p2=await x.client.prepareRevision(revised.info,auth);assert.deepEqual(p2.requiredParties,['auth']);await x.client.applyOperation(revised.info,revisionOperation(auth,p2,consent(p2)));const final=await x.inspect();assert.equal(final.needs[0].authorization.valuationVersion.$bigint,'2');assert.equal(final.info.operationCount,before.info.operationCount+3);assert.deepEqual(final.totals,v.totals);
});
test('revisión de acuerdo amplía ámbitos sin borrar consumos ni duplicar capital',async t=>{
  const x=await session(t);await x.fund();const v=await x.settle(),a=v.agreements[0],d=agreementDraft(a);d.categories.push({categoryId:'infra',value:'2000000'});d.needs.push({needId:'Infraestructura',categoryId:'infra',value:'2000000'});const command=agreementRevision(v,a,'1',d),p=await x.client.prepareRevision(v.info,command);assert.deepEqual(p.requiredParties,['uni','partner']);assert.deepEqual(command.after.spent,q(3));assert.deepEqual(command.after.needs[0].spent,q(3));assert.deepEqual(command.after.needs[1].spent,q(0));await x.client.applyOperation(v.info,revisionOperation(command,p,grants(p)));const next=await x.inspect();assert.equal(next.agreements[0].version.$bigint,'2');assert.deepEqual(next.agreements[0].spent,q(3));assert.deepEqual(next.agreements[0].needs[1].limit,q(2));assert.deepEqual(next.totals,v.totals);
});
test('facultades incorrectas y acuerdo sin política son rechazados por servidor',async t=>{
  const x=await session(t),v=await x.inspect(),a=v.agreements[0];const command=agreementRevision(v,a,'0',agreementDraft(a)),p=await x.client.prepareRevision(v.info,command);const c=grants(p);c[1].grantId='g1';await assert.rejects(x.client.applyOperation(v.info,revisionOperation(command,p,c)));assert.deepEqual(await x.inspect(),v);const b=v.agreements[1];await assert.rejects(x.client.prepareRevision(v.info,agreementRevision(v,b,'0',agreementDraft(b))));assert.deepEqual(await x.inspect(),v);
});
test('cabeza obsoleta no reintenta ni actualiza automáticamente consentimiento',async t=>{
  const x=await session(t),v=await x.inspect(),n=v.needs[0];const command=needRevision(v,n,'Valuation','0','3500000'),p=await x.client.prepareRevision(v.info,command);await x.fund();const latest=await x.inspect();x.actions.length=0;await assert.rejects(x.client.applyOperation(v.info,revisionOperation(command,p,consent(p))),/cambió/);assert.deepEqual(x.actions,['apply']);assert.deepEqual(await x.inspect(),latest);
});
test('preparación rechaza modalidad efectiva huella ajena y partes duplicadas',async t=>{
  const x=await session(t),v=await x.inspect(),command=needRevision(v,v.needs[0],'Valuation','0','4000000');const raw=await x.raw('revision',{id:'base',command});assert.equal(raw.status,'Prepared');for(const bad of [{...raw,effectiveAuthorization:true},{...raw,bundleId:'other'},{...raw,intentDigest:'invalid'},{...raw,requiredParties:['val','val']}]) assert.throws(()=>readPrepared(bad,command));
});
test('vista rechaza ámbito ajeno y autorización de otra necesidad',async t=>{
  const x=await session(t),raw=await x.raw('inspect',{id:'base'});const wrong=structuredClone(raw);wrong.project.snapshot.agreements[0].scenarioId='other';assert.throws(()=>view(wrong,'base'),/Ámbito/);const auth=structuredClone(raw);auth.project.snapshot.needs[0].authorization.needId='Educacion';assert.throws(()=>view(auth,'base'),/Autorización/);
});
test('respuesta de escritura incompatible no se presenta como operación aplicada',async t=>{
  const x=await session(t),v=await x.inspect(),raw=await x.raw('inspect',{id:'base'});const fake=createClient(async()=>new Response(JSON.stringify({status:'Applied',effectiveAuthorization:false,info:raw.info})));await assert.rejects(fake.applyOperation(v.info,{kind:'CommitFunds'}),/incompatible/);
});
