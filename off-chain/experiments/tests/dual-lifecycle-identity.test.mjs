// Vectores: Python hashlib Blake2b-256 real. Otros casos: doble SHA-256 explícito.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {deriveLifecycleAgreement,deriveLifecycleNeed,deriveLifecycleCommitment,lifecycleRegistryToken,lifecycleSentinels,encodeLifecycleManifest,decodeLifecycleManifest,lifecycleManifestHash,lifecycleManifestMatches} from '../../coordination/dual-lifecycle-identity.mjs';
const path=new URL('../fixtures/dual-lifecycle-identity-vectors.json',import.meta.url);
const fixture=JSON.parse(readFileSync(path,'utf8'));
// Vectores reales en un único proceso Python, sin N+1 de procesos.
const preimages=[...new Set(fixture.vectors.flatMap(v=>v.preimages))];
const realHashes=new Map(JSON.parse(execFileSync('python3',['-S','-c','import hashlib,json,sys; print(json.dumps([[p,hashlib.blake2b(bytes.fromhex(p),digest_size=32).hexdigest()] for p in json.load(sys.stdin)]))'],{input:JSON.stringify(preimages),encoding:'utf8'})));
// Doble explícito de hash para controles estructurales no criptográficos.
const blake=b=>createHash('sha256').update(b).digest('hex');
const manifest=(name='manifest_none')=>{const m=structuredClone(fixture.vectors.find(v=>v.name===name).input);return {...m,version:BigInt(m.version)};};
const key='11'.repeat(28), ref='61', seed=manifest().seed;
const rec=(...fields)=>({alternative:0,fields});
const roles=['opener','agreementIssuer','needIssuer','agreementReviser','authorizationAuthority','rateAuthority'];
for(const v of fixture.vectors)test(`vector ${v.name}: CBOR y Blake2b-256`,()=>{
 const seen=[],h=b=>{const raw=b.toString('hex');seen.push(raw);assert.ok(realHashes.has(raw),'preimagen no acreditada');return realHashes.get(raw);};
 const i=v.input;
 let actual;
 if(v.kind==='agreement')actual=deriveLifecycleAgreement(i.funder,i.reference,h);
 else if(v.kind==='need')actual=deriveLifecycleNeed(i.namespace,i.reference,h);
 else if(v.kind==='commitment')actual=deriveLifecycleCommitment(i,h);
 else {const m=manifest(v.name);assert.deepEqual(decodeLifecycleManifest(encodeLifecycleManifest(m)),m);actual=lifecycleManifestHash(m,h);}
 assert.deepEqual(seen,v.preimages);assert.deepEqual(actual,v.expected);
});
test('vectores reproducibles desde generador Python',()=>{
 const generator=new URL('../lib/lifecycle-identity-vectors.py',import.meta.url);
 assert.deepEqual(JSON.parse(execFileSync('python3',['-S',generator.pathname],{encoding:'utf8'})),fixture);
});
test('conserva prefijos históricos y separa cuatro centinelas',()=>{
 assert.equal(lifecycleRegistryToken('agreement',null,blake),Buffer.from('DUAL_AGREEMENTS').toString('hex'));
 assert.equal(lifecycleRegistryToken('need',null,blake),Buffer.from('DUAL_NEEDS').toString('hex'));
 assert.equal(new Set([...Object.values(lifecycleSentinels),Buffer.from('PROJECT').toString('hex'),Buffer.from('DUAL_ORDERS').toString('hex')]).size,4);
});
test('mismos bytes de clave, dominios de nodo distintos de estados y recibo',()=>{
 const k='aa'.repeat(32),a=lifecycleRegistryToken('agreement',k,blake),n=lifecycleRegistryToken('need',k,blake);
 const old=['AGREEMENT','NEED','RECEIPT'].map(r=>blake(Buffer.from('d8799f'+(Buffer.from(`GRANTFLOW/DUAL/${r}/V1`).length<24?(64+Buffer.from(`GRANTFLOW/DUAL/${r}/V1`).length).toString(16):'58'+Buffer.from(`GRANTFLOW/DUAL/${r}/V1`).length.toString(16))+Buffer.from(`GRANTFLOW/DUAL/${r}/V1`).toString('hex')+'5820'+k+'ff','hex')));
 assert.equal(new Set([a,n,...old]).size,5);
});
for(const [name,fn] of [
 ['funder corto',()=>deriveLifecycleAgreement('11',ref,blake)],
 ['funder largo',()=>deriveLifecycleAgreement('11'.repeat(29),ref,blake)],
 ['referencia vacía',()=>deriveLifecycleAgreement(key,'',blake)],
 ['referencia 129',()=>deriveLifecycleAgreement(key,'ab'.repeat(129),blake)],
 ['namespace vacío',()=>deriveLifecycleNeed('',ref,blake)],
 ['namespace 65',()=>deriveLifecycleNeed('ab'.repeat(65),ref,blake)],
 ['obligación vacía',()=>deriveLifecycleNeed('ab','',blake)],
 ['obligación 129',()=>deriveLifecycleNeed('ab','ab'.repeat(129),blake)],
 ['hex no canónico',()=>deriveLifecycleNeed('AB',ref,blake)],
 ['hex impar',()=>deriveLifecycleNeed('a',ref,blake)],
 ['hex inválido',()=>deriveLifecycleNeed('zz',ref,blake)],
 ['índice negativo',()=>deriveLifecycleCommitment({...seed,outputIndex:-1},blake)],
 ['índice 65536',()=>deriveLifecycleCommitment({...seed,outputIndex:65536},blake)],
 ['índice no entero',()=>deriveLifecycleCommitment({...seed,outputIndex:1.5},blake)],
 ['índice string',()=>deriveLifecycleCommitment({...seed,outputIndex:'24'},blake)],
 ['txid corto',()=>deriveLifecycleCommitment({...seed,txHash:'ab'},blake)],
 ['tipo de registro ajeno',()=>lifecycleRegistryToken('orders',null,blake)],
 ['clave de registro corta',()=>lifecycleRegistryToken('need','ab',blake)],
 ['clave de registro omitida',()=>lifecycleRegistryToken('agreement',undefined,blake)],
 ['versión ajena',()=>encodeLifecycleManifest({...manifest(),version:2n})],
 ['versión number',()=>encodeLifecycleManifest({...manifest(),version:1})],
 ['hash contractual corto',()=>encodeLifecycleManifest({...manifest(),agreementHash:'aa'})],
 ['cierre temprano inválido',()=>encodeLifecycleManifest({...manifest(),earlyCloser:''})],
 ['campo no autorizado',()=>encodeLifecycleManifest({...manifest(),admin:key})],
 ['campo faltante',()=>{const m=manifest();delete m.opener;return encodeLifecycleManifest(m);}],
 ['getter no confiable',()=>{const m=manifest();Object.defineProperty(m,'opener',{get:()=>key});return encodeLifecycleManifest(m);}],
 ['seed extra',()=>encodeLifecycleManifest({...manifest(),seed:{...seed,extra:1}})],
 ['constructor ajeno',()=>decodeLifecycleManifest({...encodeLifecycleManifest(manifest()),alternative:1})],
 ['aridad incompleta',()=>{const d=encodeLifecycleManifest(manifest());d.fields.pop();return decodeLifecycleManifest(d);}],
 ['opción None con payload',()=>{const d=encodeLifecycleManifest(manifest());d.fields[9]={alternative:1,fields:[key]};return decodeLifecycleManifest(d);}],
 ['opción Some sin payload',()=>{const d=encodeLifecycleManifest(manifest());d.fields[9]=rec();return decodeLifecycleManifest(d);}],
 ['opción desconocida',()=>{const d=encodeLifecycleManifest(manifest());d.fields[9]={alternative:2,fields:[]};return decodeLifecycleManifest(d);}],
 ['lista dispersa',()=>{const d=encodeLifecycleManifest(manifest());delete d.fields[3];return decodeLifecycleManifest(d);}],
 ['hash de dependencia inválido',()=>deriveLifecycleCommitment(seed,()=> '00')],
])test(`rechaza ${name}`,()=>assert.throws(fn));
test('manifest liga todos los roles sin exigir claves distintas',()=>{
 const m=manifest(),hash=lifecycleManifestHash(m,blake);
 for(const r of roles)assert.notEqual(lifecycleManifestHash({...m,[r]:'99'.repeat(28)},blake),hash);
 assert.notEqual(lifecycleManifestHash({...m,earlyCloser:m.opener},blake),hash);
 const same={...m,...Object.fromEntries(roles.map(r=>[r,m.opener]))};
 assert.deepEqual(decodeLifecycleManifest(encodeLifecycleManifest(same)),same);
});
test('manifest liga seed y contrato fundador; no basta un hash entregado por cliente',()=>{
 const m=manifest(),h=lifecycleManifestHash(m,blake);
 assert.ok(lifecycleManifestMatches(m,m.seed,m.agreementHash,h,blake));
 assert.equal(lifecycleManifestMatches(m,{...m.seed,outputIndex:25},m.agreementHash,h,blake),false);
 assert.equal(lifecycleManifestMatches(m,m.seed,'bb'.repeat(32),h,blake),false);
 assert.equal(lifecycleManifestMatches(m,m.seed,m.agreementHash,'00'.repeat(32),blake),false);
 assert.equal(lifecycleManifestMatches({...m,earlyCloser:m.opener},m.seed,m.agreementHash,h,blake),false);
});
test('identidad económica no incorpora policy ni mutaciones económicas',()=>{
 const a=deriveLifecycleAgreement(key,ref,blake),b=deriveLifecycleAgreement('22'.repeat(28),ref,blake);
 assert.notEqual(a.key,b.key);
 const c=deriveLifecycleNeed('4142','43',blake),d=deriveLifecycleNeed('41','4243',blake);
 assert.notEqual(c.key,d.key);
});
