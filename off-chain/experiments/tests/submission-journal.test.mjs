import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync, statSync, chmodSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { claimSubmission, inspectSubmission } from '../lib/submission-journal.mjs';

const run = promisify(execFile);
const intent = Object.freeze({
    networkMagic: 1, policyId: 'a'.repeat(56), orderId: 'b'.repeat(64),
    contentHash: 'c'.repeat(64), txHash: 'd'.repeat(64), signedSha256: 'e'.repeat(64),
});

function privateDirectory(t) {
    const directory = mkdtempSync(join(tmpdir(), 'gf-submission-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    return directory;
}

function marker(directory) {
    return join(directory, `${intent.networkMagic}-${intent.policyId}-${intent.orderId}.json`);
}

test('Ausencia de marcador se distingue de autorización', t => {
    const directory = privateDirectory(t);
    assert.deepEqual(inspectSubmission(directory, intent), { status: 'unrecorded' });
    assert.deepEqual(readdirSync(directory), []);
});

test('Registra el intento, conserva todos los identificadores y restringe permisos', t => {
    const directory = privateDirectory(t);
    assert.deepEqual(claimSubmission(directory, intent), { acquired: true });
    assert.deepEqual(JSON.parse(readFileSync(marker(directory))), { version: 1, ...intent });
    assert.equal(statSync(marker(directory)).mode & 0o777, 0o600);
    assert.deepEqual(inspectSubmission(directory, intent), { status: 'observe_existing', previous: intent });
});

test('Reinicio lógico: el mismo intento nunca obtiene una segunda autorización local', t => {
    const directory = privateDirectory(t);
    claimSubmission(directory, intent);
    const original = readFileSync(marker(directory));
    assert.deepEqual(claimSubmission(directory, { ...intent }), { acquired: false });
    assert.deepEqual(readFileSync(marker(directory)), original);
});

test('Misma orden y otro contenido: conflicto, incluso con otro candidato', t => {
    const directory = privateDirectory(t);
    claimSubmission(directory, intent);
    const proposed = { ...intent, contentHash: 'f'.repeat(64), txHash: '0'.repeat(64) };
    assert.deepEqual(claimSubmission(directory, proposed), { acquired: false });
    assert.deepEqual(inspectSubmission(directory, proposed), { status: 'identity_conflict', previous: intent });
});

test('Reconstruir el candidato no libera la orden', t => {
    const directory = privateDirectory(t);
    claimSubmission(directory, intent);
    for (const proposed of [{ ...intent, txHash: '0'.repeat(64) }, { ...intent, signedSha256: '1'.repeat(64) }]) {
        assert.deepEqual(claimSubmission(directory, proposed), { acquired: false });
        assert.deepEqual(inspectSubmission(directory, proposed), { status: 'different_candidate', previous: intent });
    }
});

test('Ámbitos y órdenes diferentes no comparten marcador', t => {
    const directory = privateDirectory(t);
    for (const proposed of [intent, { ...intent, orderId: '1'.repeat(64) }, { ...intent, policyId: '1'.repeat(56) }, { ...intent, networkMagic: 42 }]) {
        assert.deepEqual(claimSubmission(directory, proposed), { acquired: true });
    }
    assert.equal(readdirSync(directory).length, 4);
});

test('Marcador truncado o vacío bloquea otro envío y exige intervención', t => {
    const directory = privateDirectory(t);
    for (const bytes of ['', '{"version":1']) {
        writeFileSync(marker(directory), bytes, { mode: 0o600 });
        assert.deepEqual(claimSubmission(directory, intent), { acquired: false });
        assert.throws(() => inspectSubmission(directory, intent));
        assert.equal(readFileSync(marker(directory), 'utf8'), bytes);
    }
});

test('Marcador con ámbito alterado o versión desconocida no es válido', t => {
    const directory = privateDirectory(t);
    for (const record of [{ version: 1, ...intent, orderId: 'f'.repeat(64) }, { version: 2, ...intent }]) {
        writeFileSync(marker(directory), JSON.stringify(record), { mode: 0o600 });
        assert.throws(() => inspectSubmission(directory, intent));
        assert.deepEqual(claimSubmission(directory, intent), { acquired: false });
    }
});

test('Rechaza identificadores inválidos, rutas, redes no experimentales y campos desconocidos', t => {
    const directory = privateDirectory(t);
    for (const proposed of [null, { ...intent, networkMagic: 764824073 }, { ...intent, orderId: '../order' }, { ...intent, orderId: 'A'.repeat(64) }, { ...intent, signedSha256: 'e'.repeat(63) }, { ...intent, secret: 'not allowed' }]) {
        assert.throws(() => claimSubmission(directory, proposed), TypeError);
        assert.throws(() => inspectSubmission(directory, proposed), TypeError);
    }
    assert.deepEqual(readdirSync(directory), []);
});

test('Rechaza directorio no privado y marcador con permisos inseguros', t => {
    const directory = privateDirectory(t);
    chmodSync(directory, 0o755);
    assert.throws(() => claimSubmission(directory, intent));
    assert.throws(() => inspectSubmission(directory, intent));
    chmodSync(directory, 0o700);
    claimSubmission(directory, intent);
    chmodSync(marker(directory), 0o644);
    assert.throws(() => inspectSubmission(directory, intent));
    assert.deepEqual(claimSubmission(directory, intent), { acquired: false });
});

test('No sigue enlaces simbólicos ni reemplaza su destino', t => {
    const directory = privateDirectory(t);
    const target = join(directory, 'target');
    writeFileSync(target, 'original', { mode: 0o600 });
    symlinkSync(target, marker(directory));
    assert.deepEqual(claimSubmission(directory, intent), { acquired: false });
    assert.throws(() => inspectSubmission(directory, intent));
    assert.equal(readFileSync(target, 'utf8'), 'original');
    const alias = join(directory, 'alias');
    symlinkSync(directory, alias);
    assert.throws(() => claimSubmission(alias, intent));
});

test('Ocho procesos compiten por una orden: exactamente uno obtiene el marcador', async t => {
    const directory = privateDirectory(t);
    const module = new URL('../lib/submission-journal.mjs', import.meta.url).href;
    const code = `import { claimSubmission } from ${JSON.stringify(module)};\n` +
        'console.log(JSON.stringify(claimSubmission(process.argv[1], JSON.parse(process.argv[2]))));';
    const results = await Promise.all(Array.from({ length: 8 }, () =>
        run(process.execPath, ['--input-type=module', '-e', code, directory, JSON.stringify(intent)])));
    assert.equal(results.filter(result => JSON.parse(result.stdout).acquired).length, 1);
    assert.deepEqual(inspectSubmission(directory, intent), { status: 'observe_existing', previous: intent });
});

test('Muerte del proceso después de registrar y antes de enviar: sólo observación', async t => {
    const directory = privateDirectory(t);
    const module = new URL('../lib/submission-journal.mjs', import.meta.url).href;
    const code = `import { claimSubmission } from ${JSON.stringify(module)};\n` +
        'if (!claimSubmission(process.argv[1], JSON.parse(process.argv[2])).acquired) process.exit(2);\n' +
        'process.kill(process.pid, "SIGKILL");';
    await assert.rejects(run(process.execPath, ['--input-type=module', '-e', code, directory, JSON.stringify(intent)]), { signal: 'SIGKILL' });
    assert.deepEqual(claimSubmission(directory, intent), { acquired: false });
    assert.deepEqual(inspectSubmission(directory, intent), { status: 'observe_existing', previous: intent });
});

test('Un fallo de transporte simulado no habilita un nuevo intento', async t => {
    const directory = privateDirectory(t);
    let calls = 0;
    async function attempt() {
        if (!claimSubmission(directory, intent).acquired) return 'observe';
        calls++;
        throw new Error('Timeout de transporte simulado');
    }
    await assert.rejects(attempt(), /Timeout/);
    assert.equal(await attempt(), 'observe');
    assert.equal(calls, 1);
});
