import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, solveBounded } from '../../allocation-engine/solve.mjs';
import { verifyFeasibility, verifyOptimality } from '../../allocation-engine/verify.mjs';
import { encodeProblem, decodeProblem, encodeSolution, decodeSolution, solutionHash } from '../../allocation-engine/exchange.mjs';

const pairs = [[0, 0], [0, 1], [1, 0], [1, 1]];
const digits = (code, base) => Array.from({ length: 4 }, () => {
  const digit = code % base; code = Math.floor(code / base); return digit;
});
function* instances() {
  for (let code = 0; code < 81; code++) {
    const [a,b,c,d] = digits(code, 3);
    for (let mask = 0; mask < 16; mask++) {
      const eligible = pairs.map((_, i) => Boolean(mask & (1 << i)));
      yield { caps: [a,b], needs: [c,d], eligible, p: {
        profile: 'max-flow/v1',
        sources: [a,b].map((capacity,i) => ({ id: `s${i}`, capacity: BigInt(capacity) })),
        demands: [c,d].map((amount,i) => ({ id: `d${i}`, amount: BigInt(amount) })),
        eligibility: pairs.filter((_,i) => eligible[i]).map(([i,j]) => ({ sourceId: `s${i}`, demandId: `d${j}` })),
      } };
    }
  }
}

test('auditoría exhaustiva de factibilidad: acepta exactamente las matrices válidas', () => {
  let count = 0, accepted = 0;
  for (const { caps, needs, eligible, p } of instances()) {
    for (let code = 0; code < 81; code++) {
      const x = digits(code, 3);
      const rows = [x[0]+x[1], x[2]+x[3]];
      const cols = [x[0]+x[2], x[1]+x[3]];
      const feasible = rows.every((v,i) => v <= caps[i]) && cols.every((v,i) => v <= needs[i]) &&
        x.every((v,i) => v === 0 || eligible[i]);
      const candidate = {
        status: 'Feasible', total: BigInt(rows[0]+rows[1]),
        allocations: pairs.flatMap(([i,j],k) => x[k] ? [{sourceId:`s${i}`,demandId:`d${j}`,amount:BigInt(x[k])}] : []),
        remainingSources: caps.map((v,i) => ({id:`s${i}`,amount:BigInt(v-rows[i])})),
        uncoveredDemands: needs.map((v,i) => ({id:`d${i}`,amount:BigInt(v-cols[i])})),
      };
      assert.equal(verifyFeasibility(p,candidate).status, feasible ? 'Feasible' : 'InvalidInput');
      count++; if (feasible) accepted++;
    }
  }
  assert.equal(count, 104976);
  assert.ok(accepted > 1296 && accepted < count);
  console.log(`Matrices: ${count}; aceptadas: ${accepted}; rechazadas: ${count-accepted}`);
});

test('auditoría de cortes: enumera las 16 particiones por instancia y verifica su aceptación exacta', () => {
  let count = 0, accepted = 0;
  for (const { caps, needs, eligible, p } of instances()) {
    const result = solve(p);
    assert.equal(result.status, 'Optimal');
    let minCut = Infinity;
    for (let mask = 0; mask < 16; mask++) {
      const [a,b,c,d] = digits(mask,2);
      const sideS = [a,b], sideD = [c,d];
      // Cálculo directo sobre las tres capas, independiente de la red residual.
      let cut = caps[0]*(1-a) + caps[1]*(1-b) + needs[0]*c + needs[1]*d;
      for (let k = 0; k < 4; k++) {
        const [i,j] = pairs[k];
        if (eligible[k]) cut += sideS[i]*(1-sideD[j])*Math.min(caps[i],needs[j]);
      }
      minCut = Math.min(minCut,cut);
      const certificate = {
        sourceIds: ['s0','s1'].filter((_,i)=>sideS[i]),
        demandIds: ['d0','d1'].filter((_,i)=>sideD[i]),
      };
      const valid = BigInt(cut) === result.total;
      assert.equal(verifyOptimality(p,{...result,certificate}).status,valid?'Optimal':'InvalidInput');
      count++; if (valid) accepted++;
    }
    assert.equal(BigInt(minCut),result.total);
  }
  assert.equal(count,20736);
  assert.ok(accepted >= 1296 && accepted < count);
  console.log(`Cortes: ${count}; aceptados: ${accepted}; rechazados: ${count-accepted}`);
});

test('intercambio canónico y resolución acotada: reproducibilidad de las 1296 instancias', () => {
  let count=0;
  for (const { p } of instances()) {
    const reordered = { ...p,sources:[...p.sources].reverse(),demands:[...p.demands].reverse(),eligibility:[...p.eligibility].reverse() };
    const text = encodeProblem(p);
    assert.equal(encodeProblem(reordered),text);
    const canonical = decodeProblem(text);
    const result = solveBounded(canonical);
    assert.equal(result.status,'Optimal');
    assert.equal(result.total,solve(p).total);
    const serialized = encodeSolution(canonical,result);
    assert.deepEqual(decodeSolution(reordered,serialized),result);
    assert.equal(solutionHash(canonical,result),solutionHash(reordered,solveBounded(decodeProblem(encodeProblem(reordered)))));
    count++;
  }
  assert.equal(count,1296);
});
