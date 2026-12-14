import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from '../frontend-vue/src/api/client.ts';
import {view} from '../frontend-vue/src/api/contracts.ts';
import {contribution} from '../frontend-vue/src/api/financial.ts';
const q=n=>({$bigint:String(n)});
async function session(t){
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r)}));
  const origin=`http://127.0.0.1:${server.address().port}`,actions=[];
  const transport=(p,o)=>{actions.push(JSON.parse(o.body).action);return fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}});};
  const client=createClient(transport);await client.createExample('base','Proyecto');
  const raw=async()=> (await transport('/api',{method:'POST',headers:{'Content-Type':'application/json','X-GrantFlow-Local':'1'},body:JSON.stringify({action:'inspect',id:'base'})})).json();
  const op=v=>contribution(v,v.agreements[0],{at:'0',until:'100',amount:'3000000',refundOwner:'uni',confirmed:true});
  const fund=async()=>{const v=await client.inspect('base');await client.applyOperation(v.info,op(v));return client.inspect('base');};
  return {client,raw,transport,actions,op,fund};
}
test('rechaza saldo individual incoherente aunque los totales globales cierren',async t=>{const x=await session(t);await x.fund();const r=await x.raw();r.project.snapshot.commitments[0].remaining=q(1);assert.throws(()=>view(r,'base'),/inconsistente/);});
test('rechaza compromisos huérfanos y titular de financiación incoherente',async t=>{const x=await session(t);await x.fund();const r=await x.raw();for(const change of [c=>c.agreementId='missing',c=>c.funderId='other']){const bad=structuredClone(r);change(bad.project.snapshot.commitments[0]);assert.throws(()=>view(bad,'base'),/inconsistente/);}});
test('rechaza suma de compromisos distinta de los totales registrados',async t=>{const x=await session(t);await x.fund();const r=await x.raw();r.project.snapshot.commitments[0].capital=q(1);r.project.snapshot.commitments[0].remaining=q(1);assert.throws(()=>view(r,'base'),/inconsistente/);});
test('rechaza consumo de acuerdo o ámbito alterado y huellas inválidas',async t=>{const x=await session(t);const r=await x.raw();for(const change of [s=>s.agreements[0].spent=q(1),s=>s.agreements[0].categories[0].spent=q(1),s=>s.agreements[0].needs[0].categoryId='other',s=>s.snapshotId='invalid']){const bad=structuredClone(r);change(bad.project.snapshot);assert.throws(()=>view(bad,'base'),/inconsistente/);}});
test('respuesta perdida tras escritura real informa resultado indeterminado sin reintentar',async t=>{const x=await session(t),v=await x.client.inspect('base');let calls=0;const uncertain=createClient(async(p,o)=>{calls++;const response=await x.transport(p,o);assert.equal((await response.json()).status,'Applied');throw new TypeError('fallo de transporte simulado');});await assert.rejects(uncertain.applyOperation(v.info,x.op(v)),/resultado indeterminado/i);assert.equal(calls,1);assert.equal((await x.client.inspect('base')).info.operationCount,1);});
test('respuesta de escritura ilegible o incompatible exige reconciliación',async t=>{const x=await session(t),v=await x.client.inspect('base');for(const transport of [async()=>new Response('no-json'),async()=>new Response(JSON.stringify({status:'Applied',effectiveAuthorization:false,info:{}}))]){let calls=0;const client=createClient(async()=>{calls++;return transport();});await assert.rejects(client.applyOperation(v.info,x.op(v)),/resultado indeterminado/i);assert.equal(calls,1);}assert.equal((await x.client.inspect('base')).info.operationCount,0);});
test('dos escrituras simultáneas con misma cabeza solo aplican una',async t=>{const x=await session(t),v=await x.client.inspect('base');x.actions.length=0;const r=await Promise.allSettled([x.client.applyOperation(v.info,x.op(v)),x.client.applyOperation(v.info,x.op(v))]);assert.equal(r.filter(a=>a.status==='fulfilled').length,1);const rejected=r.find(a=>a.status==='rejected');assert.match(rejected.reason.message,/cambió/);assert.doesNotMatch(rejected.reason.message,/indeterminado/i);assert.deepEqual(x.actions,['apply','apply']);const next=await x.client.inspect('base');assert.equal(next.info.operationCount,1);assert.deepEqual(next.totals.capital,q(300000000));});
test('lectura posterior a escritura conserva una sola consulta y no hace reintentos',async t=>{const x=await session(t);await x.fund();x.actions.length=0;const v=await x.client.inspect('base');assert.deepEqual(x.actions,['inspect']);assert.deepEqual(v.totals.capital,q(300000000));});
