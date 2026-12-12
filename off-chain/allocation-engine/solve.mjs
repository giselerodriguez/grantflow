import { min, readProblem, withContract, OPERATING_LIMITS } from './model.mjs';
import { verifyOptimality } from './verify.mjs';

import { addEdge, maxFlow } from './flow.mjs';
import { solveShared } from './shared-solve.mjs';
import { SHARED_PROFILE } from './shared-model.mjs';

function solveInternal(problem, limits) {
  return withContract(() => {
    const { sources, demands, eligibility } = readProblem(problem, limits);
    const budget = limits ? { left: limits.work } : null;
    const sink = sources.size + demands.size + 1;
    const graph = Array.from({ length: sink + 1 }, () => []);
    const sourceNodes = new Map();
    const demandNodes = new Map();
    let next = 1;
    for (const [id, capacity] of sources) {
      const vertex = next++;
      sourceNodes.set(id, { vertex, edge: addEdge(graph, 0, vertex, capacity) });
    }
    for (const [id, amount] of demands) {
      const vertex = next++;
      demandNodes.set(id, { vertex, edge: addEdge(graph, vertex, sink, amount) });
    }
    const pairs = [];
    for (const [sourceId, neighbors] of eligibility) {
      for (const demandId of neighbors) {
        const capacity = min(sources.get(sourceId), demands.get(demandId));
        const edge = addEdge(graph, sourceNodes.get(sourceId).vertex, demandNodes.get(demandId).vertex, capacity);
        pairs.push({ sourceId, demandId, capacity, edge });
      }
    }
    const { total, reachable } = maxFlow(graph, sink, budget);
    const allocations = [];
    for (const { sourceId, demandId, capacity, edge } of pairs) {
      const amount = capacity - edge.residual;
      if (amount > 0n) allocations.push({ sourceId, demandId, amount });
    }
    const result = {
      status: 'Optimal', allocations, total,
      remainingSources: [...sourceNodes].map(([id, node]) => ({ id, amount: node.edge.residual })),
      uncoveredDemands: [...demandNodes].map(([id, node]) => ({ id, amount: node.edge.residual })),
      certificate: {
        sourceIds: [...sourceNodes].filter(([, node]) => reachable[node.vertex]).map(([id]) => id),
        demandIds: [...demandNodes].filter(([, node]) => reachable[node.vertex]).map(([id]) => id),
      },
    };
    // Un defecto del solucionador no debe generar una afirmación de optimalidad sin verificar.
    if (verifyOptimality(problem, result).status !== 'Optimal') {
      return { status: 'Unknown', reason: 'falló la verificación interna de optimalidad' };
    }
    return result;
  });
}

// Compatibilidad del contrato matemático: sólo para datos internos de confianza.
export function solve(problem) {
  return problem?.profile === SHARED_PROFILE ? solveShared(problem, null) : solveInternal(problem, null);
}

// Entrada operativa acotada. No entrega asignaciones parciales al agotar recursos.
export function solveBounded(problem) {
  return problem?.profile === SHARED_PROFILE ? solveShared(problem, OPERATING_LIMITS) : solveInternal(problem, OPERATING_LIMITS);
}
