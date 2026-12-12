import { performance } from 'node:perf_hooks';
import { sha256Hex } from './experiment-serialization.mjs';

const CBOR_HEX = /^(?:[0-9a-f]{2})+$/i;
const CANDIDATE_FIELDS = ['tx', 'cbor', 'txHex', 'unsignedCbor'];

function candidateCbors(args) {
  const candidates = args.flatMap(arg => {
    if (typeof arg === 'string') return [arg];
    if (arg && typeof arg === 'object') {
      return CANDIDATE_FIELDS.map(field => arg[field]);
    }
    return [];
  });
  return [...new Set(candidates.filter(value =>
    typeof value === 'string' && value.length >= 100 && CBOR_HEX.test(value)
  ))];
}

function elapsedMs(start) {
  return +(performance.now() - start).toFixed(3);
}

// Instrumentación experimental: no construye, firma ni envía transacciones.
// Cada driver conserva su serializador, diagnóstico y política de persistencia.
export function instrumentBuilder(builder, record, {
  stringify,
  describeError,
  afterEvaluation,
}) {
  const evaluate = builder.evaluate;
  const serialize = builder.serialize;
  if (typeof evaluate !== 'function' || typeof serialize !== 'function') {
    throw new Error('Instrumentación no disponible');
  }

  Object.defineProperty(builder, 'serialize', {
    value: function (...args) {
      const start = performance.now();
      const result = serialize.apply(this, args);
      if (typeof result === 'string' && CBOR_HEX.test(result)) {
        record.serializationCalls.push({
          index: record.serializationCalls.length,
          bytes: result.length / 2,
          sha256: sha256Hex(Buffer.from(result, 'hex')),
          elapsedMs: elapsedMs(start),
          cbor: result,
        });
      }
      return result;
    },
  });

  Object.defineProperty(builder, 'evaluate', {
    value: async function (...args) {
      const start = performance.now();
      const entry = { candidateCbors: candidateCbors(args) };
      record.evaluatorCalls.push(entry);
      try {
        const result = await evaluate.apply(this, args);
        entry.status = 'returned';
        entry.result = JSON.parse(stringify(result));
        return result;
      } catch (error) {
        entry.status = 'error';
        entry.error = describeError(error);
        throw error;
      } finally {
        entry.elapsedMs = elapsedMs(start);
        if (afterEvaluation) afterEvaluation();
      }
    },
  });
}
