import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLabServer } from '../frontend/server.mjs';
import { createClient } from '../frontend-vue/src/api/client.ts';
import { view, info, chartShare, capitalSegments, formatAmount } from '../frontend-vue/src/api/contracts.ts';
const bi = x => ({$bigint:String(x)});
const q = x => bi(BigInt(x)*100000000n);
async function session(t) {
  const s=createLabServer(); await new Promise(r=>s.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{s.closeAllConnections();s.close(r)}));
  const url=`http://127.0.0.1:${s.address().port}`, actions=[];
  const transport=(p,o)=>{actions.push(JSON.parse(o.body).action);return fetch(url+p,{...o,headers:{...o.headers,Origin:url}})};
  const client=createClient(transport);
  const raw=async(action,fields={})=>(await transport('/api',{method:'POST',headers:{'Content-Type':'application/json','X-GrantFlow-Local':'1'},body:JSON.stringify({action,...fields})})).json();
  await client.createExample('base','Proyecto');
  async function fund(id='base', amount=q(3)) {
    const v=await raw('inspect',{id}), s=v.project.snapshot, a=s.agreements[0];
    const r=await raw('apply',{id,head:v.info.head,operation:{kind:'CommitFunds',command:{...s.context,mode:'Hypothetical',expectedSnapshotId:s.snapshotId,commitmentId:'A1',agreementId:a.agreementId,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,funderId:a.funderId,refundOwnerId:'refund-owner',amount,validFrom:bi(0),validUntil:bi(100),hypothesis:{kind:'HypotheticalContribution',id:'H-A1',actorId:a.funderId}}}});
    assert.equal(r.status,'Applied',r.reason);
  }
  return {client,raw,actions,fund};
}
test('resumen y participantes se derivan de una sola inspección real',async t=>{
  const x=await session(t);x.actions.length=0;const v=await x.client.inspect('base');
  assert.deepEqual(x.actions,['inspect']);assert.deepEqual(v.budget,q(10));assert.deepEqual(v.economicDemand,q(10));assert.equal(v.participants.length,8);
  assert.deepEqual(v.participants.find(p=>p.id==='uni').roles,[{role:'Financiador',scopes:['Acuerdo A']},{role:'Beneficiario',scopes:['Necesidad Salud','Necesidad Educacion','Necesidad Infraestructura']}]);
  assert.deepEqual(v.needs.map(n=>n.valuation),[q(3),q(2),q(5)]);assert.equal(v.info.parent,null);
});
test('titular de devolución independiente y roles contextualizados tras un aporte',async t=>{
  const x=await session(t);await x.fund();const v=await x.client.inspect('base');
  assert.deepEqual(v.totals.capital,q(3));assert.deepEqual(v.totals.remaining,q(3));assert.deepEqual(v.totals.disbursed,q(0));
  assert.deepEqual(v.participants.find(p=>p.id==='refund-owner').roles,[{role:'Titular de devolución',scopes:['Compromiso A1']}]);
  assert.deepEqual(v.participants.find(p=>p.id==='uni').roles[0].scopes,['Acuerdo A','Compromiso A1']);
});
test('bifurca con cabeza explícita y conserva origen y operaciones',async t=>{
  const x=await session(t);await x.fund();const v=await x.client.inspect('base');x.actions.length=0;
  const f=await x.client.fork(v.info,'alt','Alternativa');assert.deepEqual(x.actions,['fork']);
  assert.deepEqual(f.parent,{id:'base',head:v.info.head,operationCount:1});assert.equal(f.root,v.info.root);assert.equal(f.head,v.info.head);
  assert.deepEqual((await x.client.inspect('alt')).totals,v.totals);assert.deepEqual(await x.client.inspect('base'),v);
  assert.equal((await x.client.list()).length,2);
});
test('rama independiente y retiro de catálogo no alteran el origen',async t=>{
  const x=await session(t);const base=await x.client.inspect('base');await x.client.fork(base.info,'alt','Alternativa');await x.fund('alt');
  const alt=await x.client.inspect('alt');assert.deepEqual(alt.totals.capital,q(3));assert.deepEqual(await x.client.inspect('base'),base);
  const archive=await x.client.exportArchive('alt');x.actions.length=0;await x.client.remove(alt.info);assert.deepEqual(x.actions,['remove']);
  assert.deepEqual((await x.client.list()).map(i=>i.id),['base']);await x.client.importArchive(archive.archive,archive.digest);assert.deepEqual(await x.client.inspect('alt'),alt);assert.deepEqual(await x.client.exportArchive('alt'),archive);
});
test('cabeza obsoleta rechaza bifurcación y retiro sin reintentos',async t=>{
  const x=await session(t);const old=(await x.client.inspect('base')).info;await x.fund();x.actions.length=0;
  await assert.rejects(x.client.fork(old,'alt','Alternativa'),/cambió/);await assert.rejects(x.client.remove(old),/cambió/);assert.deepEqual(x.actions,['fork','remove']);assert.equal((await x.client.list()).length,1);
});
test('identificadores inválidos y duplicados no alteran catálogo',async t=>{
  const x=await session(t);const base=(await x.client.inspect('base')).info;x.actions.length=0;
  await assert.rejects(x.client.fork(base,'base','Igual'));await assert.rejects(x.client.fork(base,'mal id','Mal'));assert.deepEqual(x.actions,[]);
  await x.client.fork(base,'alt','Alternativa');await assert.rejects(x.client.fork(base,'alt','Duplicada'),/identificador/);assert.equal((await x.client.list()).length,2);
});
test('gráficos exactos en geometría acotada y sin división por cero',()=>{
  assert.equal(chartShare(bi(0),bi(0)),0);assert.equal(chartShare(bi(5),bi(3)),1000);
  const n=2n**256n-1n;assert.equal(chartShare(bi(n-1n),bi(n)),999);
  assert.deepEqual(capitalSegments({capital:bi(3),disbursed:bi(1),returned:bi(1),remaining:bi(1)}),{disbursed:333,returned:333,remaining:334});
  assert.deepEqual(capitalSegments({capital:bi(0),disbursed:bi(0),returned:bi(0),remaining:bi(0)}),{disbursed:0,returned:0,remaining:0});
  assert.equal(formatAmount(bi('900719925474099301'),'ARS-centavo'),'$\u00a09.007.199.254.740.993,01');
});
test('rechaza respuestas de lectura inconsistentes y origen falso',async t=>{
  const x=await session(t);const raw=await x.raw('inspect',{id:'base'});
  const bad=structuredClone(raw);bad.project.totals.remaining=q(1);assert.throws(()=>view(bad,'base'),/inconsistentes/);
  const offset=structuredClone(raw);offset.project.economicDemand=q(11);offset.project.historicalExcess=q(1);assert.throws(()=>view(offset,'base'),/inconsistentes/);
  const roles=structuredClone(raw);roles.project.snapshot.needs[0].recipientId=null;assert.throws(()=>view(roles,'base'),/Identificador/);
  const dup=structuredClone(raw);dup.project.snapshot.needs.push(dup.project.snapshot.needs[0]);assert.throws(()=>view(dup,'base'),/duplicada/);
  assert.throws(()=>info({...raw.info,parent:{id:'base',head:raw.info.head,operationCount:0}}),/bifurcación/);
  const spoof=structuredClone(raw.info);spoof.id='alt';spoof.parent={id:'base',head:raw.info.head,operationCount:0};spoof.root='a'.repeat(64);
  const client=createClient(async()=>new Response(JSON.stringify({status:'Forked',info:spoof})));
  await assert.rejects(client.fork(info(raw.info),'alt','Alt'),/Bifurcación incompatible/);
});
test('una necesidad con exceso histórico conserva importe y demanda de otras necesidades',async t=>{
  const x=await session(t);await x.fund();const r=await x.raw('plan',{id:'base',request:{at:bi(0),orderId:'O1',selection:[]}});assert.equal(r.status,'PreparedAllocation',r.reason);
  const before=await x.raw('inspect',{id:'base'});const evidence=r.prepared.requiredActors.map((actorId,i)=>({kind:'HypotheticalSettlementConsent',id:`E-${i}`,actorId,intentDigest:r.prepared.intentDigest}));
  assert.equal((await x.raw('apply',{id:'base',head:before.info.head,operation:{kind:'Settlement',command:r.order,evidence}})).status,'Applied');
  const b=await x.raw('inspect',{id:'base'}), s=b.project.snapshot, n=s.needs.find(n=>n.needId==='Salud');
  const command={...s.context,at:bi(1),mode:'Hypothetical',expectedSnapshotId:s.snapshotId,kind:'Valuation',targetId:n.needId,after:{...n.valuation,amount:q(2),version:bi(2),evidenceId:'V2-Salud',validFrom:bi(1)}};
  const p=await x.raw('revision',{id:'base',command});assert.equal(p.status,'Prepared',p.reason);
  const e=p.requiredParties.map(actorId=>({kind:'HypotheticalNeedRevisionConsent',id:'REV-SALUD',actorId,intentDigest:p.intentDigest}));
  const a=await x.raw('apply',{id:'base',head:b.info.head,operation:{kind:'Revision',command,evidence:e}});assert.equal(a.status,'Applied',a.reason);
  const v=await x.client.inspect('base');assert.deepEqual(v.budget,q(9));assert.deepEqual(v.economicDemand,q(7));assert.deepEqual(v.historicalExcess,q(1));assert.deepEqual(v.totals.disbursed,q(3));
  const health=v.needs.find(n=>n.id==='Salud');assert.deepEqual(health.paid,q(3));assert.deepEqual(health.valuation,q(2));assert.equal(chartShare(health.paid,health.valuation),1000);
});
