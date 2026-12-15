// Oráculo de ensayo de ECON-001 §4: aritmética exacta, no motor SP ni autoridad.
import assert from 'node:assert/strict';
import {canonicalQuantity} from './check.mjs';
const U64=(1n<<64n)-1n, U256=(1n<<256n)-1n;
const nat=(x,max=U256)=>{const v=BigInt(canonicalQuantity(x));assert(v<=max,'cota');return v;};
const pos=(x,max)=>{const v=nat(x,max);assert(v>0n,'cantidad positiva');return v;};
const gcd=(x,y)=>{while(y)[x,y]=[y,x%y];return x;};
export function rateFactor({Q,p,q}){
  const a=pos(Q,U64),b=pos(p,U64),c=pos(q,U64);
  assert.equal(gcd(b,c),1n,'fracción no reducida');assert.equal(a%c,0n,'cotización no representable');
  return b*a/c;
}
export function verifyBudgetWitness(rate,w){
  const k=rateFactor(rate),B=nat(w.budget),l=nat(w.capacity),r=nat(w.remainder);
  // Identidad euclidiana y unicidad del cociente, independiente de / y % del candidato.
  assert.equal(B,k*l+r);assert(r<k);assert.equal(w.fullRepresentable,r===0n);
  return true;
}
export function verifyDualHistory({Q,rates,payments,paid}){
  pos(Q,U64);const byId=new Map(),seen=new Set(),orders=new Map(),versions=new Set();let last=0n,total=0n;
  for(const r of rates){assert(typeof r.rateId==='string'&&r.rateId.length>0&&!byId.has(r.rateId));assert(typeof r.authorityId==='string'&&r.authorityId.length>0);assert(typeof r.sourceId==='string'&&r.sourceId.length>0);pos(r.version,U64);assert(!versions.has(r.version));versions.add(r.version);assert(typeof r.evidenceId==='string'&&r.evidenceId.length>0&&!seen.has(r.evidenceId));seen.add(r.evidenceId);assert.equal(r.Q,Q);assert(nat(r.validFrom)<nat(r.validUntil));byId.set(r.rateId,{...r,k:rateFactor(r)});}
  for(const pay of payments){
    assert(typeof pay.paymentId==='string'&&pay.paymentId.length>0&&!seen.has(pay.paymentId));seen.add(pay.paymentId);
    const r=byId.get(pay.rateId),t=nat(pay.at);assert(r&&t>=last&&nat(r.validFrom)<=t&&t<nat(r.validUntil),'cotización histórica');last=t;
    assert.equal(pay.rateEvidenceId,r.evidenceId);assert.equal(pay.rateVersion,r.version);
    assert(typeof pay.orderId==='string'&&pay.orderId.length>0);const bound=orders.get(pay.orderId);if(bound)assert.deepEqual(bound,[pay.rateId,pay.at],'cotización común por orden');else orders.set(pay.orderId,[pay.rateId,pay.at]);const l=pos(pay.lovelace,U64),b=pos(pay.recognizedQuanta);
    assert.equal(b,r.k*l,'reconocimiento histórico');total+=b;assert(total<=U256);
  }
  assert.equal(total,nat(paid),'reconocimiento acumulado');return total;
}
