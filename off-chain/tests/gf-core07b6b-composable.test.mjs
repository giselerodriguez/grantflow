// Requiere las dependencias reales de frontend-vue. No usa DOM ni dobles de Vue.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from '../frontend-vue/src/api/client.ts';
import {createLab} from '../frontend-vue/src/composables/lab.ts';
import {contribution} from '../frontend-vue/src/api/financial.ts';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function session(t){
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r)}));
  const origin=`http://127.0.0.1:${server.address().port}`,actions=[];let intercept=null;
  const send=(p,o)=>fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}});
  const client=createClient((p,o)=>{const action=JSON.parse(o.body).action;actions.push(action);return intercept?intercept(action,()=>send(p,o)):send(p,o);});
  const reference=createClient(send),lab=createLab(client);
  await reference.createExample('base','Proyecto');await lab.refresh();assert.equal(lab.active.value.info.id,'base');actions.length=0;
  const op=v=>contribution(v,v.agreements[0],{at:'0',until:'100',amount:'3000000',refundOwner:'uni',confirmed:true});
  return {client,reference,lab,actions,op,setIntercept:x=>intercept=x};
}
test('doble envío durante escritura pendiente se excluye antes de otra solicitud',async t=>{
  const x=await session(t),v=x.lab.active.value,entered=deferred(),release=deferred();
  x.setIntercept(async(action,send)=>{if(action==='apply'){entered.resolve();await release.promise;}return send();});
  const first=x.lab.applyOperation(v.info,x.op(v));await entered.promise;
  try{assert.equal(x.lab.busy.value,true);await x.lab.applyOperation(v.info,x.op(v));await x.lab.createExample('otra','Otra');assert.deepEqual(x.actions,['apply']);}
  finally{release.resolve();await first;}
  assert.deepEqual(x.actions,['apply','inspect']);assert.equal(x.lab.active.value.info.operationCount,1);assert.equal(x.lab.reconciliation.value,'');
});
test('acuse financiero perdido bloquea escrituras incluso tras navegar hasta reconciliar explícitamente',async t=>{
  const x=await session(t),v=x.lab.active.value;
  x.setIntercept(async(action,send)=>{const response=await send();if(action==='apply'){await response.text();throw TypeError('Acuse perdido');}return response;});
  await x.lab.applyOperation(v.info,x.op(v));assert.match(x.lab.reconciliation.value,/indeterminado/i);assert.equal(x.lab.active.value,null);
  x.lab.acknowledgeReconciliation();assert.ok(x.lab.reconciliation.value);
  await x.lab.createExample('otra','Otra');assert.deepEqual(x.actions,['apply']);
  x.setIntercept(null);await x.lab.refresh();assert.equal(x.lab.active.value.info.operationCount,1);assert.equal(x.lab.refreshedAfterWrite.value,true);
  const before=x.actions.length;await x.lab.forkActive('alt','Alternativa');assert.equal(x.actions.length,before);assert.ok(x.lab.reconciliation.value);
  x.lab.acknowledgeReconciliation();assert.equal(x.lab.reconciliation.value,'');await x.lab.forkActive('alt','Alternativa');assert.equal(x.lab.active.value.info.id,'alt');assert.equal(x.lab.active.value.info.operationCount,1);
  assert.deepEqual((await x.reference.inspect('base')).totals.capital,{$bigint:'300000000'});
});
test('escritura confirmada con inspección fallida no se presenta como rechazada',async t=>{
  const x=await session(t),v=x.lab.active.value;
  x.setIntercept((action,send)=>action==='inspect'?Promise.reject(Error('Inspección fallida')):send());
  await x.lab.applyOperation(v.info,x.op(v));assert.match(x.lab.reconciliation.value,/confirmada/);assert.doesNotMatch(x.lab.reconciliation.value,/indeterminado/i);
  assert.equal(x.lab.active.value,null);assert.deepEqual(x.actions,['apply','inspect']);assert.equal((await x.reference.inspect('base')).info.operationCount,1);
  await x.lab.refresh();assert.equal(x.lab.refreshedAfterWrite.value,false);x.lab.acknowledgeReconciliation();assert.ok(x.lab.reconciliation.value);
  x.setIntercept(null);await x.lab.refresh();assert.equal(x.lab.active.value.info.operationCount,1);x.lab.acknowledgeReconciliation();assert.equal(x.lab.reconciliation.value,'');
});
test('catálogo con acuse perdido no permite otra mutación y se reconcilia sin reenvío',async t=>{
  const x=await session(t);
  x.setIntercept(async(action,send)=>{const res=await send();if(action==='fork'){await res.text();throw Error('Sin acuse');}return res;});
  await x.lab.forkActive('alt','Alternativa');assert.match(x.lab.reconciliation.value,/indeterminado/i);await x.lab.removeActive();assert.deepEqual(x.actions,['fork']);
  x.setIntercept(null);await x.lab.refresh();assert.deepEqual(x.lab.catalog.value.map(i=>i.id),['base','alt']);await x.lab.select('alt');assert.equal(x.lab.active.value.info.id,'alt');assert.ok(x.lab.reconciliation.value);
  x.lab.acknowledgeReconciliation();assert.equal(x.lab.reconciliation.value,'');await x.lab.removeActive();assert.deepEqual(x.lab.catalog.value.map(i=>i.id),['base']);assert.equal(x.lab.active.value.info.id,'base');
});
test('lectura tardía y selección simultánea no mezclan instantáneas ni conceden acuse falso',async t=>{
  const x=await session(t);await x.reference.fork(x.lab.active.value.info,'alt','Alternativa');await x.lab.refresh();x.actions.length=0;
  const entered=deferred(),release=deferred();x.setIntercept(async(action,send)=>{if(action==='inspect'){entered.resolve();await release.promise;}return send();});
  const first=x.lab.select('alt');await entered.promise;
  try{assert.equal(x.lab.active.value,null);await x.lab.select('base');assert.deepEqual(x.actions,['inspect']);}
  finally{release.resolve();await first;}
  assert.equal(x.lab.active.value.info.id,'alt');x.setIntercept(null);await x.lab.select('base');assert.equal(x.lab.active.value.info.id,'base');assert.equal(x.lab.busy.value,false);
});
