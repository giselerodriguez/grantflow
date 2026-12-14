// Solo la proyección de lectura requerida por 07B1. No recrea reglas financieras.
export type Obj = Record<string, unknown>;
export type WireAmount = { $bigint: string };
export type ScenarioInfo = {
  id: string; label: string; head: string; root: string; operationCount: number;
};
export type ScenarioView = {
  info: ScenarioInfo; profile: 'nominal-absolute/v1'; projectId: string;
  unitId: string; phase: 'Open' | 'Closing' | 'Closed'; snapshotId: string;
  totals: { capital: WireAmount; disbursed: WireAmount; returned: WireAmount; remaining: WireAmount };
  economicDemand: WireAmount; historicalExcess: WireAmount;
  counts: { needs: number; agreements: number; commitments: number };
};
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(v);
export const isDigest = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
export function object(v: unknown): Obj {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw Error('Respuesta inválida del servidor');
  return v as Obj;
}
function string(v: unknown): string {
  if (typeof v !== 'string' || !v.length) throw Error('Texto inválido del servidor');
  return v;
}
function count(v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw Error('Contador inválido');
  return v;
}
function length(v: unknown): number {
  if (!Array.isArray(v)) throw Error('Colección inválida');
  return v.length;
}
export function amount(v: unknown): WireAmount {
  const o = object(v);
  if (Object.keys(o).length !== 1 || !Object.hasOwn(o, '$bigint') || typeof o.$bigint !== 'string' || !/^(0|[1-9][0-9]{0,309})$/.test(o.$bigint)) throw Error('Importe inválido del servidor');
  return { $bigint: o.$bigint };
}
export function info(v: unknown): ScenarioInfo {
  const o = object(v);
  if (!isId(o.id) || !isDigest(o.head) || !isDigest(o.root) || o.mode !== 'Hypothetical' || o.effectiveAuthorization !== false) throw Error('Identidad o modalidad inválida');
  return { id: o.id, label: string(o.label), head: o.head, root: o.root, operationCount: count(o.operationCount) };
}
export function view(v: unknown, expectedId: string): ScenarioView {
  const o = object(v), i = info(o.info), p = object(o.project), s = object(p.snapshot), c = object(s.context), project = object(s.project), t = object(p.totals);
  const phase = project.phase;
  if (i.id !== expectedId || o.effectiveAuthorization !== false || p.mode !== 'Hypothetical' || p.effectiveAuthorization !== false || p.profile !== 'nominal-absolute/v1' || (phase !== 'Open' && phase !== 'Closing' && phase !== 'Closed')) throw Error('Vista fuera del perfil hipotético');
  return { info: i, profile: p.profile, projectId: string(c.projectId), unitId: string(c.unitId), phase, snapshotId: string(s.snapshotId),
    totals: { capital: amount(t.capital), disbursed: amount(t.disbursed), returned: amount(t.returned), remaining: amount(t.remaining) },
    economicDemand: amount(p.economicDemand), historicalExcess: amount(p.historicalExcess), counts: { needs: length(s.needs), agreements: length(s.agreements), commitments: length(s.commitments) } };
}
export function formatAmount(v: WireAmount, unit: string): string {
  const n = BigInt(amount(v).$bigint);
  if (unit !== 'ARS-centavo') return `${n.toLocaleString('es-AR')} ${unit}`;
  return `$\u00a0${(n / 100n).toLocaleString('es-AR')},${String(n % 100n).padStart(2, '0')}`;
}
