import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createLabServer} from '../frontend/server.mjs';
import {createClient,UnconfirmedWrite} from '../frontend-vue/src/api/client.ts';
import {contribution} from '../frontend-vue/src/api/financial.ts';
async function session(t){
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r)}));
  const origin=`http://127.0.0.1:${server.address().port}`,actions=[];
  const transport=(p,o)=>{actions.push(JSON.parse(o.body).action);return fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}})};
  const client=createClient(transport);
  const intercept=(action,handler)=>createClient(async(p,o)=>{const response=await transport(p,o);return JSON.parse(o.body).action===action?handler(response):response;});
  const lost=action=>intercept(action,async response=>{assert.ok(response.ok);await response.text();throw TypeError('Respuesta perdida deliberadamente');});
  return {client,actions,intercept,lost,origin};
}
const uncertain=e=>e instanceof UnconfirmedWrite && /indeterminado/i.test(e.message);
test('creación aplicada con acuse perdido no se reintenta',async t=>{
  const x=await session(t);await assert.rejects(x.lost('create').createExample('base','Proyecto'),uncertain);
  assert.deepEqual(x.actions,['example','create']);assert.equal((await x.client.inspect('base')).info.operationCount,0);
});
test('bifurcación aplicada con acuse perdido conserva el origen',async t=>{
  const x=await session(t),base=await x.client.createExample('base','Proyecto');x.actions.length=0;
  await assert.rejects(x.lost('fork').fork(base,'alt','Alternativa'),uncertain);assert.deepEqual(x.actions,['fork']);
  assert.deepEqual((await x.client.inspect('base')).info,base);assert.equal((await x.client.inspect('alt')).info.parent.head,base.head);
});
test('retiro aplicado con acuse perdido no implica recuperación ni reintento',async t=>{
  const x=await session(t),base=await x.client.createExample('base','Proyecto');x.actions.length=0;
  await assert.rejects(x.lost('remove').remove(base),uncertain);assert.deepEqual(x.actions,['remove']);assert.equal((await x.client.list()).length,0);
});
test('importación aplicada con acuse perdido conserva el archivo original',async t=>{
  const x=await session(t),base=await x.client.createExample('base','Proyecto'),archive=await x.client.exportArchive('base');await x.client.remove(base);x.actions.length=0;
  await assert.rejects(x.lost('import').importArchive(archive.archive,archive.digest),uncertain);assert.deepEqual(x.actions,['import']);assert.deepEqual(await x.client.exportArchive('base'),archive);
});
test('lectura previa fallida y rechazo explícito no se confunden con escritura indeterminada',async t=>{
  const x=await session(t);let calls=0;const before=createClient(async()=>{calls++;throw Error('sin conexión')});
  await assert.rejects(before.createExample('base','Proyecto'),e=>!(e instanceof UnconfirmedWrite)&&/sin conexión/.test(e.message));assert.equal(calls,1);
  const base=await x.client.createExample('base','Proyecto');x.actions.length=0;
  await assert.rejects(x.client.createExample('base','Duplicado'),e=>!(e instanceof UnconfirmedWrite)&&/identificador/.test(e.message));assert.deepEqual(x.actions,['example','create']);
  await assert.rejects(x.client.fork(base,'base','Duplicado'),e=>!(e instanceof UnconfirmedWrite));
  assert.equal((await x.client.list()).length,1);
});
test('acuses de catálogo inconsistentes se clasifican como indeterminados',async t=>{
  const x=await session(t);
  const alter=(action,fn)=>x.intercept(action,async response=>{const raw=await response.json();fn(raw);return new Response(JSON.stringify(raw),{status:response.status});});
  await assert.rejects(alter('create',r=>r.info.label='Otro').createExample('base','Proyecto'),uncertain);
  const base=(await x.client.inspect('base')).info;
  await assert.rejects(alter('fork',r=>r.info.label='Otro').fork(base,'alt','Alternativa'),uncertain);
  const a=await x.client.exportArchive('alt'),alt=(await x.client.inspect('alt')).info;
  await assert.rejects(alter('remove',r=>r.info=alt).remove(alt),uncertain);
  await assert.rejects(alter('import',r=>r.info.head='f'.repeat(64)).importArchive(a.archive,a.digest),uncertain);
  assert.deepEqual(await x.client.exportArchive('alt'),a);
});
test('rechazo contradictorio o respuesta de operación con procedencia alterada no confirma escritura',async t=>{
  const x=await session(t);const source=await x.client.createExample('base','Proyecto');
  await assert.rejects(createClient(async()=>new Response(JSON.stringify({status:'Rejected',reason:'stale_head',effectiveAuthorization:false,info:source}))).remove(source),uncertain);
  const v=await x.client.inspect('base'),op=contribution(v,v.agreements[0],{at:'0',until:'100',amount:'100',refundOwner:'uni',confirmed:true});
  const bad=x.intercept('apply',async response=>{const r=await response.json();r.info.label='Alterado';return new Response(JSON.stringify(r));});
  await assert.rejects(bad.applyOperation(source,op),uncertain);assert.equal((await x.client.inspect('base')).info.operationCount,1);
});
test('entradas hostiles no alteran catálogo ni contaminan prototipos',async t=>{
  const x=await session(t);const label='<img src=x onerror=alert(1)>';await x.client.createExample('base',label);
  const send=body=>fetch(`${x.origin}/api`,{method:'POST',headers:{Origin:x.origin,'Content-Type':'application/json','X-GrantFlow-Local':'1'},body});
  for(const body of ['{"action":"list","__proto__":{"gfPolluted":true}}','{"action":"list","constructor":{}}','{"action":"list","bad":1.5}','{"action":"list","bad":{"$bigint":"01"}}','{"action":"list","bad":'+ '['.repeat(50)+'0'+']'.repeat(50)+'}']){
    const res=await send(body);assert.equal(res.status,400);assert.equal((await res.json()).status,'Rejected');
  }
  assert.equal({}.gfPolluted,undefined);assert.equal((await x.client.list())[0].label,label);
  const src=new URL('../frontend-vue/src/',import.meta.url);for(const path of ['App.vue',...readdirSync(new URL('views/',src)).map(f=>'views/'+f),...readdirSync(new URL('components/',src)).map(f=>'components/'+f)]){
    assert.doesNotMatch(readFileSync(new URL(path,src),'utf8'),/\bv-html\b|\binnerHTML\b|\bouterHTML\b/);
  }
});
test('contraste de pares declarados y regiones desplazables accesibles por teclado',()=>{
  const root=new URL('../frontend-vue/src/',import.meta.url),css=readFileSync(new URL('style.css',root),'utf8');
  const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  const pairs=[['on-background','background'],['on-surface','surface-container-lowest'],['on-surface-variant','surface-container-lowest'],['on-surface-variant','surface-container-low'],['on-secondary-container','secondary-container'],['on-primary','primary'],['on-error-container','error-container'],['warning','surface-container-lowest']];
  for(const match of css.matchAll(/(:root|\.dark)\s*\{([^}]+)\}/g)){
    const palette=Object.fromEntries([...match[2].matchAll(/--gf-([\w-]+):\s*(#[a-fA-F0-9]{6})/g)].map(m=>[m[1],m[2]]));
    for(const [a,b] of pairs)assert.ok(contrast(palette[a],palette[b])>=4.5,`${match[1]} ${a}/${b}`);
  }
  assert.ok(contrast('#FFFFFF','#003441')>=3);
  for(const file of [...readdirSync(new URL('views/',root)).map(f=>'views/'+f),'components/RevisionConsent.vue']){
    const text=readFileSync(new URL(file,root),'utf8');for(const m of text.matchAll(/<div\b[^>]*class="overflow-x-auto[^\"]*"[^>]*>/g)){assert.match(m[0],/tabindex="0"/);assert.match(m[0],/role="region"/);assert.match(m[0],/aria-label="[^"]+"/);}
  }
  assert.match(css,/\.topbar :focus-visible/);
});
