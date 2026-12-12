import { array, min, quantity, readProblem, record, requireValid, withContract } from './model.mjs';
import { SHARED_PROFILE } from './shared-model.mjs';
import { verifySharedFeasibility, verifySharedOptimality } from './shared-verify.mjs';

function checkBalances(entries, remaining, label) {
  const seen = new Set();
  for (const entry of array(entries, label)) {
    record(entry, ['id', 'amount'], label);
    requireValid(remaining.has(entry.id) && !seen.has(entry.id), `${label}: identidad desconocida o duplicada`);
    requireValid(quantity(entry.amount, label) === remaining.get(entry.id), `${label}: saldo incorrecto`);
    seen.add(entry.id);
  }
  requireValid(seen.size === remaining.size, `${label}: saldos incompletos`);
}

function checkFeasibility(model, solution) {
  record(solution, ['status', 'allocations', 'total', 'remainingSources', 'uncoveredDemands'],
    'solution', 'InvalidInput', ['certificate']);
  requireValid(solution.status === 'Optimal' || solution.status === 'Feasible', 'estado de solución inválido');
  const remaining = new Map(model.sources);
  const uncovered = new Map(model.demands);
  const seen = new Map();
  let total = 0n;
  for (const line of array(solution.allocations, 'allocations')) {
    record(line, ['sourceId', 'demandId', 'amount'], 'allocation');
    const { sourceId, demandId } = line;
    const amount = quantity(line.amount, 'allocation');
    requireValid(amount > 0n, 'la asignación debe ser positiva');
    requireValid(model.eligibility.get(sourceId)?.has(demandId), 'asignación no elegible');
    if (!seen.has(sourceId)) seen.set(sourceId, new Set());
    requireValid(!seen.get(sourceId).has(demandId), 'asignación duplicada');
    seen.get(sourceId).add(demandId);
    requireValid(amount <= remaining.get(sourceId), 'capacidad de fuente excedida');
    requireValid(amount <= uncovered.get(demandId), 'demanda excedida');
    remaining.set(sourceId, remaining.get(sourceId) - amount);
    uncovered.set(demandId, uncovered.get(demandId) - amount);
    total += amount;
  }
  requireValid(quantity(solution.total, 'total') === total, 'total incorrecto');
  checkBalances(solution.remainingSources, remaining, 'remainingSources');
  checkBalances(solution.uncoveredDemands, uncovered, 'uncoveredDemands');
  return total;
}

function cutSide(entries, universe, label) {
  const side = new Set();
  for (const id of array(entries, label)) {
    requireValid(universe.has(id) && !side.has(id), `${label}: identidad desconocida o duplicada`);
    side.add(id);
  }
  return side;
}

// Verificación independiente: reconstruye la capacidad del corte declarado.
// No construye un grafo residual ni invoca al solucionador.
function checkCut(model, certificate, total) {
  record(certificate, ['sourceIds', 'demandIds'], 'certificate');
  const sources = cutSide(certificate.sourceIds, model.sources, 'cut sources');
  const demands = cutSide(certificate.demandIds, model.demands, 'cut demands');
  let capacity = 0n;
  for (const [id, amount] of model.sources) {
    if (!sources.has(id)) capacity += amount;
    else for (const demandId of model.eligibility.get(id)) {
      if (!demands.has(demandId)) capacity += min(amount, model.demands.get(demandId));
    }
  }
  for (const id of demands) capacity += model.demands.get(id);
  requireValid(capacity === total, 'la capacidad del corte no coincide con el flujo factible');
  return capacity;
}

export function verifyFeasibility(problem, solution) {
  if (problem?.profile === SHARED_PROFILE) return verifySharedFeasibility(problem, solution);
  return withContract(() => ({ status: 'Feasible', total: checkFeasibility(readProblem(problem), solution) }));
}

export function verifyOptimality(problem, solution) {
  if (problem?.profile === SHARED_PROFILE) return verifySharedOptimality(problem, solution);
  return withContract(() => {
    const model = readProblem(problem);
    const total = checkFeasibility(model, solution);
    const cutCapacity = checkCut(model, solution.certificate, total);
    return { status: 'Optimal', total, cutCapacity };
  });
}
