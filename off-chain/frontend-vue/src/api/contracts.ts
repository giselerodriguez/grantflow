// Proyección de lectura de la API. No concede facultades ni recrea reglas financieras.
export type Obj = Record<string, unknown>;
export type WireAmount = { $bigint: string };
export type ScenarioInfo = {
  id: string; label: string; head: string; root: string; operationCount: number;
  parent: { id: string; head: string; operationCount: number } | null;
};
export type ParticipantRole = 'Financiador' | 'Beneficiario' | 'Destinatario' | 'Autoridad de valoración' | 'Autoridad de autorización' | 'Titular de devolución';
export type Participant = { id: string; roles: { role: ParticipantRole; scopes: string[] }[] };
export type NeedSummary = { id: string; valuation: WireAmount; paid: WireAmount };
export type ScenarioView = {
  info: ScenarioInfo; profile: 'nominal-absolute/v1'; projectId: string;
  unitId: string; phase: 'Open' | 'Closing' | 'Closed'; snapshotId: string;
  totals: { capital: WireAmount; disbursed: WireAmount; returned: WireAmount; remaining: WireAmount };
  economicDemand: WireAmount; historicalExcess: WireAmount;
  budget: WireAmount; needs: NeedSummary[]; participants: Participant[];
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
function rows(v: unknown, max: number): Obj[] {
  if (!Array.isArray(v) || v.length > max) throw Error('Colección inválida');
  return v.map(object);
}
function identifier(v: unknown): string {
  if (!isId(v)) throw Error('Identificador inválido del servidor');
  return v;
}
function unique(rows: Obj[], field: string) {
  if (new Set(rows.map(r => identifier(r[field]))).size !== rows.length) throw Error('Identidad duplicada');
}
const integer = (v: WireAmount) => BigInt(v.$bigint);
const wire = (v: bigint): WireAmount => ({ $bigint: v.toString() });
// Solo proporciones de dibujo; nunca se usan para liquidaciones ni se convierten importes a Number.
export function chartShare(part: WireAmount, total: WireAmount): number {
  const p = integer(amount(part)), t = integer(amount(total));
  return t === 0n ? 0 : Number((p > t ? t : p) * 1000n / t);
}
export function capitalSegments(totals: ScenarioView['totals']) {
  const first = chartShare(totals.disbursed, totals.capital);
  const second = chartShare(wire(integer(totals.disbursed) + integer(totals.returned)), totals.capital);
  return { disbursed: first, returned: second - first, remaining: integer(totals.capital) === 0n ? 0 : 1000 - second };
}
export function amount(v: unknown): WireAmount {
  const o = object(v);
  if (Object.keys(o).length !== 1 || !Object.hasOwn(o, '$bigint') || typeof o.$bigint !== 'string' || !/^(0|[1-9][0-9]{0,309})$/.test(o.$bigint)) throw Error('Importe inválido del servidor');
  return { $bigint: o.$bigint };
}
export function info(v: unknown): ScenarioInfo {
  const o = object(v);
  if (!isId(o.id) || !isDigest(o.head) || !isDigest(o.root) || o.mode !== 'Hypothetical' || o.effectiveAuthorization !== false) throw Error('Identidad o modalidad inválida');
  const operationCount = count(o.operationCount);
  let parent: ScenarioInfo['parent'] = null;
  if (o.parent !== null) {
    const p = object(o.parent);
    if (!isId(p.id) || p.id === o.id || !isDigest(p.head) || count(p.operationCount) > operationCount) throw Error('Origen de bifurcación inválido');
    parent = { id: p.id, head: p.head, operationCount: count(p.operationCount) };
  }
  return { id: o.id, label: string(o.label), head: o.head, root: o.root, operationCount, parent };
}
export function view(v: unknown, expectedId: string): ScenarioView {
  const o = object(v), i = info(o.info), p = object(o.project), s = object(p.snapshot), c = object(s.context), project = object(s.project), t = object(p.totals);
  const phase = project.phase;
  if (i.id !== expectedId || o.effectiveAuthorization !== false || p.mode !== 'Hypothetical' || p.effectiveAuthorization !== false || p.profile !== 'nominal-absolute/v1' || (phase !== 'Open' && phase !== 'Closing' && phase !== 'Closed')) throw Error('Vista fuera del perfil hipotético');
  const agreements = rows(s.agreements, 512), needs = rows(s.needs, 512), commitments = rows(s.commitments, 512);
  unique(agreements, 'agreementId'); unique(needs, 'needId'); unique(commitments, 'commitmentId');
  const participants = new Map<string, Map<ParticipantRole, Set<string>>>();
  function add(id: unknown, role: ParticipantRole, scope: string) {
    const key = identifier(id);
    let roles = participants.get(key);
    if (!roles) { roles = new Map(); participants.set(key, roles); }
    let scopes = roles.get(role);
    if (!scopes) { scopes = new Set(); roles.set(role, scopes); }
    scopes.add(scope);
  }
  for (const a of agreements) add(a.funderId, 'Financiador', `Acuerdo ${identifier(a.agreementId)}`);
  for (const c of commitments) {
    const scope = `Compromiso ${identifier(c.commitmentId)}`;
    add(c.funderId, 'Financiador', scope); add(c.refundOwnerId, 'Titular de devolución', scope);
  }
  let budget = 0n, paid = 0n, pending = 0n, excess = 0n;
  const needRows = needs.map(n => {
    const id = identifier(n.needId), scope = `Necesidad ${id}`;
    add(n.beneficiaryId, 'Beneficiario', scope); add(n.recipientId, 'Destinatario', scope);
    add(n.valuationAuthorityId, 'Autoridad de valoración', scope); add(n.authorizationAuthorityId, 'Autoridad de autorización', scope);
    const valuation = amount(object(n.valuation).amount), payment = amount(n.paid);
    const v = integer(valuation), p = integer(payment);
    budget += v; paid += p;
    if (v >= p) pending += v - p; else excess += p - v;
    return { id, valuation, paid: payment };
  });
  const totals = { capital: amount(t.capital), disbursed: amount(t.disbursed), returned: amount(t.returned), remaining: amount(t.remaining) };
  const economicDemand = amount(p.economicDemand), historicalExcess = amount(p.historicalExcess);
  if (integer(totals.capital) !== integer(totals.disbursed) + integer(totals.returned) + integer(totals.remaining) || paid !== integer(totals.disbursed) || pending !== integer(economicDemand) || excess !== integer(historicalExcess)) throw Error('Totales de lectura inconsistentes');
  return { info: i, profile: p.profile, projectId: string(c.projectId), unitId: string(c.unitId), phase, snapshotId: string(s.snapshotId), totals,
    economicDemand, historicalExcess, budget: wire(budget), needs: needRows,
    participants: [...participants].map(([id, roles]) => ({ id, roles: [...roles].map(([role, scopes]) => ({role, scopes: [...scopes]})) })),
    counts: { needs: needs.length, agreements: agreements.length, commitments: commitments.length } };
}
export function formatAmount(v: WireAmount, unit: string): string {
  const n = BigInt(amount(v).$bigint);
  if (unit !== 'ARS-centavo') return `${n.toLocaleString('es-AR')} ${unit}`;
  return `$\u00a0${(n / 100n).toLocaleString('es-AR')},${String(n % 100n).padStart(2, '0')}`;
}
