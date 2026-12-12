// Referencia matemática de FIX-003A, no implementación productiva de conversiones.
import test from 'node:test';
import assert from 'node:assert/strict';
import {solve} from '../../allocation-engine/solve.mjs';
import {verifyOptimality} from '../../allocation-engine/verify.mjs';
const max0=x=>x>0n?x:0n;
const min=(a,b)=>a<b?a:b;
function problem(k, funds, total, category, relations, demands){
 return {profile:'max-flow/v2',sources:funds.map((capacity,i)=>({id:`s${i}`,agreementId:'a',capacity})),
  agreements:[{id:'a',capacity:total/k,categories:[{id:'c',capacity:category/k}]}],
  demands:demands.map((amount,i)=>({id:`d${i}`,categoryId:'c',amount:amount/k})),
  eligibility:relations.map((capacity,i)=>({agreementId:'a',demandId:`d${i}`,capacity:capacity/k}))};
}
function optimal(p){const r=solve(p);assert.equal(r.status,'Optimal');assert.equal(verifyOptimality(p,r).status,'Optimal');return r;}
test('división euclídea equivale a la desigualdad original',()=>{
 for(let b=0n;b<=100n;b++)for(let k=1n;k<=20n;k++)for(let l=0n;l<=101n;l++)assert.equal(k*l<=b,l<=b/k);
});
test('cuanto fijo y fragmentación exacta para tasas reducidas representables',()=>{
 const Q=60n;let checked=0;
 for(let q=1n;q<=Q;q++)if(Q%q===0n)for(let p=1n;p<=12n;p++){
  let a=p,b=q;while(b)[a,b]=[b,a%b];if(a!==1n)continue;
  const k=p*(Q/q);
  for(let l=0n;l<=20n;l++)for(let r=0n;r<=l;r++){assert.equal(k*l,k*r+k*(l-r));checked++;}
 }
 assert.ok(checked>1000);
});
test('cinco pagos de 0,6 centavos reconocen tres centavos',()=>assert.equal(5n*(3n*(10n/5n)),30n));
test('tasa nueva no revaloriza pagos históricos',()=>{
 const payments=[[7n,100n],[9n,100n],[5n,100n]];
 assert.equal(payments.reduce((a,[k,l])=>a+k*l,0n),2100n);
 assert.equal(payments.reduce((a,[,l])=>a+l,0n),300n);
 assert.notEqual(2100n,5n*300n);
});
test('conservación nominal independiente de reconocimiento y depósito',()=>{
 const C=150n,D=20n,R=10n,S=120n,T=5n,k=7n,l=30n;
 assert.equal(C,D+R+S);assert.equal(C,D+l+R+S-l);assert.equal(S+T-l,S-l+T);assert.equal(k*l,210n);
});
test('reducción de valoración no borra pagos ni crea demanda',()=>{assert.equal(max0(600n-700n),0n);assert.equal(max0(700n-600n),100n);assert.equal(max0(900n-700n),200n);});
test('reducción de límite por debajo de consumo bloquea gasto',()=>assert.equal(max0(20n-30n)/7n,0n));
test('límite compartido 100 con k=7 no se multiplica por fuente',()=>{
 const r=optimal(problem(7n,[20n,20n],100n,200n,[200n,200n],[200n,200n]));assert.equal(r.total,14n);assert.equal(r.total*7n,98n);assert.equal(100n-r.total*7n,2n);
});
test('FULL_REQUIRED no representable aunque AE sature capacidad',()=>{
 const d=100n,k=7n,r=optimal(problem(k,[30n],1000n,1000n,[1000n],[d]));assert.equal(r.uncoveredDemands[0].amount,0n);assert.equal(d-k*r.total,2n);assert.notEqual(d%k,0n);
});
test('FULL_REQUIRED no autorizado aunque AE sature capacidad',()=>{
 const d=98n,auth=70n,k=7n,r=optimal(problem(k,[30n],1000n,1000n,[1000n],[min(d,auth)]));assert.equal(r.uncoveredDemands[0].amount,0n);assert.equal(d-k*r.total,28n);
});
test('selección íntegra factible si todos los arcos de demanda se saturan',()=>{
 const p=problem(7n,[20n,20n],140n,140n,[70n,70n],[70n,70n]);const r=optimal(p);assert.equal(r.total,20n);assert.ok(r.uncoveredDemands.every(d=>d.amount===0n));
});
test('selección íntegra representable pero no factible con tope compartido',()=>{
 const p=problem(7n,[20n,20n],133n,140n,[70n,70n],[70n,70n]);const r=optimal(p);assert.equal(r.total,19n);assert.ok(r.uncoveredDemands.some(d=>d.amount>0n));
});
test('congelar cobertura íntegra puede sacrificar óptimo de parciales',()=>{
 // A financia ambas; B sólo la íntegra. Primera solución puede consumir A.
 const p={profile:'max-flow/v2',sources:[{id:'a',agreementId:'A',capacity:1n},{id:'b',agreementId:'B',capacity:1n}],agreements:['A','B'].map(id=>({id,capacity:1n,categories:[{id:'c',capacity:1n}]})),demands:[{id:'full',categoryId:'c',amount:1n},{id:'partial',categoryId:'c',amount:1n}],eligibility:[{agreementId:'A',demandId:'full',capacity:1n},{agreementId:'A',demandId:'partial',capacity:1n},{agreementId:'B',demandId:'full',capacity:1n}]};
 const fullOnly={...p,demands:p.demands.slice(0,1),eligibility:p.eligibility.filter(e=>e.demandId==='full')};
 const first=optimal(fullOnly);assert.equal(first.total,1n);assert.equal(first.allocations[0].sourceId,'a');
 const residual={...p,sources:[{...p.sources[0],capacity:0n},p.sources[1]],agreements:[{id:'A',capacity:0n,categories:[{id:'c',capacity:0n}]},p.agreements[1]],demands:p.demands.slice(1),eligibility:p.eligibility.filter(e=>e.demandId==='partial')};
 assert.equal(optimal(residual).total,0n);assert.equal(optimal(p).total,2n);
});
test('enumeración independiente: dos fuentes y dos necesidades bajo cinco máximos compartidos',()=>{
 // No usa capacidades proyectadas para decidir factibilidad: compara k*sumas <= presupuestos originales.
 let checked=0;
 for(let k=1n;k<=3n;k++)for(let total=0n;total<=4n;total++)for(let cat=0n;cat<=4n;cat++)for(let r0=0n;r0<=2n;r0++)for(let r1=0n;r1<=2n;r1++)for(let d0=0n;d0<=2n;d0++)for(let d1=0n;d1<=2n;d1++){
  let best=0n;
  for(let a=0n;a<=2n;a++)for(let b=0n;b<=2n;b++)for(let c=0n;c<=2n;c++)for(let d=0n;d<=2n;d++){
   const n=a+b+c+d;
   if(a+b>2n||c+d>2n||k*n>total||k*n>cat||k*(a+c)>r0||k*(b+d)>r1||k*(a+c)>d0||k*(b+d)>d1)continue;
   if(n>best)best=n;
  }
  const result=optimal(problem(k,[2n,2n],total,cat,[r0,r1],[d0,d1]));assert.equal(result.total,best);checked++;
 }
 assert.equal(checked,6075);
});
test('cantidades superiores a precisión Number conservan residual exacto',()=>{
 const b=2n**100n+17n,k=7n;assert.equal((b/k)*k+b%k,b);const r=optimal(problem(k,[b],b,b,[b],[b]));assert.equal(r.total,b/k);
});
