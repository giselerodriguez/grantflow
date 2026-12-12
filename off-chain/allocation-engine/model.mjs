// Contrato de entrada compartido, sin solucionador, persistencia ni autoridad financiera.
export const PROFILE = 'max-flow/v1';

// Política operativa del adaptador en memoria, no restricción económica del perfil.
export const OPERATING_LIMITS = Object.freeze({
  sources: 512, demands: 512, relations: 8192,
  identityLength: 128, quantityBits: 256, work: 2_000_000,
});

export function requireBudget(condition, reason) {
  if (!condition) throw new ContractError('Unknown', `límite operativo: ${reason}`);
}

export class ContractError extends Error {
  constructor(status, reason) {
    super(reason);
    this.status = status;
  }
}

export function requireValid(condition, reason) {
  if (!condition) throw new ContractError('InvalidInput', reason);
}

export function withContract(operation) {
  try {
    return operation();
  } catch (error) {
    if (!(error instanceof ContractError)) throw error;
    return { status: error.status, reason: error.message };
  }
}

export function record(value, required, label, unknownStatus = 'InvalidInput', optional = []) {
  requireValid(value !== null && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  `${label}: se esperaba un registro plano`);
  for (const field of required) {
    requireValid(Object.hasOwn(value, field), `${label}: falta ${field}`);
  }
  for (const field of Reflect.ownKeys(value)) {
    if (!required.includes(field) && !optional.includes(field)) {
      throw new ContractError(unknownStatus, `${label}: campo no soportado ${String(field)}`);
    }
  }
}

export function array(value, label) {
  requireValid(Array.isArray(value), `${label}: se esperaba un arreglo`);
  return value;
}

function identity(value, label, limits) {
  requireValid(typeof value === 'string' && value.length > 0, `${label}: identidad inválida`);
  if (limits) requireBudget(value.length <= limits.identityLength, `${label}: longitud de identidad`);
  return value;
}

export function quantity(value, label) {
  requireValid(typeof value === 'bigint' && value >= 0n, `${label}: se esperaba bigint no negativo`);
  return value;
}

function capacities(entries, field, label, limits) {
  const result = new Map();
  for (const item of array(entries, label)) {
    record(item, ['id', field], label, 'Unsupported');
    const id = identity(item.id, label, limits);
    requireValid(!result.has(id), `${label}: identidad duplicada`);
    const amount = quantity(item[field], label);
    if (limits) requireBudget(amount < (1n << BigInt(limits.quantityBits)), `${label}: magnitud de cantidad`);
    result.set(id, amount);
  }
  return result;
}

export function readProblem(problem, limits = null) {
  record(problem, ['profile', 'sources', 'demands', 'eligibility'], 'problem', 'Unsupported');
  requireValid(typeof problem.profile === 'string' && problem.profile.length > 0, 'perfil inválido');
  if (problem.profile !== PROFILE) throw new ContractError('Unsupported', 'perfil no soportado');
  if (limits) {
    requireBudget(array(problem.sources, 'sources').length <= limits.sources, 'cantidad de fuentes');
    requireBudget(array(problem.demands, 'demands').length <= limits.demands, 'cantidad de demandas');
    requireBudget(array(problem.eligibility, 'eligibility').length <= limits.relations, 'cantidad de relaciones');
  }
  const sources = capacities(problem.sources, 'capacity', 'source', limits);
  const demands = capacities(problem.demands, 'amount', 'demand', limits);
  const eligibility = new Map([...sources.keys()].map(id => [id, new Set()]));
  for (const pair of array(problem.eligibility, 'eligibility')) {
    record(pair, ['sourceId', 'demandId'], 'relation', 'Unsupported');
    const sourceId = identity(pair.sourceId, 'sourceId', limits);
    const demandId = identity(pair.demandId, 'demandId', limits);
    requireValid(sources.has(sourceId) && demands.has(demandId), 'relación huérfana');
    const neighbors = eligibility.get(sourceId);
    requireValid(!neighbors.has(demandId), 'relación duplicada');
    neighbors.add(demandId);
  }
  return { sources, demands, eligibility };
}

export function min(a, b) {
  return a < b ? a : b;
}
