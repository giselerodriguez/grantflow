import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { analyzeInputContention } from '../lib/transaction-contention.mjs';

const ref = (n, outputIndex = 0) => ({
  txHash: n.toString(16).padStart(64, '0'), outputIndex,
});
const key = r => `${r.txHash.toLowerCase()}#${r.outputIndex}`;
const footprint = (spending, references = [], collateral = []) => ({
  spending, references, collateral,
});
const root = ref(1), script = ref(2);
const commitmentA = ref(3), commitmentB = ref(4);
const needA = ref(5), needB = ref(6);
const orderA = ref(7), orderB = ref(8);
const fundingA = ref(9), fundingB = ref(10);
const collateralA = ref(11), collateralB = ref(12);
const first = footprint([commitmentA, needA, orderA, fundingA], [root, script], [collateralA]);
const second = footprint([commitmentB, needB, orderB, fundingB], [root, script], [collateralB]);

function assertNormal(result, forward, reverse) {
  assert.deepEqual(result.firstSuccessBlocksSecond, forward.map(key));
  assert.deepEqual(result.secondSuccessBlocksFirst, reverse.map(key));
}

test('CON-01: finanzas y fondeo disjuntos; raíz y script de lectura comunes', () => {
  const result = analyzeInputContention(first, second);
  assertNormal(result, [], []);
  assert.deepEqual(result.shared.map(x => x.reference), [key(root), key(script)]);
  assert.deepEqual(result.firstCollateralLossBlocksSecond, []);
  assert.deepEqual(result.secondCollateralLossBlocksFirst, []);
});

for (const [name, position, resource] of [
  ['CON-02: mismo compromiso', 0, commitmentA],
  ['CON-03: misma necesidad', 1, needA],
  ['CON-04: mismo predecesor del registro', 2, orderA],
  ['CON-05: mismo fondeo', 3, fundingA],
]) {
  test(name, () => {
    const spending = [...second.spending];
    spending[position] = resource;
    const result = analyzeInputContention(first, { ...second, spending });
    assertNormal(result, [resource], [resource]);
  });
}

test('CON-06: registro consume PROJECT; liquidación lo lee', () => {
  const registration = footprint([root, ref(13)], [], [ref(14)]);
  assertNormal(analyzeInputContention(registration, first), [root], []);
  assertNormal(analyzeInputContention(first, registration), [], [root]);
});

test('Colateral compartido: no hay conflicto de gasto exitoso; sí pérdida condicional', () => {
  const result = analyzeInputContention(first, { ...second, collateral: [collateralA] });
  assertNormal(result, [], []);
  assert.deepEqual(result.firstCollateralLossBlocksSecond, [key(collateralA)]);
  assert.deepEqual(result.secondCollateralLossBlocksFirst, [key(collateralA)]);
});

test('Gasto de colateral ajeno invalida su versión; fallo condicional invierte el efecto', () => {
  const result = analyzeInputContention(first, footprint([collateralA]));
  assertNormal(result, [], [collateralA]);
  assert.deepEqual(result.firstCollateralLossBlocksSecond, [key(collateralA)]);
  assert.deepEqual(result.secondCollateralLossBlocksFirst, []);
});

test('Dos dependencias cruzadas impiden ambos órdenes aunque los gastos sean disjuntos', () => {
  const result = analyzeInputContention(footprint([needA], [needB]), footprint([needB], [needA]));
  assertNormal(result, [needA], [needB]);
});

test('Identidad física: mismo hash con distinto índice no es conflicto; hex en mayúsculas sí coincide', () => {
  const a = ref(0xab);
  assertNormal(analyzeInputContention(footprint([a]), footprint([ref(0xab, 1)])), [], []);
  assertNormal(analyzeInputContention(footprint([a]), footprint([{ ...a, txHash: a.txHash.toUpperCase() }])), [a], [a]);
});

test('Rechaza conjuntos ausentes, gasto vacío, duplicados y referencias malformadas', () => {
  for (const invalid of [
    { spending: [needA], references: [] }, footprint([]),
    footprint([needA, needA]), footprint([needA], [root, root]),
    footprint([needA], [], [collateralA, collateralA]),
    footprint([{ txHash: 'abc', outputIndex: 0 }]),
    footprint([ref(3, -1)]), footprint([ref(3, 0.5)]),
    footprint([ref(3, Number.MAX_SAFE_INTEGER + 1)]),
  ]) {
    assert.throws(() => analyzeInputContention(invalid, second), TypeError);
  }
});

test('Un recurso con varios roles conserva todos sus efectos sin duplicar el resultado', () => {
  const result = analyzeInputContention(footprint([needA], [], [needA]), footprint([needA], [], [needA]));
  assertNormal(result, [needA], [needA]);
  assert.equal(result.shared.length, 1);
  assert.deepEqual(result.shared[0].firstRoles, ['spending', 'collateral']);
  assert.deepEqual(result.firstCollateralLossBlocksSecond, [key(needA)]);
});

test('No modifica las huellas de entrada', () => {
  const before = structuredClone([first, second]);
  analyzeInputContention(first, second);
  assert.deepEqual([first, second], before);
});

test('P9-C archivado: 666 pares de definiciones, todos con predecesor y fondeo compartidos', () => {
  const bytes = readFileSync(new URL('../../../spec/experiments/cardano/runs/preprod-saturation-sweep-2026-12-11T21-18-27-652Z.json', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '420cbfec75eee92f5cdee44e400cedde8f8662eb37455042b270cedd6d7940c4');
  const archive = JSON.parse(bytes);
  assert.equal(archive.signed, false);
  assert.equal(archive.submitted, false);
  assert.equal(archive.stateUnchanged, true);
  const cases = archive.cases;
  assert.equal(cases.length, 37);
  assert.equal(cases.filter(c => c.status === 'built_after_evaluation').length, 28);
  assert.equal(cases.filter(c => c.status === 'build_guard_exunits_exceeded').length, 9);
  assert.equal(new Set(cases.map(c => c.definition.receiptName)).size, 1);
  assert.equal(new Set(cases.map(c => c.definition.contentHash)).size, 37);
  const live = new Set(Object.values(archive.before).flat().map(u => key({ txHash: u.tx_hash, outputIndex: u.output_index })));
  const candidates = cases.map(({ definition: d }) => {
    const candidate = footprint([...d.participants, d.funding], [d.root, d.reference], [d.collateral]);
    for (const r of Object.values(candidate).flat()) assert.ok(live.has(key(r)));
    return candidate;
  });
  let pairs = 0, builtPairs = 0;
  for (let i = 0; i < cases.length; i++) {
    for (let j = i + 1; j < cases.length; j++) {
      const a = cases[i].definition, b = cases[j].definition;
      const result = analyzeInputContention(candidates[i], candidates[j]);
      for (const resource of ['predecessor', 'funding']) {
        assert.equal(key(a[resource]), key(b[resource]));
        assert.ok(result.firstSuccessBlocksSecond.includes(key(a[resource])));
        assert.ok(result.secondSuccessBlocksFirst.includes(key(a[resource])));
      }
      assert.deepEqual(result.firstCollateralLossBlocksSecond, [key(a.collateral)]);
      assert.deepEqual(result.secondCollateralLossBlocksFirst, [key(b.collateral)]);
      pairs++;
      if ([cases[i], cases[j]].every(c => c.status === 'built_after_evaluation')) builtPairs++;
    }
  }
  assert.equal(pairs, 666);
  assert.equal(builtPairs, 378);
});
