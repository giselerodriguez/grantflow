// GF-CORE-01: contrato vertical parcial, entradas preproyectadas.
// No deriva reglas GM ni ejecuta SP-Reference. Los esperados son independientes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveBounded } from '../allocation-engine/solve.mjs';
import { verifyFeasibility, verifyOptimality } from '../allocation-engine/verify.mjs';

const M = 100_000_000n; // un millón ARS en centavos
const q = n => BigInt(n) * M;
function problem({ after = false, amended = false } = {}) {
  const sources = [
    { id: 'A1', agreementId: 'A', capacity: q(after ? 0 : 3) },
    { id: 'A2', agreementId: 'A', capacity: q(2) },
    { id: 'B1', agreementId: 'B', capacity: q(after ? 2 : 4) },
    { id: 'C1', agreementId: 'C', capacity: q(after ? 0 : 3) },
  ];
  const demands = [
    { id: 'Salud', categoryId: 'salud', amount: q(after ? 0 : 3) },
    { id: 'Educacion', categoryId: 'educacion', amount: q(after ? 0 : 2) },
    { id: 'Infraestructura', categoryId: 'infraestructura', amount: q(after ? 3 : 5) },
  ];
  const agreements = [
    { id: 'A', capacity: q(after ? 2 : 5), categories: [
      { id: 'salud', capacity: q(after ? 2 : 5) },
      ...(amended ? [{ id: 'infraestructura', capacity: q(2) }] : []),
    ] },
    { id: 'B', capacity: q(after ? 2 : 4), categories: [{ id: 'educacion', capacity: q(after ? 2 : 4) }] },
    { id: 'C', capacity: q(after ? 0 : 3), categories: [{ id: 'infraestructura', capacity: q(after ? 0 : 3) }] },
  ];
  const eligibility = [
    { agreementId: 'A', demandId: 'Salud', capacity: q(after ? 2 : 5) },
    { agreementId: 'B', demandId: 'Educacion', capacity: q(after ? 2 : 4) },
    { agreementId: 'C', demandId: 'Infraestructura', capacity: q(after ? 0 : 3) },
    ...(amended ? [{ agreementId: 'A', demandId: 'Infraestructura', capacity: q(2) }] : []),
  ];
  return { profile: 'max-flow/v2', sources, demands, agreements, eligibility };
}
function check(p, total, uncovered, unused) {
  const before = structuredClone(p);
  const result = solveBounded(p);
  assert.equal(result.status, 'Optimal');
  assert.equal(result.total, q(total));
  assert.deepEqual(verifyOptimality(p, result), { status: 'Optimal', total: q(total), cutCapacity: q(total) });
  assert.equal(verifyFeasibility(p, result).status, 'Feasible');
  assert.equal(result.remainingSources.reduce((s,r) => s+r.amount,0n), q(unused));
  assert.deepEqual(Object.fromEntries(result.uncoveredDemands.map(r => [r.id,r.amount])), {
    Salud: 0n, Educacion: 0n, Infraestructura: q(uncovered),
  });
  assert.deepEqual(p,before);
}
test('inicial: 8 M, déficit 2 M, remanente 4 M', () => check(problem(),8,2,4));
test('ampliación hipotética previa: 10 M, déficit 0, remanente 2 M', () => check(problem({amended:true}),10,0,2));
test('después de O1 y revaloración: 0 M, déficit 3 M, remanente 4 M', () => check(problem({after:true}),0,3,4));
test('rama con revisión de acuerdo A: 2 M, déficit 1 M, remanente 2 M', () => check(problem({after:true,amended:true}),2,1,2));
test('el límite agregado A no se duplica por dos compromisos', () => {
  const p=problem({amended:true});
  p.agreements[0].capacity=q(4);
  // La solución de 10 M requiere 5 M de A, aunque cada compromiso respete su saldo.
  // Se fabrica explícitamente, sin depender del resultado de otro test.
  const forged={status:'Feasible',total:q(10),allocations:[
    {sourceId:'A1',demandId:'Salud',amount:q(3)},
    {sourceId:'A2',demandId:'Infraestructura',amount:q(2)},
    {sourceId:'B1',demandId:'Educacion',amount:q(2)},
    {sourceId:'C1',demandId:'Infraestructura',amount:q(3)},
  ],remainingSources:[{id:'A1',amount:0n},{id:'A2',amount:0n},{id:'B1',amount:q(2)},{id:'C1',amount:0n}],uncoveredDemands:p.demands.map(d=>({id:d.id,amount:0n}))};
  assert.notEqual(verifyFeasibility(p,forged).status,'Feasible');
  const valid=solveBounded(p);
  assert.equal(valid.status,'Optimal');
  assert.equal(valid.total,q(9)); // A<=4, B<=2, C<=3; existe flujo 9.
  assert.equal(verifyOptimality(p,valid).cutCapacity,q(9));
});
test('certificado adulterado no acredita optimalidad', () => {
  const p=problem();
  const result=solveBounded(p);
  assert.equal(result.status,'Optimal');
  // Corte con solo el origen: capacidad 12 M, no 8 M.
  const forged={...result,certificate:{agreementIds:[],categories:[],demandIds:[]}};
  assert.notEqual(verifyOptimality(p,forged).status,'Optimal');
});
