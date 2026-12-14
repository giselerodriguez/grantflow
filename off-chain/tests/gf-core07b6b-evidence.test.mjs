import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from '../frontend-vue/src/api/client.ts';
import {contribution,needRevision,agreementDraft,agreementRevision,revisionOperation} from '../frontend-vue/src/api/financial.ts';
import {allocationRequest,settlementOperation} from '../frontend-vue/src/api/simulation.ts';
import {comparisonRequest,closingCommand,beginClosingOperation,retirementOperation,finishClosingOperation} from '../frontend-vue/src/api/lifecycle.ts';
import {verifyAcceptance} from '../frontend-vue/verify-acceptance.mjs';
async function exportsOfCase(t){
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r)}));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const client=createClient((p,o)=>fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}}));
  await client.createExample('base','Proyecto');let v=await client.inspect('base');
  const apply=async op=>{await client.applyOperation(v.info,op);v=await client.inspect(v.info.id);};
  for(const [index,pesos] of [[0,'3000000'],[0,'2000000'],[1,'4000000'],[2,'3000000']]){const a=v.agreements[index];await apply(contribution(v,a,{at:'0',until:'100',amount:pesos,refundOwner:a.funderId,confirmed:true}));}
  const pay=async at=>{const p=await client.plan(v,allocationRequest(v,at,[]));assert.equal(p.status,'PreparedAllocation');await apply(settlementOperation(p.prepared,p.prepared.requiredActors));};
  await pay('0');const base=v,baseArchive=(await client.exportArchive('base')).archive;
  await client.fork(base.info,'adaptado','Adaptado');v=await client.inspect('adaptado');
  const revise=async command=>{const p=await client.prepareRevision(v.info,command);await apply(revisionOperation(command,p,p.requiredParties.map(partyId=>({partyId,confirmed:true,actorId:partyId==='uni'?'rep-uni':'rep-partner',grantId:partyId==='uni'?'g1':'g2'}))));};
  await revise(needRevision(v,v.needs.find(n=>n.id==='Infraestructura'),'Valuation','1','6000000'));
  await revise(needRevision(v,v.needs.find(n=>n.id==='Infraestructura'),'Authorization','1','6000000'));
  const a=v.agreements[0],d=agreementDraft(a);d.categories.push({categoryId:'infra',value:'2000000'});d.needs.push({needId:'Infraestructura',categoryId:'infra',value:'2000000'});await revise(agreementRevision(v,a,'1',d));
  const adaptedArchive=(await client.exportArchive('adaptado')).archive,comparison=(await client.compare(base,v.info,comparisonRequest(base,v.info,'1',[]))).record;
  await pay('1');const p=await client.prepareClosing(v,closingCommand(v,'1'));await apply(beginClosingOperation(p,p.requiredActors,true));
  for(const c of [...v.commitments])await apply(retirementOperation(v,'1',c.commitmentId,true));await apply(finishClosingOperation(v,'1',true));
  const closedArchive=(await client.exportArchive('adaptado')).archive;
  return [baseArchive,adaptedArchive,comparison,closedArchive];
}
test('cuatro exportaciones verifican caso adaptativo y conservación con déficit al cerrar',async t=>{
  const files=await exportsOfCase(t),r=verifyAcceptance(...files);assert.equal(r.closed.operations,15);assert.equal(r.closed.deficit_ARS,1000000);assert.equal(r.closed.remaining_ARS,0);assert.equal(r.comparison.commonOperations,5);
});
test('verificador de exportaciones rechaza informe alterado y archivo de fase equivocada',async t=>{
  const files=await exportsOfCase(t);assert.throws(()=>verifyAcceptance(files[0],files[1],files[2].replace('200000000','200000001'),files[3]));assert.throws(()=>verifyAcceptance(files[0],files[3],files[2],files[3]));assert.throws(()=>verifyAcceptance(files[0],files[1],files[2],files[0]));
});
