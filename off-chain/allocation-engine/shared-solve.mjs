import { min, withContract } from './model.mjs';
import { addEdge, maxFlow } from './flow.mjs';
import { agreementCapacity, readShared } from './shared-model.mjs';
import { verifySharedOptimality } from './shared-verify.mjs';

export function solveShared(problem, limits) {
  return withContract(() => {
    const { agreements, sources, demands } = readShared(problem, limits);
    const graph = [[], []], sink = 1;
    const vertex = () => graph.push([]) - 1;
    const demandNodes = new Map(), agreementNodes = new Map();
    for (const [id,d] of demands) {
      const v = vertex();
      demandNodes.set(id, { v, edge: addEdge(graph, v, sink, d.amount) });
    }
    for (const [id,a] of agreements) {
      const v = vertex(), categories = new Map(), relations = [];
      addEdge(graph, 0, v, agreementCapacity(a));
      for (const [c,n] of a.categories) {
        const cv = vertex(); categories.set(c, cv); addEdge(graph, v, cv, n);
      }
      for (const [d,n] of a.relations) {
        const edge = addEdge(graph, categories.get(demands.get(d).categoryId), demandNodes.get(d).v, n);
        relations.push({ demandId: d, capacity: n, edge });
      }
      agreementNodes.set(id, { v, categories, relations });
    }
    const { total, reachable } = maxFlow(graph, sink, limits ? { left: limits.work } : null);
    const remaining = new Map([...sources].map(([id,s]) => [id,s.capacity]));
    const allocations = [];
    const certificate = { agreementIds: [], categories: [], demandIds: [] };
    // Las fuentes de un acuerdo son intercambiables respecto de las reglas del perfil.
    // Un cursor monotónico evita recorrer todas las fuentes para cada relación.
    for (const [id,node] of agreementNodes) {
      const members = agreements.get(id).sources;
      let cursor = 0;
      if (reachable[node.v]) certificate.agreementIds.push(id);
      for (const [categoryId,v] of node.categories) if (reachable[v]) certificate.categories.push({ agreementId: id, categoryId });
      for (const r of node.relations) {
        let pending = r.capacity - r.edge.residual;
        while (pending > 0n) {
          while (cursor < members.length && remaining.get(members[cursor]) === 0n) cursor++;
          if (cursor === members.length) return { status: 'Unknown', reason: 'falló la desagregación' };
          const sourceId = members[cursor], left = remaining.get(sourceId), amount = min(left, pending);
          allocations.push({ sourceId, demandId: r.demandId, amount });
          remaining.set(sourceId, left - amount);
          pending -= amount;
        }
      }
    }
    const uncoveredDemands = [];
    for (const [id,node] of demandNodes) {
      if (reachable[node.v]) certificate.demandIds.push(id);
      uncoveredDemands.push({ id, amount: node.edge.residual });
    }
    const result = { status: 'Optimal', allocations, total,
      remainingSources: [...remaining].map(([id,amount]) => ({ id, amount })), uncoveredDemands, certificate };
    if (verifySharedOptimality(problem, result).status !== 'Optimal') return { status: 'Unknown', reason: 'falló la verificación interna de optimalidad' };
    return result;
  });
}
