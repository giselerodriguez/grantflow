import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPreprodReader } from '../lib/preprod-reader.mjs';

const base = 'https://example.invalid/api/v0/';
const projectId = 'fake-test-value';
const address = 'test-address';
const utxo = index => ({ tx_hash: 'tx', output_index: index });
const batch = (start, size = 100) => Array.from({ length: size }, (_, i) => utxo(start + i));
const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

function setup(...responses) {
  let reads = {};
  const calls = [];
  const reader = createPreprodReader({
    base,
    projectId,
    getReads: () => reads,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      assert.ok(responses.length > 0, 'Consulta inesperada');
      const next = responses.shift();
      if (next instanceof Error) throw next;
      return next;
    },
  });
  return { ...reader, calls, reads: () => reads, replaceReads: next => { reads = next; } };
}

test('Lee JSON y conserva encabezado, timeout, redirect y contador', async () => {
  const ctx = setup(response({ epoch: 1 }));
  assert.deepEqual(await ctx.get('epochs/latest'), { epoch: 1 });
  assert.equal(ctx.calls[0].url, base + 'epochs/latest');
  assert.deepEqual(ctx.calls[0].options.headers, { project_id: projectId });
  assert.equal(ctx.calls[0].options.redirect, 'error');
  assert.ok(ctx.calls[0].options.signal instanceof AbortSignal);
  assert.deepEqual(ctx.reads(), { epochs: 1 });
});

test('Contabiliza lecturas en el informe recargado', async () => {
  const ctx = setup(response({}), response({}));
  await ctx.get('epochs/latest');
  const previous = ctx.reads();
  ctx.replaceReads({ epochs: 7 });
  await ctx.get('epochs/latest');
  assert.deepEqual(previous, { epochs: 1 });
  assert.deepEqual(ctx.reads(), { epochs: 8 });
});

test('404 opcional devuelve null; 404 obligatorio y 429 fallan sin exponer credencial', async () => {
  const ctx = setup(response(null, 404), response(null, 404), response(null, 429));
  assert.equal(await ctx.get('txs/id', true), null);
  await assert.rejects(ctx.get('txs/id'), { message: 'GET txs: HTTP 404' });
  await assert.rejects(ctx.get('txs/id', true), { message: 'GET txs: HTTP 429' });
  assert.deepEqual(ctx.reads(), { txs: 3 });
});

test('Propaga fallos de transporte y JSON sin reintentos', async () => {
  const failure = new Error('transport');
  const jsonFailure = new SyntaxError('json');
  const ctx = setup(failure, { ...response(null), json: async () => { throw jsonFailure; } });
  await assert.rejects(ctx.get('genesis'), error => error === failure);
  await assert.rejects(ctx.get('genesis'), error => error === jsonFailure);
  assert.equal(ctx.calls.length, 2);
  assert.deepEqual(ctx.reads(), { genesis: 2 });
});

test('Primera página 404 equivale a colección vacía', async () => {
  const ctx = setup(response(null, 404));
  assert.deepEqual(await ctx.live(address), []);
  assert.equal(ctx.calls.length, 1);
});

test('Conserva orden y solicita solamente las páginas necesarias', async () => {
  const ctx = setup(response(batch(0)), response(batch(100, 2)));
  assert.deepEqual(await ctx.live(address), batch(0, 102));
  assert.deepEqual(ctx.calls.map(c => c.url), [1, 2].map(page =>
    `${base}addresses/${address}/utxos?count=100&page=${page}`));
  assert.deepEqual(ctx.reads(), { addresses: 2 });
});

test('404 en una página posterior no equivale a fin de colección', async () => {
  const ctx = setup(response(batch(0)), response(null, 404));
  await assert.rejects(ctx.live(address), { message: 'GET addresses: HTTP 404' });
  assert.equal(ctx.calls.length, 2);
});

test('Rechaza respuesta no matricial', async () => {
  const ctx = setup(response({}));
  await assert.rejects(ctx.live(address), { message: 'UTxOs inválidos' });
});

test('Rechaza referencias duplicadas entre páginas', async () => {
  const ctx = setup(response(batch(0)), response([utxo(99)]));
  await assert.rejects(ctx.live(address), { message: 'UTxO duplicado' });
});

test('Acepta hasta 999 resultados con una décima página parcial', async () => {
  const pages = Array.from({ length: 10 }, (_, i) => response(batch(i * 100, i === 9 ? 99 : 100)));
  const ctx = setup(...pages);
  assert.equal((await ctx.live(address)).length, 999);
  assert.equal(ctx.calls.length, 10);
});

test('Rechaza décima página llena sin solicitar una undécima', async () => {
  const ctx = setup(...Array.from({ length: 10 }, (_, i) => response(batch(i * 100))));
  await assert.rejects(ctx.live(address), { message: 'Paginación excedida' });
  assert.equal(ctx.calls.length, 10);
});
