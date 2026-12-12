import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, statSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readVerifiedEvidence, writeEvidenceReport } from '../lib/experiment-evidence.mjs';
import { sha256Hex, stringifyMapReport } from '../lib/experiment-serialization.mjs';

function inTemporaryDirectory(t) {
    const directory = mkdtempSync(join(tmpdir(), 'gf-evidence-test-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    return directory;
}

test('Preserva bytes exactos, incluidos CRLF y UTF-8', t => {
    const directory = inTemporaryDirectory(t);
    const bytes = Buffer.from('{"texto":"á"}\r\n');
    const file = join(directory, 'report.json');
    writeEvidenceReport(file, bytes);
    assert.deepEqual(readFileSync(file), bytes);
    assert.equal(existsSync(file + '.tmp'), false);
    assert.deepEqual(readVerifiedEvidence(directory, 'report.json', sha256Hex(bytes)), { texto: 'á' });
});

test('Preserva formato de informes con Map y BigInt', t => {
    const directory = inTemporaryDirectory(t);
    const file = join(directory, 'report.json');
    const report = stringifyMapReport({ balances: new Map([['a', 9007199254740993n]]) });
    writeEvidenceReport(file, report);
    assert.equal(readFileSync(file, 'utf8'), report);
});

test('Reemplaza el informe anterior sin concatenar contenido', t => {
    const directory = inTemporaryDirectory(t);
    const file = join(directory, 'report.json');
    writeEvidenceReport(file, '{"long":"previous"}\n');
    writeEvidenceReport(file, '{}\n');
    assert.equal(readFileSync(file, 'utf8'), '{}\n');
    assert.equal(existsSync(file + '.tmp'), false);
});

test('Crea el informe sin permisos de grupo ni de otros usuarios', { skip: process.platform === 'win32' }, t => {
    const directory = inTemporaryDirectory(t);
    const file = join(directory, 'report.json');
    writeEvidenceReport(file, '{}');
    assert.equal(statSync(file).mode & 0o077, 0);
});

test('Rechaza hash incorrecto antes de interpretar JSON inválido', t => {
    const directory = inTemporaryDirectory(t);
    writeFileSync(join(directory, 'invalid.json'), 'not JSON');
    assert.throws(() => readVerifiedEvidence(directory, 'invalid.json', sha256Hex('{}')), {
        message: 'Evidencia distinta: invalid.json',
    });
});

test('Propaga error de JSON si el hash es correcto', t => {
    const directory = inTemporaryDirectory(t);
    const bytes = Buffer.from('not JSON');
    writeFileSync(join(directory, 'invalid.json'), bytes);
    assert.throws(() => readVerifiedEvidence(directory, 'invalid.json', sha256Hex(bytes)), SyntaxError);
});

test('Propaga error de lectura de evidencia ausente', t => {
    const directory = inTemporaryDirectory(t);
    assert.throws(() => readVerifiedEvidence(directory, 'missing.json', sha256Hex('{}')), { code: 'ENOENT' });
});

test('Si falla la escritura temporal, conserva el informe anterior', t => {
    const directory = inTemporaryDirectory(t);
    const file = join(directory, 'report.json');
    writeEvidenceReport(file, '{"old":true}');
    mkdirSync(file + '.tmp');
    assert.throws(() => writeEvidenceReport(file, '{}'), { code: 'EISDIR' });
    assert.equal(readFileSync(file, 'utf8'), '{"old":true}');
});

test('Si falla el renombrado, propaga el error y deja el temporal para diagnóstico', t => {
    const directory = inTemporaryDirectory(t);
    const file = join(directory, 'report.json');
    mkdirSync(file);
    assert.throws(() => writeEvidenceReport(file, '{}'));
    assert.equal(statSync(file).isDirectory(), true);
    assert.equal(readFileSync(file + '.tmp', 'utf8'), '{}');
});
