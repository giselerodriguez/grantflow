// Adaptación del formato privado CORE-06, sin alterar las 19 fuentes de identidad.
// La prueba decisiva de restauración sigue siendo importScenario, no este codec.
import {createHash} from 'node:crypto';
import {TextDecoder} from 'node:util';
import {SCENARIO_LIMITS} from '../application/scenario-lab.mjs';
const L=SCENARIO_LIMITS, max=(1n<<1024n)-1n;
const reserved=new Set(['$bigint','__proto__','constructor','prototype']);
const fail=()=>{throw new Error('canonical_bytes_invalid');};
const plain=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
export function encodeCanonical(value){
  let nodes=0, bytes=0;
  const charge=n=>{bytes+=n;if(bytes>L.bytes)fail();};
  function walk(x,d){
    if(++nodes>L.nodes||d>L.depth)fail();charge(1);
    if(typeof x==='bigint'){if(x>max||x< -max)fail();const s=x.toString();charge(s.length);return {$bigint:s};}
    if(typeof x==='string'){charge(Buffer.byteLength(x));return x;}
    if(x===null||typeof x==='boolean')return x;
    if(typeof x==='number'){if(!Number.isSafeInteger(x)||Object.is(x,-0))fail();return x;}
    if(Array.isArray(x)){
      if(Object.getPrototypeOf(x)!==Array.prototype||x.length>L.nodes||Reflect.ownKeys(x).length!==x.length+1)fail();
      return Array.from({length:x.length},(_,i)=>{const a=Object.getOwnPropertyDescriptor(x,String(i));if(!a?.enumerable||!('value'in a))fail();return walk(a.value,d+1);});
    }
    if(!plain(x))fail();const keys=Reflect.ownKeys(x);
    if(keys.some(k=>typeof k!=='string'||reserved.has(k)))fail();
    const out={};for(const k of keys.sort()){const a=Object.getOwnPropertyDescriptor(x,k);if(!a?.enumerable||!('value'in a))fail();charge(Buffer.byteLength(k));out[k]=walk(a.value,d+1);}return out;
  }
  const text=JSON.stringify(walk(value,0));if(Buffer.byteLength(text)>L.bytes)fail();return Buffer.from(text);
}
export function decodeCanonical(bytes){
  if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>L.bytes)fail();
  let raw;try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));}catch{fail();}
  let nodes=0;
  function walk(x,d){
    if(++nodes>L.nodes||d>L.depth)fail();if(x===null||typeof x!=='object')return x;
    if(Array.isArray(x))return x.map(v=>walk(v,d+1));
    if(Object.hasOwn(x,'$bigint')){if(Object.keys(x).length!==1||typeof x.$bigint!=='string'||x.$bigint.length>310||!/^(-?[1-9][0-9]*|0)$/.test(x.$bigint))fail();return BigInt(x.$bigint);}
    const out={};for(const k of Object.keys(x)){if(reserved.has(k))fail();out[k]=walk(x[k],d+1);}return out;
  }
  const value=walk(raw,0);if(!encodeCanonical(value).equals(bytes))fail();return value;
}
export const domainDigest=(domain,value)=>createHash('sha256').update(encodeCanonical([domain,value])).digest('hex');
