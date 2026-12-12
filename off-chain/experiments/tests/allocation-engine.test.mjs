import test from 'node:test';
import assert from 'node:assert/strict';
import { solve } from '../../allocation-engine/solve.mjs';
import { verifyFeasibility, verifyOptimality } from '../../allocation-engine/verify.mjs';

function problem(capacities, amounts, edges) {
  return {
    profile: 'max-flow/v1',
    sources: capacities.map((capacity, i) => ({ id: `s${i}`, capacity: BigInt(capacity) })),
    demands: amounts.map((amount, i) => ({ id: `d${i}`, amount: BigInt(amount) })),
    eligibility: edges.map(([i, j]) => ({ sourceId: `s${i}`, demandId: `d${j}` })),
  };
}
function optimal(p, expected) {
  const result = solve(p);
  assert.equal(result.status, 'Optimal');
  assert.equal(result.total, BigInt(expected));
  assert.deepEqual(verifyFeasibility(p, result), { status: 'Feasible', total: result.total });
  assert.deepEqual(verifyOptimality(p, result), { status: 'Optimal', total: result.total, cutCapacity: result.total });
  return result;
}
const cases = [
  ['instancia vacía', [], [], [], 0],
  ['sólo fuentes', [10], [], [], 0],
  ['sólo demandas', [], [10], [], 0],
  ['excedente', [10], [6], [[0,0]], 6],
  ['faltante', [4], [9], [[0,0]], 4],
  ['reconsideración residual', [10,10], [10,10], [[0,0],[0,1],[1,0]], 20],
  ['componentes desconectados', [12,8], [5,15], [[0,0],[1,1]], 13],
  ['cofinanciación', [6,4], [10], [[0,0],[1,0]], 10],
  ['sin elegibilidad', [20], [15], [], 0],
  ['óptimos alternativos', [70,60], [100], [[0,0],[1,0]], 100],
  ['cobertura global frente a proporcionalidad local', [70,60], [100,30], [[0,0],[0,1],[1,0]], 130],
  ['capacidad nula', [0,9], [0,5], [[0,0],[0,1],[1,0],[1,1]], 5],
  ['precisión arbitraria', [2n**90n+1n], [2n**90n], [[0,0]], 2n**90n],
];
for (const [name, caps, demands, edges, total] of cases) {
  test(name, () => optimal(problem(caps, demands, edges), total));
}
test('la reconsideración reemplaza una decisión voraz; ninguna arista residual es un pago', () => {
  const r = optimal(problem([10,10],[10,10],[[0,0],[0,1],[1,0]]), 20);
  assert.deepEqual(r.allocations, [
    {sourceId:'s0',demandId:'d1',amount:10n}, {sourceId:'s1',demandId:'d0',amount:10n},
  ]);
});
test('identidades de fuente y demanda separadas y opacas', () => {
  const p = { profile:'max-flow/v1', sources:[{id:'__proto__',capacity:3n}], demands:[{id:'__proto__',amount:4n}], eligibility:[{sourceId:'__proto__',demandId:'__proto__'}] };
  optimal(p, 3);
});
const base = () => problem([2,2],[2,2],[[0,0],[0,1],[1,0]]);
for (const [name, change, status] of [
  ['capacidad negativa',p=>p.sources[0].capacity=-1n,'InvalidInput'],
  ['importe fraccionario',p=>p.demands[0].amount=1.5,'InvalidInput'],
  ['number en lugar de bigint',p=>p.sources[0].capacity=2,'InvalidInput'],
  ['cadena decimal en lugar de bigint',p=>p.sources[0].capacity='2','InvalidInput'],
  ['fuente duplicada',p=>p.sources.push({...p.sources[0]}),'InvalidInput'],
  ['demanda duplicada',p=>p.demands.push({...p.demands[0]}),'InvalidInput'],
  ['relación duplicada',p=>p.eligibility.push({...p.eligibility[0]}),'InvalidInput'],
  ['fuente huérfana',p=>p.eligibility[0].sourceId='missing','InvalidInput'],
  ['demanda huérfana',p=>p.eligibility[0].demandId='missing','InvalidInput'],
  ['identidad vacía',p=>p.sources[0].id='','InvalidInput'],
  ['perfil ausente',p=>delete p.profile,'InvalidInput'],
  ['perfil desconocido',p=>p.profile='min-cost/v1','Unsupported'],
  ['restricción obligatoria desconocida',p=>p.constraints=[{}],'Unsupported'],
  ['límite por par no soportado',p=>p.eligibility[0].capacity=1n,'Unsupported'],
  ['objetivo secundario no soportado',p=>p.objectives=['fairness'],'Unsupported'],
]) test(name,()=>{const p=base();change(p);assert.equal(solve(p).status,status);});
for (const [name, change] of [
  ['total incorrecto',r=>r.total++],
  ['saldo de fuente incorrecto',r=>r.remainingSources[0].amount++],
  ['saldo de demanda incorrecto',r=>r.uncoveredDemands[0].amount++],
  ['asignación duplicada',r=>r.allocations.push({...r.allocations[0]})],
  ['asignación nula',r=>r.allocations[0].amount=0n],
  ['sobreasignación',r=>r.allocations[0].amount=9n],
  ['asignación no elegible',r=>{r.allocations[1].demandId='d1';}],
  ['saldo ausente',r=>r.remainingSources.pop()],
]) test(`el verificador rechaza: ${name}`,()=>{const p=base(),r=solve(p);change(r);assert.equal(verifyFeasibility(p,r).status,'InvalidInput');assert.equal(verifyOptimality(p,r).status,'InvalidInput');});
for (const [name, change] of [
  ['corte incorrecto',r=>r.certificate={sourceIds:['s0'],demandIds:[]}],
  ['vértice de corte desconocido',r=>r.certificate.sourceIds.push('unknown')],
  ['vértice de corte duplicado',r=>r.certificate.sourceIds=['s0','s0']],
  ['corte ausente',r=>delete r.certificate],
]) test(`optimalidad rechazada: ${name}`,()=>{const p=base(),r=solve(p);change(r);assert.equal(verifyFeasibility(p,r).status,'Feasible');assert.equal(verifyOptimality(p,r).status,'InvalidInput');});
test('solución subóptima factible sin prueba de optimalidad',()=>{
  const p=base();const r={status:'Feasible',allocations:[],total:0n,remainingSources:p.sources.map(s=>({id:s.id,amount:s.capacity})),uncoveredDemands:p.demands.map(d=>({...d})),certificate:{sourceIds:[],demandIds:[]}};
  assert.equal(verifyFeasibility(p,r).status,'Feasible');assert.equal(verifyOptimality(p,r).status,'InvalidInput');
});
test('determinismo, inmutabilidad, permutación y monotonía',()=>{
  const p=base(),snapshot=structuredClone(p);const r=solve(p);assert.deepEqual(solve(p),r);assert.deepEqual(p,snapshot);
  const q=structuredClone(p);q.sources.reverse();q.demands.reverse();q.eligibility.reverse();optimal(q,r.total);
  const a=problem([1,2],[2,2],[[0,0],[1,0]]);const b=structuredClone(a);b.sources[0].capacity++;
  const c=structuredClone(b);c.eligibility.push({sourceId:'s1',demandId:'d1'});
  assert.ok(solve(b).total>=solve(a).total);assert.ok(solve(c).total>=solve(b).total);
});
// Enumeración directa de matrices enteras, sin grafo, aristas residuales ni teorema de corte.
function exhaustive(caps, demands, edges) {
  const left=caps.slice(), need=demands.slice();let best=0;
  function visit(index,total) {
    if(index===edges.length){best=Math.max(best,total);return;}
    const [i,j]=edges[index], limit=Math.min(left[i],need[j]);
    for(let x=0;x<=limit;x++){left[i]-=x;need[j]-=x;visit(index+1,total+x);left[i]+=x;need[j]+=x;}
  }
  visit(0,0);return best;
}
test('oráculo exhaustivo: 1296 problemas 2×2 con cantidades 0..2',()=>{
  const all=[[0,0],[0,1],[1,0],[1,1]];let count=0;
  for(let a=0;a<3;a++)for(let b=0;b<3;b++)for(let c=0;c<3;c++)for(let d=0;d<3;d++)for(let mask=0;mask<16;mask++){
    const edges=all.filter((_,i)=>mask&(1<<i));const caps=[a,b],needs=[c,d];
    optimal(problem(caps,needs,edges),exhaustive(caps,needs,edges));count++;
  }
  assert.equal(count,1296);
});
test('oráculo con semilla fija: 256 problemas 3×3',()=>{
  let seed=20261211;function next(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;}
  for(let k=0;k<256;k++){
    const caps=Array.from({length:3},()=>next()%3),needs=Array.from({length:3},()=>next()%3),edges=[];
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(next()>>>31)edges.push([i,j]);
    optimal(problem(caps,needs,edges),exhaustive(caps,needs,edges));
  }
});
