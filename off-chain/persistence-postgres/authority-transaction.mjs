import { CommitOutcomeUnknown } from './writer-connection.mjs';

// Exclusivamente para adaptadores internos de confianza. No autentica identidad,
// no otorga acceso a SQL desde HTTP y no constituye por sí solo aislamiento RLS.
const capabilities = new Set(['read', 'simulate', 'retire', 'own-receipt']);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const principal = /^[A-Za-z0-9._:-]{1,128}$/;
export class AuthorityDenied extends Error {
  constructor() { super('authority_denied'); this.name = 'AuthorityDenied'; }
}
function validate(scope, mode, work) {
  if (!scope || typeof work !== 'function') throw new AuthorityDenied();
  const { workspace, principal: actor, capability } = scope;
  if (typeof workspace !== 'string' || workspace.length !== 36 || !uuid.test(workspace)
    || typeof actor !== 'string' || !actor.length || actor.length > 128 || /[^A-Za-z0-9._:-]/.test(actor) || !principal.test(actor)
    || !capabilities.has(capability) || (mode !== 'read' && !['simulate', 'retire'].includes(capability))) throw new AuthorityDenied();
  return [workspace, actor, capability];
}
const clean = `coalesce(current_setting('gf.workspace_id', true), '') = ''
  AND coalesce(current_setting('gf.principal_id', true), '') = ''
  AND coalesce(current_setting('gf.capability', true), '') = ''`;
const guard = (writing, role) => `SELECT current_user::text AS role, (${clean}) AS clean,
  CASE WHEN current_user = '${role}' AND (${clean})
  THEN gf_lab.${writing ? 'auth_lock_write' : 'auth_check'}($1::uuid, $2::text, $3::text)
  ELSE false END AS allowed`;
const contextSql = `SELECT set_config('gf.workspace_id', $1, true) AS workspace,
  set_config('gf.principal_id', $2, true) AS principal,
  set_config('gf.capability', $3, true) AS capability`;
function expectCommand(result, expected) {
  if (result?.command !== expected) throw new Error('transaction_protocol_invalid');
}
async function scoped(pool, scope, work, mode) {
  const writing = mode === 'write';
  const role = mode === 'read' ? 'gf_lab_reader' : 'gf_lab_writer';
  const args = validate(scope, mode, work); // copiar antes del primer await
  const client = await pool.connect();
  let destroy = true, broken = false, begun = false, cleanSession = false, committing = false;
  const onError = () => { broken = true; };
  client.on('error', onError);
  try {
    expectCommand(await client.query(writing ? 'BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE'
      : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'), 'BEGIN');
    begun = true;
    const check = await client.query(guard(writing, role), args);
    const row = check.rows?.length === 1 ? check.rows[0] : null;
    if (row?.role !== role || row.clean !== true)
      throw new Error('authority_connection_context_invalid');
    cleanSession = true;
    if (row.allowed !== true) throw new AuthorityDenied();
    const ctx = await client.query(contextSql, args);
    const installed = ctx.rows?.length === 1 ? ctx.rows[0] : null;
    if (!installed || installed.workspace !== args[0] || installed.principal !== args[1] || installed.capability !== args[2]) {
      cleanSession = false;
      throw new Error('authority_connection_context_invalid');
    }
    // Callback interno: esperar todas las consultas; no BEGIN/COMMIT/ROLLBACK,
    // SET ROLE, SET de sesión, ni retener el cliente fuera de esta llamada.
    const result = await work(client);
    if (broken) throw new Error('authority_connection_lost');
    committing = true;
    const final = await client.query('COMMIT');
    if (final?.command === 'ROLLBACK') {
      // PostgreSQL confirma rollback si COMMIT encuentra una transacción abortada.
      committing = false; begun = false;
      destroy = broken;
      throw new Error('transaction_rolled_back');
    }
    expectCommand(final, 'COMMIT');
    if (broken) throw new Error('authority_connection_lost');
    destroy = false;
    return result;
  } catch (error) {
    if (committing) {
      // No reintentar ni intentar deducir el resultado económico del socket.
      if (writing) throw new CommitOutcomeUnknown();
      throw error;
    }
    if (begun && !broken) {
      try {
        expectCommand(await client.query('ROLLBACK'), 'ROLLBACK');
        destroy = broken || !cleanSession;
      } catch { destroy = true; }
    }
    throw error;
  } finally {
    client.removeListener('error', onError);
    client.release(destroy || broken);
  }
}
export const withAuthorizedRead = (pool, scope, work) => scoped(pool, scope, work, 'read');
export const withAuthorizedWrite = (pool, scope, work) => scoped(pool, scope, work, 'write');
// Snapshot inicial del escritor: mismo login, sólo lectura y sin locks de autoridad.
export const withAuthorizedPreparation = (pool, scope, work) => scoped(pool, scope, work, 'prepare');
