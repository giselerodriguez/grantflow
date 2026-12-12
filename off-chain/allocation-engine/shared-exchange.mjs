// Adaptador de intercambio AE, no contrato de firma ni identidad de orden SP.
import {
  OPERATING_LIMITS, ContractError, array, record,
  requireBudget, requireValid,
} from './model.mjs';
import { SHARED_PROFILE, readShared } from './shared-model.mjs';
import { verifySharedFeasibility as verifyFeasibility, verifySharedOptimality as verifyOptimality } from './shared-verify.mjs';

import { compare, byId, byPair, identity, decimal, integer, boundedArray,
  textEnvelope, parseEnvelope, readAmounts, sha256 } from './exchange-codec.mjs';
export { MAX_MESSAGE_BYTES } from './exchange-codec.mjs';

export const EXCHANGE_VERSION = 'allocation-exchange/v2';
const MAX_ALLOCATIONS = OPERATING_LIMITS.relations + OPERATING_LIMITS.sources;
const byRelation = (a,b) => compare(a.agreementId,b.agreementId) || compare(a.demandId,b.demandId);
const byCategory = (a,b) => compare(a.agreementId,b.agreementId) || compare(a.categoryId,b.categoryId);

export function encodeProblem(problem) {
  if (problem?.profile !== SHARED_PROFILE) throw new ContractError('Unsupported','perfil no soportado');
  const { sources, demands, agreements } = readShared(problem, OPERATING_LIMITS);
  const eligibility = [];
  for (const [agreementId,a] of agreements) for (const [demandId,capacity] of a.relations)
    eligibility.push({agreementId,demandId,capacity:decimal(capacity)});
  return textEnvelope(EXCHANGE_VERSION, 'problem', { problem: {
    profile: SHARED_PROFILE,
    sources: [...sources].map(([id,s]) => ({id,agreementId:s.agreementId,capacity:decimal(s.capacity)})).sort(byId),
    demands: [...demands].map(([id,d]) => ({id,categoryId:d.categoryId,amount:decimal(d.amount)})).sort(byId),
    agreements: [...agreements].map(([id,a]) => ({id,capacity:decimal(a.capacity),
      categories:[...a.categories].map(([id,capacity])=>({id,capacity:decimal(capacity)})).sort(byId)})).sort(byId),
    eligibility: eligibility.sort(byRelation),
  }});
}

export function decodeProblem(text) {
  const { problem } = parseEnvelope(EXCHANGE_VERSION, text, 'problem', ['problem']);
  record(problem, ['profile','sources','demands','agreements','eligibility'], 'problem', 'Unsupported');
  if (problem.profile !== SHARED_PROFILE) throw new ContractError('Unsupported','perfil no soportado');
  let count = 0;
  const decoded = {
    profile: problem.profile,
    sources: boundedArray(problem.sources,OPERATING_LIMITS.sources,'fuentes').map(s=>{
      record(s,['id','agreementId','capacity'],'fuente','Unsupported');
      return {id:identity(s.id),agreementId:identity(s.agreementId),capacity:integer(s.capacity)};
    }),
    demands: boundedArray(problem.demands,OPERATING_LIMITS.demands,'demandas').map(d=>{
      record(d,['id','categoryId','amount'],'demanda','Unsupported');
      return {id:identity(d.id),categoryId:identity(d.categoryId),amount:integer(d.amount)};
    }),
    agreements: boundedArray(problem.agreements,OPERATING_LIMITS.sources,'acuerdos').map(a=>{
      record(a,['id','capacity','categories'],'acuerdo','Unsupported');
      count += array(a.categories,'categorías').length;
      requireBudget(count<=OPERATING_LIMITS.relations,'cantidad total de categorías');
      return {id:identity(a.id),capacity:integer(a.capacity),categories:readAmounts(a.categories,'capacity',OPERATING_LIMITS.relations,'Unsupported')};
    }),
    eligibility: boundedArray(problem.eligibility,OPERATING_LIMITS.relations,'relaciones').map(r=>{
      record(r,['agreementId','demandId','capacity'],'relación','Unsupported');
      return {agreementId:identity(r.agreementId),demandId:identity(r.demandId),capacity:integer(r.capacity)};
    }),
  };
  requireValid(encodeProblem(decoded) === text, 'mensaje no canónico');
  return decoded;
}

export function problemHash(problem) {
  return sha256(encodeProblem(problem));
}

function checkSolutionShape(solution) {
  requireValid(solution?.status === 'Optimal' || solution?.status === 'Feasible', 'sólo se intercambian soluciones verificables');
  record(solution, ['status', 'allocations', 'total', 'remainingSources', 'uncoveredDemands',
    ...(solution.status === 'Optimal' ? ['certificate'] : [])], 'solución');
  boundedArray(solution.allocations, MAX_ALLOCATIONS, 'asignaciones');
  boundedArray(solution.remainingSources, OPERATING_LIMITS.sources, 'residuos');
  boundedArray(solution.uncoveredDemands, OPERATING_LIMITS.demands, 'pendientes');
  if (solution.status === 'Optimal') {
    record(solution.certificate, ['agreementIds', 'categories', 'demandIds'], 'certificado');
    boundedArray(solution.certificate.agreementIds, OPERATING_LIMITS.sources, 'acuerdos del corte');
    boundedArray(solution.certificate.categories, OPERATING_LIMITS.relations, 'categorías del corte');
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
    agreementIds: [...solution.certificate.agreementIds].sort(compare),
    categories: solution.certificate.categories.map(({agreementId,categoryId})=>({agreementId,categoryId})).sort(byCategory),
    demandIds: [...solution.certificate.demandIds].sort(compare),
  };
  return textEnvelope(EXCHANGE_VERSION, 'solution', { problemHash: hash, solution: result });
}

export function encodeSolution(problem, solution) {
  return encodeVerifiedSolution(problem, solution, problemHash(problem));
}

export function decodeSolution(problem, text) {
  const envelope = parseEnvelope(EXCHANGE_VERSION, text, 'solution', ['problemHash', 'solution']);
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
    agreementIds: solution.certificate.agreementIds.map(identity),
    categories: solution.certificate.categories.map(c=>{
      record(c,['agreementId','categoryId'],'categoría del corte');
      return {agreementId:identity(c.agreementId),categoryId:identity(c.categoryId)};
    }),
    demandIds: solution.certificate.demandIds.map(identity),
  };
  requireValid(encodeVerifiedSolution(problem, decoded, hash) === text, 'mensaje no canónico');
  return decoded;
}

export function solutionHash(problem, solution) {
  return sha256(encodeSolution(problem, solution));
}
