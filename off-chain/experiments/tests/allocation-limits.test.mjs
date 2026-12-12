import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, solveBounded } from '../../allocation-engine/solve.mjs';
import { OPERATING_LIMITS as limits } from '../../allocation-engine/model.mjs';
import { verifyOptimality } from '../../allocation-engine/verify.mjs';

function problem(n = 1, degree = 1) {
  const sources = Array.from({ length: n }, (_, i) => ({ id: `s${i}`, capacity: BigInt(10 + i % 7) }));
  const demands = Array.from({ length: n }, (_, i) => ({ id: `d${i}`, amount: BigInt(10 + (i * 3) % 7) }));
  const eligibility = sources.flatMap((s, i) => Array.from({ length: degree }, (_, j) => ({
    sourceId: s.id, demandId: demands[(i + j) % n].id,
  })));
  return { profile: 'max-flow/v1', sources, demands, eligibility };
}
function exhausted(p, reason) {
  const result = solveBounded(p);
  assert.equal(result.status, 'Unknown');
  assert.match(result.reason, reason);
  assert.deepEqual(Object.keys(result).sort(), ['reason', 'status']);
}

test('la política operativa es inmutable', () => assert.ok(Object.isFrozen(limits)));
test('el resultado acotado coincide exactamente con el motor original', () => {
  for (const [n, degree] of [[0, 0], [1, 1], [16, 4], [64, 64]]) {
    const p = problem(n, degree), snapshot = structuredClone(p);
    const result = solveBounded(p);
    assert.deepEqual(result, solve(p));
    assert.equal(verifyOptimality(p, result).status, 'Optimal');
    assert.deepEqual(p, snapshot);
  }
});
test('límite inclusivo de fuentes y demandas sin relaciones', () => {
  const p = problem(limits.sources, 0);
  assert.equal(solveBounded(p).total, 0n);
});
test('exceso de fuentes antes de recorrer elementos', () => {
  const p = problem(); p.sources = Array(limits.sources + 1);
  exhausted(p, /fuentes/);
});
test('exceso de demandas antes de recorrer elementos', () => {
  const p = problem(); p.demands = Array(limits.demands + 1);
  exhausted(p, /demandas/);
});
test('exceso de relaciones antes de recorrer elementos', () => {
  const p = problem(); p.eligibility = Array(limits.relations + 1);
  exhausted(p, /relaciones/);
});
test('límite inclusivo de relaciones sin capacidad positiva', () => {
  const p = problem(128, 64);
  p.sources.forEach(s => s.capacity = 0n);
  assert.equal(solveBounded(p).total, 0n);
});
test('identidad en el límite admitida', () => {
  const p = problem(); p.sources[0].id = p.eligibility[0].sourceId = 'x'.repeat(limits.identityLength);
  assert.equal(solveBounded(p).status, 'Optimal');
});
test('identidad de fuente demasiado larga', () => {
  const p = problem(); p.sources[0].id = 'x'.repeat(limits.identityLength + 1);
  exhausted(p, /identidad/);
});
test('identidad de relación demasiado larga', () => {
  const p = problem(); p.eligibility[0].demandId = 'x'.repeat(limits.identityLength + 1);
  exhausted(p, /identidad/);
});
test('cantidad máxima de 256 bits admitida exactamente', () => {
  const p = problem(); p.sources[0].capacity = p.demands[0].amount = (1n << 256n) - 1n;
  assert.equal(solveBounded(p).total, (1n << 256n) - 1n);
});
test('cantidad superior al límite operativo, sin cambiar el contrato matemático', () => {
  const p = problem(); p.sources[0].capacity = p.demands[0].amount = 1n << 256n;
  exhausted(p, /magnitud/); assert.equal(solve(p).total, 1n << 256n);
});
test('agotamiento determinista de búsqueda, sin resultado parcial ni mutación', () => {
  const p = problem(512, 4), snapshot = structuredClone(p);
  exhausted(p, /búsqueda residual/); exhausted(p, /búsqueda residual/);
  assert.deepEqual(p, snapshot);
  const full = solve(p); assert.equal(full.status, 'Optimal'); assert.equal(verifyOptimality(p, full).status, 'Optimal');
});
test('el agotamiento no contamina la invocación posterior', () => {
  exhausted(problem(512, 4), /búsqueda residual/);
  assert.equal(solveBounded(problem()).total, 10n);
});
test('entradas inválidas y perfiles desconocidos conservan sus estados', () => {
  const p = problem(); p.sources[0].capacity = -1n;
  assert.equal(solveBounded(p).status, 'InvalidInput');
  p.profile = 'otro'; assert.equal(solveBounded(p).status, 'Unsupported');
});
