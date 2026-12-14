// Proyección de lectura de la API. No concede facultades ni recrea reglas financieras.
export type Obj = Record<string, unknown>;
export type WireAmount = { $bigint: string };
export type ScenarioInfo = {
  id: string; label: string; head: string; root: string; operationCount: number;
  parent: { id: string; head: string; operationCount: number } | null;
};
export type ParticipantRole = 'Financiador' | 'Beneficiario' | 'Destinatario' | 'Autoridad de valoración' | 'Autoridad de autorización' | 'Titular de devolución';
export type Participant = { id: string; roles: { role: ParticipantRole; scopes: string[] }[] };
export type Scope = { scenarioId: string; projectId: string; unitId: string };
export type Window = { validFrom: WireAmount; validUntil: WireAmount };
export type Version = Window & { version: WireAmount; evidenceId: string };
export type Valuation = Version & { amount: WireAmount };
export type Authorization = Scope & Version & { needId: string; valuationVersion: WireAmount; valuationEvidenceId: string; limit: WireAmount };
export type CategoryLimit = { categoryId: string; limit: WireAmount; spent: WireAmount };
export type NeedLimit = CategoryLimit & { needId: string };
export type Agreement = Scope & Version & { agreementId: string; funderId: string; totalLimit: WireAmount; spent: WireAmount; categories: CategoryLimit[]; needs: NeedLimit[] };
export type Commitment = Window & { commitmentId: string; agreementId: string; funderId: string; refundOwnerId: string; status: 'Live' | 'Retired'; capital: WireAmount; disbursed: WireAmount; returned: WireAmount; remaining: WireAmount };
export type NeedSummary = { id: string; valuation: WireAmount; paid: WireAmount; categoryId: string; beneficiaryId: string; recipientId: string; coverage: 'PARTIAL_ALLOWED' | 'FULL_REQUIRED'; valuationRecord: Valuation; authorization: Authorization; valuationAuthorityId: string; authorizationAuthorityId: string };
export type FinancialContext = Scope & { at: WireAmount };
export type ScenarioView = {
  info: ScenarioInfo; profile: 'nominal-absolute/v1'; projectId: string;
  unitId: string; phase: 'Open' | 'Closing' | 'Closed'; snapshotId: string;
  totals: { capital: WireAmount; disbursed: WireAmount; returned: WireAmount; remaining: WireAmount };
  economicDemand: WireAmount; historicalExcess: WireAmount;
  budget: WireAmount; needs: NeedSummary[]; participants: Participant[];
  context: FinancialContext; projectWindow: Window; agreements: Agreement[]; commitments: Commitment[];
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
  if (operationCount > 2048 || (operationCount === 0 && o.head !== o.root)) throw Error('Identidad de historial inconsistente');
  let parent: ScenarioInfo['parent'] = null;
  if (o.parent !== null) {
    const p = object(o.parent);
    if (!isId(p.id) || p.id === o.id || !isDigest(p.head) || count(p.operationCount) > operationCount) throw Error('Origen de bifurcación inválido');
    parent = { id: p.id, head: p.head, operationCount: count(p.operationCount) };
  }
  return { id: o.id, label: string(o.label), head: o.head, root: o.root, operationCount, parent };
}
function scopeOf(o: Obj): Scope { return {scenarioId: identifier(o.scenarioId), projectId: identifier(o.projectId), unitId: identifier(o.unitId)}; }
function windowOf(o: Obj): Window { return {validFrom: amount(o.validFrom), validUntil: amount(o.validUntil)}; }
function versionOf(o: Obj): Version { return {...windowOf(o), version: amount(o.version), evidenceId: identifier(o.evidenceId)}; }
function categoryOf(o: Obj): CategoryLimit { return {categoryId: identifier(o.categoryId), limit: amount(o.limit), spent: amount(o.spent)}; }
export function view(v: unknown, expectedId: string): ScenarioView {
  const o = object(v), i = info(o.info), p = object(o.project), s = object(p.snapshot), c = object(s.context), project = object(s.project), t = object(p.totals);
  const phase = project.phase;
  if (i.id !== expectedId || o.effectiveAuthorization !== false || p.mode !== 'Hypothetical' || p.effectiveAuthorization !== false || p.profile !== 'nominal-absolute/v1' || (phase !== 'Open' && phase !== 'Closing' && phase !== 'Closed')) throw Error('Vista fuera del perfil hipotético');
  const agreements = rows(s.agreements, 512), needs = rows(s.needs, 512), commitments = rows(s.commitments, 512);
  unique(agreements, 'agreementId'); unique(needs, 'needId'); unique(commitments, 'commitmentId');
  const scope = scopeOf(c), context = {...scope, at: amount(c.at)};
  function checkedScope(o: Obj): Scope {
    const actual = scopeOf(o);
    if (actual.scenarioId !== scope.scenarioId || actual.projectId !== scope.projectId || actual.unitId !== scope.unitId) throw Error('Ámbito incompatible');
    return actual;
  }
  checkedScope(project);
  const agreementRows: Agreement[] = agreements.map(a => ({...checkedScope(a), ...versionOf(a), agreementId: identifier(a.agreementId), funderId: identifier(a.funderId), totalLimit: amount(a.totalLimit), spent: amount(a.spent), categories: rows(a.categories,8192).map(categoryOf), needs: rows(a.needs,8192).map(n=>({...categoryOf(n),needId:identifier(n.needId)}))}));
  const commitmentRows: Commitment[] = commitments.map(c => {
    checkedScope(c);
    const status = c.status;
    if (status !== 'Live' && status !== 'Retired') throw Error('Estado de compromiso inválido');
    return {...windowOf(c), commitmentId:identifier(c.commitmentId), agreementId:identifier(c.agreementId), funderId:identifier(c.funderId), refundOwnerId:identifier(c.refundOwnerId), status, capital:amount(c.capital), disbursed:amount(c.disbursed), returned:amount(c.returned), remaining:amount(c.remaining)};
  });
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
  const needRows: NeedSummary[] = needs.map(n => {
    const id = identifier(n.needId), scope = `Necesidad ${id}`;
    add(n.beneficiaryId, 'Beneficiario', scope); add(n.recipientId, 'Destinatario', scope);
    add(n.valuationAuthorityId, 'Autoridad de valoración', scope); add(n.authorizationAuthorityId, 'Autoridad de autorización', scope);
    const valuation = amount(object(n.valuation).amount), payment = amount(n.paid);
    const v = integer(valuation), p = integer(payment);
    budget += v; paid += p;
    if (v >= p) pending += v - p; else excess += p - v;
    checkedScope(n);
    const a = object(n.authorization), vr = object(n.valuation), coverage = n.coverage;
    if (coverage !== 'PARTIAL_ALLOWED' && coverage !== 'FULL_REQUIRED') throw Error('Cobertura inválida');
    const authorization: Authorization = {...checkedScope(a), ...versionOf(a), needId:identifier(a.needId), valuationVersion:amount(a.valuationVersion), valuationEvidenceId:identifier(a.valuationEvidenceId), limit:amount(a.limit)};
    if (authorization.needId !== id) throw Error('Autorización incompatible');
    return { id, valuation, paid: payment, categoryId:identifier(n.categoryId), beneficiaryId:identifier(n.beneficiaryId), recipientId:identifier(n.recipientId), coverage, valuationRecord:{...versionOf(vr), amount:valuation}, authorization, valuationAuthorityId:identifier(n.valuationAuthorityId), authorizationAuthorityId:identifier(n.authorizationAuthorityId) };
  });
  const totals = { capital: amount(t.capital), disbursed: amount(t.disbursed), returned: amount(t.returned), remaining: amount(t.remaining) };
  const economicDemand = amount(p.economicDemand), historicalExcess = amount(p.historicalExcess);
  if (integer(totals.capital) !== integer(totals.disbursed) + integer(totals.returned) + integer(totals.remaining) || paid !== integer(totals.disbursed) || pending !== integer(economicDemand) || excess !== integer(historicalExcess)) throw Error('Totales de lectura inconsistentes');
  // Reconciliación de lectura, no admisibilidad: mapas y una pasada por relación.
  const inconsistent = () => { throw Error('Instantánea financiera inconsistente'); };
  const byAgreement = new Map(agreementRows.map(a => [a.agreementId, a]));
  const byNeed = new Map(needRows.map(n => [n.id, n]));
  const disbursedByAgreement = new Map<string, bigint>(), paidByNeed = new Map<string, bigint>();
  const sums = {capital:0n, disbursed:0n, returned:0n, remaining:0n};
  const balanceFields = ['capital','disbursed','returned','remaining'] as const;
  for (const c of commitmentRows) {
    const a = byAgreement.get(c.agreementId);
    if (!a || a.funderId !== c.funderId || integer(c.capital) !== integer(c.disbursed) + integer(c.returned) + integer(c.remaining) || (c.status === 'Retired' && integer(c.remaining) !== 0n) || (phase === 'Closed' && c.status !== 'Retired')) inconsistent();
    for (const k of balanceFields) sums[k] += integer(c[k]);
    disbursedByAgreement.set(c.agreementId, (disbursedByAgreement.get(c.agreementId) ?? 0n) + integer(c.disbursed));
  }
  if (balanceFields.some(k => sums[k] !== integer(totals[k]))) inconsistent();
  for (const a of agreementRows) {
    const byCategory = new Map(a.categories.map(c => [c.categoryId, c]));
    const seenNeeds = new Set<string>(), categorySpent = new Map<string, bigint>();
    let agreementSpent = 0n;
    if (byCategory.size !== a.categories.length) inconsistent();
    for (const n of a.needs) {
      const q = integer(n.spent);
      if (seenNeeds.has(n.needId) || !byCategory.has(n.categoryId) || byNeed.get(n.needId)?.categoryId !== n.categoryId) inconsistent();
      seenNeeds.add(n.needId); agreementSpent += q;
      categorySpent.set(n.categoryId, (categorySpent.get(n.categoryId) ?? 0n) + q);
      paidByNeed.set(n.needId, (paidByNeed.get(n.needId) ?? 0n) + q);
    }
    if (agreementSpent !== integer(a.spent) || agreementSpent !== (disbursedByAgreement.get(a.agreementId) ?? 0n) || a.categories.some(c => integer(c.spent) !== (categorySpent.get(c.categoryId) ?? 0n))) inconsistent();
  }
  if (needRows.some(n => integer(n.paid) !== (paidByNeed.get(n.id) ?? 0n)) || typeof s.snapshotId !== 'string' || !/^spref-[a-f0-9]{64}$/.test(s.snapshotId)) inconsistent();
  return { info: i, profile: p.profile, projectId: string(c.projectId), unitId: string(c.unitId), phase, snapshotId: string(s.snapshotId), totals,
    economicDemand, historicalExcess, budget: wire(budget), needs: needRows, context, projectWindow:windowOf(project), agreements:agreementRows, commitments:commitmentRows,
    participants: [...participants].map(([id, roles]) => ({ id, roles: [...roles].map(([role, scopes]) => ({role, scopes: [...scopes]})) })),
    counts: { needs: needs.length, agreements: agreements.length, commitments: commitments.length } };
}
export function formatAmount(v: WireAmount, unit: string): string {
  const n = BigInt(amount(v).$bigint);
  if (unit !== 'ARS-centavo') return `${n.toLocaleString('es-AR')} ${unit}`;
  return `$\u00a0${(n / 100n).toLocaleString('es-AR')},${String(n % 100n).padStart(2, '0')}`;
}
