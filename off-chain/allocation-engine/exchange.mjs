// Adaptador de intercambio AE, no contrato de firma ni identidad de orden SP.
import { createHash } from 'node:crypto';
import {
  PROFILE, OPERATING_LIMITS, ContractError, array, record, readProblem,
  quantity, requireBudget, requireValid,
} from './model.mjs';
import { verifyFeasibility, verifyOptimality } from './verify.mjs';

export const EXCHANGE_VERSION = 'allocation-exchange/v1';
export const MAX_MESSAGE_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL = BigInt(OPERATING_LIMITS.sources) * ((1n << 256n) - 1n);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const byId = (a, b) => compare(a.id, b.id);
const byPair = (a, b) => compare(a.sourceId, b.sourceId) || compare(a.demandId, b.demandId);

function identity(id) {
  requireValid(typeof id === 'string' && id.length > 0 && id.isWellFormed(), 'identidad Unicode inválida');
  requireBudget(id.length <= OPERATING_LIMITS.identityLength, 'longitud de identidad');
  return id;
}

function decimal(value) {
  return quantity(value, 'cantidad').toString(10);
}

function integer(value) {
  requireValid(typeof value === 'string', 'cantidad JSON debe ser cadena decimal');
  requireBudget(value.length <= MAX_TOTAL.toString().length, 'longitud decimal');
  requireValid(/^(?:0|[1-9][0-9]*)$/.test(value) && !/\s/.test(value), 'decimal no canónico');
  const result = BigInt(value);
  requireBudget(result <= MAX_TOTAL, 'magnitud decimal');
  return result;
}

function boundedArray(value, max, label) {
  const entries = array(value, label);
  requireBudget(entries.length <= max, label);
  return entries;
}

function textEnvelope(kind, payload) {
  const text = JSON.stringify({ version: EXCHANGE_VERSION, kind, ...payload });
  requireBudget(Buffer.byteLength(text, 'utf8') <= MAX_MESSAGE_BYTES, 'tamaño del mensaje');
  return text;
}

function parseEnvelope(text, kind, fields) {
  requireValid(typeof text === 'string', 'se esperaba texto JSON');
  requireBudget(text.length <= MAX_MESSAGE_BYTES && Buffer.byteLength(text, 'utf8') <= MAX_MESSAGE_BYTES,
    'tamaño del mensaje');
  requireValid(text.isWellFormed(), 'texto Unicode inválido');
  let envelope;
  try { envelope = JSON.parse(text); } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new ContractError('InvalidInput', 'JSON inválido');
  }
  record(envelope, ['version', 'kind', ...fields], 'mensaje');
  if (envelope.version !== EXCHANGE_VERSION) throw new ContractError('Unsupported', 'versión de intercambio no soportada');
  requireValid(envelope.kind === kind, 'tipo de mensaje incorrecto');
  return envelope;
}

function readAmounts(entries, field, max, unknownStatus = 'InvalidInput') {
  return boundedArray(entries, max, 'cantidades').map(entry => {
    record(entry, ['id', field], 'cantidad', unknownStatus);
    return { id: identity(entry.id), [field]: integer(entry[field]) };
  });
}

export function encodeProblem(problem) {
  const { sources, demands, eligibility } = readProblem(problem, OPERATING_LIMITS);
  const relations = [];
  for (const [sourceId, neighbors] of eligibility) {
    for (const demandId of neighbors) relations.push({ sourceId: identity(sourceId), demandId: identity(demandId) });
  }
  return textEnvelope('problem', { problem: {
    profile: PROFILE,
    sources: [...sources].map(([id, capacity]) => ({ id: identity(id), capacity: decimal(capacity) })).sort(byId),
    demands: [...demands].map(([id, amount]) => ({ id: identity(id), amount: decimal(amount) })).sort(byId),
    eligibility: relations.sort(byPair),
  } });
}

export function decodeProblem(text) {
  const { problem } = parseEnvelope(text, 'problem', ['problem']);
  record(problem, ['profile', 'sources', 'demands', 'eligibility'], 'problem', 'Unsupported');
  const decoded = {
    profile: problem.profile,
    sources: readAmounts(problem.sources, 'capacity', OPERATING_LIMITS.sources, 'Unsupported'),
    demands: readAmounts(problem.demands, 'amount', OPERATING_LIMITS.demands, 'Unsupported'),
    eligibility: boundedArray(problem.eligibility, OPERATING_LIMITS.relations, 'relaciones').map(pair => {
      record(pair, ['sourceId', 'demandId'], 'relación', 'Unsupported');
      return { sourceId: identity(pair.sourceId), demandId: identity(pair.demandId) };
    }),
  };
  // La igualdad byte a byte también rechaza claves duplicadas que JSON.parse descartaría.
  requireValid(encodeProblem(decoded) === text, 'mensaje no canónico');
  return decoded;
}

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function problemHash(problem) {
  return sha256(encodeProblem(problem));
}

function checkSolutionShape(solution) {
  requireValid(solution?.status === 'Optimal' || solution?.status === 'Feasible', 'sólo se intercambian soluciones verificables');
  record(solution, ['status', 'allocations', 'total', 'remainingSources', 'uncoveredDemands',
    ...(solution.status === 'Optimal' ? ['certificate'] : [])], 'solución');
  boundedArray(solution.allocations, OPERATING_LIMITS.relations, 'asignaciones');
  boundedArray(solution.remainingSources, OPERATING_LIMITS.sources, 'residuos');
  boundedArray(solution.uncoveredDemands, OPERATING_LIMITS.demands, 'pendientes');
  if (solution.status === 'Optimal') {
    record(solution.certificate, ['sourceIds', 'demandIds'], 'certificado');
    boundedArray(solution.certificate.sourceIds, OPERATING_LIMITS.sources, 'fuentes del corte');
    boundedArray(solution.certificate.demandIds, OPERATING_LIMITS.demands, 'demandas del corte');
  }
}

function encodeVerifiedSolution(problem, solution, hash) {
  checkSolutionShape(solution);
  const verified = solution.status === 'Optimal' ? verifyOptimality(problem, solution) : verifyFeasibility(problem, solution);
  requireValid(verified.status === solution.status, `solución no verificable: ${verified.reason ?? verified.status}`);
  const balances = entries => entries.map(({ id, amount }) => ({ id, amount: decimal(amount) })).sort(byId);
  const result = {
    status: solution.status,
    allocations: solution.allocations.map(({ sourceId, demandId, amount }) => ({ sourceId, demandId, amount: decimal(amount) })).sort(byPair),
    total: decimal(solution.total),
    remainingSources: balances(solution.remainingSources),
    uncoveredDemands: balances(solution.uncoveredDemands),
  };
  if (solution.status === 'Optimal') result.certificate = {
    sourceIds: [...solution.certificate.sourceIds].sort(compare),
    demandIds: [...solution.certificate.demandIds].sort(compare),
  };
  return textEnvelope('solution', { problemHash: hash, solution: result });
}

export function encodeSolution(problem, solution) {
  return encodeVerifiedSolution(problem, solution, problemHash(problem));
}

export function decodeSolution(problem, text) {
  const envelope = parseEnvelope(text, 'solution', ['problemHash', 'solution']);
  const hash = problemHash(problem);
  requireValid(envelope.problemHash === hash, 'huella de problema diferente');
  const solution = envelope.solution;
  checkSolutionShape(solution);
  const decoded = {
    status: solution.status,
    allocations: solution.allocations.map(line => {
      record(line, ['sourceId', 'demandId', 'amount'], 'asignación');
      return { sourceId: identity(line.sourceId), demandId: identity(line.demandId), amount: integer(line.amount) };
    }),
    total: integer(solution.total),
    remainingSources: readAmounts(solution.remainingSources, 'amount', OPERATING_LIMITS.sources),
    uncoveredDemands: readAmounts(solution.uncoveredDemands, 'amount', OPERATING_LIMITS.demands),
  };
  if (solution.status === 'Optimal') decoded.certificate = {
    sourceIds: solution.certificate.sourceIds.map(identity),
    demandIds: solution.certificate.demandIds.map(identity),
  };
  requireValid(encodeVerifiedSolution(problem, decoded, hash) === text, 'mensaje no canónico');
  return decoded;
}

export function solutionHash(problem, solution) {
  return sha256(encodeSolution(problem, solution));
}
