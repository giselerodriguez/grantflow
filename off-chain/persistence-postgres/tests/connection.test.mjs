import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readerConfig, withReadTransaction } from '../connection.mjs';

test('configuracion local fija, credencial privada y pool acotado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gf-reader-'));
  try {
    const path = join(dir, 'secret');
    writeFileSync(path, 'a'.repeat(64), { mode: 0o600 });
    const env = { GF_POSTGRES_READER_PASSWORD_FILE: path, PGHOST: 'outside', PGUSER: 'gf_admin' };
    const c = readerConfig(env);
    assert.equal(c.host, '127.0.0.1'); assert.equal(c.port, 55440);
    assert.equal(c.user, 'gf_lab_reader'); assert.equal(c.max, 8);
    assert.equal(readerConfig({ ...env, GF_POSTGRES_POOL_MAX: '1' }).max, 1);
    assert.throws(() => readerConfig({ ...env, GF_POSTGRES_POOL_MAX: '9' }), /reader_pool_limit/);
    chmodSync(path, 0o644); assert.throws(() => readerConfig(env), /reader_password_permissions/);
    chmodSync(path, 0o600);
    const link = join(dir, 'link'); symlinkSync(path, link);
    assert.throws(() => readerConfig({ ...env, GF_POSTGRES_READER_PASSWORD_FILE: link }));
    writeFileSync(path, 'x'.repeat(64)); assert.throws(() => readerConfig(env), /reader_password_format/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
function mock(failRollback = false) {
  const calls = [];
  const client = { async query(sql) { calls.push(sql); if (failRollback && sql === 'ROLLBACK') throw new Error('rollback'); }, release(destroy) { calls.push(['release', destroy]); } };
  return { calls, client, pool: { async connect() { return client; } } };
}
test('lectura usa un solo cliente y libera despues de commit', async () => {
  const m = mock();
  assert.equal(await withReadTransaction(m.pool, async c => { assert.equal(c,m.client); await c.query('SELECT'); return 7; }),7);
  assert.deepEqual(m.calls,['BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','SELECT','COMMIT',['release',false]]);
});
test('error de lectura ejecuta rollback y descarta conexion', async () => {
  const m = mock();
  await assert.rejects(withReadTransaction(m.pool, async () => { throw new Error('work'); }), /work/);
  assert.deepEqual(m.calls,['BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','ROLLBACK',['release',true]]);
});
test('fallo de rollback conserva error original y descarta conexion', async () => {
  const m = mock(true);
  await assert.rejects(withReadTransaction(m.pool, async () => { throw new Error('work'); }), /work/);
  assert.deepEqual(m.calls,['BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','ROLLBACK',['release',true]]);
});
