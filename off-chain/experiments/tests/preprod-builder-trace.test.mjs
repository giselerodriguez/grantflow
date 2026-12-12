import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { instrumentBuilder } from '../lib/preprod-builder-trace.mjs';
import { stringifyMapReport, stringifyBigIntReport } from '../lib/experiment-serialization.mjs';

const cbor = 'ab'.repeat(50);
const otherCbor = 'CD'.repeat(51);

function fixture(options = {}) {
  const calls = [];
  const record = { serializationCalls: [], evaluatorCalls: [] };
  const result = new Map([['SPEND:0', { mem: 10n, steps: 20n }]]);
  const builder = {
    serialize(...args) {
      assert.equal(this, builder);
      calls.push(['serialize', ...args]);
      return args[0];
    },
    async evaluate(...args) {
      assert.equal(this, builder);
      calls.push(['evaluate', ...args]);
      return result;
    },
  };
  instrumentBuilder(builder, record, {
    stringify: stringifyMapReport,
    describeError: error => error.message,
    afterEvaluation: () => calls.push(['save', record.evaluatorCalls.at(-1).status]),
    ...options,
  });
  return { builder, record, result, calls };
}

test('registra CBOR, bytes, hash e índice sin modificar resultado', () => {
  const { builder, record, calls } = fixture();
  assert.equal(builder.serialize(cbor, 42), cbor);
  assert.equal(builder.serialize(otherCbor), otherCbor);
  assert.deepEqual(calls[0], ['serialize', cbor, 42]);
  for (const [index, entry] of record.serializationCalls.entries()) {
    const original = [cbor, otherCbor][index];
    assert.equal(entry.index, index);
    assert.equal(entry.bytes, original.length / 2);
    assert.equal(entry.sha256, createHash('sha256').update(Buffer.from(original, 'hex')).digest('hex'));
    assert.equal(entry.cbor, original);
    assert.ok(Number.isFinite(entry.elapsedMs) && entry.elapsedMs >= 0);
  }
});

test('ignora resultados de serialización que no son hexadecimales pares', () => {
  const { builder, record } = fixture();
  for (const value of ['', 'abc', 'zz', null, 42, {}]) {
    assert.equal(builder.serialize(value), value);
  }
  assert.deepEqual(record.serializationCalls, []);
});

test('extrae candidatos válidos sin duplicarlos, preserva orden y argumentos', async () => {
  const { builder, record, result, calls } = fixture();
  const args = [cbor, { tx: cbor, cbor: otherCbor, txHex: 'ab', unsignedCbor: 'z'.repeat(102) }, null, 7];
  assert.equal(await builder.evaluate(...args), result);
  assert.deepEqual(calls, [['evaluate', ...args], ['save', 'returned']]);
  const entry = record.evaluatorCalls[0];
  assert.deepEqual(entry.candidateCbors, [cbor, otherCbor]);
  assert.deepEqual(entry.result, { 'SPEND:0': { mem: '10', steps: '20' } });
  assert.equal(entry.status, 'returned');
  assert.ok(Number.isFinite(entry.elapsedMs) && entry.elapsedMs >= 0);
});

test('respeta la variante de serialización sin conversión de Map', async () => {
  const { builder, record } = fixture({ stringify: stringifyBigIntReport });
  await builder.evaluate(cbor);
  assert.deepEqual(record.evaluatorCalls[0].result, {});
});

test('el barrido puede omitir la persistencia por evaluación', async () => {
  const { builder, calls } = fixture({ afterEvaluation: undefined });
  await builder.evaluate(cbor);
  assert.deepEqual(calls, [['evaluate', cbor]]);
});

test('conserva identidad del error y su diagnóstico estructurado', async () => {
  const error = new Error('dato privado ficticio');
  const record = { serializationCalls: [], evaluatorCalls: [] };
  const saved = [];
  const builder = { serialize: () => cbor, evaluate: async () => { throw error; } };
  instrumentBuilder(builder, record, {
    stringify: stringifyMapReport,
    describeError: () => ({ message: 'redactado', code: 'TEST' }),
    afterEvaluation: () => saved.push(record.evaluatorCalls[0].status),
  });
  await assert.rejects(builder.evaluate(cbor), received => received === error);
  assert.deepEqual(saved, ['error']);
  assert.deepEqual(record.evaluatorCalls[0].error, { message: 'redactado', code: 'TEST' });
  assert.equal(record.evaluatorCalls[0].status, 'error');
  assert.ok(!JSON.stringify(record).includes(error.message));
});

test('registra error de serialización del resultado y ejecuta persistencia', async () => {
  const error = new Error('serialización fallida');
  const { builder, record, calls } = fixture({ stringify: () => { throw error; } });
  await assert.rejects(builder.evaluate(), received => received === error);
  assert.equal(record.evaluatorCalls[0].error, error.message);
  assert.deepEqual(calls.at(-1), ['save', 'error']);
});

test('propaga error original de serialize sin inventar una traza exitosa', () => {
  const error = new Error('error de CBOR');
  const record = { serializationCalls: [], evaluatorCalls: [] };
  const builder = { serialize: () => { throw error; }, evaluate: async () => null };
  instrumentBuilder(builder, record, { stringify: JSON.stringify, describeError: e => e.message });
  assert.throws(() => builder.serialize(), received => received === error);
  assert.deepEqual(record.serializationCalls, []);
});

test('rechaza instrumentación no disponible antes de modificar el builder', () => {
  const serialize = () => cbor;
  const builder = { serialize };
  assert.throws(() => instrumentBuilder(builder, {}, {}), /Instrumentación no disponible/);
  assert.equal(builder.serialize, serialize);
});

test('registros independientes y sin alterar otros métodos del constructor', async () => {
  const a = fixture();
  const b = fixture();
  const sentinel = () => { throw new Error('no ejecutar'); };
  a.builder.build = sentinel;
  await a.builder.evaluate(cbor);
  assert.equal(a.builder.build, sentinel);
  assert.equal(a.record.evaluatorCalls.length, 1);
  assert.equal(b.record.evaluatorCalls.length, 0);
});
