// Primitivas de intercambio comunes; cada perfil conserva su propio esquema.
import { createHash } from 'node:crypto';
import { OPERATING_LIMITS, ContractError, array, record, quantity, requireBudget, requireValid } from './model.mjs';
export const MAX_MESSAGE_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL = BigInt(OPERATING_LIMITS.sources) * ((1n << 256n) - 1n);
export const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export const byId = (a, b) => compare(a.id, b.id);
export const byPair = (a, b) => compare(a.sourceId, b.sourceId) || compare(a.demandId, b.demandId);

export function identity(id) {
  requireValid(typeof id === 'string' && id.length > 0 && id.isWellFormed(), 'identidad Unicode inválida');
  requireBudget(id.length <= OPERATING_LIMITS.identityLength, 'longitud de identidad');
  return id;
}

export function decimal(value) {
  return quantity(value, 'cantidad').toString(10);
}

export function integer(value) {
  requireValid(typeof value === 'string', 'cantidad JSON debe ser cadena decimal');
  requireBudget(value.length <= MAX_TOTAL.toString().length, 'longitud decimal');
  requireValid(/^(?:0|[1-9][0-9]*)$/.test(value) && !/\s/.test(value), 'decimal no canónico');
  const result = BigInt(value);
  requireBudget(result <= MAX_TOTAL, 'magnitud decimal');
  return result;
}

export function boundedArray(value, max, label) {
  const entries = array(value, label);
  requireBudget(entries.length <= max, label);
  return entries;
}

export function textEnvelope(version, kind, payload) {
  const text = JSON.stringify({ version, kind, ...payload });
  requireBudget(Buffer.byteLength(text, 'utf8') <= MAX_MESSAGE_BYTES, 'tamaño del mensaje');
  return text;
}

export function parseEnvelope(version, text, kind, fields) {
  requireValid(typeof text === 'string', 'se esperaba texto JSON');
  requireBudget(text.length <= MAX_MESSAGE_BYTES && Buffer.byteLength(text, 'utf8') <= MAX_MESSAGE_BYTES,
    'tamaño del mensaje');
  requireValid(text.isWellFormed(), 'texto Unicode inválido');
  let envelope;
  try { envelope = JSON.parse(text); } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new ContractError('InvalidInput', 'JSON inválido');
  }
  record(envelope, ['version', 'kind', ...fields], 'mensaje');
  if (envelope.version !== version) throw new ContractError('Unsupported', 'versión de intercambio no soportada');
  requireValid(envelope.kind === kind, 'tipo de mensaje incorrecto');
  return envelope;
}

export function readAmounts(entries, field, max, unknownStatus = 'InvalidInput') {
  return boundedArray(entries, max, 'cantidades').map(entry => {
    record(entry, ['id', field], 'cantidad', unknownStatus);
    return { id: identity(entry.id), [field]: integer(entry[field]) };
  });
}

export function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}
