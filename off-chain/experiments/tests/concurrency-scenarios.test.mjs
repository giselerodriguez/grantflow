import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeInputContention } from '../lib/transaction-contention.mjs';

// Modelo experimental de disponibilidad, no un emulador del ledger.
// Las referencias son sintéticas y los resultados de fase 2 son supuestos.
function ref(n) {
  return { txHash: n.toString(16).padStart(64, '0'), outputIndex: 0 };
}

function key({ txHash, outputIndex }) {
  return `${txHash.toLowerCase()}#${outputIndex}`;
}

function candidate(spending, references = [], collateral = []) {
  return { spending, references, collateral };
}

function initialAvailability(...candidates) {
  return new Set(candidates.flatMap(tx => [
    ...tx.spending, ...tx.references, ...tx.collateral,
  ]).map(key));
}

function applyAvailability(live, tx, outcome = 'success') {
  const required = [...tx.spending, ...tx.references, ...tx.collateral].map(key);
  const missing = [...new Set(required.filter(id => !live.has(id)))];
  if (missing.length) return { status: 'stale', missing, live };

  if (outcome === 'phase1_rejection') {
    return { status: outcome, missing: [], live };
  }
  const consumed = outcome === 'success' ? tx.spending : tx.collateral;
  const next = new Set(live);
  for (const input of consumed) next.delete(key(input));
  return { status: outcome, missing: [], live: next };
}

const root = ref(1), script = ref(2);
const commitmentA = ref(3), commitmentB = ref(4);
const needA = ref(5), needB = ref(6);
const predecessorA = ref(7), predecessorB = ref(8);
const fundingA = ref(9), fundingB = ref(10);
const collateralA = ref(11), collateralB = ref(12);
const a = candidate([commitmentA, needA, predecessorA, fundingA], [root, script], [collateralA]);
const b = candidate([commitmentB, needB, predecessorB, fundingB], [root, script], [collateralB]);

function replaceSpending(tx, position, input) {
  const spending = [...tx.spending];
  spending[position] = input;
  return { ...tx, spending };
}

const scenarios = [
  ['disjuntos', a, b, [], []],
  ['compromiso compartido', a, replaceSpending(b, 0, commitmentA), [commitmentA], [commitmentA]],
  ['necesidad compartida', a, replaceSpending(b, 1, needA), [needA], [needA]],
  ['predecesor compartido', a, replaceSpending(b, 2, predecessorA), [predecessorA], [predecessorA]],
  ['fondeo compartido', a, replaceSpending(b, 3, fundingA), [fundingA], [fundingA]],
  ['registro frente a liquidación', candidate([root, ref(13)], [], [ref(14)]), b, [root], []],
  ['colateral compartido', a, { ...b, collateral: [collateralA] }, [], []],
  ['gasto del colateral ajeno', a, candidate([collateralA]), [], [collateralA]],
];

for (const [name, first, second, forward, reverse] of scenarios) {
  test(`Intercalaciones: ${name}`, () => {
    const predicted = analyzeInputContention(first, second);
    for (const [left, right, expected, reported] of [
      [first, second, forward, predicted.firstSuccessBlocksSecond],
      [second, first, reverse, predicted.secondSuccessBlocksFirst],
    ]) {
      const live = initialAvailability(left, right);
      const firstResult = applyAvailability(live, left);
      const secondResult = applyAvailability(firstResult.live, right);
      assert.equal(firstResult.status, 'success');
      assert.equal(secondResult.status, expected.length ? 'stale' : 'success');
      assert.deepEqual(secondResult.missing.sort(), expected.map(key).sort());
      assert.deepEqual([...reported].sort(), expected.map(key).sort());
      assert.deepEqual(live, initialAvailability(left, right));
    }
  });
}

test('Rechazo de fase 1 no consume entradas ni colateral', () => {
  const other = replaceSpending(b, 0, commitmentA);
  const live = initialAvailability(a, other);
  const rejected = applyAvailability(live, a, 'phase1_rejection');
  assert.equal(rejected.live, live);
  assert.equal(applyAvailability(rejected.live, other).status, 'success');
});

test('Fallo de fase 2 incluido: sólo se retira el colateral en este modelo', () => {
  const other = replaceSpending(b, 0, commitmentA);
  const live = initialAvailability(a, other);
  const failed = applyAvailability(live, a, 'phase2_failure');
  assert.deepEqual([...live].filter(id => !failed.live.has(id)), [key(collateralA)]);
  assert.equal(applyAvailability(failed.live, other).status, 'success');
  const sharedCollateral = { ...other, collateral: [collateralA] };
  assert.deepEqual(applyAvailability(failed.live, sharedCollateral).missing, [key(collateralA)]);
  assert.deepEqual(analyzeInputContention(a, sharedCollateral).firstCollateralLossBlocksSecond, [key(collateralA)]);
});

test('Tres candidatos: la contención no es transitiva y el orden cambia quién progresa', () => {
  const left = candidate([ref(21)]);
  const middle = candidate([ref(21), ref(22)]);
  const right = candidate([ref(22)]);
  function execute(sequence) {
    let live = initialAvailability(left, middle, right);
    return sequence.map(tx => {
      const result = applyAvailability(live, tx);
      live = result.live;
      return result.status;
    });
  }
  assert.deepEqual(execute([left, middle, right]), ['success', 'stale', 'success']);
  assert.deepEqual(execute([middle, left, right]), ['success', 'stale', 'stale']);
  assert.deepEqual(analyzeInputContention(left, right).shared, []);
});

// Oráculo mínimo de la sección 6 de SP. La autorización y elegibilidad
// se suponen válidas: no se implementa ni se prueba GM ni un validador.
function financialState() {
  return {
    commitments: new Map([['A', { principal: 10n, disbursed: 0n, refunded: 0n, balance: 10n }],
      ['B', { principal: 10n, disbursed: 0n, refunded: 0n, balance: 10n }]]),
    needs: new Map([['1', { limit: 10n, paid: 0n }], ['2', { limit: 10n, paid: 0n }]]),
    orders: new Map(),
  };
}

function settle(state, { id, content, lines }) {
  if (state.orders.has(id)) {
    return { status: state.orders.get(id) === content ? 'replay' : 'identity_conflict', state };
  }
  const debits = new Map(), credits = new Map();
  for (const { commitment, need, amount } of lines) {
    assert.ok(typeof amount === 'bigint' && amount > 0n);
    assert.ok(state.commitments.has(commitment) && state.needs.has(need));
    debits.set(commitment, (debits.get(commitment) ?? 0n) + amount);
    credits.set(need, (credits.get(need) ?? 0n) + amount);
  }
  for (const [id, total] of debits) {
    if (total > state.commitments.get(id).balance) return { status: 'excess_commitment', state };
  }
  for (const [id, total] of credits) {
    const { paid, limit } = state.needs.get(id);
    if (total > limit - paid) return { status: 'excess_need', state };
  }
  const next = { commitments: new Map(state.commitments), needs: new Map(state.needs), orders: new Map(state.orders) };
  for (const [id, total] of debits) {
    const c = next.commitments.get(id);
    next.commitments.set(id, { ...c, balance: c.balance - total, disbursed: c.disbursed + total });
  }
  for (const [id, total] of credits) {
    const n = next.needs.get(id);
    next.needs.set(id, { ...n, paid: n.paid + total });
  }
  next.orders.set(id, content);
  return { status: 'settled', state: next };
}

function order(id, commitment, need, amount) {
  return { id, content: `${commitment}/${need}/${amount}`, lines: [{ commitment, need, amount }] };
}

function assertInvariants(state) {
  let disbursed = 0n, paid = 0n;
  for (const c of state.commitments.values()) {
    assert.ok(c.balance >= 0n && c.disbursed >= 0n && c.refunded >= 0n);
    assert.equal(c.principal, c.balance + c.disbursed + c.refunded);
    disbursed += c.disbursed;
  }
  for (const n of state.needs.values()) {
    assert.ok(n.paid >= 0n && n.paid <= n.limit);
    paid += n.paid;
  }
  assert.equal(disbursed, paid);
}

for (const [name, first, second, expected] of [
  ['capacidad residual suficiente', order('1', 'A', '1', 6n), order('2', 'A', '2', 4n), 'settled'],
  ['exceso de compromiso tras actualizar referencias', order('1', 'A', '1', 6n), order('2', 'A', '2', 5n), 'excess_commitment'],
  ['exceso de necesidad tras actualizar referencias', order('1', 'A', '1', 6n), order('2', 'B', '1', 5n), 'excess_need'],
  ['replay con referencias físicas renovadas', order('1', 'A', '1', 6n), order('1', 'A', '1', 6n), 'replay'],
  ['misma identidad con contenido distinto', order('1', 'A', '1', 6n), order('1', 'B', '2', 2n), 'identity_conflict'],
]) {
  test(`Oráculo financiero: ${name}`, () => {
    const base = financialState();
    assert.equal(settle(base, first).status, 'settled');
    // Cada orden aislada cabe en la base; la segunda debe ser revalidada.
    assert.equal(settle(base, second).status, 'settled');
    const before = settle(base, first).state;
    const result = settle(before, second);
    assert.equal(result.status, expected);
    assertInvariants(result.state);
    if (expected !== 'settled') assert.equal(result.state, before);
    assert.equal(base.orders.size, 0);
    assert.equal(result.state.orders.size, expected === 'settled' ? 2 : 1);
  });
}

test('Oráculo financiero: un lote con exceso agregado no produce efectos parciales', () => {
  const base = financialState();
  const batch = { id: 'batch', content: 'synthetic-batch', lines: [
    { commitment: 'A', need: '1', amount: 6n },
    { commitment: 'A', need: '2', amount: 5n },
    { commitment: 'B', need: '2', amount: 1n },
  ] };
  const result = settle(base, batch);
  assert.equal(result.status, 'excess_commitment');
  assert.equal(result.state, base);
  assert.equal(base.orders.size, 0);
  assertInvariants(base);
  assert.deepEqual(base, financialState());
});

test('Intercalación y revalidación: referencia renovada no implica capacidad económica', () => {
  const first = order('1', 'A', '1', 6n);
  const second = order('2', 'A', '2', 5n);
  const other = replaceSpending(b, 0, commitmentA);
  const initial = initialAvailability(a, other);
  const afterFirst = applyAvailability(initial, a);
  assert.deepEqual(applyAvailability(afterFirst.live, other).missing, [key(commitmentA)]);

  // Se supone que la primera transición produjo este sucesor. No es un CBOR.
  const successor = ref(31);
  const updatedLive = new Set([...afterFirst.live, key(successor)]);
  const refreshed = replaceSpending(other, 0, successor);
  assert.equal(applyAvailability(updatedLive, refreshed).status, 'success');
  const afterSettlement = settle(financialState(), first).state;
  const rejected = settle(afterSettlement, second);
  assert.equal(rejected.status, 'excess_commitment');
  assert.equal(rejected.state, afterSettlement);
  assert.ok(updatedLive.has(key(successor)));
  assertInvariants(afterSettlement);
});

test('Oráculo financiero: exceso agregado sobre la necesidad tampoco altera saldos', () => {
  const base = financialState();
  const result = settle(base, { id: 'batch', content: 'synthetic-credit', lines: [
    { commitment: 'A', need: '1', amount: 6n },
    { commitment: 'B', need: '1', amount: 5n },
  ] });
  assert.equal(result.status, 'excess_need');
  assert.equal(result.state, base);
  assert.deepEqual(base, financialState());
});
