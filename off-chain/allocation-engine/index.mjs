// Frontera pública de AE para consumidores nuevos. Node >=22, datos planos.
// No conoce unidades económicas, proyectos, autoridad ni persistencia.
import { OPERATING_LIMITS, readProblem, withContract, array, requireBudget } from './model.mjs';
import { SHARED_PROFILE, readShared } from './shared-model.mjs';
import { verifyFeasibility as verifyFeasibilityInternal, verifyOptimality as verifyOptimalityInternal } from './verify.mjs';
import { solveBounded } from './solve.mjs';
export { PROFILE, OPERATING_LIMITS, ContractError } from './model.mjs';
export { SHARED_PROFILE } from './shared-model.mjs';
export { solveBounded };
export * as exchangeV1 from './exchange.mjs';
export * as exchangeV2 from './shared-exchange.mjs';
export const AE_API_VERSION = 'allocation-api/v1';

// Los verificadores históricos siguen disponibles para datos internos de confianza.
// La frontera operativa comprueba primero los tamaños sin resolver de nuevo.
function verifyBounded(problem, solution, optimal) {
  return withContract(() => {
    const shared = problem?.profile === SHARED_PROFILE;
    const limits = OPERATING_LIMITS;
    if (shared) readShared(problem, limits);
    else readProblem(problem, limits);
    const bound = (entries, max, label) => requireBudget(array(entries, label).length <= max, label);
    bound(solution?.allocations, limits.relations + (shared ? limits.sources : 0), 'asignaciones');
    bound(solution.remainingSources, limits.sources, 'residuos');
    bound(solution.uncoveredDemands, limits.demands, 'pendientes');
    if (optimal) {
      const cut = solution.certificate;
      bound(shared ? cut?.agreementIds : cut?.sourceIds, limits.sources, 'origen del corte');
      bound(cut?.demandIds, limits.demands, 'demandas del corte');
      if (shared) bound(cut?.categories, limits.relations, 'categorías del corte');
    }
    return optimal ? verifyOptimalityInternal(problem, solution) : verifyFeasibilityInternal(problem, solution);
  });
}
export function verifyFeasibility(problem, solution) {
  return verifyBounded(problem, solution, false);
}
export function verifyOptimality(problem, solution) {
  return verifyBounded(problem, solution, true);
}

// Diagnóstico matemático: sólo después de verificar un óptimo y su corte.
// No identifica causas contractuales ni promete cuál modificación sería mejor.
export function diagnoseOptimality(problem, solution) {
  const result = verifyOptimality(problem, solution);
  if (result.status !== 'Optimal') return result;
  const sum = entries => entries.reduce((total, entry) => total + entry.amount, 0n);
  const unused = sum(solution.remainingSources);
  const uncovered = sum(solution.uncoveredDemands);
  return {
    status: 'Optimal', total: result.total, cutCapacity: result.cutCapacity,
    sourceCapacity: result.total + unused,
    demandAmount: result.total + uncovered,
    unused, uncovered,
  };
}
