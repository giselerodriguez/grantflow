import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inspectInclusion, compareInclusion } from '../lib/preprod-inclusion.mjs';
import { pollObservation } from '../lib/preprod-observation.mjs';

const evidenceUrl = new URL('../../../spec/experiments/cardano/runs/preprod-saturation-need-08-submit-2026-12-11T20-17-59-511Z.json', import.meta.url);
function readEvidence(url, hash) {
    const bytes = readFileSync(url);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash);
    return JSON.parse(bytes);
}
const original = readEvidence(new URL(evidenceUrl.href + '.original'),
    'fc8276f8b8187c3d7717d374010bca58cf649cba254f476f1855a70a073020d6');
const observed = readEvidence(evidenceUrl,
    'ab5b3d1a65581f528d87718a8c6a19507e41f88eb5cd1a92129f35959660e85b');
const inspect = report => inspectInclusion(report.indexedTransaction, report.indexedUtxos, report.after);
const copy = () => structuredClone(observed);
const outputs = report => Object.values(report.after).flat().filter(u => u.tx_hash === report.txHash);

test('B08 original: conciliación financiera positiva pero inclusión incoherente', () => {
    assert.ok(Object.values(original.checks).every(Boolean));
    const result = inspect(original);
    assert.equal(result.coherent, false);
    assert.equal(result.expectedCount, 4);
    assert.deepEqual(result.issues.map(i => i.code), Array(4).fill('block_mismatch'));
});

test('B08 reobservado: cuatro salidas normales coherentes, colateral excluido', () => {
    const result = inspect(observed);
    assert.equal(result.coherent, true);
    assert.equal(result.observed.length, 4);
    assert.deepEqual(result.issues, []);
    assert.deepEqual(original.after, observed.after);
    assert.deepEqual(original.indexedUtxos, observed.indexedUtxos);
});

test('una salida faltante no pasa aunque los bloques restantes coincidan', () => {
    const r = copy();
    r.after.wallet = r.after.wallet.filter(u => u.tx_hash !== r.txHash);
    assert.deepEqual(inspect(r).issues, [{ code: 'missing_output', index: 3 }]);
});

test('salida duplicada entre conjuntos no pasa', () => {
    const r = copy();
    r.after.project.push(outputs(r)[0]);
    assert.ok(inspect(r).issues.some(i => i.code === 'duplicate_output'));
});

test('retorno condicional presente inesperadamente no pasa', () => {
    const r = copy();
    r.after.wallet.push({ ...outputs(r)[0], output_index: 4 });
    assert.ok(inspect(r).issues.some(i => i.code === 'unexpected_output'));
});

test('metadatos de bloque ausentes en una salida no pasan', () => {
    const r = copy();
    delete outputs(r)[0].block;
    assert.ok(inspect(r).issues.some(i => i.code === 'missing_block'));
});

test('un bloque distinto de una sola salida no pasa', () => {
    const r = copy();
    outputs(r)[0].block = 'a'.repeat(64);
    assert.equal(inspect(r).coherent, false);
});

test('metadatos de transacción inválidos o identificador distinto fallan cerrados', () => {
    for (const patch of [{ block: null }, { slot: -1 }, { index: '6' }, { hash: 'a'.repeat(64) }, { valid_contract: false }]) {
        const r = copy();
        Object.assign(r.indexedTransaction, patch);
        assert.throws(() => inspect(r), /Metadatos de inclusión inválidos/);
    }
});

test('índices repetidos o flags de colateral inválidos no pasan', () => {
    const r = copy();
    r.indexedUtxos.outputs.push(r.indexedUtxos.outputs[0]);
    assert.throws(() => inspect(r), /Salida indexada inválida/);
    const other = copy();
    delete other.indexedUtxos.outputs[0].collateral;
    assert.throws(() => inspect(other), /Salida indexada inválida/);
});

test('segunda lectura estable; cambios en posición o ausencia impiden cierre', () => {
    const first = inspect(observed).inclusion;
    assert.equal(compareInclusion(first, observed.indexedTransaction).stable, true);
    for (const second of [null, original.indexedTransaction, ...[
        { slot: first.slot + 1 }, { block_height: first.height + 1 },
        { index: first.index + 1 }, { hash: 'a'.repeat(64) }, { valid_contract: false },
    ].map(patch => ({ ...observed.indexedTransaction, ...patch }))]) {
        assert.equal(compareInclusion(first, second).stable, false);
    }
});

test('polling acotado: discrepancia, cambio en segunda lectura y luego estabilidad', async () => {
    const cases = [original, observed, observed];
    const confirmations = [original.indexedTransaction, observed.indexedTransaction];
    const attempt = { polls: 0 };
    let reads = 0;
    let waits = 0;
    await pollObservation({
        attempt,
        readTransaction: async () => cases[reads++],
        onTransaction: async report => {
            const result = inspect(report);
            if (!result.coherent) return false;
            return compareInclusion(result.inclusion, confirmations.shift()).stable;
        },
        wait: async () => { waits++; },
        hasTimeRemaining: () => reads < cases.length,
        timeoutMessage: 'Pendiente; no reenviar',
    });
    assert.equal(attempt.polls, 3);
    assert.equal(waits, 2);
    assert.equal(confirmations.length, 0);
});

test('discrepancia persistente termina pendiente, nunca aprobada', async () => {
    const attempt = { polls: 0 };
    await assert.rejects(pollObservation({
        attempt,
        readTransaction: async () => original,
        onTransaction: async report => inspect(report).coherent,
        wait: async () => {},
        hasTimeRemaining: () => attempt.polls < 2,
        timeoutMessage: 'Pendiente; no reenviar',
    }), /Pendiente; no reenviar/);
    assert.equal(attempt.polls, 2);
});
