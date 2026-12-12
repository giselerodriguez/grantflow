// Perfil de flujo máximo con límites jerárquicos residuales, en una sola unidad.
import { array, min, quantity, record, requireBudget, requireValid } from './model.mjs';

export const SHARED_PROFILE = 'max-flow/v2';

function id(value, limits) {
  requireValid(typeof value === 'string' && value.length > 0 && value.isWellFormed(), 'identidad inválida');
  if (limits) requireBudget(value.length <= limits.identityLength, 'longitud de identidad');
  return value;
}
function amount(value, limits) {
  const n = quantity(value, 'capacidad');
  if (limits) requireBudget(n < (1n << BigInt(limits.quantityBits)), 'magnitud de cantidad');
  return n;
}
function insert(map, key, value) {
  requireValid(!map.has(key), 'identidad duplicada');
  map.set(key, value);
}
function entries(value, limit, label) {
  const result = array(value, label);
  if (limit !== undefined) requireBudget(result.length <= limit, label);
  return result;
}

export function readShared(problem, limits = null) {
  record(problem, ['profile', 'sources', 'demands', 'agreements', 'eligibility'], 'problem', 'Unsupported');
  requireValid(problem.profile === SHARED_PROFILE, 'perfil incorrecto');
  const agreements = new Map(), sources = new Map(), demands = new Map();
  let categoryCount = 0;
  for (const a of entries(problem.agreements, limits?.sources, 'acuerdos')) {
    record(a, ['id', 'capacity', 'categories'], 'acuerdo', 'Unsupported');
    const categories = new Map();
    const list = array(a.categories, 'categorías');
    categoryCount += list.length;
    if (limits) requireBudget(categoryCount <= limits.relations, 'cantidad total de categorías');
    for (const c of list) {
      record(c, ['id', 'capacity'], 'categoría', 'Unsupported');
      insert(categories, id(c.id, limits), amount(c.capacity, limits));
    }
    requireValid(categories.size > 0, 'acuerdo sin categorías');
    insert(agreements, id(a.id, limits), { capacity: amount(a.capacity, limits), categories,
      sources: [], funds: 0n, relations: new Map() });
  }
  for (const s of entries(problem.sources, limits?.sources, 'fuentes')) {
    record(s, ['id', 'agreementId', 'capacity'], 'fuente', 'Unsupported');
    const sourceId = id(s.id, limits), agreementId = id(s.agreementId, limits);
    const agreement = agreements.get(agreementId);
    requireValid(agreement !== undefined, 'fuente sin acuerdo');
    const capacity = amount(s.capacity, limits);
    insert(sources, sourceId, { agreementId, capacity });
    agreement.sources.push(sourceId);
    agreement.funds += capacity;
  }
  for (const d of entries(problem.demands, limits?.demands, 'demandas')) {
    record(d, ['id', 'categoryId', 'amount'], 'demanda', 'Unsupported');
    insert(demands, id(d.id, limits), { categoryId: id(d.categoryId, limits), amount: amount(d.amount, limits) });
  }
  for (const r of entries(problem.eligibility, limits?.relations, 'relaciones')) {
    record(r, ['agreementId', 'demandId', 'capacity'], 'relación', 'Unsupported');
    const a = agreements.get(id(r.agreementId, limits)), d = demands.get(id(r.demandId, limits));
    requireValid(a !== undefined && d !== undefined, 'relación huérfana');
    requireValid(a.categories.has(d.categoryId), 'categoría no elegible');
    insert(a.relations, r.demandId, amount(r.capacity, limits));
  }
  return { agreements, sources, demands };
}

export function agreementCapacity(agreement) {
  return min(agreement.capacity, agreement.funds);
}
