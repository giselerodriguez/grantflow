import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from '../frontend-vue/src/api/client.ts';
import {contribution} from '../frontend-vue/src/api/financial.ts';
import {canonicalWire} from '../frontend/archive-verification.mjs';
import {readHistory, observedViewDigest} from '../frontend-vue/src/api/observed-archive.ts';

async function session(t) {
  const server=createLabServer();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
  const url=`http://127.0.0.1:${server.address().port}`, requests=[];
  const transport=(path,init)=>{
    requests.push(JSON.parse(init.body));
    return fetch(url+path,{...init,headers:{...init.headers,Origin:url}});
  };
  const client=createClient(transport);
  const raw=async fields=>{
    const response=await transport('/api',{method:'POST',headers:{'Content-Type':'application/json','X-GrantFlow-Local':'1'},body:JSON.stringify(fields)});
    return {http:response.status,...await response.json()};
  };
  await client.createExample('base','Proyecto');
  return {url,client,transport,raw,requests};
}
async function fund(x, source) {
  await x.client.applyOperation(source.info,contribution(source,source.agreements[0],{at:'0',until:'100',amount:'3000000',refundOwner:'uni',confirmed:true}));
  return x.client.inspect(source.info.id);
}
function rehash(envelope) {
  envelope.archiveDigest=createHash('sha256').update(canonicalWire(['grantflow/scenario-archive/v1',envelope.body])).digest('hex');
  return {archive:canonicalWire(envelope),digest:envelope.archiveDigest};
}

test('exportación HTTP exige forma cerrada y cabeza explícita sin vía antigua por ID',async t=>{
  const x=await session(t), v=await x.client.inspect('base');
  for(const fields of [{id:'base'},{id:'base',head:null},{id:'base',head:'0'.repeat(64)},{id:'base',head:v.info.head,extra:true}]){
    const r=await x.raw({action:'export',...fields});
    assert.equal(r.http,400);assert.equal(r.status,'Rejected');assert.equal(Object.hasOwn(r,'archive'),false);
  }
  assert.equal((await x.raw({action:'export',id:'base',head:v.info.head})).status,'Exported');
  assert.deepEqual(await x.client.inspect('base'),v);
});
test('dos clientes: cabeza obsoleta rechaza descarga e historial sin refresco ni reintento',async t=>{
  const x=await session(t), old=await x.client.inspect('base'), current=await fund(x,old);
  const second=createClient(x.transport);x.requests.length=0;
  await assert.rejects(second.exportVerified(old),/cambió/);
  await assert.rejects(second.history(old),/cambió/);
  assert.deepEqual(x.requests,[{id:'base',head:old.info.head,action:'export'},{id:'base',head:old.info.head,action:'export'}]);
  assert.deepEqual(await x.client.inspect('base'),current);
});
test('descarga e historial comparten verificador y una solicitud por instantánea observada',async t=>{
  const x=await session(t),v=await fund(x,await x.client.inspect('base'));x.requests.length=0;
  const a=await x.client.exportVerified(v),h=await x.client.history(v);
  assert.deepEqual(a,{archive:h.archive,digest:h.digest});assert.equal(h.entries.length,1);
  assert.equal(h.entries[0].head,v.info.head);
  assert.deepEqual(x.requests.map(r=>[r.action,r.id,r.head]),[['export','base',v.info.head],['export','base',v.info.head]]);
  assert.equal(JSON.parse(a.archive).body.viewDigest,await observedViewDigest(v));
  x.requests.length=0;await assert.rejects(x.client.exportVerified({...v}));assert.equal(x.requests.length,0);
  assert.deepEqual(await x.client.exportArchive('base'),a);
  assert.deepEqual(x.requests.map(r=>r.action),['inspect','export']);
});
test('descarga rechaza respuesta incompatible o efectiva sin entregar bytes',async t=>{
  const x=await session(t),v=await x.client.inspect('base');
  for(const alter of [r=>r.effectiveAuthorization=true,r=>r.archiveDigest='0'.repeat(64),r=>r.archive+=' ',r=>r.archive=null]){
    const client=createClient(async(p,o)=>{const response=await x.transport(p,o);const r=await response.json();alter(r);return new Response(JSON.stringify(r));});
    x.requests.length=0;await assert.rejects(client.exportVerified(v));assert.equal(x.requests.length,1);
  }
});
test('archivo rehasheado con metadata identidad o cadena ajena no coincide con instantánea observada',async t=>{
  const x=await session(t),v=await fund(x,await x.client.inspect('base')),a=await x.client.exportVerified(v);
  for(const alter of [e=>e.body.metadata.label='Otro',e=>e.body.identity.codeDigest='0'.repeat(64),e=>e.body.entries[0].operation.command.amount.$bigint='1',e=>e.body.entries[0].extra=true,e=>e.body.viewDigest='no-digest',e=>e.body.viewDigest='0'.repeat(64),e=>e.extra=true]){
    const e=JSON.parse(a.archive);alter(e);const b=rehash(e);
    await assert.rejects(readHistory(b.archive,b.digest,v));
  }
  // Misma cabeza económica no significa la misma rama.
  const alt=await x.client.fork(v.info,'alt','Alternativa'),av=await x.client.inspect(alt.id);
  const b=await x.client.exportVerified(av);assert.equal(av.info.head,v.info.head);
  await assert.rejects(readHistory(b.archive,b.digest,v));
});
test('verificación wire rechaza enteros sobre 1024 bits y codificaciones ambiguas',()=>{
  const max=(1n<<1024n)-1n;
  assert.equal(canonicalWire({$bigint:String(max)}),JSON.stringify({$bigint:String(max)}));
  for(const v of [{$bigint:String(max+1n)},{$bigint:'01'},{$bigint:'1\n'},{$bigint:'-0'},{$bigint:'1',extra:0},JSON.parse('{"__proto__":{}}')])assert.throws(()=>canonicalWire(v));
});
test('frontend técnico y Vue usan la misma verificación antes de descargar',async t=>{
  const x=await session(t),r=await fetch(x.url+'/archive-verification.mjs');
  assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^text\/javascript/);
  const src=p=>readFileSync(new URL(p,import.meta.url),'utf8');
  assert.equal(await r.text(),src('../frontend/archive-verification.mjs'));
  assert.match(src('../frontend/app.js'),/await verifyArchive\([\s\S]*?download\(v.info.id/);
  assert.match(src('../frontend-vue/src/api/observed-archive.ts'),/return verifyArchive\(archive, digest, \{\.\.\.view, viewDigest: await observedViewDigest\(view\)\}\)/);
  const composable=src('../frontend-vue/src/composables/lab.ts');
  assert.match(composable,/await client.exportVerified\(source\);[\s\S]*?requireActive\(source.info\);[\s\S]*?a.click\(\)/);
  assert.doesNotMatch(composable,/client.exportArchive\(/);
});
