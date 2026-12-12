import { array, quantity, record, requireValid, withContract } from './model.mjs';
import { agreementCapacity, readShared } from './shared-model.mjs';

function debit(map, key, value, label) {
  const left = map.get(key);
  requireValid(left !== undefined && value <= left, `${label}: capacidad excedida o identidad desconocida`);
  map.set(key, left - value);
}
function balances(entries, remaining) {
  const seen = new Set();
  for (const e of array(entries, 'saldos')) {
    record(e, ['id', 'amount'], 'saldo');
    requireValid(remaining.has(e.id) && !seen.has(e.id) && quantity(e.amount, 'saldo') === remaining.get(e.id), 'saldo incorrecto');
    seen.add(e.id);
  }
  requireValid(seen.size === remaining.size, 'saldos incompletos');
}
function feasibility(model, solution) {
  record(solution, ['status', 'allocations', 'total', 'remainingSources', 'uncoveredDemands'], 'solución', 'InvalidInput', ['certificate']);
  requireValid(['Optimal', 'Feasible'].includes(solution.status), 'estado inválido');
  const sources = new Map([...model.sources].map(([id,s]) => [id,s.capacity]));
  const demands = new Map([...model.demands].map(([id,d]) => [id,d.amount]));
  const agreements = new Map([...model.agreements].map(([id,a]) => [id,a.capacity]));
  const categories = new Map([...model.agreements].map(([id,a]) => [id,new Map(a.categories)]));
  const relations = new Map([...model.agreements].map(([id,a]) => [id,new Map(a.relations)]));
  const seen = new Map();
  let total = 0n;
  for (const line of array(solution.allocations, 'asignaciones')) {
    record(line, ['sourceId','demandId','amount'], 'asignación');
    const { sourceId, demandId } = line;
    const amount = quantity(line.amount, 'asignación');
    const s = model.sources.get(sourceId), d = model.demands.get(demandId);
    requireValid(amount > 0n && s !== undefined && d !== undefined, 'asignación inválida');
    if (!seen.has(sourceId)) seen.set(sourceId, new Set());
    requireValid(!seen.get(sourceId).has(demandId), 'asignación duplicada');
    seen.get(sourceId).add(demandId);
    debit(sources, sourceId, amount, 'compromiso');
    debit(demands, demandId, amount, 'necesidad');
    debit(agreements, s.agreementId, amount, 'acuerdo');
    debit(categories.get(s.agreementId), d.categoryId, amount, 'categoría');
    debit(relations.get(s.agreementId), demandId, amount, 'relación');
    total += amount;
  }
  requireValid(quantity(solution.total, 'total') === total, 'total incorrecto');
  balances(solution.remainingSources, sources);
  balances(solution.uncoveredDemands, demands);
  return total;
}
function side(entries, universe) {
  const result = new Set();
  for (const id of array(entries, 'corte')) {
    requireValid(universe.has(id) && !result.has(id), 'vértice desconocido o duplicado');
    result.add(id);
  }
  return result;
}
function cut(model, certificate, total) {
  record(certificate, ['agreementIds','categories','demandIds'], 'certificado');
  const agreements = side(certificate.agreementIds, model.agreements);
  const demands = side(certificate.demandIds, model.demands);
  const categories = new Map();
  for (const c of array(certificate.categories, 'categorías del corte')) {
    record(c, ['agreementId','categoryId'], 'categoría del corte');
    requireValid(model.agreements.get(c.agreementId)?.categories.has(c.categoryId), 'categoría desconocida');
    if (!categories.has(c.agreementId)) categories.set(c.agreementId, new Set());
    const set = categories.get(c.agreementId);
    requireValid(!set.has(c.categoryId), 'categoría duplicada');
    set.add(c.categoryId);
  }
  // Reconstrucción aritmética independiente: sólo aristas que cruzan S→T.
  let capacity = 0n;
  for (const [id,a] of model.agreements) {
    const cat = categories.get(id);
    if (!agreements.has(id)) capacity += agreementCapacity(a);
    else for (const [c,n] of a.categories) if (!cat?.has(c)) capacity += n;
    for (const [d,n] of a.relations) {
      if (cat?.has(model.demands.get(d).categoryId) && !demands.has(d)) capacity += n;
    }
  }
  for (const d of demands) capacity += model.demands.get(d).amount;
  requireValid(capacity === total, 'la capacidad del corte no coincide con el flujo factible');
  return capacity;
}
export function verifySharedFeasibility(problem, solution) {
  return withContract(() => ({ status: 'Feasible', total: feasibility(readShared(problem), solution) }));
}
export function verifySharedOptimality(problem, solution) {
  return withContract(() => {
    const model = readShared(problem), total = feasibility(model, solution);
    return { status: 'Optimal', total, cutCapacity: cut(model, solution.certificate, total) };
  });
}
