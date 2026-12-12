import assert from 'node:assert/strict';
import { test } from 'node:test';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PREPROD_API_BASE,
  REPOSITORY_ROOT,
  RUNS_DIRECTORY,
  preprodPrivateDirectory,
  readPreprodProjectId,
  isPreprodProjectId,
  redactProjectId,
} from '../lib/preprod-context.mjs';

const ENV_NAME = 'BLOCKFROST_PROJECT_ID';
const syntheticId = 'preprod' + 'x'.repeat(20);

function withProjectId(value, verify) {
  const previous = process.env[ENV_NAME];
  try {
    if (value === undefined) {
      delete process.env[ENV_NAME];
    } else {
      process.env[ENV_NAME] = value;
    }
    verify();
  } finally {
    if (previous === undefined) {
      delete process.env[ENV_NAME];
    } else {
      process.env[ENV_NAME] = previous;
    }
  }
}

test('Fija exclusivamente el endpoint REST de preprod', () => {
  assert.equal(PREPROD_API_BASE, 'https://cardano-preprod.blockfrost.io/api/v0/');
});

test('Resuelve el repositorio y las evidencias desde el módulo, no desde cwd', () => {
  const expectedRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  assert.equal(REPOSITORY_ROOT, expectedRoot);
  assert.equal(RUNS_DIRECTORY, resolve(expectedRoot, 'spec/experiments/cardano/runs'));
});

test('Resuelve la ruta privada sin leer archivos', () => {
  assert.equal(preprodPrivateDirectory(), resolve(homedir(), '.local/state/grantflow/preprod'));
});

test('Ausencia de credencial produce una cadena vacía', () => {
  withProjectId(undefined, () => assert.equal(readPreprodProjectId(), ''));
});

test('Normaliza espacios y lee el entorno en cada invocación', () => {
  withProjectId(`  ${syntheticId}\n`, () => assert.equal(readPreprodProjectId(), syntheticId));
  withProjectId('   ', () => assert.equal(readPreprodProjectId(), ''));
});

test('Conserva el límite y prefijo exactos del control local', () => {
  assert.equal(isPreprodProjectId('preprod' + 'x'.repeat(8)), false);
  assert.equal(isPreprodProjectId('preprod' + 'x'.repeat(9)), true);
  assert.equal(isPreprodProjectId('mainnet' + 'x'.repeat(20)), false);
  assert.equal(isPreprodProjectId('preview' + 'x'.repeat(20)), false);
  assert.equal(isPreprodProjectId('PREPROD' + 'x'.repeat(20)), false);
  assert.equal(isPreprodProjectId(''), false);
});

test('Redacta todas las apariciones literales de la credencial', () => {
  assert.equal(redactProjectId(`Error ${syntheticId}: ${syntheticId}`, syntheticId), 'Error [redacted]: [redacted]');
  assert.equal(redactProjectId('a.b aXb a.b', 'a.b'), '[redacted] aXb [redacted]');
});

test('No inserta redacciones espurias cuando falta la credencial', () => {
  assert.equal(redactProjectId('Error de conexión', ''), 'Error de conexión');
  // Conserva incluso el comportamiento previo para el carácter centinela NUL.
  assert.equal(redactProjectId('a\u0000b', ''), 'a[redacted]b');
});

test('Coincide con la semántica histórica para entradas de configuración y errores', () => {
  for (const key of ['', 'preprod', syntheticId, 'preview' + 'x'.repeat(20), 'a.b', '\u0000']) {
    assert.equal(isPreprodProjectId(key), key.startsWith('preprod') && key.length > 15);
    for (const message of ['', 'error', `${key} ${key}`, 'a\u0000b']) {
      assert.equal(redactProjectId(message, key), message.replaceAll(key || '\u0000', '[redacted]'));
    }
  }
});
