import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openReaderPool, withReadTransaction } from '../connection.mjs';
const pool = await openReaderPool();
after(async () => { await pool.end(); });

test('conexion real: version, base, rol y limites', async () => {
  const { rows: [r] } = await pool.query(`SELECT current_user AS role, current_database() AS db,
    current_setting('server_version_num') AS version, current_setting('default_transaction_read_only') AS ro,
    current_setting('statement_timeout') AS timeout, pg_has_role(current_user,'gf_lab_runtime','MEMBER') AS runtime`);
  assert.equal(r.role,'gf_lab_reader'); assert.equal(r.db,'grantflow_lab'); assert.equal(r.version,'170012');
  assert.equal(r.ro,'on'); assert.equal(r.timeout,'5s'); assert.equal(r.runtime,false);
  const { rows: [role] } = await pool.query('SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolconnlimit FROM pg_roles WHERE rolname=current_user');
  for (const k of ['rolsuper','rolcreatedb','rolcreaterole','rolreplication','rolbypassrls']) assert.equal(role[k],false);
  assert.equal(role.rolconnlimit,8);
});
test('lector puede leer migracion y no posee permisos de mutacion en las ocho tablas', async () => {
  const { rows } = await pool.query(`SELECT c.relname, has_table_privilege(c.oid,'SELECT') AS readable,
    has_table_privilege(c.oid,'INSERT') OR has_any_column_privilege(c.oid,'UPDATE') OR has_table_privilege(c.oid,'DELETE') OR has_table_privilege(c.oid,'TRUNCATE') AS writable
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_lab' AND c.relkind='r'`);
  const privateNames=['auth_principal','auth_workspace_grant'];
  assert.equal(rows.length,10);
  assert.ok(rows.every(r=>!r.writable&&r.readable===!privateNames.includes(r.relname)));
  assert.deepEqual(rows.filter(r=>!r.readable).map(r=>r.relname).sort(),privateNames);
  assert.equal((await pool.query('SELECT sha256 FROM gf_lab.schema_migration WHERE version=$1',[1])).rows[0].sha256,
    '2721602d00628a95c9a68784e89002efd39e03c79a0765bffa505cd4539bf7fc');
  // Desactivar read-only sólo en una transacción para comprobar permisos reales, sin modificar filas.
  const client=await pool.connect();
  try {
    await client.query('BEGIN READ WRITE');
    await assert.rejects(client.query('UPDATE gf_lab.scenario SET revision=revision WHERE false'), e=>e.code==='42501');
  } finally { try { await client.query('ROLLBACK'); } finally { client.release(true); } }
});
test('transaccion de lectura fija aislamiento y conserva bytes y enteros exactos', async () => {
  await withReadTransaction(pool, async c => {
    const bytes=Buffer.from('{"amount":{"$bigint":"'+((1n<<256n)-1n)+'"}}');
    const rev='9223372036854775807';
    const {rows:[r]}=await c.query(`SELECT current_setting('transaction_isolation') AS isolation,
      current_setting('transaction_read_only') AS ro, $1::bytea AS bytes, $2::bigint::text AS revision`,[bytes,rev]);
    assert.equal(r.isolation,'repeatable read'); assert.equal(r.ro,'on'); assert.deepEqual(r.bytes,bytes); assert.equal(r.revision,rev);
  });
});
test('rollback tras error SQL y siguiente lectura disponible', async () => {
  await assert.rejects(withReadTransaction(pool,c=>c.query('SELECT 1/0')), e=>e.code==='22012');
  assert.equal((await pool.query('SELECT 1 AS value')).rows[0].value,1);
});
