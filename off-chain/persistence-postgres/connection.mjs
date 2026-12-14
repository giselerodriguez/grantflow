import { constants, openSync, fstatSync, readFileSync, closeSync } from 'node:fs';
import { isAbsolute } from 'node:path';

// Sólo laboratorio local. No acepta DSN ni variables PG* que cambien destino/rol.
export function readerConfig(env = process.env) {
  const path = env.GF_POSTGRES_READER_PASSWORD_FILE;
  if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('reader_password_path');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let password;
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.uid !== process.getuid() || (st.mode & 0o777) !== 0o600 || st.size !== 64)
      throw new Error('reader_password_permissions');
    password = readFileSync(fd, 'utf8');
    if (!/^[0-9a-f]{64}$/.test(password)) throw new Error('reader_password_format');
  } finally { closeSync(fd); }
  const max = env.GF_POSTGRES_POOL_MAX ?? '8';
  if (!/^[1-8]$/.test(max)) throw new Error('reader_pool_limit');
  return {
    host: '127.0.0.1', port: 55440, database: 'grantflow_lab', user: 'gf_lab_reader', password,
    ssl: false, max: Number(max), connectionTimeoutMillis: 3000, idleTimeoutMillis: 10000,
    statement_timeout: 5000, lock_timeout: 2000, idle_in_transaction_session_timeout: 10000,
    application_name: 'grantflow-lab-reader', options: '-c search_path=pg_catalog -c default_transaction_read_only=on',
  };
}

export async function openReaderPool(env = process.env) {
  const config = readerConfig(env);
  const { default: pg } = await import('pg');
  const pool = new pg.Pool(config);
  // No volcar errores crudos, configuración o credenciales al log.
  pool.on('error', () => { process.stderr.write('GF PostgreSQL: conexion inactiva descartada\n'); });
  return pool;
}

// Callback interno de confianza; no exponer como interfaz SQL al navegador.
export async function withReadTransaction(pool, work) {
  const client = await pool.connect();
  let destroy = false;
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* descartar de todos modos */ }
    // No reutilizar conexión después de un error: incluso un COMMIT incierto es lectura solamente.
    destroy = true;
    throw error;
  } finally { client.release(destroy); }
}
