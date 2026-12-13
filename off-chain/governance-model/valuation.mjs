// GF-CORE-03C: hechos hipotéticos; no concede facultades ni efectúa pagos.
export const VALUATION_API_VERSION = 'governance-valuation/v1';
const MAX = (1n << 256n) - 1n;
const uint = n => typeof n === 'bigint' && n >= 0n && n <= MAX;
const pos = n => uint(n) && n > 0n;
const id = s => typeof s === 'string' && s.length > 0 && s.length <= 128 && !/[^A-Za-z0-9._:-]/.test(s);
const shape = (o, ks) => o !== null && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype && Reflect.ownKeys(o).length === ks.length && ks.every(k => {const d = Object.getOwnPropertyDescriptor(o,k); return d?.enumerable && 'value' in d;});
const scope = ['scenarioId','projectId','unitId'];
const identity = [...scope,'needId','categoryId','beneficiaryId','recipientId','valuationAuthorityId','authorizationAuthorityId','coverage','mode'];
const vk = ['version','evidenceId','amount','validFrom','validUntil'];
const ak = [...scope,'needId','version','evidenceId','valuationVersion','valuationEvidenceId','limit','validFrom','validUntil'];
const eq = (a,b,ks) => ks.every(k => a[k] === b[k]);
const window = o => uint(o.validFrom) && uint(o.validUntil) && o.validFrom < o.validUntil;
const active = (o, at) => o.validFrom <= at && at < o.validUntil;
const context = c => shape(c,[...scope,'at']) && scope.every(k=>id(c[k])) && uint(c.at);
const versioned = o => pos(o.version) && id(o.evidenceId) && window(o);
const valuation = v => shape(v,vk) && versioned(v) && uint(v.amount);
const authorization = a => shape(a,ak) && [...scope,'needId','valuationEvidenceId'].every(k=>id(a[k])) && versioned(a) && pos(a.valuationVersion) && uint(a.limit);
const invalid = reason => ({status:'Invalid',reason,effectiveAuthorization:false});
const minus = (a,b) => a>b?a-b:0n;
function valid(n,c) {
  if (!context(c) || !shape(n,[...identity,'paid','valuation','authorization']) || !identity.filter(k=>!['coverage','mode'].includes(k)).every(k=>id(n[k])) || n.mode!=='Hypothetical' || !['PARTIAL_ALLOWED','FULL_REQUIRED'].includes(n.coverage) || !eq(n,c,scope) || !uint(n.paid) || !valuation(n.valuation) || !authorization(n.authorization) || !eq(n,n.authorization,[...scope,'needId'])) return false;
  const a=n.authorization,v=n.valuation;
  return a.valuationVersion<=v.version && (a.valuationVersion!==v.version || a.valuationEvidenceId===v.evidenceId);
}
// El residual económico nunca se sustituye por el residual autorizado.
export function evaluateNeed(n,c) {
  if (!valid(n,c)) return invalid('need_or_context');
  const v=n.valuation,a=n.authorization;
  const demand=minus(v.amount,n.paid), excess=minus(n.paid,v.amount);
  const authorizationRemaining=minus(a.limit,n.paid), authorizationExcess=minus(n.paid,a.limit);
  const valuationActive=active(v,c.at), authorizationActive=active(a,c.at);
  const bound=a.valuationVersion===v.version && a.valuationEvidenceId===v.evidenceId;
  const compatible=valuationActive && authorizationActive && bound;
  const candidate=compatible?(demand<authorizationRemaining?demand:authorizationRemaining):0n;
  const fullCapacityPossible=compatible && candidate===demand && demand>0n;
  const capacity=n.coverage==='FULL_REQUIRED' && !fullCapacityPossible?0n:candidate;
  return {status:'Evaluated',needId:n.needId,categoryId:n.categoryId,coverage:n.coverage,valuationVersion:v.version,authorizationVersion:a.version,demand,excess,authorizationRemaining,authorizationExcess,valuationActive,authorizationActive,authorizationBound:bound,capacity,fullCapacityPossible,effectiveAuthorization:false};
}
function sameNeed(b,a,c) {return valid(b,c) && valid(a,c) && eq(b,a,identity) && b.paid===a.paid;}
// Este corte sólo sustituye versiones vigentes, desde el instante explícito,
// sin prorrogar vigencia. La aplicación conserva el registro anterior.
function successor(b,a,at) {return b.version<MAX && a.version===b.version+1n && a.evidenceId!==b.evidenceId && active(b,at) && a.validFrom===at && a.validUntil<=b.validUntil;}
export function checkValuationRevision(before,after,c) {
  if (!sameNeed(before,after,c) || !eq(before.authorization,after.authorization,ak) || !successor(before.valuation,after.valuation,c.at)) return invalid('valuation_revision');
  return {status:'StructurallyConsistent',needId:after.needId,version:after.valuation.version,effectiveAuthorization:false};
}
export function checkAuthorizationRevision(before,after,c) {
  if (!sameNeed(before,after,c) || !eq(before.valuation,after.valuation,vk) || !successor(before.authorization,after.authorization,c.at) || !active(after.valuation,c.at) || after.authorization.valuationVersion!==after.valuation.version || after.authorization.valuationEvidenceId!==after.valuation.evidenceId) return invalid('authorization_revision');
  return {status:'StructurallyConsistent',needId:after.needId,version:after.authorization.version,effectiveAuthorization:false};
}
