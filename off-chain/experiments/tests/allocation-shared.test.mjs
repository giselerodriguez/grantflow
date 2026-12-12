import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, solveBounded } from '../../allocation-engine/solve.mjs';
import { verifyFeasibility, verifyOptimality } from '../../allocation-engine/verify.mjs';
import { encodeProblem } from '../../allocation-engine/exchange.mjs';
import { OPERATING_LIMITS } from '../../allocation-engine/model.mjs';

const base = () => ({ profile:'max-flow/v2',
  agreements:[{id:'A',capacity:100n,categories:[{id:'E',capacity:60n},{id:'S',capacity:50n}]}],
  sources:[{id:'a1',agreementId:'A',capacity:50n},{id:'a2',agreementId:'A',capacity:50n}],
  demands:[{id:'e1',categoryId:'E',amount:40n},{id:'e2',categoryId:'E',amount:40n},{id:'s1',categoryId:'S',amount:50n}],
  eligibility:[{agreementId:'A',demandId:'e1',capacity:40n},{agreementId:'A',demandId:'e2',capacity:40n},{agreementId:'A',demandId:'s1',capacity:50n}],
});
function optimal(p, expected) {
  const r = solve(p);
  assert.equal(r.status,'Optimal'); assert.equal(r.total,expected);
  assert.deepEqual(verifyOptimality(p,r),{status:'Optimal',total:expected,cutCapacity:expected});
  assert.deepEqual(verifyFeasibility(p,r),{status:'Feasible',total:expected});
  assert.deepEqual(solveBounded(p),r);
  return r;
}
function manual(p, lines) {
  const allocations = lines.map(([sourceId,demandId,amount])=>({sourceId,demandId,amount:BigInt(amount)}));
  return {status:'Feasible',allocations,total:allocations.reduce((n,x)=>n+x.amount,0n),
    remainingSources:p.sources.map(s=>({id:s.id,amount:s.capacity-allocations.filter(x=>x.sourceId===s.id).reduce((n,x)=>n+x.amount,0n)})),
    uncoveredDemands:p.demands.map(d=>({id:d.id,amount:d.amount-allocations.filter(x=>x.demandId===d.id).reduce((n,x)=>n+x.amount,0n)}))};
}
test('multicategoría y capital compartido: equipamiento máximo 60, total 100',()=>{
  const p=base(),r=optimal(p,100n);
  assert.equal(r.allocations.filter(x=>x.demandId.startsWith('e')).reduce((n,x)=>n+x.amount,0n),60n);
});
test('el máximo del acuerdo no se multiplica por compromiso',()=>{const p=base();p.agreements[0].capacity=55n;optimal(p,55n);});
test('el máximo por relación no se multiplica por compromiso',()=>{const p=base();p.eligibility[0].capacity=5n;p.eligibility[1].capacity=0n;p.eligibility[2].capacity=0n;optimal(p,5n);});
test('capital real menor que el límite del acuerdo',()=>{const p=base();p.sources[0].capacity=1n;p.sources[1].capacity=2n;optimal(p,3n);});
test('varios compromisos y dos acuerdos: A70/B60 cubren 130',()=>{
  const p={profile:'max-flow/v2',agreements:[{id:'A',capacity:70n,categories:[{id:'E',capacity:70n},{id:'S',capacity:70n}]},{id:'B',capacity:60n,categories:[{id:'E',capacity:60n}]}],
    sources:[{id:'A1',agreementId:'A',capacity:20n},{id:'A2',agreementId:'A',capacity:50n},{id:'B1',agreementId:'B',capacity:60n}],
    demands:[{id:'E',categoryId:'E',amount:100n},{id:'S',categoryId:'S',amount:30n}],
    eligibility:[{agreementId:'A',demandId:'E',capacity:70n},{agreementId:'A',demandId:'S',capacity:70n},{agreementId:'B',demandId:'E',capacity:60n}]};
  const r=optimal(p,130n);assert.equal(r.allocations.find(x=>x.sourceId==='B1').amount,60n);
});
test('corte no trivial por categoría',()=>{const p=base();p.agreements[0].categories[1].capacity=0n;const r=optimal(p,60n);assert.ok(r.certificate.agreementIds.includes('A'));});
test('corte no trivial por arista',()=>{const p=base();for(const r of p.eligibility)r.capacity=1n;optimal(p,3n);});
test('instancia vacía',()=>optimal({profile:'max-flow/v2',sources:[],demands:[],agreements:[],eligibility:[]},0n));
test('sin fondos, aunque existan reglas',()=>{const p=base();p.sources=[];optimal(p,0n);});
test('precisión exacta superior a Number',()=>{const p=base(),k=2n**90n;for(const x of p.sources)x.capacity*=k;for(const x of p.agreements){x.capacity*=k;for(const c of x.categories)c.capacity*=k;}for(const x of p.demands)x.amount*=k;for(const x of p.eligibility)x.capacity*=k;optimal(p,100n*k);});
test('identidades de acuerdo/categoría/necesidad/compromiso separadas',()=>{const p={profile:'max-flow/v2',sources:[{id:'__proto__',agreementId:'__proto__',capacity:3n}],demands:[{id:'__proto__',categoryId:'__proto__',amount:3n}],agreements:[{id:'__proto__',capacity:3n,categories:[{id:'__proto__',capacity:3n}]}],eligibility:[{agreementId:'__proto__',demandId:'__proto__',capacity:3n}]};optimal(p,3n);});
for(const [name,mutate,status] of [
  ['compromiso duplicado',p=>p.sources.push({...p.sources[0]}),'InvalidInput'],
  ['acuerdo duplicado',p=>p.agreements.push({...p.agreements[0]}),'InvalidInput'],
  ['categoría duplicada',p=>p.agreements[0].categories.push({...p.agreements[0].categories[0]}),'InvalidInput'],
  ['relación duplicada',p=>p.eligibility.push({...p.eligibility[0]}),'InvalidInput'],
  ['demanda duplicada',p=>p.demands.push({...p.demands[0]}),'InvalidInput'],
  ['acuerdo inexistente',p=>p.sources[0].agreementId='Z','InvalidInput'],
  ['categoría no autorizada',p=>p.demands[0].categoryId='Z','InvalidInput'],
  ['relación huérfana',p=>p.eligibility[0].demandId='Z','InvalidInput'],
  ['límite negativo',p=>p.eligibility[0].capacity=-1n,'InvalidInput'],
  ['cantidad no exacta',p=>p.agreements[0].capacity=100,'InvalidInput'],
  ['restricción particular por compromiso',p=>p.sources[0].allowedCategories=['E'],'Unsupported'],
  ['reglas cruzadas arbitrarias',p=>p.constraints=[{}],'Unsupported'],
  ['preferencia obligatoria no soportada',p=>p.objective='equity','Unsupported'],
  ['Unicode inválido',p=>p.sources[0].id='\ud800','InvalidInput'],
  ['límite faltante',p=>delete p.eligibility[0].capacity,'InvalidInput'],
])test(`rechaza ${name}`,()=>{const p=base();mutate(p);assert.equal(solve(p).status,status);assert.equal(solveBounded(p).status,status);});
for (const [name,change,lines] of [
  ['categoría acumulada',()=>{},[['a1','e1',40],['a2','e2',40]]],
  ['acuerdo acumulado',p=>p.agreements[0].capacity=60n,[['a1','e1',40],['a2','s1',40]]],
  ['relación acumulada',p=>p.eligibility[0].capacity=30n,[['a1','e1',20],['a2','e1',20]]],
  ['compromiso individual',p=>{p.sources[0].capacity=20n;},[['a1','e1',30]]],
  ['demanda individual',()=>{},[['a1','e1',30],['a2','e1',20]]],
  ['relación ausente',p=>p.eligibility.pop(),[['a1','s1',10]]],
])test(`verificador independiente rechaza exceso de ${name}`,()=>{const p=base();change(p);assert.equal(verifyFeasibility(p,manual(p,lines)).status,'InvalidInput');});
test('una asignación manual subóptima puede ser factible',()=>{const p=base(),r=manual(p,[['a1','e1',1]]);assert.equal(verifyFeasibility(p,r).status,'Feasible');assert.equal(verifyOptimality(p,r).status,'InvalidInput');});
test('certificado adulterado no acredita optimalidad',()=>{const p=base(),r=solve(p);r.certificate.agreementIds.push('Z');assert.equal(verifyOptimality(p,r).status,'InvalidInput');});
test('corte falso con vértices existentes',()=>{const p=base(),r=solve(p);r.certificate.agreementIds.push('A');assert.equal(verifyOptimality(p,r).status,'InvalidInput');});
test('certificado con categoría duplicada',()=>{const p=base(),r=solve(p);r.certificate.categories=[{agreementId:'A',categoryId:'E'},{agreementId:'A',categoryId:'E'}];assert.equal(verifyOptimality(p,r).status,'InvalidInput');});
test('límites de admisión: categorías y fuentes',()=>{const p=base();p.agreements[0].categories=Array(OPERATING_LIMITS.relations+1);assert.equal(solveBounded(p).status,'Unknown');const q=base();q.sources=Array(OPERATING_LIMITS.sources+1);assert.equal(solveBounded(q).status,'Unknown');});
test('el intercambio histórico no acepta ni degrada v2',()=>assert.throws(()=>encodeProblem(base()),e=>e.status==='Unsupported'));
test('determinismo para la misma entrada e inmutabilidad',()=>{const p=base(),copy=structuredClone(p),r=solve(p);assert.deepEqual(solve(p),r);assert.deepEqual(p,copy);p.sources.reverse();p.demands.reverse();p.eligibility.reverse();optimal(p,r.total);});
// Oráculo exhaustivo sobre matrices originales; no agrega fuentes ni construye grafos.
function oracle(p) {
  const pairs=p.sources.flatMap(s=>p.demands.map(d=>[s,d]));
  const usedS=new Map(),usedD=new Map(),usedA=new Map(),usedC=new Map(),usedR=new Map();
  const get=(m,k)=>m.get(k)??0;
  let best=0;
  function visit(i,total){
    if(i===pairs.length){best=Math.max(best,total);return;}
    const [s,d]=pairs[i],a=p.agreements.find(a=>a.id===s.agreementId),c=a.categories.find(c=>c.id===d.categoryId),r=p.eligibility.find(r=>r.agreementId===a.id&&r.demandId===d.id);
    const ck=JSON.stringify([a.id,d.categoryId]),rk=JSON.stringify([a.id,d.id]);
    const keys=[[usedS,s.id],[usedD,d.id],[usedA,a.id],[usedC,ck],[usedR,rk]];
    const limit=Math.min(Number(s.capacity)-get(usedS,s.id),Number(d.amount)-get(usedD,d.id),Number(a.capacity)-get(usedA,a.id),Number(c?.capacity??0n)-get(usedC,ck),Number(r?.capacity??0n)-get(usedR,rk));
    for(let n=0;n<=limit;n++){for(const [m,k] of keys)m.set(k,get(m,k)+n);visit(i+1,total+n);for(const [m,k] of keys)m.set(k,get(m,k)-n);}
  }
  visit(0,0);return BigInt(best);
}
test('oráculo exhaustivo: 6561 instancias de dos compromisos, dos necesidades y máximos compartidos',()=>{
  let count=0;
  for(let n=0;n<6561;n++){
    let v=n;const x=Array.from({length:8},()=>{const digit=v%3;v=Math.floor(v/3);return BigInt(digit);});
    const p={profile:'max-flow/v2',sources:[{id:'1',agreementId:'A',capacity:x[0]},{id:'2',agreementId:'A',capacity:x[1]}],demands:[{id:'X',categoryId:'E',amount:x[2]},{id:'Y',categoryId:'E',amount:x[3]}],agreements:[{id:'A',capacity:x[4],categories:[{id:'E',capacity:x[5]}]}],eligibility:[{agreementId:'A',demandId:'X',capacity:x[6]},{agreementId:'A',demandId:'Y',capacity:x[7]}]};
    optimal(p,oracle(p));count++;
  }assert.equal(count,6561);
});
test('oráculo generado: 512 instancias de dos acuerdos, dos categorías y tres compromisos',()=>{
  let state=72;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return BigInt((state>>>16)%3);};
  for(let i=0;i<512;i++){
    const p={profile:'max-flow/v2',agreements:['A','B'].map(id=>({id,capacity:rand(),categories:['E','S'].map(id=>({id,capacity:rand()}))})),sources:['A','A','B'].map((agreementId,i)=>({id:String(i),agreementId,capacity:rand()})),demands:['E','E','S'].map((categoryId,i)=>({id:String(i),categoryId,amount:rand()})),eligibility:['A','B'].flatMap(agreementId=>['0','1','2'].map(demandId=>({agreementId,demandId,capacity:rand()})))};
    optimal(p,oracle(p));
  }
});
test('presupuesto residual agotado: Unknown sin asignación y sin contaminar el siguiente cálculo',()=>{
  const n=512;
  const p={profile:'max-flow/v2',agreements:Array.from({length:n},(_,i)=>({id:'a'+i,capacity:1n,categories:[{id:'c',capacity:1n}]})),sources:Array.from({length:n},(_,i)=>({id:'s'+i,agreementId:'a'+i,capacity:1n})),demands:Array.from({length:n},(_,i)=>({id:'d'+i,categoryId:'c',amount:1n})),eligibility:Array.from({length:n},(_,i)=>Array.from({length:16},(_,j)=>({agreementId:'a'+i,demandId:'d'+((i+j)%n),capacity:1n}))).flat()};
  const before=structuredClone(p),r=solveBounded(p);
  assert.deepEqual(r,{status:'Unknown',reason:'límite operativo: trabajo de búsqueda residual'});
  assert.deepEqual(p,before);optimal(base(),100n);
});
