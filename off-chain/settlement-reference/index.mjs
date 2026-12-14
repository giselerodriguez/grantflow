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
// Validación de una orden sobre el registro privado, sin aceptar resultados AE/GM.
// El predecesor es un control de cabeza; la intención vincula sólo estados relevantes.
export const SETTLEMENT_LIMITS = Object.freeze({lines:8192, authorities:1024, orders:4096, historicalLines:65536, historicalEvidence:65536});
export const SETTLEMENT_INTENT_VERSION = 'hypothetical-settlement-intent/v1';
const add = (map,k,v) => map.set(k,(map.get(k)??0n)+v);
const cmp = (a,b) => a<b?-1:a>b?1:0;
const residual = (limit,spent) => limit>spent?limit-spent:0n;
const history = r => r.settlements??[];
function evidenceIds(r) {
  const ids=new Set(r.hypotheses.map(h=>h.id));
  for(const o of history(r)) for(const e of o.evidence) ids.add(e.id);
  return ids;
}
// El saldo y los consumos se revalidan, no son cláusulas consentidas.
const commitmentTerms = ({version,disbursed,returned,remaining,...terms}) => terms;
const agreementTerms = ({spent,categories,needs,...terms}) => ({...terms,categories:categories.map(({spent,...row})=>row),needs:needs.map(({spent,...row})=>row)});
const needTerms = ({paid,...terms}) => terms;
function validateSettlement(r,x) {
  const snap=r.snapshot,c=snap.context,p=snap.project;
  if(!shape(x,[...scope,'mode','expectedSnapshotId','at','orderId','atomicity','lines']) || !same(x,c) || x.mode!=='Hypothetical' || x.atomicity!=='Atomic' || x.expectedSnapshotId!==snap.snapshotId || !id(x.orderId) || !uint(x.at) || x.at<c.at || !dense(x.lines,SETTLEMENT_LIMITS.lines) || !x.lines.length) return rejected('order_shape_scope_or_head');
  if(p.phase!=='Open' || !active(p,x.at)) return rejected('project_window');
  const past=history(r);
  if(past.length>=SETTLEMENT_LIMITS.orders || (r.historicalLines??0)+x.lines.length>SETTLEMENT_LIMITS.historicalLines) return rejected('settlement_history_cardinality');
  if(past.some(o=>o.orderId===x.orderId)) return rejected('order_replay');
  const cs=new Map(snap.commitments.map(c=>[c.commitmentId,c]));
  const ns=new Map(snap.needs.map(n=>[n.needId,n]));
  const as=new Map(snap.agreements.map(a=>[a.agreementId,a]));
  const scopes=new Map(), debit=new Map(), credit=new Map(), charges=new Map(), categoryCharges=new Map(), needCharges=new Map(), recipients=new Map();
  const pairs=new Map(), actors=new Set(), lines=[];
  for(const l of x.lines) {
    if(!shape(l,['commitmentId','needId','recipientId','amount']) || ![l.commitmentId,l.needId,l.recipientId].every(id) || !pos(l.amount)) return rejected('line_shape_or_amount');
    const i=cs.get(l.commitmentId), n=ns.get(l.needId), a=i&&as.get(i.agreementId);
    if(!i || !n || !a || i.funderId!==a.funderId || i.status!=='Live' || !active(i,x.at) || !active(a,x.at) || i.version===MAX || l.recipientId!==n.recipientId) return rejected('line_identity_window_or_recipient');
    const v=n.valuation,u=n.authorization;
    if(!active(v,x.at) || !active(u,x.at) || u.valuationVersion!==v.version || u.valuationEvidenceId!==v.evidenceId) return rejected('valuation_or_authorization_window_binding');
    if(!scopes.has(a)) scopes.set(a,{categories:new Map(a.categories.map(k=>[k.categoryId,k])),needs:new Map(a.needs.map(k=>[k.needId,k]))});
    const rows=scopes.get(a), cat=rows.categories.get(n.categoryId), need=rows.needs.get(n.needId);
    if(!cat || !need || need.categoryId!==n.categoryId) return rejected('ineligible_line');
    if(!pairs.has(i)) pairs.set(i,new Set());
    if(pairs.get(i).has(n)) return rejected('duplicate_pair');
    pairs.get(i).add(n);
    add(debit,i,l.amount); add(credit,n,l.amount); add(charges,a,l.amount); add(categoryCharges,cat,l.amount); add(needCharges,need,l.amount); add(recipients,n.recipientId,l.amount);
    // Política hipotética explícita de este perfil: financiador y autoridad de gasto de cada necesidad.
    actors.add(a.funderId); actors.add(n.authorizationAuthorityId);
    lines.push({...l});
  }
  if(actors.size>SETTLEMENT_LIMITS.authorities || (r.historicalEvidence??0)+actors.size>SETTLEMENT_LIMITS.historicalEvidence) return rejected('authority_history_cardinality');
  for(const [i,q] of debit) if(q>i.remaining || i.capital!==i.disbursed+i.returned+i.remaining) return rejected('commitment_balance');
  for(const [n,q] of credit) {
    const d=residual(n.valuation.amount,n.paid);
    if(q>d || q>residual(n.authorization.limit,n.paid)) return rejected('need_aggregate_limit');
    if(n.coverage==='FULL_REQUIRED' && q!==d) return rejected('full_required');
  }
  for(const [a,q] of charges) if(q>residual(a.totalLimit,a.spent)) return rejected('agreement_aggregate_limit');
  for(const [k,q] of categoryCharges) if(q>residual(k.limit,k.spent)) return rejected('category_aggregate_limit');
  for(const [k,q] of needCharges) if(q>residual(k.limit,k.spent)) return rejected('agreement_need_aggregate_limit');
  lines.sort((a,b)=>cmp(a.commitmentId,b.commitmentId)||cmp(a.needId,b.needId));
  const sortRows=(map,key)=>[...map.keys()].sort((a,b)=>cmp(a[key],b[key]));
  const requiredActors=[...actors].sort(cmp);
  const {expectedSnapshotId,...order}=x;
  const contributions=new Map(r.hypotheses.filter(h=>h.kind==='HypotheticalContribution').map(h=>[h.commitmentId,h.digest]));
  const intentDigest=digest(r.hypotheses[0].digest,SETTLEMENT_INTENT_VERSION,{order:{...order,lines},profile:snap.profile,project:p,denomination:r.denomination,commitments:sortRows(debit,'commitmentId').map(i=>({terms:commitmentTerms(i),origin:contributions.get(i.commitmentId)})),agreements:sortRows(charges,'agreementId').map(agreementTerms),needs:sortRows(credit,'needId').map(needTerms),requiredActors});
  const total=[...debit.values()].reduce((a,b)=>a+b,0n);
  return {status:'Prepared',intentDigest,requiredActors,total,lines,debit,credit,charges,categoryCharges,needCharges,recipients};
}
function validateEvidence(r,prepared,evidence) {
  if(!dense(evidence,SETTLEMENT_LIMITS.authorities) || evidence.length!==prepared.requiredActors.length) return null;
  const seen=evidenceIds(r), required=new Set(prepared.requiredActors), rows=[];
  for(const e of evidence) {
    if(!shape(e,['kind','id','actorId','intentDigest']) || e.kind!=='HypotheticalSettlementConsent' || !id(e.id) || seen.has(e.id) || !required.delete(e.actorId) || e.intentDigest!==prepared.intentDigest) return null;
    seen.add(e.id); rows.push({...e});
  }
  return required.size?null:rows.sort((a,b)=>cmp(a.actorId,b.actorId));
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
  static prepare(s,x) {
    if(!ReferenceState.valid(s)) return rejected('reference_state_required');
    const v=validateSettlement(s.#record,x);
    if(v.status==='Rejected') return v;
    return {status:'Prepared',intentDigest:v.intentDigest,requiredActors:v.requiredActors,total:v.total,effectiveAuthorization:false};
  }
  static settle(s,x,evidence) {
    if(!ReferenceState.valid(s)) return rejected('reference_state_required');
    const r=s.#record,snap=r.snapshot,v=validateSettlement(r,x);
    if(v.status==='Rejected') return v;
    const consents=validateEvidence(r,v,evidence);
    if(!consents) return rejected('settlement_consent');
    // Todos los predicados preceden a la construcción del sucesor. Ningún objeto anterior se muta.
    const commitments=snap.commitments.map(i=>{const q=v.debit.get(i);return q===undefined?i:{...i,version:i.version+1n,remaining:i.remaining-q,disbursed:i.disbursed+q};});
    const needs=snap.needs.map(n=>{const q=v.credit.get(n);return q===undefined?n:{...n,paid:n.paid+q};});
    const agreements=snap.agreements.map(a=>{const q=v.charges.get(a);if(q===undefined)return a;return {...a,spent:a.spent+q,categories:a.categories.map(k=>v.categoryCharges.has(k)?{...k,spent:k.spent+v.categoryCharges.get(k)}:k),needs:a.needs.map(k=>v.needCharges.has(k)?{...k,spent:k.spent+v.needCharges.get(k)}:k)};});
    const hash=digest(snap.snapshotId,'settle',{order:{...x,lines:v.lines},evidence:consents,intentDigest:v.intentDigest});
    const snapshotId=`spref-${hash}`;
    const receipt={kind:'HypotheticalSettlement',mode:'Hypothetical',profile:snap.profile,scenarioId:x.scenarioId,projectId:x.projectId,unitId:x.unitId,assetId:r.denomination.assetId,atomicity:x.atomicity,orderId:x.orderId,at:x.at,previousSnapshotId:snap.snapshotId,snapshotId,intentDigest:v.intentDigest,lines:v.lines,evidence:consents,total:v.total,payments:[...v.recipients].sort(([a],[b])=>cmp(a,b)).map(([recipientId,amount])=>({recipientId,amount})),effectiveAuthorization:false};
    const next={...snap,snapshotId,context:{...snap.context,at:x.at},commitments,agreements,needs};
    const successor=new ReferenceState(token,{...r,snapshot:next,settlements:[...history(r),receipt],historicalLines:(r.historicalLines??0)+v.lines.length,historicalEvidence:(r.historicalEvidence??0)+consents.length});
    return {...applied(successor,snapshotId),receipt:structuredClone(receipt)};
  }
  static receipts(s) {
    if(!ReferenceState.valid(s)) throw new TypeError('reference_state_required');
    return structuredClone(history(s.#record));
  }
  static commit(s,x) {
    if(!ReferenceState.valid(s)) return rejected('reference_state_required');
    const r=s.#record, snap=r.snapshot,c=snap.context,p=snap.project;
    if(!shape(x,[...scope,'mode','expectedSnapshotId','at','commitmentId','agreementId','agreementVersion','agreementEvidenceId','funderId','refundOwnerId','amount','validFrom','validUntil','hypothesis']) || x.mode!=='Hypothetical' || !same(x,c) || x.expectedSnapshotId!==snap.snapshotId || !uint(x.at) || x.at<c.at || !['commitmentId','agreementId','agreementEvidenceId','funderId','refundOwnerId'].every(k=>id(x[k])) || !pos(x.agreementVersion) || !pos(x.amount) || !window(x) || !assumption(x.hypothesis,'HypotheticalContribution',x.funderId)) return rejected('contribution_shape_scope_or_hypothesis');
    if(p.phase!=='Open' || !active(p,x.at) || !active(x,x.at)) return rejected('project_or_commitment_window');
    const a=snap.agreements.find(a=>a.agreementId===x.agreementId);
    if(!a || a.funderId!==x.funderId || a.version!==x.agreementVersion || a.evidenceId!==x.agreementEvidenceId || !active(a,x.at)) return rejected('agreement_link_or_window');
    if(snap.commitments.length>=limits.commitments) return rejected('commitment_cardinality');
    if(snap.commitments.some(c=>c.commitmentId===x.commitmentId) || evidenceIds(r).has(x.hypothesis.id)) return rejected('duplicate_identity_or_hypothesis');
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

export const prepareSettlement = (state,order) => ReferenceState.prepare(state,order);
export const settle = (state,order,evidence) => ReferenceState.settle(state,order,evidence);
export const readSettlements = state => ReferenceState.receipts(state);
