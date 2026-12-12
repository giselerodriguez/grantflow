// Modelo de contraste de C5B; no es el validador Aiken ni modifica el runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_U64, MAX_RATE, MAX_QUANTA } from '../../coordination/dual-arithmetic.mjs';
import { debitDualAgreement, validDualAgreement } from '../../coordination/dual-agreement.mjs';
const A='01'.repeat(32), B='02'.repeat(32), C='03'.repeat(32), U='ff'.repeat(32);
const line=(obligationKey,category,lovelace)=>({obligationKey,category,lovelace});
const fixture=(t,c,d,a,b,e,h=0n)=>({
 identity:{projectPolicy:'11'.repeat(28),agreementId:'22'.repeat(32),funder:'33'.repeat(28)},
 terms:{version:1n,evidenceHash:'44'.repeat(32),validFrom:100n,validUntil:200n},
 budget:{totalLimit:t,spent:h,categories:[{category:'01',limit:c,spent:h},{category:'02',limit:d,spent:0n}],
 needs:[{obligationKey:A,category:'01',limit:a,spent:h},{obligationKey:B,category:'01',limit:b,spent:0n},{obligationKey:C,category:'02',limit:e,spent:0n}]}
});
// Espejo deliberado del agregado por ámbito, no un reemplazo del oráculo secuencial.
function grouped(s,k,ls){
 if(!validDualAgreement(s)||k<=0n||k>MAX_RATE||ls.length===0||ls.length>16)return null;
 const x=structuredClone(s),b=x.budget;
 let total=0n;
 for(const l of ls){if(l.lovelace<=0n||l.lovelace>MAX_U64)return null; total+=k*l.lovelace;if(total>b.totalLimit-b.spent)return null;}
 for(const [entries,match] of [[b.categories,(e,l)=>e.category===l.category],[b.needs,(e,l)=>e.obligationKey===l.obligationKey&&e.category===l.category]]){
   let remaining=total;
   for(const e of entries){if(remaining===0n)break;const delta=ls.reduce((v,l)=>match(e,l)?v+k*l.lovelace:v,0n);if(delta>0n&&delta>e.limit-e.spent)return null;e.spent+=delta;remaining-=delta;}
   if(remaining!==0n)return null;
 }
 b.spent+=total;return x;
}
function compare(s,k,ls){const before=structuredClone(s);const ref=debitDualAgreement(s,1n,k,ls);const actual=grouped(s,k,ls);assert.deepEqual(actual,ref);assert.deepEqual(s,before);return actual;}
test('agrupación: sucesor exacto, topes, permutación, historia y ámbitos agotados (23328 casos)',()=>{
 let count=0;
 for(const t of [0n,2n,5n])for(const c of [0n,2n,5n])for(const d of [0n,2n])for(const a of [0n,2n,5n])for(const b of [0n,2n])for(const e of [0n,2n])for(const h of [0n,1n])for(const x of [0n,1n,2n])for(const y of [0n,1n,2n])for(const z of [0n,1n,2n]){
  const s=fixture(t,c,d,a,b,e,h);const ls=[line(A,'01',x),line(B,'01',y),line(C,'02',z)].filter(l=>l.lovelace>0n);const r=compare(s,1n,ls);assert.deepEqual(compare(s,1n,[...ls].reverse()),r);count+=2;
 }
 assert.equal(count,23328);
});
test('cargos repetidos, ajenos, categoría incorrecta y cancelación no se ocultan en la suma',()=>{
 const s=fixture(100n,70n,50n,40n,60n,50n,20n);
 for(const ls of [[line(B,'01',3n),line(C,'02',1n),line(A,'01',2n),line(B,'01',1n)],[line(A,'01',1n),line(A,'02',1n)],[line(A,'01',1n),line(U,'01',1n)],[line(A,'01',1n),line(A,'01',-1n)],[line(A,'01',1n),line(A,'01',0n)],Array(16).fill(line(B,'01',1n)),Array(17).fill(line(B,'01',1n))])compare(s,1n,ls);
});
test('extremo uint256, tasa máxima y débito que excede residual',()=>{
 const s=fixture(MAX_QUANTA,MAX_QUANTA,0n,MAX_QUANTA,0n,0n,MAX_QUANTA-1n);
 assert.equal(compare(s,1n,[line(A,'01',1n)]).budget.spent,MAX_QUANTA);
 assert.equal(compare(s,2n,[line(A,'01',1n)]),null);
 const empty=fixture(MAX_QUANTA,MAX_QUANTA,0n,MAX_QUANTA,0n,0n);
 assert.equal(compare(empty,MAX_RATE,[line(A,'01',MAX_U64)]).budget.spent,MAX_RATE*MAX_U64);
});
