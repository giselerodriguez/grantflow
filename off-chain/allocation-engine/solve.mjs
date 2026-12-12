import { min, readProblem, withContract, OPERATING_LIMITS, requireBudget } from './model.mjs';
import { verifyOptimality } from './verify.mjs';

function addEdge(graph, from, to, capacity) {
  const forward = { to, reverse: graph[to].length, residual: capacity };
  const backward = { to: from, reverse: graph[from].length, residual: 0n };
  graph[from].push(forward);
  graph[to].push(backward);
  return forward;
}

// BFS sobre capacidades residuales positivas. La última búsqueda fallida
// identifica los vértices alcanzables del lado fuente de un corte mínimo.
function search(graph, sink, budget) {
  // Cuenta inicialización de vértices y aristas examinadas, incluidas las inversas.
  if (budget) {
    budget.left -= graph.length;
    requireBudget(budget.left >= 0, 'trabajo de búsqueda residual');
  }
  const parent = Array(graph.length).fill(null);
  const queue = [0];
  parent[0] = { from: -1 };
  for (let head = 0; head < queue.length; head++) {
    const from = queue[head];
    for (const edge of graph[from]) {
      if (budget && --budget.left < 0) requireBudget(false, 'trabajo de búsqueda residual');
      if (edge.residual === 0n || parent[edge.to] !== null) continue;
      parent[edge.to] = { from, edge };
      if (edge.to === sink) return parent;
      queue.push(edge.to);
    }
  }
  return parent;
}

function augment(graph, parent, sink) {
  let amount = parent[sink].edge.residual;
  for (let vertex = sink; vertex !== 0; vertex = parent[vertex].from) {
    amount = min(amount, parent[vertex].edge.residual);
  }
  for (let vertex = sink; vertex !== 0; vertex = parent[vertex].from) {
    const { edge } = parent[vertex];
    edge.residual -= amount;
    graph[edge.to][edge.reverse].residual += amount;
  }
  return amount;
}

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
    let total = 0n;
    let parent = search(graph, sink, budget);
    while (parent[sink] !== null) {
      total += augment(graph, parent, sink);
      parent = search(graph, sink, budget);
    }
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
        sourceIds: [...sourceNodes].filter(([, node]) => parent[node.vertex] !== null).map(([id]) => id),
        demandIds: [...demandNodes].filter(([, node]) => parent[node.vertex] !== null).map(([id]) => id),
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
  return solveInternal(problem, null);
}

// Entrada operativa acotada. No entrega asignaciones parciales al agotar recursos.
export function solveBounded(problem) {
  return solveInternal(problem, OPERATING_LIMITS);
}
