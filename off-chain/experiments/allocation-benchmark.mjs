// Benchmark reproducible sin red, dependencias ni umbrales de tiempo en CI.
import { performance } from 'node:perf_hooks';
import { cpus, platform, arch } from 'node:os';
import { solve, solveBounded } from '../allocation-engine/solve.mjs';
import { verifyOptimality } from '../allocation-engine/verify.mjs';

const samples = 30;
const warmups = 3;
function instance(n, degree) {
  const sources = Array.from({ length: n }, (_, i) => ({ id: `s${i}`, capacity: BigInt(10 + i % 7) }));
  const demands = Array.from({ length: n }, (_, i) => ({ id: `d${i}`, amount: BigInt(10 + (i * 3) % 7) }));
  const eligibility = sources.flatMap((s, i) => Array.from({ length: degree }, (_, j) => ({
    sourceId: s.id, demandId: demands[(i + j) % n].id,
  })));
  return { profile: 'max-flow/v1', sources, demands, eligibility };
}
function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const q = p => Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(3));
  return { p50: q(.5), p95: q(.95), p99: q(.99) };
}
function measure(operation) {
  for (let i = 0; i < warmups; i++) operation();
  const durations = [];
  let last;
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    last = operation();
    durations.push(performance.now() - start);
  }
  return { last, ms: stats(durations) };
}
console.log(JSON.stringify({ node: process.version, platform: platform(), arch: arch(), cpu: cpus()[0]?.model, samples, warmups, percentile: 'rango más próximo' }));
for (const [n, degree] of [[32, 4], [128, 4], [512, 4], [32, 32], [64, 64], [90, 90], [128, 128], [512, 16]]) {
  const p = instance(n, degree);
  const unrestricted = measure(() => solve(p));
  if (unrestricted.last.status !== 'Optimal') throw new Error('falló el motor sin límite');
  const verified = measure(() => verifyOptimality(p, unrestricted.last));
  if (verified.last.status !== 'Optimal') throw new Error('falló el certificado');
  const bounded = measure(() => solveBounded(p));
  if (bounded.last.status === 'Optimal' && bounded.last.total !== unrestricted.last.total) throw new Error('resultado acotado inconsistente');
  if (!['Optimal', 'Unknown'].includes(bounded.last.status)) throw new Error('estado acotado inesperado');
  console.log(JSON.stringify({ sources: n, demands: n, relations: p.eligibility.length,
    density: degree / n, total: String(unrestricted.last.total), solveMs: unrestricted.ms,
    verifyMs: verified.ms, boundedMs: bounded.ms, boundedStatus: bounded.last.status,
    ...(bounded.last.reason ? { reason: bounded.last.reason } : {}), maxRssKiB: process.resourceUsage().maxRSS }));
}
