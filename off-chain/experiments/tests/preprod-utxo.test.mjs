import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOutputRef,
  outputRefOf,
  matchesOutputRef,
  matchesDecodedOutputRef,
  toMeshUtxo,
  pureAdaQuantity,
  hasNoDatumOrReferenceScript,
  hasNoDatumScriptOrSpecialFlags,
  normalizeSortedAssetSnapshot,
  normalizeOriginalAssetSnapshot,
} from '../lib/preprod-utxo.mjs';

const txHash = 'ab'.repeat(32);
const utxo = (overrides = {}) => ({
  tx_hash: txHash,
  output_index: 2,
  address: 'synthetic-address',
  amount: [{ unit: 'lovelace', quantity: '9007199254740993' }],
  ...overrides,
});

test('Distingue referencia física de índices y hashes diferentes', () => {
  const output = utxo();
  const reference = outputRefOf(output);
  assert.deepEqual(reference, { txHash, outputIndex: 2 });
  assert.equal(formatOutputRef(txHash, 2), `${txHash}#2`);
  assert.equal(matchesOutputRef(output, reference), true);
  assert.equal(matchesOutputRef(output, { ...reference, outputIndex: 3 }), false);
  assert.equal(matchesOutputRef(output, { ...reference, outputIndex: '2' }), false);
  assert.equal(matchesOutputRef(output, { ...reference, txHash: 'cd'.repeat(32) }), false);
});

test('Compara referencias CBOR ya decodificadas sin coerción del índice', () => {
  const reference = outputRefOf(utxo());
  const hash = Buffer.from(txHash, 'hex');
  assert.equal(matchesDecodedOutputRef([hash, 2n], reference), true);
  for (const malformed of [null, [hash], [hash, 2], [hash, 3n], [txHash, 2n],
    [Buffer.alloc(32), 2n], [hash, 2n, 0n]]) {
    assert.equal(matchesDecodedOutputRef(malformed, reference), false);
  }
});

test('Adapta al formato Mesh sin modificar cantidad ni objeto original', () => {
  const output = utxo();
  const adapted = toMeshUtxo(output);
  assert.deepEqual(adapted, {
    input: { txHash, outputIndex: 2 },
    output: { address: output.address, amount: output.amount },
  });
  assert.strictEqual(adapted.output.amount, output.amount);
  assert.equal(output.amount[0].quantity, '9007199254740993');
});

test('Conserva precisión entera y el comportamiento histórico para cero', () => {
  assert.equal(pureAdaQuantity(utxo()), 9007199254740993n);
  assert.equal(pureAdaQuantity(utxo({ amount: [{ unit: 'lovelace', quantity: '0' }] })), 0n);
});

test('Rechaza cantidades negativas, fraccionarias o activos adicionales', () => {
  for (const amount of [undefined, [], [{ unit: 'token', quantity: '1' }],
    [{ unit: 'lovelace', quantity: '-1' }], [{ unit: 'lovelace', quantity: '1.2' }],
    [{ unit: 'lovelace', quantity: '1' }, { unit: 'token', quantity: '1' }]]) {
    assert.throws(() => pureAdaQuantity(utxo({ amount })), { message: 'Se esperaba ADA puro' });
  }
});

test('Excluye datums y scripts de referencia en ambos predicados', () => {
  for (const field of ['data_hash', 'inline_datum', 'reference_script_hash']) {
    const output = utxo({ [field]: 'aa' });
    assert.equal(hasNoDatumOrReferenceScript(output), false);
    assert.equal(hasNoDatumScriptOrSpecialFlags(output), false);
  }
  assert.equal(hasNoDatumOrReferenceScript(utxo()), true);
  assert.equal(hasNoDatumScriptOrSpecialFlags(utxo()), true);
});

test('No confunde los dos filtros históricos de colateral y referencia', () => {
  for (const field of ['collateral', 'reference']) {
    const output = utxo({ [field]: true });
    assert.equal(hasNoDatumOrReferenceScript(output), true);
    assert.equal(hasNoDatumScriptOrSpecialFlags(output), false);
  }
});

test('Ordena snapshots y activos sin mutar la evidencia de entrada', () => {
  const amount = [{ unit: 'zzz', quantity: '1' }, { unit: 'lovelace', quantity: '2' }];
  const inputs = [utxo({ amount }), utxo({ output_index: 10, inline_datum: 'a0' })];
  const original = structuredClone(inputs);
  const sorted = normalizeSortedAssetSnapshot(inputs);
  assert.deepEqual(sorted.map(item => item.outputIndex), [10, 2]);
  assert.deepEqual(sorted[1].amount.map(item => item.unit), ['lovelace', 'zzz']);
  assert.equal(sorted[0].inlineDatum, 'a0');
  assert.equal(sorted[0].referenceScriptHash, null);
  assert.equal(sorted[1].dataHash, null);
  assert.deepEqual(inputs, original);
});

test('P2 conserva el orden original de los activos y sus referencias', () => {
  const amount = [{ unit: 'zzz', quantity: '1' }, { unit: 'lovelace', quantity: '2' }];
  const inputs = [utxo({ amount })];
  const normalized = normalizeOriginalAssetSnapshot(inputs);
  assert.deepEqual(normalized[0].amount, amount);
  assert.strictEqual(normalized[0].amount, amount);
  assert.notDeepEqual(normalized, normalizeSortedAssetSnapshot(inputs));
  assert.deepEqual(normalizeOriginalAssetSnapshot([]), []);
});
