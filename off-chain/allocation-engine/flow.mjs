import { min, requireBudget } from './model.mjs';

export function addEdge(graph, from, to, capacity) {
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

export function maxFlow(graph, sink, budget) {
  let total = 0n;
  let parent = search(graph, sink, budget);
  while (parent[sink] !== null) {
    total += augment(graph, parent, sink);
    parent = search(graph, sink, budget);
  }
  return { total, reachable: parent.map(entry => entry !== null) };
}
