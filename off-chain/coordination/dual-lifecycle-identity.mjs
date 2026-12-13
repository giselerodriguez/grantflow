// FIX-005B1. Codec restringido, sin provider, firmas ni emisión.
import assert from 'node:assert/strict';
import {hashPreimage} from './linked-settlement-builder.mjs';
const con=(alternative,fields=[])=>({alternative,fields});
const rec=(...fields)=>con(0,fields);
const ascii=s=>Buffer.from(s,'ascii').toString('hex');
const bytes=(s,min,max=min)=>{assert.ok(typeof s==='string'&&s.length%2===0&&s.length>=2*min&&s.length<=2*max&&!/[^0-9a-f]/.test(s),'LIFECYCLE_BYTES');return s;};
const roles=['opener','agreementIssuer','needIssuer','agreementReviser','authorizationAuthority','rateAuthority'];
const manifestKeys=['version','seed','agreementHash',...roles,'earlyCloser'];
function exact(o,keys){
 assert.ok(o&&Object.getPrototypeOf(o)===Object.prototype,'LIFECYCLE_OBJECT');
 const ds=Object.getOwnPropertyDescriptors(o);
 assert.equal(Reflect.ownKeys(ds).length,keys.length,'LIFECYCLE_FIELDS');
 for(const k of keys)assert.ok(Object.hasOwn(ds,k)&&ds[k].enumerable&&Object.hasOwn(ds[k],'value'),'LIFECYCLE_FIELDS');
 return o;
}
function fields(d,n,alt=0){
 exact(d,['alternative','fields']);assert.equal(d.alternative,alt,'LIFECYCLE_CONSTRUCTOR');
 const a=d.fields;assert.ok(Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length===n&&Reflect.ownKeys(a).length===n+1,'LIFECYCLE_ARITY');
 for(let i=0;i<n;i++){const desc=Object.getOwnPropertyDescriptor(a,String(i));assert.ok(desc?.enumerable&&Object.hasOwn(desc,'value'),'LIFECYCLE_DENSE');}
 return a;
}
function seedData(s){exact(s,['txHash','outputIndex']);assert.ok(Number.isInteger(s.outputIndex)&&s.outputIndex>=0&&s.outputIndex<=65535,'LIFECYCLE_SEED');return rec(bytes(s.txHash,32),BigInt(s.outputIndex));}
function readSeed(d){const [txHash,i]=fields(d,2);assert.ok(typeof i==='bigint'&&i>=0n&&i<=65535n,'LIFECYCLE_SEED');return {txHash:bytes(txHash,32),outputIndex:Number(i)};}
// Sólo datos generados por los constructores privados. La referencia económica
// puede superar 64 bytes; serialiseData la representa en bloques de <=64.
function preimage(d){
 if(typeof d==='string'&&d.length>128)return '5f'+hashPreimage(d.slice(0,128))+hashPreimage(d.slice(128))+'ff';
 if(d&&typeof d==='object'){
  assert.ok(d.alternative===0||d.alternative===1);
  return (d.alternative===0?'d879':'d87a')+(d.fields.length?'9f'+d.fields.map(preimage).join('')+'ff':'80');
 }
 return hashPreimage(d);
}
function hash(d,blake){assert.equal(typeof blake,'function');return bytes(blake(Buffer.from(preimage(d),'hex')),32);}
const named=(domain,key,blake)=>hash(rec(ascii(domain),key),blake);
export const lifecycleSentinels=Object.freeze({agreement:ascii('DUAL_AGREEMENTS'),need:ascii('DUAL_NEEDS')});
export function lifecycleRegistryToken(kind,key,blake){
 assert.ok(kind==='agreement'||kind==='need','LIFECYCLE_REGISTRY_KIND');
 if(key===null)return lifecycleSentinels[kind];
 return named(kind==='agreement'?'GRANTFLOW/DUAL/AGREEMENT-REGISTRY/V1':'GRANTFLOW/DUAL/NEED-REGISTRY/V1',bytes(key,32),blake);
}
export function deriveLifecycleAgreement(funder,reference,blake){
 const key=hash(rec(ascii('GRANTFLOW/AGREEMENT/IDENTITY/V1'),bytes(funder,28),bytes(reference,1,128)),blake);
 return {key,financialToken:named('GRANTFLOW/DUAL/AGREEMENT/V1',key,blake),registryToken:lifecycleRegistryToken('agreement',key,blake)};
}
export function deriveLifecycleNeed(namespace,reference,blake){
 const key=hash(rec(ascii('GRANTFLOW/OBLIGATION/V1'),bytes(namespace,1,64),bytes(reference,1,128)),blake);
 return {key,financialToken:named('GRANTFLOW/DUAL/NEED/V1',key,blake),registryToken:lifecycleRegistryToken('need',key,blake)};
}
export function deriveLifecycleCommitment(seed,blake){return named('GRANTFLOW/DUAL/COMMITMENT/V1',seedData(seed),blake);}
export function encodeLifecycleManifest(m){
 exact(m,manifestKeys);assert.equal(m.version,1n,'LIFECYCLE_VERSION');
 return rec(1n,seedData(m.seed),bytes(m.agreementHash,32),...roles.map(k=>bytes(m[k],28)),m.earlyCloser===null?con(1):rec(bytes(m.earlyCloser,28)));
}
export function decodeLifecycleManifest(d){
 const [version,s,agreementHash,...tail]=fields(d,10);
 const opt=tail[6];exact(opt,['alternative','fields']);
 const earlyCloser=opt.alternative===1?(fields(opt,0,1),null):bytes(fields(opt,1)[0],28);
 const m={version,seed:readSeed(s),agreementHash,...Object.fromEntries(roles.map((k,i)=>[k,tail[i]])),earlyCloser};
 encodeLifecycleManifest(m);return m;
}
export function lifecycleManifestHash(m,blake){return named('GRANTFLOW/DUAL/LIFECYCLE-MANIFEST/V1',encodeLifecycleManifest(m),blake);}
export function lifecycleManifestMatches(m,seed,agreementHash,expectedHash,blake){
 seedData(seed);bytes(agreementHash,32);bytes(expectedHash,32);
 const digest=lifecycleManifestHash(m,blake);
 return m.seed.txHash===seed.txHash&&m.seed.outputIndex===seed.outputIndex&&m.agreementHash===agreementHash&&digest===expectedHash;
}
