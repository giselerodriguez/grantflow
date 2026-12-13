// GF-CORE-03A: evaluación pura de máximos acumulados; no concede facultades.
export const GM_API_VERSION = 'governance-agreement/v1';
export const OPERATING_LIMITS = Object.freeze({ scopes: 8192, idLength: 128, quantityBits: 256 });
const MAX = (1n << 256n) - 1n;
const quantity = n => typeof n === 'bigint' && n >= 0n && n <= MAX;
const id = s => typeof s === 'string' && s.length > 0 && s.length <= 128 && !/[^A-Za-z0-9._:-]/.test(s);
const shape = (o, keys) => o !== null && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype && Reflect.ownKeys(o).length === keys.length && keys.every(k => { const d = Object.getOwnPropertyDescriptor(o,k); return d?.enumerable && 'value' in d; });
const dense = a => Array.isArray(a) && Object.getPrototypeOf(a) === Array.prototype && a.length <= OPERATING_LIMITS.scopes && Reflect.ownKeys(a).length === a.length + 1 && Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable && 'value' in d);
const residual = (limit,spent) => limit > spent ? limit-spent : 0n;
const excess = (limit,spent) => spent > limit ? spent-limit : 0n;
const invalid = reason => ({ status:'Invalid', reason });
const fields = ['scenarioId','projectId','unitId','agreementId','funderId','version','evidenceId','validFrom','validUntil','totalLimit','spent','categories','needs'];
const identity = ['scenarioId','projectId','unitId','agreementId','funderId'];
function parse(a) {
  if (!shape(a,fields) || ![...identity,'evidenceId'].every(k=>id(a[k])) || !quantity(a.version) || a.version===0n || !quantity(a.validFrom) || !quantity(a.validUntil) || a.validFrom>=a.validUntil || !quantity(a.totalLimit) || !quantity(a.spent) || !dense(a.categories) || !a.categories.length || !dense(a.needs)) return null;
  const categories = new Map(), needs = new Map(), sums = new Map();
  let total = 0n;
  for (const c of a.categories) {
    if (!shape(c,['categoryId','limit','spent']) || !id(c.categoryId) || !quantity(c.limit) || !quantity(c.spent) || categories.has(c.categoryId)) return null;
    categories.set(c.categoryId,c); sums.set(c.categoryId,0n); total+=c.spent;
  }
  if (total!==a.spent) return null;
  for (const n of a.needs) {
    if (!shape(n,['needId','categoryId','limit','spent']) || !id(n.needId) || !id(n.categoryId) || !quantity(n.limit) || !quantity(n.spent) || needs.has(n.needId) || !categories.has(n.categoryId)) return null;
    needs.set(n.needId,n); sums.set(n.categoryId,sums.get(n.categoryId)+n.spent);
  }
  if ([...categories].some(([k,c])=>sums.get(k)!==c.spent)) return null;
  return {categories,needs};
}
const contextFields = ['scenarioId','projectId','unitId','at'];
function contextValid(ctx) {return shape(ctx,contextFields) && ['scenarioId','projectId','unitId'].every(k=>id(ctx[k])) && quantity(ctx.at);}
function sameContext(a,ctx) {return ['scenarioId','projectId','unitId'].every(k=>a[k]===ctx[k]);}
const capacity = row => ({remaining:residual(row.limit,row.spent),excess:excess(row.limit,row.spent)});
/** Sólo máximos absolutos en cuantos, un proyecto/escenario y un instante explícito. */
export function evaluateAgreement(a,ctx) {
  const parsed = parse(a);
  if (!parsed || !contextValid(ctx) || !sameContext(a,ctx)) return invalid('agreement_or_context');
  if (ctx.at<a.validFrom || ctx.at>=a.validUntil) return {status:'Inactive',reason:'agreement_window'};
  return {status:'Evaluated',agreementId:a.agreementId,version:a.version,
    ...capacity({limit:a.totalLimit,spent:a.spent}),
    categories:a.categories.map(c=>({categoryId:c.categoryId,...capacity(c)})),
    needs:a.needs.map(n=>({needId:n.needId,categoryId:n.categoryId,...capacity(n)}))};
}
/** Compara dos versiones: no las activa, no autentica evidencia ni verifica facultades. */
export function checkAgreementRevision(before,after,ctx) {
  const b = parse(before), a = parse(after);
  if (!b || !a || !contextValid(ctx) || !sameContext(before,ctx) || !sameContext(after,ctx) || !identity.every(k=>before[k]===after[k])) return invalid('agreement_or_context');
  if (after.version!==before.version+1n || after.evidenceId===before.evidenceId || after.spent!==before.spent) return invalid('version_evidence_or_history');
  // Conservar todos los ámbitos previos, incluso agotados. Ampliaciones empiezan en cero.
  for (const [k,c] of b.categories) if (a.categories.get(k)?.spent!==c.spent) return invalid('category_history');
  for (const [k,c] of a.categories) if (!b.categories.has(k) && c.spent!==0n) return invalid('category_history');
  for (const [k,n] of b.needs) {const next=a.needs.get(k); if (!next || next.categoryId!==n.categoryId || next.spent!==n.spent) return invalid('need_history');}
  for (const [k,n] of a.needs) if (!b.needs.has(k) && n.spent!==0n) return invalid('need_history');
  return {status:'StructurallyConsistent',agreementId:after.agreementId,version:after.version};
}
