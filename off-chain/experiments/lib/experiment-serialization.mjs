import { createHash } from 'node:crypto';

// Integridad de archivos y evidencias; no usar para identidades del protocolo.
export function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

export function utf8Hex(text) {
  return Buffer.from(text, 'utf8').toString('hex');
}

function replaceBigInt(_key, value) {
  return typeof value === 'bigint' ? String(value) : value;
}

function replaceBigIntAndMap(key, value) {
  if (value instanceof Map) {
    return Object.fromEntries(value);
  }
  return replaceBigInt(key, value);
}

// Comparación JSON histórica: conserva el orden de las propiedades.
// No constituye una canonicalización criptográfica.
export function stringifyBigInts(value) {
  return JSON.stringify(value, replaceBigInt);
}

// Algunos informes históricos no convierten Map a objetos.
export function stringifyBigIntReport(value) {
  return JSON.stringify(value, replaceBigInt, 2) + '\n';
}

export function stringifyMapReport(value) {
  return JSON.stringify(value, replaceBigIntAndMap, 2) + '\n';
}
