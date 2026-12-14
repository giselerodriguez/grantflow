import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { createVueLabServer } from '../frontend-vue/server.mjs';
import { createLabServer } from '../frontend/server.mjs';
import { loadBuiltAssets } from '../frontend-vue/assets.mjs';
import { createClient } from '../frontend-vue/src/api/client.ts';
import { amount, formatAmount, info, view } from '../frontend-vue/src/api/contracts.ts';

const validHtml = '<!doctype html><html><head><link rel="stylesheet" href="/assets/index-abc.css"></head><body><div id="app"></div><script type="module" src="/assets/index-abc.js"></script></body></html>';
function fixture(t, html = validHtml) {
  const dir = mkdtempSync(join(tmpdir(), 'gf-vue-assets-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), html);
  writeFileSync(join(dir, 'assets', 'index-abc.js'), 'export {};');
  writeFileSync(join(dir, 'assets', 'index-abc.css'), 'body { color: black; }');
  return dir;
}
async function session(t, server) {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => { server.closeAllConnections(); server.close(r); }));
  const url = `http://127.0.0.1:${server.address().port}`;
  const actions = [];
  const client = createClient((path, options) => {
    actions.push(JSON.parse(options.body).action);
    return fetch(url + path, { ...options, headers: { ...options.headers, Origin: url } });
  });
  return { url, client, actions };
}
const badResponse = (data, status = 200) => createClient(async () => new Response(JSON.stringify(data), { status, headers: {'Content-Type':'application/json'} }));
const bi = $bigint => ({ $bigint });

test('importes exactos sin Number y formato argentino', () => {
  assert.equal(formatAmount(bi('300000000'), 'ARS-centavo'), '$\u00a03.000.000,00');
  assert.equal(formatAmount(bi('900719925474099301'), 'ARS-centavo'), '$\u00a09.007.199.254.740.993,01');
  assert.equal(formatAmount(bi('1'), 'ARS-centavo'), '$\u00a00,01');
  assert.equal(formatAmount(bi('0'), 'ARS-centavo'), '$\u00a00,00');
  for (const v of [0, '0', bi('01'), bi('-1'), bi('1e3'), bi('1.0'), bi('9'.repeat(311)), {$bigint:'1', extra: true}]) assert.throws(() => amount(v));
});
test('activos de build locales y mapa cerrado', t => {
  const map = loadBuiltAssets(fixture(t));
  assert.deepEqual([...map.keys()], ['/', '/assets/index-abc.css', '/assets/index-abc.js']);
  assert.match(map.get('/').type, /^text\/html/);
  assert.match(map.get('/assets/index-abc.js').type, /^text\/javascript/);
});
test('rechaza activos externos, inline y enlaces inexistentes', t => {
  for (const html of [validHtml.replace('/assets/index-abc.js','https://example.com/x.js'), validHtml.replace('</body>', '<script>alert(1)</script></body>'), validHtml.replace('id="app"','id="app" onclick="alert(1)"'), validHtml.replace('/assets/index-abc.css','/assets/missing.css')]) assert.throws(() => loadBuiltAssets(fixture(t, html)));
});
test('rechaza symlinks, mapas fuente y archivos inesperados', t => {
  const a = fixture(t); symlinkSync(join(a,'index.html'),join(a,'assets','secret.js'));assert.throws(() => loadBuiltAssets(a));
  const b = fixture(t); writeFileSync(join(b,'assets','index.js.map'),'{}');assert.throws(() => loadBuiltAssets(b));
});
test('servidor Vue conserva CSP, Host, Origin y rutas restringidas', async t => {
  const x = await session(t, createVueLabServer(fixture(t)));
  for (const path of ['/', '/assets/index-abc.js', '/assets/index-abc.css']) {
    const r = await fetch(x.url+path);assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'), /default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'/);assert.equal(r.headers.get('cache-control'),'no-store');
  }
  for (const path of ['/server.mjs','/src/main.ts','/app.js','/assets/missing.js','/api']) assert.equal((await fetch(x.url+path)).status,404);
  assert.equal((await fetch(x.url+'/api',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://example.com','X-GrantFlow-Local':'1'},body:'{"action":"list"}'})).status,403);
  const host = await new Promise((resolve,reject)=>{const r=httpRequest(x.url+'/',{headers:{Host:'example.com'}},res=>{res.resume();resolve(res.statusCode)});r.on('error',reject);r.end()});assert.equal(host,403);
});
test('frontend técnico 07A conserva su ruta y API por defecto', async t => {
  const x = await session(t,createLabServer());
  for(const p of ['/','/app.js','/style.css'])assert.equal((await fetch(x.url+p)).status,200);
  assert.equal((await fetch(x.url+'/assets/index-abc.js')).status,404);
  assert.deepEqual(await x.client.list(),[]);
});
test('cliente tipado consulta escenario real y crea ejemplo sin capital', async t => {
  const x = await session(t,createVueLabServer(fixture(t)));
  assert.deepEqual(await x.client.list(),[]);
  const c=await x.client.createExample('base','Proyecto de extensión');assert.equal(c.id,'base');
  const cat=await x.client.list();assert.equal(cat.length,1);
  const v=await x.client.inspect('base');assert.equal(v.phase,'Open');assert.deepEqual(v.totals,{capital:bi('0'),disbursed:bi('0'),returned:bi('0'),remaining:bi('0')});assert.deepEqual(v.counts,{needs:3,agreements:3,commitments:0});assert.deepEqual(v.economicDemand,bi('1000000000'));
  assert.deepEqual(x.actions,['list','example','create','list','inspect']);
  await assert.rejects(x.client.createExample('base','Duplicado'),/identificador no es válido o ya está en uso/);
  assert.equal((await x.client.list()).length,1);
});
test('archivo reconstruido por CORE-06 conserva capital y bytes de exportación', async t => {
  const a=await session(t,createVueLabServer(fixture(t)));
  await a.client.createExample('base','Proyecto');
  const e=await a.client.exportArchive('base');
  const b=await session(t,createVueLabServer(fixture(t)));
  await assert.rejects(b.client.importArchive(e.archive,'0'.repeat(64)));
  assert.deepEqual(await b.client.list(),[]);
  await b.client.importArchive(e.archive,e.digest);
  assert.deepEqual(await a.client.inspect('base'),await b.client.inspect('base'));
  assert.deepEqual(await b.client.exportArchive('base'),e);
});
test('cliente rechaza respuestas incompatibles y no infiere éxito', async () => {
  await assert.rejects(badResponse({status:'Rejected',reason:'scenario_id'},400).list(),/identificador/);
  await assert.rejects(badResponse({status:'Listed',scenarios:[{mode:'Effective'}]}).list(),/Identidad/);
  await assert.rejects(badResponse({status:'Listed',scenarios:[{}]}).list());
  await assert.rejects(badResponse({status:'Inspected',info:{}}).inspect('base'));
  assert.throws(()=>info({id:'base',head:'a'.repeat(64),root:'b'.repeat(64),mode:'Hypothetical',effectiveAuthorization:true,operationCount:0,label:'Base'}));
  assert.throws(()=>view({},'base'));
});
test('cliente no envía parámetros inválidos ni reintenta mutaciones', async () => {
  let calls=0;const x=createClient(async()=>{calls++;throw Error('sin conexión')});
  await assert.rejects(x.createExample('bad id','x'));await assert.rejects(x.inspect(''));await assert.rejects(x.importArchive('{}','bad'));assert.equal(calls,0);
  await assert.rejects(x.createExample('base','x'),/sin conexión/);assert.equal(calls,1);
});
test('sistema de diseño local y dependencias fijadas sin CDN en las vistas', () => {
  const read=p=>readFileSync(new URL('../frontend-vue/'+p,import.meta.url),'utf8');
  const pkg=JSON.parse(read('package.json'));
  for(const version of Object.values({...pkg.dependencies,...pkg.devDependencies}))assert.match(version,/^\d+\.\d+\.\d+$/);
  const css=read('src/style.css');assert.match(css,/--gf-primary: #003441/);assert.match(css,/--gf-primary: #9ACEE1/);assert.match(css,/@import "tailwindcss"/);
  for(const file of ['index.html','src/App.vue','src/views/ProjectsView.vue','src/views/OverviewView.vue','src/components/MetricCard.vue','src/style.css']) assert.doesNotMatch(read(file), /(?:https?:\/\/|v-html|:style=|@import\s+url\()/);
});
