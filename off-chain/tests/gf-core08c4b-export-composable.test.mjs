// Vue real y HTTP loopback. Doble únicamente de la frontera de descarga del navegador.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from '../frontend-vue/src/api/client.ts';
import {createLab} from '../frontend-vue/src/composables/lab.ts';
import {contribution} from '../frontend-vue/src/api/financial.ts';

async function session(t) {
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
  const origin=`http://127.0.0.1:${server.address().port}`,actions=[];
  let alter=null;
  const send=(p,o)=>fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}});
  const reference=createClient(send),client=createClient(async(p,o)=>{
    const action=JSON.parse(o.body).action;actions.push(action);const r=await send(p,o);
    if(action==='export'&&alter){const body=await r.json();alter(body);return new Response(JSON.stringify(body),{status:r.status});}
    return r;
  });
  const lab=createLab(client);await reference.createExample('base','Proyecto');await lab.refresh();actions.length=0;
  return {lab,reference,actions,alter:fn=>alter=fn};
}
function downloadBoundary(t) {
  const saved={document:Object.getOwnPropertyDescriptor(globalThis,'document'),window:Object.getOwnPropertyDescriptor(globalThis,'window'),create:URL.createObjectURL,revoke:URL.revokeObjectURL};
  const downloads=[],revoked=[];let blob;
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement(tag){assert.equal(tag,'a');return {click(){downloads.push({name:this.download,url:this.href,blob});}};}}});
  Object.defineProperty(globalThis,'window',{configurable:true,value:{setTimeout(fn){fn();return 0;}}});
  URL.createObjectURL=b=>{blob=b;return 'blob:gf-test';};URL.revokeObjectURL=u=>revoked.push(u);
  t.after(()=>{
    for(const key of ['document','window']){if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key];}
    URL.createObjectURL=saved.create;URL.revokeObjectURL=saved.revoke;
  });
  return {downloads,revoked};
}
test('composable descarga una vez los bytes verificados y no vuelve a consultar la vista',async t=>{
  const x=await session(t),b=downloadBoundary(t),source=x.lab.active.value;
  const expected=await x.reference.exportVerified(source);
  await x.lab.exportActive();assert.deepEqual(x.actions,['export']);assert.equal(b.downloads.length,1);
  assert.equal(b.downloads[0].name,'base.json');assert.equal(await b.downloads[0].blob.text(),expected.archive);assert.deepEqual(b.revoked,['blob:gf-test']);
  assert.match(x.lab.notice.value,/comprobado y exportado/);assert.equal(x.lab.error.value,'');assert.equal(x.lab.active.value,source);
});
test('composable no descarga ante cabeza obsoleta ni respuesta alterada y no reintenta',async t=>{
  const x=await session(t),b=downloadBoundary(t),source=x.lab.active.value;
  await x.reference.applyOperation(source.info,contribution(source,source.agreements[0],{at:'0',until:'100',amount:'100',refundOwner:'uni',confirmed:true}));
  await x.lab.exportActive();assert.deepEqual(x.actions,['export']);assert.equal(b.downloads.length,0);assert.match(x.lab.error.value,/cambió/);assert.equal(x.lab.reconciliation.value,'');
  await x.lab.refresh();x.actions.length=0;x.alter(r=>r.archive+=' ');
  await x.lab.exportActive();assert.deepEqual(x.actions,['export']);assert.equal(b.downloads.length,0);assert.ok(x.lab.error.value);assert.equal(x.lab.reconciliation.value,'');
});
