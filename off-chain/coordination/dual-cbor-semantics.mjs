// Primitivas CBOR semánticas del perfil restringido D2/D3.
import assert from 'node:assert/strict';
import {cborSpans} from './dual-cbor-metrics.mjs';
import {MAX_U64} from './dual-arithmetic.mjs';
const uint=n=>{assert.ok(typeof n==='bigint'&&n>=0n&&n<=MAX_U64,'Entero fuera de dominio');return n;};
const natural=n=>{assert.equal(n?.major,0,'CBOR natural requerido');return uint(n.arg);};
const bytes=n=>{assert.equal(n?.major,2,'CBOR bytes requerido');return n.payload.toString('hex');};
const arr=n=>{assert.equal(n?.major,4,'CBOR array requerido');return n.children;};
const set=n=>arr(n?.major===6&&n.arg===258n?n.children[0]:n);
function map(n,key,max){assert.equal(n?.major,5,'CBOR mapa requerido');assert.ok(n.children.length<=2*max,'Mapa fuera de perfil');const m=new Map();for(let j=0;j<n.children.length;j+=2){const k=key(n.children[j]);assert.ok(!m.has(k),'Clave duplicada');m.set(k,n.children[j+1]);}return m;}
const imap=n=>map(n,natural,24);
const refKey=r=>`${r.txHash}#${r.outputIndex}`;
// Orden de TxIn del ledger: hash y luego índice numérico, no textual.
const compareRef=(a,b)=>(a.slice(0,64)<b.slice(0,64)?-1:a.slice(0,64)>b.slice(0,64)?1:0)||Number(a.slice(65))-Number(b.slice(65));
function decodedRef(n){const a=arr(n);assert.equal(a.length,2);const h=bytes(a[0]),i=natural(a[1]);assert.equal(h.length,64);assert.ok(i<=65535n);return `${h}#${i}`;}
function refs(n,expected){const actual=set(n).map(decodedRef);assert.deepEqual([...actual].sort(),expected.map(refKey).sort(),'Referencias distintas');return actual;}
function plutus(n){if(n.major===0)return n.arg;if(n.major===1)return -1n-n.arg;if(n.major===2)return bytes(n);if(n.major===4)return arr(n).map(plutus);assert.equal(n.major,6,'Plutus Data fuera de perfil');let alternative,fields;if(n.arg>=121n&&n.arg<=127n){alternative=Number(n.arg-121n);fields=arr(n.children[0]);}else if(n.arg>=1280n&&n.arg<=1400n){alternative=Number(n.arg-1280n+7n);fields=arr(n.children[0]);}else {assert.equal(n.arg,102n);const a=arr(n.children[0]);assert.equal(a.length,2);const alt=natural(a[0]);assert.ok(alt<=BigInt(Number.MAX_SAFE_INTEGER));alternative=Number(alt);fields=arr(a[1]);}return {alternative,fields:fields.map(plutus)};}
const normal=d=>typeof d==='number'?BigInt(d):typeof d==='bigint'||typeof d==='string'?d:Array.isArray(d)?d.map(normal):{alternative:d.alternative,fields:d.fields.map(normal)};
function value(n,amount){const coin=amount.find(a=>a.unit==='lovelace').quantity,assets=amount.filter(a=>a.unit!=='lovelace');if(!assets.length){assert.equal(natural(n),coin);return;}assert.equal(assets.length,1);const a=arr(n);assert.equal(a.length,2);assert.equal(natural(a[0]),coin);const policies=map(a[1],bytes,1),policy=assets[0].unit.slice(0,56);assert.equal(policies.size,1);const tokens=map(policies.get(policy),bytes,1);assert.equal(tokens.size,1);assert.equal(natural(tokens.get(assets[0].unit.slice(56))),assets[0].quantity);}
function protectedOutput(n,o){const m=imap(n);assert.equal(m.size,3);assert.equal(bytes(m.get(0n)),o.address);value(m.get(1n),o.amount);const d=arr(m.get(2n));assert.equal(d.length,2);assert.equal(natural(d[0]),1n);assert.equal(d[1].major,6);assert.equal(d[1].arg,24n);assert.deepEqual(plutus(cborSpans(bytes(d[1].children[0]))),normal(o.datum.data),'Datum distinto');}
function ordinary(n,address,coin){let a;if(n.major===5){const m=imap(n);assert.equal(m.size,2);a=[m.get(0n),m.get(1n)];}else a=arr(n);assert.equal(a.length,2);assert.equal(bytes(a[0]),address);assert.equal(natural(a[1]),coin);}
export {uint,natural,bytes,arr,set,map,imap,refKey,compareRef,decodedRef,refs,plutus,normal,value,protectedOutput,ordinary};
