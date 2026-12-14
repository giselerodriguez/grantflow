import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from '../frontend-vue/src/api/client.ts';
import {contribution,needRevision,agreementDraft,agreementRevision,revisionOperation} from '../frontend-vue/src/api/financial.ts';
import {allocationRequest,settlementOperation} from '../frontend-vue/src/api/simulation.ts';
import {comparisonRequest,closingCommand,beginClosingOperation,retirementOperation,finishClosingOperation} from '../frontend-vue/src/api/lifecycle.ts';
import {canonicalWire} from '../frontend/archive-verification.mjs';
import {importScenario,exportScenario,verifyScenarioComparison} from '../application/scenario-lab.mjs';
const fixture=readFileSync(new URL('fixtures/GF-CORE-08C4A-ux-propio.json',import.meta.url),'utf8');
const digest='dbd966723e2fe0b131b6f831c855e8c011e80b41bb0f1d5a9d75d89ae10905e6';
const q=n=>({$bigint:String(BigInt(n)*100000000n)});
const win=(validFrom='0',validUntil='100')=>({validFrom,validUntil});
const amount=n=>q(n).$bigint;
async function session(t) {
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
  const origin=`http://127.0.0.1:${server.address().port}`,actions=[];
  const client=createClient((p,o)=>{actions.push(JSON.parse(o.body).action);return fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}});});
  return {client,actions};
}
const totals=(v,c,d,r,s,dem)=>{assert.deepEqual(v.totals,{capital:q(c),disbursed:q(d),returned:q(r),remaining:q(s)});assert.deepEqual(v.economicDemand,q(dem));};
async function apply(x,v,op){await x.client.applyOperation(v.info,op);return x.client.inspect(v.info.id);}
async function revise(x,v,command,consents){
  const p=await x.client.prepareRevision(v.info,command);
  return apply(x,v,revisionOperation(command,p,p.requiredParties.map(partyId=>({partyId,confirmed:true,...consents?.[partyId]}))));
}
function draft(){
  const need=(needId,categoryId,n)=>({needId,categoryId,beneficiaryId:'uni',recipientId:`prov-${needId}`,valuationAuthorityId:'val',authorizationAuthorityId:'auth',coverage:'PARTIAL_ALLOWED',valuation:{amount:amount(n),window:win('1','70')},authorization:{limit:amount(n),window:win('2','80')}});
  const agreement=(agreementId,funderId,n,needId,categoryId)=>({agreementId,funderId,totalLimit:amount(n),window:win('3','90'),categories:[{categoryId,limit:amount(n)}],needs:[{needId,limit:amount(n)}]});
  return {version:'hypothetical-project-draft/v1',metadata:{id:'extension-propia',label:'Proyecto de extensión'},scope:{scenarioId:'ctx-extension',projectId:'P-EXT-PROPIO'},denomination:{currencyId:'ARS',unitId:'ARS-centavo'},at:'10',projectWindow:win(),openerId:'uni',closingAuthorities:['uni'],needs:[need('Salud','salud',3),need('Educacion','edu',2),need('Infraestructura','infra',5)],agreements:[agreement('A','uni',5,'Salud','salud'),agreement('B','fundacion',4,'Educacion','edu'),agreement('C','coop',3,'Infraestructura','infra')],revisionPolicies:[{agreementId:'A',window:win('3','90'),requiredParties:['uni','fundacion'],grants:[{partyId:'uni',actorId:'rep-uni',window:win('4','80')},{partyId:'fundacion',actorId:'rep-fundacion',window:win('4','80')}]}]};
}

test('archivo real de 08C4A reconstruido en proceso independiente y reproducido byte por byte',()=>{
  assert.equal(Buffer.byteLength(fixture),3482);
  assert.equal(createHash('sha256').update(fixture).digest('hex'),'581e679512580dd7e8e4d74ceeb489964d528386e52929f3d268a7ba17d3a54f');
  const url=new URL('../application/scenario-lab.mjs',import.meta.url).href;
  const output=execFileSync(process.execPath,['--input-type=module','-e',`import {readFileSync} from 'node:fs';import {importScenario,exportScenario} from ${JSON.stringify(url)};const r=importScenario(readFileSync(0,'utf8'),${JSON.stringify(digest)});if(r.status!=='Restored')throw Error(r.reason);process.stdout.write(exportScenario(r.scenario).archive);`],{input:fixture,encoding:'utf8'});
  assert.equal(output,fixture);
});
test('importación HTTP real del archivo del usuario conserva roles límites y vigencias sin capital implícito',async t=>{
  const x=await session(t);assert.deepEqual(await x.client.list(),[]);
  const restored=await x.client.importArchive(fixture,digest),v=await x.client.inspect(restored.id);
  assert.equal(v.info.id,'ux-propio');assert.equal(v.info.root,'38a7943103f0aaafc822fd5029016ca73c87747b2a22e54b8f7b2520219741f1');assert.equal(v.info.head,v.info.root);assert.equal(v.info.operationCount,0);
  totals(v,0,0,0,0,5);assert.equal(v.phase,'Open');assert.equal(v.needs[0].coverage,'FULL_REQUIRED');assert.equal(v.needs[0].authorization.limit.$bigint,'350000000');assert.deepEqual(v.agreements[0].totalLimit,q(3));
  assert.deepEqual(v.agreements[0].categories.map(c=>[c.categoryId,c.limit]),[['otra',q(3)],['salud',q(3)]]);
  assert.equal(v.needs[0].recipientId,'prov');assert.equal(v.needs[0].authorizationAuthorityId,'coop');assert.equal(v.context.at.$bigint,'10');
  assert.deepEqual(await x.client.exportVerified(v),{archive:fixture,digest});
  const funded=await apply(x,v,contribution(v,v.agreements[0],{at:'10',until:'60',amount:'4000000',refundOwner:'uni',confirmed:true}));
  const p=await x.client.plan(funded,allocationRequest(funded,'10',['N1']));assert.equal(p.status,'SelectionInfeasible');assert.deepEqual(p.upperBound,q(0));
  totals(funded,4,0,0,4,5);assert.deepEqual(await x.client.inspect('ux-propio'),funded);
  // Autorización completa no implica cobertura si el tope del acuerdo es insuficiente.
  let next=await revise(x,funded,needRevision(funded,funded.needs[0],'Authorization','11','5000000'));
  const blocked=await x.client.plan(next,allocationRequest(next,'11',['N1']));assert.equal(blocked.status,'SelectionInfeasible');assert.deepEqual(blocked.upperBound,q(3));
  totals(next,4,0,0,4,5);
  next=await revise(x,next,needRevision(next,next.needs[0],'Valuation','12','3000000'));
  const stale=await x.client.plan(next,allocationRequest(next,'12',['N1']));assert.equal(stale.status,'SelectionInfeasible');assert.deepEqual(stale.upperBound,q(0));
  next=await revise(x,next,needRevision(next,next.needs[0],'Authorization','12','3000000'));
  const complete=await x.client.plan(next,allocationRequest(next,'12',['N1']));assert.equal(complete.status,'PreparedAllocation');assert.deepEqual(complete.plan.total,q(3));
  next=await apply(x,next,settlementOperation(complete.prepared,complete.prepared.requiredActors));totals(next,4,3,0,1,0);
});
test('importación semántica rechaza vista rehasheada identidad alterada y digest esperado ajeno',async t=>{
  const x=await session(t);
  await assert.rejects(x.client.importArchive(fixture,'0'.repeat(64)));
  for(const mutate of [e=>e.body.viewDigest='0'.repeat(64),e=>e.body.identity.codeDigest='0'.repeat(64),e=>e.body.genesis.needs[0].paid.$bigint='1']){
    const e=JSON.parse(fixture);mutate(e);e.archiveDigest=createHash('sha256').update(canonicalWire(['grantflow/scenario-archive/v1',e.body])).digest('hex');
    await assert.rejects(x.client.importArchive(canonicalWire(e),e.archiveDigest));
    assert.deepEqual(await x.client.list(),[]);
  }
});
test('proyecto propio multifinanciador por HTTP: preparación adaptación comparación liquidación recuperación cierre y replay',async t=>{
  const x=await session(t),d=draft(),p=await x.client.prepareDraft(d);
  assert.deepEqual(p.preview.economicDemand,q(10));assert.equal(p.preview.totals.capital.$bigint,'0');assert.deepEqual(await x.client.list(),[]);
  const created=await x.client.confirmDraft(d,p);let v=await x.client.inspect(created.id);totals(v,0,0,0,0,10);
  for(const [id,n,refundOwner] of [['A','3000000','uni'],['A','2000000','uni'],['B','4000000','titular-fundacion'],['C','3000000','coop']]){
    const a=v.agreements.find(a=>a.agreementId===id);v=await apply(x,v,contribution(v,a,{at:'10',until:'60',amount:n,refundOwner,confirmed:true}));
  }
  totals(v,12,0,0,12,10);
  let plan=await x.client.plan(v,allocationRequest(v,'10',[]));assert.equal(plan.status,'PreparedAllocation');assert.deepEqual(plan.plan.total,q(8));assert.deepEqual(await x.client.inspect(v.info.id),v);
  await assert.rejects(x.client.applyOperation(v.info,{kind:'Settlement',command:plan.prepared.command,evidence:[]}));assert.deepEqual(await x.client.inspect(v.info.id),v);
  v=await apply(x,v,settlementOperation(plan.prepared,plan.prepared.requiredActors));totals(v,12,8,0,4,2);
  const base=v,baseArchive=await x.client.exportVerified(base);assert.equal(base.info.operationCount,5);
  const alt=await x.client.fork(base.info,'extension-alt','Alternativa');v=await x.client.inspect(alt.id);
  v=await revise(x,v,needRevision(v,v.needs.find(n=>n.id==='Infraestructura'),'Valuation','11','6000000'));
  v=await revise(x,v,needRevision(v,v.needs.find(n=>n.id==='Infraestructura'),'Authorization','11','6000000'));
  const a=v.agreements.find(a=>a.agreementId==='A'),limits=agreementDraft(a);
  limits.categories.push({categoryId:'infra',value:'2000000'});limits.needs.push({needId:'Infraestructura',categoryId:'infra',value:'2000000'});
  const command=agreementRevision(v,a,'11',limits),prepared=await x.client.prepareRevision(v.info,command);
  assert.deepEqual(new Set(prepared.requiredParties),new Set(['uni','fundacion']));
  await assert.rejects(x.client.applyOperation(v.info,{kind:'Revision',command,evidence:[]}));
  const grants=JSON.parse(baseArchive.archive).body.genesis.agreementRevisionPolicies[0].grants;
  const consents=Object.fromEntries(grants.map(g=>[g.partyId,{actorId:g.actorId,grantId:g.grantId}]));
  v=await apply(x,v,revisionOperation(command,prepared,prepared.requiredParties.map(partyId=>({partyId,confirmed:true,...consents[partyId]}))));
  totals(v,12,8,0,4,3);assert.equal(v.info.operationCount,8);
  const adapted=v,adaptedArchive=await x.client.exportVerified(v);
  const cmp=await x.client.compare(base,v.info,comparisonRequest(base,v.info,'11',[]));assert.equal(cmp.commonPrefix.operationCount,5);assert.deepEqual(cmp.left.projected.assignable,q(0));assert.deepEqual(cmp.right.projected.assignable,q(2));assert.deepEqual(cmp.right.projected.uncovered,q(1));
  assert.equal(verifyScenarioComparison(importScenario(baseArchive.archive,baseArchive.digest).scenario,importScenario(adaptedArchive.archive,adaptedArchive.digest).scenario,cmp.record).status,'ComparisonVerified');
  plan=await x.client.plan(v,allocationRequest(v,'11',[]));assert.equal(plan.status,'PreparedAllocation');assert.deepEqual(plan.plan.total,q(2));
  v=await apply(x,v,settlementOperation(plan.prepared,plan.prepared.requiredActors));totals(v,12,10,0,2,1);
  const closing=await x.client.prepareClosing(v,closingCommand(v,'12'));assert.equal(closing.reason,'EarlyConsent');assert.deepEqual(closing.requiredActors,['uni']);
  v=await apply(x,v,beginClosingOperation(closing,['uni'],true));
  for(const c of [...v.commitments])v=await apply(x,v,retirementOperation(v,'12',c.commitmentId,true));
  v=await apply(x,v,finishClosingOperation(v,'12',true));totals(v,12,10,2,0,1);assert.equal(v.phase,'Closed');assert.equal(v.info.operationCount,15);
  assert.equal(v.commitments.filter(c=>c.returned.$bigint!=='0').length,1);assert.equal(v.commitments.find(c=>c.returned.$bigint!=='0').refundOwnerId,'titular-fundacion');
  assert.deepEqual(await x.client.inspect(base.info.id),base);
  const closed=await x.client.exportVerified(v),restored=importScenario(closed.archive,closed.digest);assert.equal(restored.status,'Restored',restored.reason);assert.equal(exportScenario(restored.scenario).archive,closed.archive);
  const fresh=await session(t);await fresh.client.importArchive(closed.archive,closed.digest);assert.deepEqual(await fresh.client.inspect(v.info.id),v);assert.deepEqual(await fresh.client.exportVerified(v),closed);
  assert.equal(adapted.info.head,JSON.parse(closed.archive).body.entries[7].head);
});
