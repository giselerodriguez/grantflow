// Verificación de integridad del archivo wire, compartida por los dos clientes.
// No ejecuta AE/GM/SP ni acredita firmas, autoridad o semántica del replay.
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_INTEGER = (1n << 1024n) - 1n;
const encoder = new TextEncoder();
const kinds = new Set(['CommitFunds', 'Settlement', 'Revision', 'BeginClosing', 'RetireCommitment', 'FinishClosing']);
const digestShape = x => typeof x === 'string' && x.length === 64 && !/[^0-9a-f]/.test(x);
const snapshotShape = x => typeof x === 'string' && x.length === 70 && x.startsWith('spref-') && digestShape(x.slice(6));
function requireCondition(ok) {
  if (!ok) throw Error('Archivo o instantánea incompatible. Actualizá el escenario.');
}
function record(x) {
  requireCondition(x !== null && typeof x === 'object' && !Array.isArray(x));
  return x;
}
function exact(x, keys) {
  const o = record(x);
  requireCondition(Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k)));
  return o;
}
function signed(x) {
  const o = exact(x, ['$bigint']);
  const s = o.$bigint;
  requireCondition(typeof s === 'string' && s.length <= 310 && /^(0|-?[1-9][0-9]*)$/.test(s) && !/[^0-9-]/.test(s));
  const n = BigInt(s);
  requireCondition(n >= -MAX_INTEGER && n <= MAX_INTEGER);
  return n;
}
function instant(x) {
  const n = signed(x);
  requireCondition(n >= 0n && n < (1n << 256n));
  return n;
}
// Solo datos wire JSON. Orden y límites compatibles con el codec del laboratorio.
export function canonicalWire(value) {
  let nodes = 0;
  function walk(x, depth) {
    requireCondition(++nodes <= 1_000_000 && depth <= 48);
    if (x === null || typeof x === 'string' || typeof x === 'boolean') return x;
    if (typeof x === 'number') {
      requireCondition(Number.isSafeInteger(x) && !Object.is(x, -0));
      return x;
    }
    if (Array.isArray(x)) return x.map(v => walk(v, depth + 1));
    const o = record(x), keys = Object.keys(o).sort();
    requireCondition(!keys.some(k => ['__proto__', 'constructor', 'prototype'].includes(k)));
    if (Object.hasOwn(o, '$bigint')) { signed(o); return o; }
    return Object.fromEntries(keys.map(k => [k, walk(o[k], depth + 1)]));
  }
  return JSON.stringify(walk(value, 0));
}
async function hash(domain, value) {
  const bytes = encoder.encode(canonicalWire([domain, value]));
  requireCondition(bytes.length <= MAX_BYTES);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
}
// El hash se obtiene de la proyección wire completa observada, no de un hash declarado por la respuesta.
export const observedProjectDigest = project => hash('grantflow/scenario-view/v1', project);
const same = (a, b) => canonicalWire(a) === canonicalWire(b);
export async function verifyArchive(archive, digest, source) {
  requireCondition(typeof archive === 'string' && archive.length <= MAX_BYTES && encoder.encode(archive).length <= MAX_BYTES && digestShape(digest));
  const envelope = exact(JSON.parse(archive), ['body', 'archiveDigest']);
  const b = exact(envelope.body, ['identity', 'metadata', 'parent', 'genesis', 'root', 'entries', 'head', 'snapshotId', 'viewDigest']);
  const m = exact(b.metadata, ['id', 'label']), expected = source.info;
  requireCondition(envelope.archiveDigest === digest && canonicalWire(envelope) === archive && digestShape(source.viewDigest) && b.viewDigest === source.viewDigest);
  requireCondition(m.id === expected.id && m.label === expected.label && b.root === expected.root && b.head === expected.head && b.snapshotId === source.snapshotId && same(b.parent, expected.parent));
  requireCondition(Array.isArray(b.entries) && b.entries.length === expected.operationCount && b.entries.length <= 2048);
  const genesis = record(b.genesis), context = record(genesis.context);
  requireCondition(genesis.mode === 'Hypothetical' && genesis.profile === source.profile && context.projectId === source.projectId && context.scenarioId === source.context.scenarioId && context.unitId === source.unitId);
  requireCondition(await hash('grantflow/scenario-archive/v1', b) === digest);
  const first = b.entries[0];
  const initialSnapshot = first ? record(record(record(first).operation).command).expectedSnapshotId : source.snapshotId;
  requireCondition(snapshotShape(initialSnapshot) && await hash('grantflow/scenario-genesis/v1', {identity: b.identity, genesis, snapshotId: initialSnapshot}) === expected.root);
  let previous = expected.root, previousSnapshot = initialSnapshot, last = instant(context.at);
  const entries = [];
  for (const raw of b.entries) {
    const e = exact(raw, ['operation', 'head', 'snapshotId']);
    const operation = record(e.operation), command = record(operation.command);
    const {kind} = operation, {head, snapshotId} = e, at = instant(command.at);
    requireCondition(kinds.has(kind) && digestShape(head) && snapshotShape(snapshotId) && at >= last && command.mode === 'Hypothetical' && command.projectId === source.projectId && command.scenarioId === source.context.scenarioId && command.unitId === source.unitId && command.expectedSnapshotId === previousSnapshot);
    requireCondition(await hash('grantflow/scenario-step/v1', {previous, operation, snapshotId}) === head);
    entries.push({index: entries.length + 1, kind, at: command.at, head, snapshotId, operation});
    previous = head;
    previousSnapshot = snapshotId;
    last = at;
  }
  requireCondition(previous === expected.head && previousSnapshot === source.snapshotId && last === instant(source.context.at));
  if (expected.parent) {
    const parentHead = expected.parent.operationCount === 0 ? expected.root : entries[expected.parent.operationCount - 1]?.head;
    requireCondition(parentHead === expected.parent.head);
  }
  // La vista coincide con la observación; la semántica del replay se comprueba en importScenario.
  return {entries, digest, archive};
}
