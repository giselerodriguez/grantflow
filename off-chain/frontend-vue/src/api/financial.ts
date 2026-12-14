// Construcción de comandos de transporte, no predicados de admisibilidad financiera.
import { amount, isId, isDigest, object } from './contracts.ts';
import type { Obj, ScenarioView, WireAmount, Agreement, NeedSummary } from './contracts.ts';
export type RevisionKind = 'Agreement' | 'Valuation' | 'Authorization';
export type RevisionCommand = Obj & { kind: RevisionKind; targetId: string; at: WireAmount; after: Obj & { evidenceId: string } };
export type PreparedRevision = { intentDigest: string; bundleId: string; requiredParties: string[] };
export type Consent = { partyId: string; confirmed: boolean; actorId: string; grantId: string };
const MAX = (1n << 256n) - 1n;
const wire = (n: bigint): WireAmount => ({$bigint: n.toString()});
const integer = (n: WireAmount) => BigInt(amount(n).$bigint);
const fresh = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const identifier = (id: string) => { if (!isId(id)) throw Error('Identificador inválido.'); return id; };
export function parseInteger(text: string): WireAmount {
  if (!/^(0|[1-9][0-9]{0,77})$/.test(text) || BigInt(text) > MAX) throw Error('Ingresá un entero no negativo válido.');
  return wire(BigInt(text));
}
// Pesos sin separadores de miles; coma o punto decimal, máximo dos decimales.
export function parseMoney(text: string): WireAmount {
  if (!/^(0|[1-9][0-9]{0,77})([.,][0-9]{1,2})?$/.test(text)) throw Error('Ingresá pesos sin separadores de miles, con hasta dos decimales.');
  const [whole, fraction = ''] = text.replace(',','.').split('.');
  return parseInteger((BigInt(whole) * 100n + BigInt(fraction.padEnd(2,'0'))).toString());
}
export function displayResidual(limit: WireAmount, consumed: WireAmount): WireAmount {
  const difference=integer(limit)-integer(consumed); return wire(difference>0n?difference:0n);
}
export function moneyInput(v: WireAmount): string {
  const n = integer(v); return `${n / 100n},${String(n % 100n).padStart(2,'0')}`;
}
function base(v: ScenarioView, at: string) {
  if (v.unitId !== 'ARS-centavo') throw Error('Este formulario admite únicamente ARS-centavo.');
  return {...v.context, at:parseInteger(at), mode:'Hypothetical', expectedSnapshotId:v.snapshotId};
}
export function contribution(v: ScenarioView, a: Agreement, input: {at: string; until: string; amount: string; refundOwner: string; confirmed: boolean}): Obj {
  if (!input.confirmed) throw Error('Confirmá la hipótesis de aporte.');
  const b = base(v,input.at);
  return {kind:'CommitFunds', command:{...b, commitmentId:fresh('C'), agreementId:a.agreementId, agreementVersion:a.version, agreementEvidenceId:a.evidenceId, funderId:a.funderId, refundOwnerId:identifier(input.refundOwner), amount:parseMoney(input.amount), validFrom:b.at, validUntil:parseInteger(input.until), hypothesis:{kind:'HypotheticalContribution',id:fresh('H'),actorId:a.funderId}}};
}
export function needRevision(v: ScenarioView, n: NeedSummary, kind: 'Valuation'|'Authorization', at: string, value: string): RevisionCommand {
  const b = base(v,at), old = kind==='Valuation'?n.valuationRecord:n.authorization;
  const successor = {...old,version:parseInteger((integer(old.version)+1n).toString()),evidenceId:fresh('V'),validFrom:b.at};
  const after = kind==='Valuation'?{...successor,amount:parseMoney(value)}:{...successor,limit:parseMoney(value),valuationVersion:n.valuationRecord.version,valuationEvidenceId:n.valuationRecord.evidenceId};
  return {...b,kind,targetId:n.id,after};
}
export type LimitDraft = { total: string; categories: {categoryId:string; value:string}[]; needs: {needId:string; categoryId:string; value:string}[] };
export function agreementDraft(a: Agreement): LimitDraft {
  return {total:moneyInput(a.totalLimit),categories:a.categories.map(c=>({categoryId:c.categoryId,value:moneyInput(c.limit)})),needs:a.needs.map(n=>({needId:n.needId,categoryId:n.categoryId,value:moneyInput(n.limit)}))};
}
export function agreementRevision(v: ScenarioView, a: Agreement, at: string, draft: LimitDraft): RevisionCommand {
  const b = base(v,at), cats = new Map(a.categories.map(c=>[c.categoryId,c.spent])), needs = new Map(a.needs.map(n=>[n.needId,n.spent]));
  const after = {...a,version:parseInteger((integer(a.version)+1n).toString()),evidenceId:fresh('A'),totalLimit:parseMoney(draft.total),categories:draft.categories.map(c=>({categoryId:identifier(c.categoryId),limit:parseMoney(c.value),spent:cats.get(c.categoryId)??wire(0n)})),needs:draft.needs.map(n=>({needId:identifier(n.needId),categoryId:identifier(n.categoryId),limit:parseMoney(n.value),spent:needs.get(n.needId)??wire(0n)}))};
  return {...b,kind:'Agreement',targetId:a.agreementId,after};
}
export function readPrepared(raw: unknown, command: RevisionCommand): PreparedRevision {
  const o = object(raw);
  if (o.status!=='Prepared' || o.effectiveAuthorization!==false || !isDigest(o.intentDigest) || o.bundleId!==command.after.evidenceId || !Array.isArray(o.requiredParties) || !o.requiredParties.length || o.requiredParties.length>512 || !o.requiredParties.every(isId) || new Set(o.requiredParties).size!==o.requiredParties.length) throw Error('Preparación de revisión incompatible.');
  return {intentDigest:o.intentDigest,bundleId:command.after.evidenceId,requiredParties:[...o.requiredParties]};
}
export function revisionOperation(command: RevisionCommand, prepared: PreparedRevision, consents: Consent[]): Obj {
  if (prepared.bundleId!==command.after.evidenceId || consents.length!==prepared.requiredParties.length || consents.some((c,i)=>!c.confirmed || c.partyId!==prepared.requiredParties[i])) throw Error('Falta confirmar un consentimiento hipotético.');
  const evidence = consents.map(c=>command.kind==='Agreement'?{mode:'Hypothetical',evidenceId:fresh('E'),bundleId:prepared.bundleId,grantId:identifier(c.grantId),actorId:identifier(c.actorId),partyId:c.partyId,digest:prepared.intentDigest,validFrom:command.at,validUntil:parseInteger((integer(command.at)+1n).toString())}:{kind:'HypotheticalNeedRevisionConsent',id:fresh('E'),actorId:c.partyId,intentDigest:prepared.intentDigest});
  return {kind:'Revision',command,evidence};
}
