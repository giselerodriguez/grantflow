// CORE-11A: verificador independiente de observaciones NORMALIZADAS del prefijo.
// No decodifica CBOR, no autentica ledger, no constituye un SP ni autoriza firmas.
import assert from 'node:assert/strict';
import {dualCheckpoints} from './dual-vector.mjs';
const U64=(1n<<64n)-1n;
const qty=(x)=>{assert.equal(typeof x,'bigint');assert(x>=0n&&x<=U64);return x;};
const id=x=>{assert.equal(typeof x,'string');assert(x.length>0&&x.length<=256&&!x.includes('\0'));return x;};
const ref=x=>{assert.equal(typeof x,'string');assert.match(x,/^[0-9a-f]{64}#(?:0|[1-9][0-9]*)$/);return x;};
const total=xs=>xs.reduce((n,x)=>n+qty(x.lovelace),0n);
const unique=xs=>assert.equal(new Set(xs.map(x=>ref(x.ref))).size,xs.length,'referencia duplicada');
function state(s){
 for(const k of ['policy','token','commitmentId','agreementId','funderId','refundOwnerId','technicalOwnerId'])id(s[k]);
 ref(s.ref);for(const k of ['capital','disbursed','returned','remaining','technical','lovelace','version','validUntil'])qty(s[k]);
 assert.equal(s.capital,s.disbursed+s.returned+s.remaining,'conservacion de principal');
 assert.equal(s.lovelace,s.remaining+s.technical,'ADA fisica no coincide');
 assert.equal(s.tokenQuantity,1n,'NFT unitario');assert(s.technical>0n);
}
// Expectativas del vector: C, D, R, S y versión; identidad de aportante y refund
// del escenario de 09C. Campos físicos son observaciones, no resultados del motor.
export function verifyCapitalPrefix(opening,events){
 assert.equal(opening.capital,dualCheckpoints[0][0]);assert.equal(opening.commitments,0);assert.equal(events.length,2);
 let prev=null;const seen=new Set(), consumed=new Set();let incoming=0n;
 for(let i=0;i<events.length;i++){
  const e=events[i],s=e.after;state(s);id(e.incomeId);assert(!seen.has(e.incomeId),'ingreso repetido');seen.add(e.incomeId);
  assert.equal(e.operation,i===0?'CommitFunds':'ExpandFunds');assert.equal(s.commitmentId,'C');assert.equal(s.agreementId,'A');assert.equal(s.funderId,'uni');assert.equal(s.refundOwnerId,'refund');assert.equal(s.validUntil,30n);
  assert.equal(s.policy,opening.policy);assert.equal(s.technicalOwnerId,opening.technicalOwnerId);
  const c=dualCheckpoints[i+1];assert.deepEqual([s.capital,s.disbursed,s.returned,s.remaining,s.version],[c[0],c[1],c[2],c[3],c[10]]);
  assert.equal(e.principalIncome,c[0]-dualCheckpoints[i][0]);incoming+=qty(e.principalIncome);assert.equal(incoming,s.capital);
  assert(Array.isArray(e.funding)&&e.funding.length>0);assert(Array.isArray(e.change));unique(e.funding);unique(e.change);
  for(const f of e.funding){id(f.ownerId);assert(!consumed.has(f.ref),'input reutilizado');consumed.add(f.ref);}
  const txid=s.ref.split('#')[0];assert(e.change.every(x=>x.ref.split('#')[0]===txid),'cambio de otra tx');
  assert(!e.change.some(x=>x.ref===s.ref),'output duplicado');
  assert(!e.funding.some(x=>x.ref===s.ref),'auto referencia');
  // Proyeccion restringida: las demas patas (raiz, etc.) deben ser conciliadas
  // por el futuro adaptador. Aqui son flujos declarados separados, no se infiere
  // autenticidad ni se acepta un balance global como prueba de titularidad.
  const fundingByOwner=new Map(), changeByOwner=new Map();
  for(const f of e.funding)fundingByOwner.set(f.ownerId,(fundingByOwner.get(f.ownerId)??0n)+qty(f.lovelace));
  for(const x of e.change){id(x.ownerId);changeByOwner.set(x.ownerId,(changeByOwner.get(x.ownerId)??0n)+qty(x.lovelace));assert(fundingByOwner.has(x.ownerId),'cambio a tercero');}
  assert.equal(e.funderId,s.funderId);assert.equal(e.technicalSponsorId,s.technicalOwnerId);id(e.feePayerId);
  const deltaTech=s.technical-(prev?.technical??0n);assert(deltaTech>=0n);assert.equal(qty(e.technicalIncrease),deltaTech);
  const debits=new Map();const add=(a,v)=>debits.set(a,(debits.get(a)??0n)+v);
  add(e.funderId,e.principalIncome);add(e.technicalSponsorId,deltaTech);add(e.feePayerId,qty(e.fee));
  for(const a of new Set([...fundingByOwner.keys(),...debits.keys()]))assert.equal((fundingByOwner.get(a)??0n)-(changeByOwner.get(a)??0n),debits.get(a)??0n,'financiacion por titular');
  assert.equal(total(e.funding)+(prev?.lovelace??0n),s.lovelace+total(e.change)+e.fee,'balance fisico de la proyeccion');
  if(prev){assert.equal(e.beforeRef,prev.ref);assert.notEqual(s.ref,prev.ref);assert.equal(e.mintedQuantity,0n);for(const k of ['policy','token','commitmentId','agreementId','funderId','refundOwnerId','technicalOwnerId','validUntil'])assert.equal(s[k],prev[k],'identidad mutada '+k);assert(!consumed.has(prev.ref));consumed.add(prev.ref);}
  else {assert.equal(e.beforeRef,null);assert.equal(e.mintedQuantity,1n);}
  prev=s;
 }
 return {checkpoints:3,capital:prev.capital,technical:prev.technical,ledgerAuthenticated:false};
}
