// GF-CORE-03B: consentimiento hipotético sobre revisiones de máximos.
// El snapshot y las evidencias son hechos del escenario, NO credenciales reales.
import {createHash} from 'node:crypto';
import {evaluateAgreement, checkAgreementRevision} from './index.mjs';

export const REVISION_CONSENT_API_VERSION = 'governance-revision-consent/v1';
export const MAX_PARTIES = 512;
const DOMAIN = 'grantflow/hypothetical/agreement-revision/v1';
const MAX = (1n << 256n) - 1n;
const id = s => typeof s === 'string' && s.length > 0 && s.length <= 128 && !/[^A-Za-z0-9._:-]/.test(s);
const uint = n => typeof n === 'bigint' && n >= 0n && n <= MAX;
const shape = (o, keys) => o !== null && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype && Reflect.ownKeys(o).length === keys.length && keys.every(k => {const d = Object.getOwnPropertyDescriptor(o,k); return d?.enumerable && 'value' in d;});
const dense = a => Array.isArray(a) && Object.getPrototypeOf(a) === Array.prototype && a.length <= MAX_PARTIES && Reflect.ownKeys(a).length === a.length+1 && Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable && 'value' in d);
const window = o => uint(o.validFrom) && uint(o.validUntil) && o.validFrom < o.validUntil;
const active = (o,at) => o.validFrom <= at && at < o.validUntil;
const inside = (a,b) => a.validFrom >= b.validFrom && a.validUntil <= b.validUntil;
const invalid = reason => ({status:'Invalid',reason});
const denied = reason => ({status:'Denied',reason});
const scope = ['scenarioId','projectId','unitId','agreementId'];
const match = (a,b,keys) => keys.every(k=>a[k]===b[k]);
const hash = x => createHash('sha256').update(JSON.stringify(x,(_,v)=>typeof v==='bigint'?v.toString():v),'utf8').digest('hex');
// Tuplas posicionales versionadas; las listas conservan el orden exacto.
const agreementTuple = a => [...scope.map(k=>a[k]),a.funderId,a.version,a.evidenceId,a.validFrom,a.validUntil,a.totalLimit,a.spent,a.categories.map(c=>[c.categoryId,c.limit,c.spent]),a.needs.map(n=>[n.needId,n.categoryId,n.limit,n.spent])];
const policyTuple = p => [...scope.map(k=>p[k]),p.policyId,p.version,p.validFrom,p.validUntil,p.requiredParties,p.grants.map(g=>[g.grantId,g.partyId,g.actorId,g.action,g.validFrom,g.validUntil])];

function prepare(snapshot, after) {
  if (!shape(snapshot,['mode','snapshotId','context','agreement','policy']) || snapshot.mode!=='Hypothetical' || !id(snapshot.snapshotId)) return invalid('hypothetical_snapshot');
  const {context:ctx,agreement:before,policy:p}=snapshot;
  // 03A valida toda la forma de ambos acuerdos y el contexto antes de acceder a ellos.
  if (checkAgreementRevision(before,after,ctx).status!=='StructurallyConsistent') return invalid('revision_structure');
  if (!match(before,after,['validFrom','validUntil'])) return {status:'Unsupported',reason:'agreement_window_change'};
  if (evaluateAgreement(before,ctx).status!=='Evaluated') return denied('agreement_window');
  if (!shape(p,[...scope,'policyId','version','validFrom','validUntil','requiredParties','grants']) || !match(p,before,scope) || !id(p.policyId) || !uint(p.version) || p.version===0n || !window(p) || !dense(p.requiredParties) || !dense(p.grants)) return invalid('authority_policy');
  const required=new Set(p.requiredParties);
  if (!p.requiredParties.every(id) || required.size!==p.requiredParties.length || !required.has(before.funderId)) return invalid('required_parties');
  const grants=new Map(), represented=new Set();
  for (const g of p.grants) {
    if (!shape(g,['grantId','partyId','actorId','action','validFrom','validUntil']) || ![g.grantId,g.partyId,g.actorId].every(id) || g.action!=='ReviseAgreementLimits' || !required.has(g.partyId) || !window(g) || !inside(g,p) || grants.has(g.grantId)) return invalid('authority_grant');
    grants.set(g.grantId,g); represented.add(g.partyId);
  }
  if (represented.size!==required.size) return invalid('missing_authority');
  if (!active(p,ctx.at)) return denied('policy_window');
  // at no se firma: los consentimientos son verificables en su intervalo, no sólo al crearlos.
  const digest=hash([DOMAIN,snapshot.snapshotId,policyTuple(p),agreementTuple(before),agreementTuple(after)]);
  return {status:'PreparedHypothetical',digest,required,grants,at:ctx.at,bundleId:after.evidenceId};
}

/** No activa una versión, ni emite evidencias, ni autentica identidades. */
export function prepareRevisionConsent(snapshot, after) {
  const r=prepare(snapshot,after);
  return r.status==='PreparedHypothetical'?{status:r.status,digest:r.digest,bundleId:r.bundleId,requiredParties:[...r.required]}:r;
}

/** Las evidencias se suministran desde el escenario; no son firmas ni permisos reales. */
export function checkHypotheticalRevisionConsent(snapshot, after, evidence) {
  const r=prepare(snapshot,after);
  if (r.status!=='PreparedHypothetical') return r;
  if (!dense(evidence)) return invalid('evidence_collection');
  const parties=new Set(), ids=new Set();
  for (const e of evidence) {
    if (!shape(e,['mode','evidenceId','bundleId','grantId','actorId','partyId','digest','validFrom','validUntil']) || e.mode!=='Hypothetical' || ![e.evidenceId,e.bundleId,e.grantId,e.actorId,e.partyId].every(id) || !window(e) || typeof e.digest!=='string' || !/^[a-f0-9]{64}$/.test(e.digest) || ids.has(e.evidenceId) || parties.has(e.partyId)) return invalid('evidence_shape_or_duplicate');
    const g=r.grants.get(e.grantId);
    if (!g || !match(e,g,['partyId','actorId']) || e.bundleId!==r.bundleId || e.digest!==r.digest || !inside(e,g) || !active(e,r.at)) return denied('consent_scope_content_or_window');
    ids.add(e.evidenceId); parties.add(e.partyId);
  }
  if (parties.size!==r.required.size) return denied('missing_consent');
  return {status:'HypotheticalConsentSatisfied',digest:r.digest,bundleId:r.bundleId,parties:[...r.required],effectiveAuthorization:false};
}
