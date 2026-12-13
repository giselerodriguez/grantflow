// GF-CORE-04A. Estado nominal exclusivamente hipotético; sin adaptadores de pago.
import { createHash } from 'node:crypto';

export const SP_REFERENCE_API_VERSION = 'hypothetical-settlement-reference/v1';
export const OPERATING_LIMITS = Object.freeze({ agreements:512, commitments:512, needs:512, categories:8192, relations:8192, quantityBits:256, idLength:128 });
const limits = OPERATING_LIMITS;
const MAX = (1n << 256n) - 1n;
const scope = ['scenarioId','projectId','unitId'];
const uint = n => typeof n === 'bigint' && n >= 0n && n <= MAX;
const pos = n => uint(n) && n > 0n;
const id = x => typeof x === 'string' && x.length > 0 && x.length <= limits.idLength && !/[^A-Za-z0-9._:-]/.test(x);
const shape = (o, keys) => o !== null && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype && Reflect.ownKeys(o).length === keys.length && keys.every(k => { const d=Object.getOwnPropertyDescriptor(o,k); return d?.enumerable && 'value' in d; });
const dense = (a, n) => Array.isArray(a) && Object.getPrototypeOf(a) === Array.prototype && a.length <= n && Reflect.ownKeys(a).length === a.length+1 && Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable && 'value' in d);
const same = (a,b) => scope.every(k=>a[k]===b[k]);
const window = o => uint(o.validFrom) && uint(o.validUntil) && o.validFrom < o.validUntil;
const active = (o,t) => o.validFrom <= t && t < o.validUntil;
const context = c => shape(c,[...scope,'at']) && scope.every(k=>id(c[k])) && uint(c.at);
const rejected = reason => ({status:'Rejected',reason,effectiveAuthorization:false});
const applied = (state,snapshotId) => ({status:'Applied',state,snapshotId,effectiveAuthorization:false});
const initialVersion = o => o.version===1n && id(o.evidenceId) && window(o);
const assumption = (h,kind,actor) => shape(h,['kind','id','actorId']) && h.kind===kind && id(h.id) && h.actorId===actor;
// Tipado y orden de claves explícitos; se aplica sólo a datos ya admitidos.
// El orden de arrays forma parte de la identidad de esta representación.
function canonical(o) {
  if (typeof o==='bigint') return ['integer',o.toString()];
  if (Array.isArray(o)) return ['array',o.map(canonical)];
  if (o!==null && typeof o==='object') return ['object',Object.keys(o).sort().map(k=>[k,canonical(o[k])])];
  return ['scalar',o];
}
function digest(previous,kind,command) {
  return createHash('sha256').update(JSON.stringify(canonical({domain:SP_REFERENCE_API_VERSION,previous,kind,command}))).digest('hex');
}
function initialNeed(n,c) {
  if (!shape(n,[...scope,'mode','needId','categoryId','beneficiaryId','recipientId','valuationAuthorityId','authorizationAuthorityId','coverage','paid','valuation','authorization']) || !same(n,c) || n.mode!=='Hypothetical' || !['needId','categoryId','beneficiaryId','recipientId','valuationAuthorityId','authorizationAuthorityId'].every(k=>id(n[k])) || !['PARTIAL_ALLOWED','FULL_REQUIRED'].includes(n.coverage) || n.paid!==0n) return false;
  const v=n.valuation,a=n.authorization;
  return shape(v,['version','evidenceId','amount','validFrom','validUntil']) && initialVersion(v) && pos(v.amount) && active(v,c.at) &&
    shape(a,[...scope,'needId','version','evidenceId','valuationVersion','valuationEvidenceId','limit','validFrom','validUntil']) && same(a,c) && a.needId===n.needId && initialVersion(a) && uint(a.limit) && active(a,c.at) && a.valuationVersion===v.version && a.valuationEvidenceId===v.evidenceId;
}
function initialAgreement(a,c,needs) {
  if (!shape(a,[...scope,'agreementId','funderId','version','evidenceId','validFrom','validUntil','totalLimit','spent','categories','needs']) || !same(a,c) || !id(a.agreementId) || !id(a.funderId) || !initialVersion(a) || !active(a,c.at) || !uint(a.totalLimit) || a.spent!==0n || !dense(a.categories,limits.categories) || !a.categories.length || !dense(a.needs,limits.relations)) return false;
  const categories=new Set(), seen=new Set();
  for(const row of a.categories) {
    if (!shape(row,['categoryId','limit','spent']) || !id(row.categoryId) || !uint(row.limit) || row.spent!==0n || categories.has(row.categoryId)) return false;
    categories.add(row.categoryId);
  }
  for(const row of a.needs) {
    if (!shape(row,['needId','categoryId','limit','spent']) || !id(row.needId) || !categories.has(row.categoryId) || !uint(row.limit) || row.spent!==0n || seen.has(row.needId) || needs.get(row.needId)?.categoryId!==row.categoryId) return false;
    seen.add(row.needId);
  }
  return true;
}
function initialState(g) {
  if (!shape(g,['profile','mode','originSnapshotId','context','project','denomination','openerId','hypothesis','agreements','needs'])) return rejected('genesis_shape');
  if (g.profile!=='nominal-absolute/v1' || g.mode!=='Hypothetical') return rejected('profile_or_mode');
  const c=g.context,p=g.project,u=g.denomination;
  if (!context(c) || !id(g.originSnapshotId) || !id(g.openerId) || !assumption(g.hypothesis,'HypotheticalGenesis',g.openerId) || !shape(p,[...scope,'phase','validFrom','validUntil']) || !same(p,c) || p.phase!=='Open' || !window(p) || !active(p,c.at)) return rejected('project_or_hypothesis');
  if (!shape(u,['currencyId','assetId','unitId','Q','p','q']) || !id(u.currencyId) || !id(u.assetId) || u.unitId!==c.unitId || u.Q!==1n || u.p!==1n || u.q!==1n) return rejected('nominal_denomination');
  if (!dense(g.agreements,limits.agreements) || !dense(g.needs,limits.needs)) return rejected('genesis_cardinality_or_shape');
  const needs=new Map(), agreements=new Set();
  for(const n of g.needs) {
    if (!initialNeed(n,c) || needs.has(n.needId)) return rejected('need_or_duplicate');
    needs.set(n.needId,n);
  }
  let categories=0, relations=0;
  for(const a of g.agreements) {
    // Verificar la forma antes de leer subestructuras y acotar el total antes de recorrerlas.
    if (!shape(a,[...scope,'agreementId','funderId','version','evidenceId','validFrom','validUntil','totalLimit','spent','categories','needs']) || !Array.isArray(a.categories) || !Array.isArray(a.needs)) return rejected('agreement_shape');
    categories+=a.categories.length; relations+=a.needs.length;
    if(categories>limits.categories || relations>limits.relations) return rejected('agreement_scope_cardinality');
    if(!initialAgreement(a,c,needs) || agreements.has(a.agreementId)) return rejected('agreement_or_duplicate');
    agreements.add(a.agreementId);
  }
  const hash=digest(g.originSnapshotId,'openProject',g), snapshotId=`spref-${hash}`;
  const snapshot=structuredClone({profile:g.profile,mode:g.mode,snapshotId,context:c,project:p,agreements:g.agreements,commitments:[],needs:g.needs});
  return {snapshot,originSnapshotId:g.originSnapshotId,denomination:structuredClone(u),openerId:g.openerId,hypotheses:[{...g.hypothesis,at:c.at,digest:hash,snapshotId}]};
}
const token=Symbol('reference-state');
// No exportamos constructor ni referencias internas. Las ramas comparten sólo
// objetos internos que nunca se mutan; las lecturas devuelven copias separadas.
class ReferenceState {
  #record;
  constructor(key,record) {if(key!==token) throw new TypeError('reference_state_constructor'); this.#record=record; Object.freeze(this);}
  static open(g) {
    const record=initialState(g);
    if(record.status==='Rejected') return record;
    return applied(new ReferenceState(token,record),record.snapshot.snapshotId);
  }
  static valid(s) {return typeof s==='object' && s!==null && #record in s;}
  static read(s) {if(!ReferenceState.valid(s)) throw new TypeError('reference_state_required'); return structuredClone(s.#record.snapshot);}
  static info(s) {
    if(!ReferenceState.valid(s)) throw new TypeError('reference_state_required');
    const r=s.#record;
    const totals={capital:0n,disbursed:0n,returned:0n,remaining:0n};
    for(const c of r.snapshot.commitments) for(const k of Object.keys(totals)) totals[k]+=c[k];
    return structuredClone({apiVersion:SP_REFERENCE_API_VERSION,mode:'Hypothetical',originSnapshotId:r.originSnapshotId,snapshotId:r.snapshot.snapshotId,denomination:r.denomination,openerId:r.openerId,hypotheses:r.hypotheses,totals,effectiveAuthorization:false});
  }
  static commit(s,x) {
    if(!ReferenceState.valid(s)) return rejected('reference_state_required');
    const r=s.#record, snap=r.snapshot,c=snap.context,p=snap.project;
    if(!shape(x,[...scope,'mode','expectedSnapshotId','at','commitmentId','agreementId','agreementVersion','agreementEvidenceId','funderId','refundOwnerId','amount','validFrom','validUntil','hypothesis']) || x.mode!=='Hypothetical' || !same(x,c) || x.expectedSnapshotId!==snap.snapshotId || !uint(x.at) || x.at<c.at || !['commitmentId','agreementId','agreementEvidenceId','funderId','refundOwnerId'].every(k=>id(x[k])) || !pos(x.agreementVersion) || !pos(x.amount) || !window(x) || !assumption(x.hypothesis,'HypotheticalContribution',x.funderId)) return rejected('contribution_shape_scope_or_hypothesis');
    if(p.phase!=='Open' || !active(p,x.at) || !active(x,x.at)) return rejected('project_or_commitment_window');
    const a=snap.agreements.find(a=>a.agreementId===x.agreementId);
    if(!a || a.funderId!==x.funderId || a.version!==x.agreementVersion || a.evidenceId!==x.agreementEvidenceId || !active(a,x.at)) return rejected('agreement_link_or_window');
    if(snap.commitments.length>=limits.commitments) return rejected('commitment_cardinality');
    if(snap.commitments.some(c=>c.commitmentId===x.commitmentId) || r.hypotheses.some(h=>h.id===x.hypothesis.id)) return rejected('duplicate_identity_or_hypothesis');
    const hash=digest(snap.snapshotId,'commitFunds',x), snapshotId=`spref-${hash}`;
    const commitment={scenarioId:c.scenarioId,projectId:c.projectId,unitId:c.unitId,mode:'Hypothetical',commitmentId:x.commitmentId,agreementId:x.agreementId,funderId:x.funderId,refundOwnerId:x.refundOwnerId,version:1n,status:'Live',validFrom:x.validFrom,validUntil:x.validUntil,capital:x.amount,disbursed:0n,returned:0n,remaining:x.amount};
    const next={...snap,snapshotId,context:{...c,at:x.at},commitments:[...snap.commitments,commitment]};
    const hypothesis={...x.hypothesis,at:x.at,commitmentId:x.commitmentId,digest:hash,snapshotId};
    return applied(new ReferenceState(token,{...r,snapshot:next,hypotheses:[...r.hypotheses,hypothesis]}),snapshotId);
  }
}
export const openProject = genesis => ReferenceState.open(genesis);
export const commitFunds = (state,contribution) => ReferenceState.commit(state,contribution);
export const readSnapshot = state => ReferenceState.read(state);
export const readReferenceInfo = state => ReferenceState.info(state);
