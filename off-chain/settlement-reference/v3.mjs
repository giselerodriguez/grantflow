// CORE-12A: perfil sucesor, sin alterar las rutas de reproducción v1/v2.
import { createHash } from 'node:crypto';
import {deriveRate,recognize,MAX_U64} from '../economic-contracts/dual-arithmetic.mjs';
import {DUAL_LIMITS,rateFactor,contains,evaluateProfileRules,profileMaximum} from '../economic-contracts/dual-profile.mjs';
import {ADAPTIVE_PROFILE,ELIGIBILITY_CONSENT_KIND,eligibilityDigest,ELIGIBILITY_STATUS_CONSENT_KIND,eligibilityStatusDigest,validateEligibilityStatus,indexEligibilityRestrictions,DIRECT_MAXIMUM_CONSENT_KIND,directMaximumDigest,validAgreementMandate,activeAgreementMandate,validateMandateSuccessor,mandateDigest,MANDATE_CONSENT_KIND,ownMandateRevocationParty} from '../economic-contracts/adaptive-profile-v2.mjs';

import {authorityKey,authorityActor,indexAuthorityMandates,validateAuthoritySuccessor} from '../economic-contracts/authority-mandates.mjs';
import {indexJointObligations,jointSettlementOK,jointPartitionOK} from '../economic-contracts/joint-obligations.mjs';
import {inspectPartitionPlan,referencePartitionOrder,reservedPartitionId} from '../economic-contracts/partition-plan.mjs';

export const SP_REFERENCE_API_VERSION = 'hypothetical-settlement-reference/v3';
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
  const keys=['profile','mode','originSnapshotId','context','project','denomination','openerId','hypothesis','agreements','needs'];
  const dual=Object.getOwnPropertyDescriptor(g??{},'profile')?.value===ADAPTIVE_PROFILE;
  const withPolicies=g!==null&&typeof g==='object'&&Object.hasOwn(g,'agreementRevisionPolicies');
  const withClosing=g!==null&&typeof g==='object'&&Object.hasOwn(g,'closingAuthorities');
  if (!shape(g,[...keys,...(withPolicies?['agreementRevisionPolicies']:[]),...(withClosing?['closingAuthorities']:[]),...(Object.hasOwn(g??{},'jointObligations')?['jointObligations']:[]),'rate','financialRules'])) return rejected('genesis_shape');
  if (!dual || g.mode!=='Hypothetical') return rejected('profile_or_mode');
  const c=g.context,p=g.project,u=g.denomination;
  if (!context(c) || !id(g.originSnapshotId) || !id(g.openerId) || !assumption(g.hypothesis,'HypotheticalGenesis',g.openerId) || !shape(p,[...scope,'phase','validFrom','validUntil']) || !same(p,c) || p.phase!=='Open' || !window(p) || !active(p,c.at)) return rejected('project_or_hypothesis');
  if (!shape(u,['currencyId','assetId','unitId','Q','p','q']) || !id(u.currencyId) || !id(u.assetId) || u.unitId!==c.unitId || deriveRate(u.Q,u.p,u.q)===null) return rejected('dual_denomination');
  if (!dense(g.agreements,limits.agreements) || !dense(g.needs,limits.needs)) return rejected('genesis_cardinality_or_shape');
  const needs=new Map(), agreements=new Set();
  for(const n of g.needs) {
    if (!initialNeed(n,c) || needs.has(n.needId)) return rejected('need_or_duplicate');
    needs.set(n.needId,n);
  }
  if(!indexJointObligations(Object.hasOwn(g,'jointObligations')?g.jointObligations:[],g.needs))return rejected('joint_obligations');
  let categories=0, relations=0;
  for(const a of g.agreements) {
    // Verificar la forma antes de leer subestructuras y acotar el total antes de recorrerlas.
    if (!shape(a,[...scope,'agreementId','funderId','version','evidenceId','validFrom','validUntil','totalLimit','spent','categories','needs']) || !Array.isArray(a.categories) || !Array.isArray(a.needs)) return rejected('agreement_shape');
    categories+=a.categories.length; relations+=a.needs.length;
    if(categories>limits.categories || relations>limits.relations) return rejected('agreement_scope_cardinality');
    if(!initialAgreement(a,c,needs) || agreements.has(a.agreementId)) return rejected('agreement_or_duplicate');
    agreements.add(a.agreementId);
  }
  if(withPolicies&&!validPolicies(g.agreementRevisionPolicies,g.agreements,c))return rejected('genesis_revision_policies');
  if(withClosing&&(!dense(g.closingAuthorities,limits.agreements)||!g.closingAuthorities.length||!g.closingAuthorities.every(id)||new Set(g.closingAuthorities).size!==g.closingAuthorities.length))return rejected('genesis_closing_authorities');
  if(c.at>MAX_U64||p.validUntil>MAX_U64||rateFactor(g.rate,u.Q)===null||g.rate.version!==1n||g.rate.p!==u.p||g.rate.q!==u.q||!active(g.rate,c.at)||g.rate.validUntil>p.validUntil||g.agreements.some(a=>a.validUntil>MAX_U64)||g.needs.some(n=>n.valuation.validUntil>MAX_U64||n.authorization.validUntil>MAX_U64)||(g.agreementRevisionPolicies??[]).some(p=>p.validUntil>MAX_U64)||!evaluateProfileRules(g.financialRules,g.agreements,c)||g.financialRules.some(x=>x.rule.version!==1n))return rejected('dual_genesis_rate_or_rules');
  {const ids=[g.hypothesis.id,g.rate.evidenceId,...g.agreements.map(a=>a.evidenceId),...g.needs.flatMap(n=>[n.valuation.evidenceId,n.authorization.evidenceId]),...g.financialRules.map(x=>x.rule.evidenceId)];if(new Set(ids).size!==ids.length)return rejected('dual_genesis_evidence');}
  const hash=digest(g.originSnapshotId,'openProject',g), snapshotId=`spref-${hash}`;
  const snapshot=structuredClone({profile:g.profile,assetId:u.assetId,mode:g.mode,snapshotId,context:c,project:p,agreements:g.agreements,commitments:[],needs:g.needs,rate:g.rate,Q:u.Q,financialRules:g.financialRules,eligibilityRestrictions:[],...(g.jointObligations?.length?{jointObligations:g.jointObligations}:{})});
  return {snapshot,originSnapshotId:g.originSnapshotId,denomination:structuredClone(u),openerId:g.openerId,closingAuthorities:structuredClone(g.closingAuthorities??[]),agreementRevisionPolicies:structuredClone(g.agreementRevisionPolicies??[]),initialVersionEvidenceIds:[...g.agreements.map(a=>a.evidenceId),...g.needs.flatMap(n=>[n.valuation.evidenceId,n.authorization.evidenceId]),...g.financialRules.map(x=>x.rule.evidenceId)],hypotheses:[{...g.hypothesis,at:c.at,digest:hash,snapshotId}],rates:[structuredClone(g.rate)]};
}
// Validación de una orden sobre el registro privado, sin aceptar resultados AE/GM.
// El predecesor es un control de cabeza; la intención vincula sólo estados relevantes.
export const SETTLEMENT_LIMITS = Object.freeze({lines:8192, authorities:1024, orders:4096, historicalLines:65536, historicalEvidence:65536});
export const SETTLEMENT_INTENT_VERSION = 'hypothetical-settlement-intent/v3';
const add = (map,k,v) => map.set(k,(map.get(k)??0n)+v);
const cmp = (a,b) => a<b?-1:a>b?1:0;
const residual = (limit,spent) => limit>spent?limit-spent:0n;
const history = r => r.settlements??[];
function evidenceIds(r) {
  const ids=new Set([...r.hypotheses.map(h=>h.id),...(r.initialVersionEvidenceIds??[])]);
  for(const rate of r.rates??[])ids.add(rate.evidenceId);
  for(const row of r.snapshot.financialRules??[])ids.add(row.rule.evidenceId);
  for(const o of history(r)) for(const e of o.evidence) ids.add(e.id);
  for(const v of revisions(r)){ids.add(v.bundleId);for(const e of v.evidence)ids.add(e.evidenceId??e.id);}
  for(const v of lifecycle(r)){if(v.bundleId)ids.add(v.bundleId);for(const e of v.evidence??[])ids.add(e.id);}
  return ids;
}
// El saldo y los consumos se revalidan, no son cláusulas consentidas.
const commitmentTerms = ({version,disbursed,returned,remaining,...terms}) => terms;
const agreementTerms = ({spent,categories,needs,...terms}) => ({...terms,categories:categories.map(({spent,...row})=>row),needs:needs.map(({spent,...row})=>row)});
const needTerms = ({paid,...terms}) => terms;
function validateSettlement(r,x,partition=null) {
  const snap=r.snapshot,c=snap.context,p=snap.project;
  if(!shape(x,[...scope,'mode','expectedSnapshotId','at','orderId','atomicity','lines','rateVersion','rateEvidenceId','validUntil']) || !same(x,c) || x.mode!=='Hypothetical' || x.atomicity!=='Atomic' || x.expectedSnapshotId!==snap.snapshotId || !id(x.orderId) || !uint(x.at) || x.at<c.at || !dense(x.lines,DUAL_LIMITS.lines) || !x.lines.length) return rejected('order_shape_scope_or_head');
  if(p.phase!=='Open' || !active(p,x.at)) return rejected('project_window');
  const k=rateFactor(snap.rate,snap.Q);
  const valid=o=>contains(o,x.at,x.validUntil);
  if(k===null||!uint(x.validUntil)||x.validUntil>MAX_U64||!valid(p)||!valid(snap.rate)||x.rateVersion!==snap.rate.version||x.rateEvidenceId!==snap.rate.evidenceId)return rejected('dual_rate_or_interval');
  const rules=evaluateProfileRules(snap.financialRules,snap.agreements,{...c,at:x.at},x.validUntil);
  if(!rules)return rejected('dual_rules');
  const maximum=(a,kind,key,limit)=>profileMaximum(rules,a,kind,key,limit);
  const past=history(r);
  if(past.length>=SETTLEMENT_LIMITS.orders || (r.historicalLines??0)+x.lines.length>SETTLEMENT_LIMITS.historicalLines) return rejected('settlement_history_cardinality');
  if(past.some(o=>o.orderId===x.orderId)) return rejected('order_replay');
  const cs=new Map(snap.commitments.map(c=>[c.commitmentId,c]));
  const ns=new Map(snap.needs.map(n=>[n.needId,n]));
  const as=new Map(snap.agreements.map(a=>[a.agreementId,a]));
  const restricted=indexEligibilityRestrictions(snap.agreements,snap.eligibilityRestrictions);if(!restricted)return rejected('eligibility_status_state');
  const scopes=new Map(), debit=new Map(), credit=new Map(), charges=new Map(), categoryCharges=new Map(), needCharges=new Map(), recipients=new Map();
  const pairs=new Map(), actors=new Set(), lines=[],recognized=new Map(),rowAgreement=new Map();
  const mandates=indexAuthorityMandates(r.authorityMandates??[]),usedMandates=new Map();
  for(const l of x.lines) {
    if(!shape(l,['commitmentId','needId','recipientId','amount','recognizedQuanta','commitmentVersion','agreementVersion','agreementEvidenceId','valuationVersion','valuationEvidenceId','authorizationVersion','authorizationEvidenceId']) || ![l.commitmentId,l.needId,l.recipientId].every(id) || !pos(l.amount)) return rejected('line_shape_or_amount');
    const i=cs.get(l.commitmentId), n=ns.get(l.needId), a=i&&as.get(i.agreementId);
    if(!i || !n || !a || i.funderId!==a.funderId || i.status!=='Live' || !valid(i) || !valid(a) || i.version===MAX || l.recipientId!==n.recipientId) return rejected('line_identity_window_or_recipient');
    const v=n.valuation,u=n.authorization;
    if(!valid(v) || !valid(u) || u.valuationVersion!==v.version || u.valuationEvidenceId!==v.evidenceId) return rejected('valuation_or_authorization_window_binding');
    const b=recognize(k,l.amount);
    if(b===null||b!==l.recognizedQuanta||(partition?partition.versions.get(l.commitmentId):l.commitmentVersion)!==i.version||l.agreementVersion!==a.version||l.agreementEvidenceId!==a.evidenceId||l.valuationVersion!==v.version||l.valuationEvidenceId!==v.evidenceId||l.authorizationVersion!==u.version||l.authorizationEvidenceId!==u.evidenceId)return rejected('dual_line_binding_or_conversion');
    if(!scopes.has(a)) scopes.set(a,{categories:new Map(a.categories.map(k=>[k.categoryId,k])),needs:new Map(a.needs.map(k=>[k.needId,k]))});
    const rows=scopes.get(a), cat=rows.categories.get(n.categoryId), need=rows.needs.get(n.needId);
    if(!cat || !need || need.categoryId!==n.categoryId || restricted.get(a.agreementId)?.categories.has(n.categoryId) || restricted.get(a.agreementId)?.needs.has(n.needId)) return rejected('ineligible_line');
    if(!pairs.has(i)) pairs.set(i,new Set());
    if(pairs.get(i).has(n)) return rejected('duplicate_pair');
    pairs.get(i).add(n);
    rowAgreement.set(cat,a);rowAgreement.set(need,a);
    add(debit,i,l.amount); add(credit,n,b); add(charges,a,b); add(categoryCharges,cat,b); add(needCharges,need,b); add(recognized,i,b); add(recipients,n.recipientId,l.amount);
    // Política hipotética explícita de este perfil: financiador y autoridad de gasto de cada necesidad.
    const mandate=mandates.get(authorityKey('AuthorizeSettlement',n.needId));
    const actor=authorityActor(mandate,n.authorizationAuthorityId,x.at,x.validUntil);if(!actor)return rejected('authority_mandate_window');
    if(mandate)usedMandates.set(n.needId,mandate);actors.add(a.funderId);actors.add(actor);
    lines.push({...l});
  }
  if(actors.size>SETTLEMENT_LIMITS.authorities || (r.historicalEvidence??0)+actors.size>SETTLEMENT_LIMITS.historicalEvidence) return rejected('authority_history_cardinality');
  for(const [i,q] of debit) if(q>i.remaining || i.capital!==i.disbursed+i.returned+i.remaining) return rejected('commitment_balance');
  for(const [n,q] of credit) {
    const d=residual(n.valuation.amount,n.paid);
    if(q>d || q>residual(n.authorization.limit,n.paid)) return rejected('need_aggregate_limit');
    if(n.coverage==='FULL_REQUIRED' && q!==d) return rejected('full_required');
  }
  const joint=indexJointObligations(snap.jointObligations??[],snap.needs);
  if(!joint||!jointSettlementOK(joint,ns,new Map([...credit].map(([n,b])=>[n.needId,b]))))return rejected('joint_obligation_incomplete');
  for(const [i,b] of recognized)if(!uint(i.recognized+b))return rejected('dual_recognition_overflow');
  for(const [a,q] of charges) if(q>residual(maximum(a.agreementId,'Agreement',a.agreementId,a.totalLimit),a.spent)) return rejected('agreement_aggregate_limit');
  for(const [row,q] of categoryCharges)if(q>residual(maximum(rowAgreement.get(row).agreementId,'Category',row.categoryId,row.limit),row.spent))return rejected('category_aggregate_limit');
  for(const [row,q] of needCharges)if(q>residual(maximum(rowAgreement.get(row).agreementId,'Need',row.needId,row.limit),row.spent))return rejected('agreement_need_aggregate_limit');
  lines.sort((a,b)=>cmp(a.commitmentId,b.commitmentId)||cmp(a.needId,b.needId));
  const sortRows=(map,key)=>[...map.keys()].sort((a,b)=>cmp(a[key],b[key]));
  const requiredActors=[...actors].sort(cmp);
  const {expectedSnapshotId,...order}=x;
  const contributions=new Map(r.hypotheses.filter(h=>h.kind==='HypotheticalContribution').map(h=>[h.commitmentId,h.digest]));
  const chargedAgreements=new Set([...charges.keys()].map(a=>a.agreementId));
  const jointTerms=[...new Set([...credit.keys()].map(n=>joint.byNeed.get(n.needId)).filter(Boolean))].sort((a,b)=>cmp(a.groupId,b.groupId)).map(g=>({...g,terms:g.needIds.map(k=>needTerms(ns.get(k)))}));
  const authorityMandates=[...usedMandates.values()].sort((a,b)=>cmp(a.targetId,b.targetId));
  const intentDigest=digest(r.hypotheses[0].digest,SETTLEMENT_INTENT_VERSION,{order:{...order,lines},profile:snap.profile,project:p,denomination:r.denomination,commitments:sortRows(debit,'commitmentId').map(i=>({terms:commitmentTerms(partition?{...i,recognized:i.recognized-(partition.recognized.get(i.commitmentId)??0n)}:i),origin:contributions.get(i.commitmentId)})),agreements:sortRows(charges,'agreementId').map(agreementTerms),needs:sortRows(credit,'needId').map(needTerms),requiredActors,rate:snap.rate,...(authorityMandates.length?{authorityMandates}:{}),...(jointTerms.length?{jointObligations:jointTerms}:{}),financialRules:snap.financialRules.filter(z=>chargedAgreements.has(z.rule.agreementId))});
  const total=[...debit.values()].reduce((a,b)=>a+b,0n);
  return {status:'Prepared',intentDigest,requiredActors,total,lines,debit,credit,charges,categoryCharges,needCharges,recipients,recognized,recognizedTotal:k*total,k,jointTerms,authorityMandates};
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

// 04C: políticas hipotéticas declaradas en génesis, nunca elegidas por la revisión.
export const REVISION_LIMITS=Object.freeze({parties:512,grantsTotal:8192,revisions:4096,evidence:65536});
const revisions=r=>r.revisions??[];
const eq=(a,b,ks)=>ks.every(k=>a[k]===b[k]);
const inside=(a,b)=>a.validFrom>=b.validFrom&&a.validUntil<=b.validUntil;
const policyKeys=[...scope,'agreementId','policyId','version','validFrom','validUntil','requiredParties','grants'];
function validPolicies(policies,agreements,c) {
  if(!dense(policies,limits.agreements))return false;
  const as=new Map(agreements.map(a=>[a.agreementId,a])), seen=new Set(), ids=new Set();let count=0;
  for(const p of policies){
    if(!shape(p,policyKeys)||!same(p,c)||p.version!==1n)return false;
    const a=as.get(p.agreementId);
    if(!a||seen.has(p.agreementId)||ids.has(p.policyId)||!validAgreementMandate(p,a)||!active(p,c.at))return false;
    count+=p.grants.length;
    // Misma cota contractual para constitución y evolución del perfil sucesor.
    if(count>REVISION_LIMITS.grantsTotal)return false;
    seen.add(p.agreementId);ids.add(p.policyId);
  }
  return true;
}
const agreementTuple=a=>[...scope.map(k=>a[k]),a.agreementId,a.funderId,a.version,a.evidenceId,a.validFrom,a.validUntil,a.totalLimit,a.spent,a.categories.map(k=>[k.categoryId,k.limit,k.spent]),a.needs.map(k=>[k.needId,k.categoryId,k.limit,k.spent])];
const policyTuple=p=>[...scope.map(k=>p[k]),p.agreementId,p.policyId,p.version,p.validFrom,p.validUntil,p.requiredParties,p.grants.map(g=>[g.grantId,g.partyId,g.actorId,g.action,g.validFrom,g.validUntil])];
const valuationKeys=['version','evidenceId','amount','validFrom','validUntil'];
const authorizationKeys=[...scope,'needId','version','evidenceId','valuationVersion','valuationEvidenceId','limit','validFrom','validUntil'];
const revisionSuccessor=(b,a,t)=>b.version<MAX&&a.version===b.version+1n&&id(a.evidenceId)&&a.evidenceId!==b.evidenceId&&window(a)&&active(b,t)&&a.validFrom===t&&a.validUntil<=b.validUntil;
function versionEvidenceIds(r){
  const ids=evidenceIds(r);
  for(const a of r.snapshot.agreements)ids.add(a.evidenceId);
  for(const n of r.snapshot.needs){ids.add(n.valuation.evidenceId);ids.add(n.authorization.evidenceId);}
  return ids;
}
function validateAgreementAfter(snap,b,a){
  if(!shape(a,[...scope,'agreementId','funderId','version','evidenceId','validFrom','validUntil','totalLimit','spent','categories','needs'])||!eq(b,a,[...scope,'agreementId','funderId','validFrom','validUntil','spent'])||b.version===MAX||a.version!==b.version+1n||!id(a.evidenceId)||!uint(a.totalLimit)||!dense(a.categories,limits.categories)||!dense(a.needs,limits.relations)||!a.categories.length)return false;
  let cats=a.categories.length,rels=a.needs.length;
  for(const row of snap.agreements)if(row!==b){cats+=row.categories.length;rels+=row.needs.length;}
  if(cats>limits.categories||rels>limits.relations)return false;
  const bc=new Map(b.categories.map(k=>[k.categoryId,k])),bn=new Map(b.needs.map(k=>[k.needId,k])),nc=new Map(),nn=new Set(),projectNeeds=new Map(snap.needs.map(n=>[n.needId,n.categoryId]));
  for(const k of a.categories){
    if(!shape(k,['categoryId','limit','spent'])||!id(k.categoryId)||!uint(k.limit)||k.spent!==(bc.get(k.categoryId)?.spent??0n)||nc.has(k.categoryId))return false;
    nc.set(k.categoryId,k);bc.delete(k.categoryId);
  }
  for(const k of a.needs){
    if(!shape(k,['needId','categoryId','limit','spent'])||!id(k.needId)||!nc.has(k.categoryId)||projectNeeds.get(k.needId)!==k.categoryId||!uint(k.limit)||k.spent!==(bn.get(k.needId)?.spent??0n)||nn.has(k.needId)|| (bn.has(k.needId)&&bn.get(k.needId).categoryId!==k.categoryId))return false;
    nn.add(k.needId);bn.delete(k.needId);
  }
  return bc.size===0&&bn.size===0;
}
function validateRevision(r,x){
  const snap=r.snapshot,c=snap.context;
  if(!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||!same(x,c)||x.expectedSnapshotId!==snap.snapshotId||!uint(x.at)||x.at<c.at||!id(x.targetId)||!['Agreement','Valuation','Authorization'].includes(x.kind))return rejected('revision_shape_scope_or_head');
  if(snap.project.phase!=='Open'||!active(snap.project,x.at)||revisions(r).length-(r.agreementRevocations??0)>=REVISION_LIMITS.revisions)return rejected('revision_project_or_history');
  const after=x.after;let before,policy,actor,old;
  if(x.kind==='Agreement'){
    before=snap.agreements.find(a=>a.agreementId===x.targetId);
    policy=(r.agreementRevisionPolicies??[]).find(p=>p.agreementId===x.targetId);
    if(!before||!policy||!active(before,x.at)||!active(policy,x.at)||!validateAgreementAfter(snap,before,after))return rejected('agreement_revision_or_policy');
    policy=activeAgreementMandate(policy,before,'ReviseAgreementLimits',x.at);if(!policy)return rejected('agreement_revision_or_policy');
    // Una delegación de máximos no concede nuevos destinos.
    if(after.categories.length!==before.categories.length||after.needs.length!==before.needs.length)return rejected('eligibility_requires_direct_consent');
    old=before;
  }else{
    before=snap.needs.find(n=>n.needId===x.targetId);
    if(!before)return rejected('revision_need');
    if(x.kind==='Valuation'){
      old=before.valuation;actor=before.valuationAuthorityId;
      if(!shape(after,valuationKeys)||!uint(after.amount)||!revisionSuccessor(old,after,x.at))return rejected('valuation_revision');
    }else{
      old=before.authorization;actor=before.authorizationAuthorityId;
      if(!shape(after,authorizationKeys)||!same(after,c)||after.needId!==before.needId||!uint(after.limit)||!revisionSuccessor(old,after,x.at)||!active(before.valuation,x.at)||after.valuationVersion!==before.valuation.version||after.valuationEvidenceId!==before.valuation.evidenceId)return rejected('authorization_revision');
    }
  }
  let authorityMandate;
  if(!policy){authorityMandate=(r.authorityMandates??[]).find(m=>m.faculty===`Revise${x.kind}`&&m.targetId===x.targetId);actor=authorityActor(authorityMandate,actor,x.at,x.at+1n);if(!actor)return rejected('authority_mandate_window');}
  const seen=versionEvidenceIds(r);
  if(snap.profile===ADAPTIVE_PROFILE&&(after.validUntil>MAX_U64||after.version>MAX_U64))return rejected('dual_revision_limit');
  if(after.evidenceId===old.evidenceId||seen.has(after.evidenceId))return rejected('revision_bundle_replay');
  const count=policy?policy.requiredParties.length:1;
  if((r.revisionEvidence??0)+count>REVISION_LIMITS.evidence)return rejected('revision_evidence_cardinality');
  // Para acuerdos, contrato de intercambio exacto de GM-03B, comprobado independientemente.
  const intentDigest=policy?createHash('sha256').update(JSON.stringify(['grantflow/hypothetical/agreement-revision/v1',snap.snapshotId,policyTuple(policy),agreementTuple(before),agreementTuple(after)],(_,v)=>typeof v==='bigint'?v.toString():v)).digest('hex'):digest(snap.snapshotId,'hypothetical-need-revision/v1',{command:x,before,actor,...(authorityMandate?{authorityMandate}:{})});
  return {status:'Prepared',intentDigest,bundleId:after.evidenceId,before,policy,actor,seen,authorityMandate};
}
function revisionConsents(v,x,evidence){
  const required=new Set(v.policy?v.policy.requiredParties:[v.actor]);
  if(!dense(evidence,REVISION_LIMITS.parties)||evidence.length!==required.size)return null;
  const ids=v.seen,rows=[],grants=new Map((v.policy?.grants??[]).map(g=>[g.grantId,g]));ids.add(v.bundleId);
  for(const e of evidence){
    if(v.policy){
      if(!shape(e,['mode','evidenceId','bundleId','grantId','actorId','partyId','digest','validFrom','validUntil'])||e.mode!=='Hypothetical'||!id(e.evidenceId)||ids.has(e.evidenceId)||e.bundleId!==v.bundleId||e.digest!==v.intentDigest||!window(e)||!active(e,x.at))return null;
      const g=grants.get(e.grantId);
      if(!g||!eq(e,g,['partyId','actorId'])||!inside(e,g)||!required.delete(e.partyId))return null;
      ids.add(e.evidenceId);
    }else{
      if(!shape(e,['kind','id','actorId','intentDigest'])||e.kind!=='HypotheticalNeedRevisionConsent'||!id(e.id)||ids.has(e.id)||e.intentDigest!==v.intentDigest||!required.delete(e.actorId))return null;
      ids.add(e.id);
    }
    rows.push({...e});
  }
  return required.size?null:rows.sort((a,b)=>cmp(a.partyId??a.actorId,b.partyId??b.actorId));
}

// Revisión de fórmula/base y delegación por titulares directos (10B/10C).
// No concede facultades efectivas. Conserva base, mandato y consumos históricos.
function validateAdaptiveRevision(r,x){
 const s=r.snapshot,c=s.context;
 if(!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||!lifecycleCommand(r,x,['kind','targetId','after'])||!['Rule','Delegation','RevokeDelegation','Eligibility','EligibilityStatus','AgreementDirect','EligibilityDelegated','EligibilityStatusDelegated'].includes(x.kind)||!id(x.targetId)||s.project.phase!=='Open'||!active(s.project,x.at)||(x.kind!=='RevokeDelegation'&&revisions(r).length-(r.agreementRevocations??0)>=REVISION_LIMITS.revisions))return rejected('adaptive_revision_scope');
 let before,agreement,policy,after=x.after,changes={},bundleId,current,revokingParty;
 if(['EligibilityStatus','EligibilityStatusDelegated'].includes(x.kind)){
  agreement=s.agreements.find(z=>z.agreementId===x.targetId);if(!agreement)return rejected('eligibility_status_agreement');
  const restrictions=s.eligibilityRestrictions,previous=restrictions.find(z=>z.agreementId===x.targetId);
  current={disabledCategories:previous?.disabledCategories??[],disabledNeeds:previous?.disabledNeeds??[]};
  if(!validateEligibilityStatus(agreement,current,after))return rejected('eligibility_status_successor');
  before=agreement;bundleId=after.evidenceId;
  const next=restrictions.filter(z=>z.agreementId!==x.targetId);
  if(after.disabledCategories.length||after.disabledNeeds.length)next.push({agreementId:x.targetId,disabledCategories:after.disabledCategories,disabledNeeds:after.disabledNeeds});
  next.sort((a,b)=>cmp(a.agreementId,b.agreementId));
  changes={agreements:s.agreements.map(z=>z===agreement?{...z,version:after.version,evidenceId:after.evidenceId}:z),eligibilityRestrictions:next};
 }else if(x.kind==='AgreementDirect'){
  before=s.agreements.find(z=>z.agreementId===x.targetId);agreement=before;
  if(!before||!validateAgreementAfter(s,before,after)||after.version>MAX_U64||after.categories.length!==before.categories.length||after.needs.length!==before.needs.length)return rejected('direct_maximum_structure');
  bundleId=after.evidenceId;changes={agreements:s.agreements.map(z=>z===before?after:z)};
 }else if(['Eligibility','EligibilityDelegated'].includes(x.kind)){
  before=s.agreements.find(z=>z.agreementId===x.targetId);
  agreement=before;
  if(!before||!validateAgreementAfter(s,before,after)||after.version>MAX_U64)return rejected('eligibility_successor');
  // Sólo ampliación: conserva todos los máximos y consumos anteriores. Las
  // nuevas categorías y relaciones tienen acumulados cero por validateAgreementAfter.
  const cats=new Map(after.categories.map(z=>[z.categoryId,z]));
  const rels=new Map(after.needs.map(z=>[z.needId,z]));
  if(after.totalLimit!==before.totalLimit||before.categories.some(z=>cats.get(z.categoryId).limit!==z.limit)||before.needs.some(z=>rels.get(z.needId).limit!==z.limit))return rejected('eligibility_existing_maximum');
  if(after.categories.length===before.categories.length&&after.needs.length===before.needs.length)return rejected('eligibility_no_expansion');
  bundleId=after.evidenceId;changes={agreements:s.agreements.map(z=>z===before?after:z)};
 }else if(x.kind==='Rule'){
  before=s.financialRules.find(z=>z.rule.ruleId===x.targetId);
  if(!before||!shape(after,['rule','base']))return rejected('rule_missing_or_shape');
  const b=before.rule,a=after.rule,bb=before.base,ab=after.base;
  if(!shape(a,Object.keys(b))||!shape(ab,Object.keys(bb))||!eq(b,a,[...scope,'mode','ruleId','agreementId','scopeKind','scopeId','effect','authorityId','baseId'])||a.version!==b.version+1n||!uint(a.version)||a.validFrom!==x.at||!window(a)||a.validUntil>s.project.validUntil||!eq(ab,bb,[...scope,'baseId'])||!uint(ab.version)||ab.version<bb.version||ab.version>bb.version+1n||a.baseVersion!==ab.version||!uint(ab.amount))return rejected('rule_successor');
  agreement=s.agreements.find(z=>z.agreementId===b.agreementId);
  const bases=new Map();const remember=z=>bases.set(JSON.stringify([z.baseId,String(z.version)]),z.amount);
  for(const row of s.financialRules)remember(row.base);
  for(const rev of revisions(r))if(rev.kind==='Rule'){remember(rev.before.base);remember(rev.after.base);}
  const k=JSON.stringify([ab.baseId,String(ab.version)]);
  if(bases.has(k)?bases.get(k)!==ab.amount:ab.version!==bb.version+1n||bases.size>=4096)return rejected('base_conflict_or_capacity');
  const rows=s.financialRules.map(z=>z===before?after:z);
  if(!evaluateProfileRules(rows,s.agreements,{...c,at:x.at}))return rejected('rule_invalid');
  bundleId=a.evidenceId;changes={financialRules:rows};
 }else{
  before=r.agreementRevisionPolicies.find(z=>z.agreementId===x.targetId)??null;
  agreement=s.agreements.find(z=>z.agreementId===x.targetId);
  if(!agreement)return rejected('policy_successor');
  if(x.kind==='RevokeDelegation'){revokingParty=ownMandateRevocationParty(agreement,before,after);if(!revokingParty)return rejected('mandate_revocation');}
  else if(!validateMandateSuccessor(agreement,before,after,x.at,s.project.validUntil))return rejected('policy_successor');
  const otherCount=r.agreementRevisionPolicies.reduce((n,p)=>n+(p.agreementId===x.targetId?0:p.grants.length),0);
  if(r.agreementRevisionPolicies.some(p=>p.agreementId!==x.targetId&&p.policyId===after.policyId)||otherCount+after.grants.length>REVISION_LIMITS.grantsTotal)return rejected('policy_grants');
  policy=after;
 }
 if(!agreement||!active(agreement,x.at))return rejected('agreement_window');
 const oldPolicy=r.agreementRevisionPolicies.find(z=>z.agreementId===agreement.agreementId);
 let requiredActors=revokingParty?[revokingParty]:[...new Set([agreement.funderId,...(oldPolicy?.requiredParties??[])])].sort(cmp);
 let authorityMandate;
 if(x.kind==='Rule'){
  authorityMandate=(r.authorityMandates??[]).find(m=>m.faculty==='ReviseRule'&&m.targetId===x.targetId);
  const actor=authorityActor(authorityMandate,before.rule.authorityId,x.at,x.at+1n);if(!actor)return rejected('authority_mandate_window');
  // Se sustituye únicamente la facultad del titular de la regla. Los cotitulares siguen consintiendo.
  if(actor!==before.rule.authorityId&&requiredActors.includes(actor))return rejected('authority_mandate_cotitular_collision');
  requiredActors=requiredActors.map(a=>a===before.rule.authorityId?actor:a).sort(cmp);
 }
 const delegatedAction=x.kind==='EligibilityDelegated'?'ReviseAgreementEligibility':x.kind==='EligibilityStatusDelegated'?'ReviseAgreementEligibilityStatus':null;
 if(delegatedAction){const selected=activeAgreementMandate(oldPolicy,agreement,delegatedAction,x.at);if(!selected)return rejected('eligibility_mandate');requiredActors=selected.grants.map(g=>g.actorId).sort(cmp);}
 const seen=versionEvidenceIds(r);
 const isStatus=['EligibilityStatus','EligibilityStatusDelegated'].includes(x.kind),isEligibility=['Eligibility','EligibilityDelegated'].includes(x.kind);
 const mandateRevision=['Delegation','RevokeDelegation'].includes(x.kind);
 const intentDigest=mandateRevision?mandateDigest({assetId:r.denomination.assetId,command:x,agreement,before,requiredActors}):x.kind==='AgreementDirect'?directMaximumDigest({assetId:r.denomination.assetId,command:x,before,policy:oldPolicy??null,requiredActors}):isStatus?eligibilityStatusDigest({assetId:r.denomination.assetId,command:x,before,policy:oldPolicy??null,current,requiredActors}):isEligibility?eligibilityDigest({assetId:r.denomination.assetId,command:x,before,policy:oldPolicy??null,requiredActors}):digest(s.snapshotId,'hypothetical-adaptive-revision/v1',{command:x,before,requiredActors,...(authorityMandate?{authorityMandate}:{})});
 if(mandateRevision)bundleId=`mandate-${intentDigest}`;
 if(!id(bundleId)||seen.has(bundleId)||(x.kind!=='RevokeDelegation'&&(r.revisionEvidence??0)+requiredActors.length>REVISION_LIMITS.evidence))return rejected('adaptive_revision_replay_or_limit');
 return {status:'Prepared',intentDigest,bundleId,requiredActors,seen,before,changes,policy,current,authorityMandate,consentKind:mandateRevision?MANDATE_CONSENT_KIND:x.kind==='AgreementDirect'?DIRECT_MAXIMUM_CONSENT_KIND:isStatus?ELIGIBILITY_STATUS_CONSENT_KIND:isEligibility?ELIGIBILITY_CONSENT_KIND:'HypotheticalAdaptiveRevisionConsent',effectiveAuthorization:false};
}
function adaptiveConsents(v,evidence){
 if(!dense(evidence,REVISION_LIMITS.parties)||evidence.length!==v.requiredActors.length)return null;
 const actors=new Set(v.requiredActors),ids=v.seen;ids.add(v.bundleId);const rows=[];
 for(const e of evidence){if(!shape(e,['kind','id','actorId','intentDigest'])||e.kind!==v.consentKind||!id(e.id)||ids.has(e.id)||!actors.delete(e.actorId)||e.intentDigest!==v.intentDigest)return null;ids.add(e.id);rows.push({...e});}
 return actors.size?null:rows.sort((a,b)=>cmp(a.actorId,b.actorId));
}

// GF-CORE-04D: salidas terminales sin veto posterior al vencimiento.
const lifecycle = r => r.lifecycle??[];
const lifecycleKeys=[...scope,'mode','expectedSnapshotId','at'];
function lifecycleCommand(r,x,extra=[]){
  return shape(x,[...lifecycleKeys,...extra])&&same(x,r.snapshot.context)&&x.mode==='Hypothetical'&&x.expectedSnapshotId===r.snapshot.snapshotId&&uint(x.at)&&x.at<=MAX_U64&&x.at>=r.snapshot.context.at;
}
function closingIntent(r,x){
  const p=r.snapshot.project;
  if(!lifecycleCommand(r,x)||p.phase!=='Open')return rejected('closing_scope_head_or_phase');
  const expired=x.at>=p.validUntil;
  const requiredActors=expired?[]:[...r.closingAuthorities].sort(cmp);
  if(!expired&&!requiredActors.length)return rejected('early_closing_authority_missing');
  return {status:'Prepared',reason:expired?'ProjectExpired':'EarlyConsent',requiredActors,intentDigest:digest(r.hypotheses[0].digest,'hypothetical-closing-intent/v1',{command:x,project:p,requiredActors}),effectiveAuthorization:false};
}
function closingEvidence(r,v,evidence){
  if(!dense(evidence,limits.agreements)||evidence.length!==v.requiredActors.length)return null;
  const seen=versionEvidenceIds(r),actors=new Set(v.requiredActors),rows=[];
  for(const e of evidence){
    if(!shape(e,['kind','id','actorId','intentDigest'])||e.kind!=='HypotheticalClosingConsent'||!id(e.id)||seen.has(e.id)||e.intentDigest!==v.intentDigest||!actors.delete(e.actorId))return null;
    seen.add(e.id);rows.push({...e});
  }
  return actors.size?null:rows.sort((a,b)=>cmp(a.actorId,b.actorId));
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
    return structuredClone({apiVersion:SP_REFERENCE_API_VERSION,mode:'Hypothetical',originSnapshotId:r.originSnapshotId,snapshotId:r.snapshot.snapshotId,denomination:r.denomination,openerId:r.openerId,hypotheses:r.hypotheses,totals,rates:r.rates,effectiveAuthorization:false});
  }
  static prepare(s,x) {return ReferenceState.#prepare(s,x,null);}
  static #prepare(s,x,partition) {
    if(!ReferenceState.valid(s)) return rejected('reference_state_required');
    if(reservedPartitionId(x?.orderId)&&partition===null)return rejected('partition_manifest_required');
    const v=validateSettlement(s.#record,x,partition);
    if(v.status==='Rejected') return v;
    return {status:'Prepared',intentDigest:v.intentDigest,requiredActors:v.requiredActors,total:v.total,recognizedTotal:v.recognizedTotal,k:v.k,effectiveAuthorization:false};
  }
  static settle(s,x,evidence) {return ReferenceState.#settle(s,x,evidence,null);}
  static #settle(s,x,evidence,partition) {
    if(!ReferenceState.valid(s)) return rejected('reference_state_required');
    if(reservedPartitionId(x?.orderId)&&partition===null)return rejected('partition_manifest_required');
    const r=s.#record,snap=r.snapshot,v=validateSettlement(r,x,partition);
    if(v.status==='Rejected') return v;
    const consents=validateEvidence(r,v,evidence);
    if(!consents) return rejected('settlement_consent');
    // Todos los predicados preceden a la construcción del sucesor. Ningún objeto anterior se muta.
    const commitments=snap.commitments.map(i=>{const q=v.debit.get(i);return q===undefined?i:{...i,version:i.version+1n,remaining:i.remaining-q,disbursed:i.disbursed+q,recognized:i.recognized+v.recognized.get(i)};});
    const needs=snap.needs.map(n=>{const q=v.credit.get(n);return q===undefined?n:{...n,paid:n.paid+q};});
    const agreements=snap.agreements.map(a=>{const q=v.charges.get(a);if(q===undefined)return a;return {...a,spent:a.spent+q,categories:a.categories.map(k=>v.categoryCharges.has(k)?{...k,spent:k.spent+v.categoryCharges.get(k)}:k),needs:a.needs.map(k=>v.needCharges.has(k)?{...k,spent:k.spent+v.needCharges.get(k)}:k)};});
    const hash=digest(snap.snapshotId,'settle',{order:{...x,lines:v.lines},evidence:consents,intentDigest:v.intentDigest});
    const snapshotId=`spref-${hash}`;
    const receipt={kind:'HypotheticalSettlement',mode:'Hypothetical',profile:snap.profile,scenarioId:x.scenarioId,projectId:x.projectId,unitId:x.unitId,assetId:r.denomination.assetId,atomicity:x.atomicity,orderId:x.orderId,at:x.at,previousSnapshotId:snap.snapshotId,snapshotId,intentDigest:v.intentDigest,lines:v.lines,evidence:consents,total:v.total,recognizedTotal:v.recognizedTotal,k:v.k,Q:snap.Q,rate:structuredClone(snap.rate),validUntil:x.validUntil,payments:[...v.recipients].sort(([a],[b])=>cmp(a,b)).map(([recipientId,amount])=>({recipientId,amount})),effectiveAuthorization:false};
    const next={...snap,snapshotId,context:{...snap.context,at:x.at},commitments,agreements,needs};
    if(v.jointTerms.length)receipt.jointObligations=structuredClone(v.jointTerms);
    if(v.authorityMandates.length)receipt.authorityMandates=structuredClone(v.authorityMandates);
    if(partition){
      Object.assign(receipt,{partitionPlanId:partition.planId,partitionIndex:partition.index});
      // Conservar la versión consentida de las líneas y la realmente consumida.
      if(v.lines.some(l=>partition.versions.get(l.commitmentId)!==l.commitmentVersion))
        receipt.commitmentExecutionVersions=[...partition.versions].map(([commitmentId,version])=>({commitmentId,version}));
    }
    const plans=partition&&!r.partitionPlans?.some(p=>p.planId===partition.planId)?[...(r.partitionPlans??[]),{planId:partition.planId,manifest:structuredClone(partition.manifest)}]:(r.partitionPlans??[]);
    const successor=new ReferenceState(token,{...r,partitionPlans:plans,snapshot:next,settlements:[...history(r),receipt],historicalLines:(r.historicalLines??0)+v.lines.length,historicalEvidence:(r.historicalEvidence??0)+consents.length});
    return {...applied(successor,snapshotId),receipt:structuredClone(receipt)};
  }
  static #partition(s,m,index){
    if(!ReferenceState.valid(s))return null;
    const snap=s.#record.snapshot;
    try{const p=inspectPartitionPlan(m);if(m.assetId!==snap.assetId||m.profile!==snap.profile||m.scopeId!==snap.context.scenarioId||m.projectId!==snap.context.projectId||m.unitId!==snap.context.unitId)return null;
      const joint=indexJointObligations(snap.jointObligations??[],snap.needs);if(!joint||!jointPartitionOK(joint,m.lines))return null;
      const order=referencePartitionOrder(m,index,snap.snapshotId);
      // Sólo cuentan efectos aplicados del mismo plan; cada hijo incrementa una vez
      // cada compromiso tocado. Ninguna modificación ajena queda absorbida.
      const versions=new Map(order.lines.map(l=>[l.commitmentId,l.commitmentVersion])),recognized=new Map();
      for(const receipt of history(s.#record))if(receipt.partitionPlanId===p.planId){
        for(const cid of new Set(receipt.lines.map(l=>l.commitmentId)))if(versions.has(cid))versions.set(cid,versions.get(cid)+1n);
        for(const l of receipt.lines)if(versions.has(l.commitmentId))add(recognized,l.commitmentId,l.recognizedQuanta);
      }
      return {planId:p.planId,index,manifest:m,order,versions,recognized};
    }catch(e){if(e instanceof TypeError)return null;throw e;}
  }
  static preparePartition(s,m,index,expectedSnapshotId){
    const p=ReferenceState.#partition(s,m,index);if(!p||p.order.expectedSnapshotId!==expectedSnapshotId)return rejected('partition_manifest_scope_or_head');
    const v=ReferenceState.#prepare(s,p.order,p);return v.status==='Prepared'?{...v,partitionPlanId:p.planId,partitionIndex:index,orderId:p.order.orderId}:v;
  }
  static settlePartition(s,m,index,expectedSnapshotId,evidence){
    const p=ReferenceState.#partition(s,m,index);if(!p||p.order.expectedSnapshotId!==expectedSnapshotId)return rejected('partition_manifest_scope_or_head');
    return ReferenceState.#settle(s,p.order,evidence,p);
  }
  static partitionProgress(s,planId){
    if(!ReferenceState.valid(s))throw new TypeError('reference_state_required');
    const p=s.#record.partitionPlans?.find(x=>x.planId===planId);if(!p)return null;
    const receipts=history(s.#record).filter(x=>x.partitionPlanId===planId);
    return structuredClone({...p,applied:receipts.map(r=>({index:r.partitionIndex,orderId:r.orderId,snapshotId:r.snapshotId}))});
  }
  static receipts(s) {
    if(!ReferenceState.valid(s)) throw new TypeError('reference_state_required');
    return structuredClone(history(s.#record));
  }
  static policies(s) {
    if(!ReferenceState.valid(s))throw new TypeError('reference_state_required');
    return structuredClone(s.#record.agreementRevisionPolicies??[]);
  }
  static revisions(s) {
    if(!ReferenceState.valid(s))throw new TypeError('reference_state_required');
    return structuredClone(revisions(s.#record));
  }
  static prepareRevision(s,x){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const v=validateRevision(s.#record,x);
    if(v.status==='Rejected')return v;
    return {status:'Prepared',intentDigest:v.intentDigest,bundleId:v.bundleId,requiredParties:v.policy?[...v.policy.requiredParties]:[v.actor],effectiveAuthorization:false};
  }
  static revise(s,x,evidence){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const r=s.#record,snap=r.snapshot,v=validateRevision(r,x);
    if(v.status==='Rejected')return v;
    const consents=revisionConsents(v,x,evidence);
    if(!consents)return rejected('revision_consent');
    const after=structuredClone(x.after);
    const agreements=x.kind==='Agreement'?snap.agreements.map(a=>a===v.before?after:a):snap.agreements;
    const needs=x.kind==='Agreement'?snap.needs:snap.needs.map(n=>n===v.before?{...n,[x.kind==='Valuation'?'valuation':'authorization']:after}:n);
    const snapshotId=`spref-${digest(snap.snapshotId,'reviseFinancialTerms',{command:x,evidence:consents,intentDigest:v.intentDigest})}`;
    const receipt={kind:x.kind,targetId:x.targetId,mode:'Hypothetical',context:{...snap.context,at:x.at},previousSnapshotId:snap.snapshotId,snapshotId,intentDigest:v.intentDigest,bundleId:v.bundleId,before:v.before,after,evidence:consents,...(v.authorityMandate?{authorityMandate:structuredClone(v.authorityMandate)}:{}),effectiveAuthorization:false};
    const next={...snap,snapshotId,context:{...snap.context,at:x.at},agreements,needs};
    return {...applied(new ReferenceState(token,{...r,snapshot:next,revisions:[...revisions(r),receipt],revisionEvidence:(r.revisionEvidence??0)+consents.length}),snapshotId),receipt:structuredClone(receipt)};
  }
  static prepareAdaptive(s,x){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const v=validateAdaptiveRevision(s.#record,x);if(v.status==='Rejected')return v;
    return {status:'Prepared',intentDigest:v.intentDigest,bundleId:v.bundleId,requiredActors:v.requiredActors,effectiveAuthorization:false};
  }
  static reviseAdaptive(s,x,evidence){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const r=s.#record,snap=r.snapshot,v=validateAdaptiveRevision(r,x);if(v.status==='Rejected')return v;
    const consents=adaptiveConsents(v,evidence);if(!consents)return rejected('adaptive_revision_consent');
    const snapshotId=`spref-${digest(snap.snapshotId,'reviseAdaptiveTerms',{command:x,evidence:consents,intentDigest:v.intentDigest})}`;
    const receipt={kind:x.kind,targetId:x.targetId,mode:'Hypothetical',context:{...snap.context,at:x.at},previousSnapshotId:snap.snapshotId,snapshotId,intentDigest:v.intentDigest,bundleId:v.bundleId,before:structuredClone(v.before),after:structuredClone(x.after),...(v.authorityMandate?{authorityMandate:structuredClone(v.authorityMandate)}:{}),...(['EligibilityStatus','EligibilityStatusDelegated'].includes(x.kind)?{previousRestrictions:structuredClone(v.current)}:{}),evidence:consents,effectiveAuthorization:false};
    const next={...snap,...structuredClone(v.changes),snapshotId,context:{...snap.context,at:x.at}};
    const policies=v.policy?[...r.agreementRevisionPolicies.filter(p=>p.agreementId!==v.policy.agreementId),structuredClone(v.policy)].sort((a,b)=>cmp(a.agreementId,b.agreementId)):r.agreementRevisionPolicies;
    return {...applied(new ReferenceState(token,{...r,snapshot:next,agreementRevisionPolicies:policies,revisions:[...revisions(r),receipt],agreementRevocations:(r.agreementRevocations??0)+(x.kind==='RevokeDelegation'?1:0),revisionEvidence:(r.revisionEvidence??0)+(x.kind==='RevokeDelegation'?0:consents.length)}),snapshotId),receipt:structuredClone(receipt)};
  }
  static readAuthorityMandates(s){if(!ReferenceState.valid(s))throw new TypeError('reference_state_required');return structuredClone(s.#record.authorityMandates??[]);}
  static #authority(s,x){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const r=s.#record,snap=r.snapshot;
    if(!lifecycleCommand(r,x,['targetId','after'])||(x.after?.representativeId!==null&&(revisions(r).length-(r.agreementRevocations??0)>=REVISION_LIMITS.revisions||(r.revisionEvidence??0)>=REVISION_LIMITS.evidence)))return rejected('authority_mandate_scope');
    const v=validateAuthoritySuccessor(snap,r.authorityMandates??[],x.targetId,x.after,x.at),seen=versionEvidenceIds(r);
    if(!v||seen.has(x.after.evidenceId))return rejected('authority_mandate');
    return {...v,status:'Prepared',intentDigest:digest(snap.snapshotId,'hypothetical-authority-mandate/v1',{command:x,before:v.before}),bundleId:x.after.evidenceId,requiredActors:[v.holderId],seen,consentKind:'HypotheticalAuthorityMandateConsent'};
  }
  static prepareAuthority(s,x){const v=ReferenceState.#authority(s,x);return v.status==='Rejected'?v:{status:'Prepared',requiredActors:v.requiredActors,intentDigest:v.intentDigest,effectiveAuthorization:false};}
  static reviseAuthority(s,x,evidence){
    const v=ReferenceState.#authority(s,x);if(v.status==='Rejected')return v;
    const consents=adaptiveConsents(v,evidence);if(!consents)return rejected('authority_mandate_consent');
    const r=s.#record,snap=r.snapshot,snapshotId=`spref-${digest(snap.snapshotId,'reviseAuthorityMandate',{command:x,evidence:consents})}`;
    const receipt={kind:'AuthorityMandate',targetId:x.targetId,mode:'Hypothetical',context:{...snap.context,at:x.at},previousSnapshotId:snap.snapshotId,snapshotId,intentDigest:v.intentDigest,bundleId:v.bundleId,before:structuredClone(v.before),after:structuredClone(v.after),evidence:consents,effectiveAuthorization:false};
    const mandates=[...(r.authorityMandates??[]).filter(m=>authorityKey(m.faculty,m.targetId)!==authorityKey(v.after.faculty,x.targetId)),structuredClone(v.after)].sort((a,b)=>cmp(a.faculty,b.faculty)||cmp(a.targetId,b.targetId));
    return {...applied(new ReferenceState(token,{...r,snapshot:{...snap,snapshotId,context:{...snap.context,at:x.at}},authorityMandates:mandates,...(v.after.representativeId===null?{lifecycle:[...lifecycle(r),receipt]}:{revisions:[...revisions(r),receipt],revisionEvidence:(r.revisionEvidence??0)+consents.length})}),snapshotId),receipt:structuredClone(receipt)};
  }
  static prepareRate(s,x){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const r=s.#record,snap=r.snapshot,b=snap.rate,a=Object.getOwnPropertyDescriptor(x??{},'after')?.value;
    if(snap.profile!==ADAPTIVE_PROFILE||!lifecycleCommand(r,x,['after'])||snap.project.phase!=='Open'||!active(snap.project,x.at)||r.rates.length>=REVISION_LIMITS.revisions||rateFactor(a,snap.Q)===null||a.rateId!==b.rateId||a.authorityId!==b.authorityId||b.version===MAX_U64||a.version!==b.version+1n||a.validFrom!==x.at||a.validUntil>snap.project.validUntil||versionEvidenceIds(r).has(a.evidenceId))return rejected('rate_revision');
    const authorityMandate=(r.authorityMandates??[]).find(m=>m.faculty==='ReviseRate'&&m.targetId===b.rateId);const actor=authorityActor(authorityMandate,b.authorityId,x.at,x.at+1n);if(!actor)return rejected('authority_mandate_window');
    return {status:'Prepared',requiredActors:[actor],intentDigest:digest(snap.snapshotId,'hypothetical-rate-revision/v1',{command:x,before:b,...(authorityMandate?{authorityMandate}:{})}),...(authorityMandate?{authorityMandate:structuredClone(authorityMandate)}:{}),effectiveAuthorization:false};
  }
  static reviseRate(s,x,evidence){
    const v=ReferenceState.prepareRate(s,x);if(v.status==='Rejected')return v;
    const r=s.#record,snap=r.snapshot;
    if(!dense(evidence,1)||evidence.length!==1)return rejected('rate_consent');
    const e=evidence[0];if(!shape(e,['kind','id','actorId','intentDigest'])||e.kind!=='HypotheticalRateConsent'||!id(e.id)||e.id===x.after.evidenceId||versionEvidenceIds(r).has(e.id)||e.actorId!==v.requiredActors[0]||e.intentDigest!==v.intentDigest)return rejected('rate_consent');
    const after=structuredClone(x.after),snapshotId=`spref-${digest(snap.snapshotId,'reviseRate',{command:x,evidence})}`;
    const receipt={kind:'HypotheticalRateRevision',mode:'Hypothetical',...Object.fromEntries(scope.map(k=>[k,x[k]])),at:x.at,previousSnapshotId:snap.snapshotId,snapshotId,before:structuredClone(snap.rate),after,evidence:structuredClone(evidence),...(v.authorityMandate?{authorityMandate:v.authorityMandate}:{}),effectiveAuthorization:false};
    return {...applied(new ReferenceState(token,{...r,snapshot:{...snap,rate:after,snapshotId,context:{...snap.context,at:x.at}},rates:[...r.rates,after],lifecycle:[...lifecycle(r),receipt]}),snapshotId),receipt:structuredClone(receipt)};
  }
  static prepareClosing(s,x){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    return closingIntent(s.#record,x);
  }
  static lifecycle(s){
    if(!ReferenceState.valid(s))throw new TypeError('reference_state_required');
    return structuredClone(lifecycle(s.#record));
  }
  static closingAuthorities(s){
    if(!ReferenceState.valid(s))throw new TypeError('reference_state_required');
    return structuredClone(s.#record.closingAuthorities);
  }
  static #transition(s,x,kind,details,changes){
    const r=s.#record,snap=r.snapshot;
    const snapshotId=`spref-${digest(snap.snapshotId,kind,{command:x,details})}`;
    const receipt={kind,mode:'Hypothetical',...Object.fromEntries(scope.map(k=>[k,x[k]])),at:x.at,previousSnapshotId:snap.snapshotId,snapshotId,...details,effectiveAuthorization:false};
    const next={...snap,...changes,snapshotId,context:{...snap.context,at:x.at}};
    return {...applied(new ReferenceState(token,{...r,snapshot:next,lifecycle:[...lifecycle(r),receipt]}),snapshotId),receipt:structuredClone(receipt)};
  }
  static beginClosing(s,x,evidence){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const r=s.#record,v=closingIntent(r,x);
    if(v.status==='Rejected')return v;
    const consents=closingEvidence(r,v,evidence);
    if(!consents)return rejected('closing_consent');
    return ReferenceState.#transition(s,x,'HypotheticalBeginClosing',{reason:v.reason,intentDigest:v.intentDigest,evidence:consents},{project:{...r.snapshot.project,phase:'Closing'}});
  }
  static retire(s,x){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const r=s.#record,snap=r.snapshot,p=snap.project;
    if(!lifecycleCommand(r,x,['commitmentId'])||!id(x.commitmentId)||!['Open','Closing'].includes(p.phase))return rejected('retire_scope_head_or_phase');
    const c=snap.commitments.find(c=>c.commitmentId===x.commitmentId);
    if(!c||c.status!=='Live'||c.version===MAX||c.capital!==c.disbursed+c.returned+c.remaining)return rejected('retire_commitment');
    if(p.phase!=='Closing'&&x.at<c.validUntil)return rejected('retire_not_eligible');
    const successor={...c,version:c.version+1n,status:'Retired',returned:c.returned+c.remaining,remaining:0n};
    const commitments=snap.commitments.map(i=>i===c?successor:i);
    return ReferenceState.#transition(s,x,'HypotheticalRetirement',{reason:p.phase==='Closing'?'ProjectClosing':'CommitmentExpired',commitmentId:c.commitmentId,agreementId:c.agreementId,assetId:r.denomination.assetId,refundOwnerId:c.refundOwnerId,amount:c.remaining,beforeVersion:c.version,afterVersion:successor.version,payments:c.remaining===0n?[]:[{recipientId:c.refundOwnerId,amount:c.remaining}]},{commitments});
  }
  static finishClosing(s,x){
    if(!ReferenceState.valid(s))return rejected('reference_state_required');
    const r=s.#record,snap=r.snapshot;
    if(!lifecycleCommand(r,x)||snap.project.phase!=='Closing')return rejected('finish_scope_head_or_phase');
    if(snap.commitments.some(c=>c.status!=='Retired'||c.remaining!==0n||c.capital!==c.disbursed+c.returned))return rejected('finish_live_commitments');
    return ReferenceState.#transition(s,x,'HypotheticalFinishClosing',{retiredCommitments:snap.commitments.length},{project:{...snap.project,phase:'Closed'}});
  }
  static commit(s,x,expand=false) {
    if(!ReferenceState.valid(s)) return rejected('reference_state_required');
    const r=s.#record, snap=r.snapshot,c=snap.context,p=snap.project;
    if(!shape(x,[...scope,'mode','expectedSnapshotId','at','commitmentId','agreementId','agreementVersion','agreementEvidenceId','funderId','refundOwnerId','amount','validFrom','validUntil','hypothesis',...(expand?['commitmentVersion']:[])]) || x.mode!=='Hypothetical' || !same(x,c) || x.expectedSnapshotId!==snap.snapshotId || !uint(x.at) || x.at<c.at || !['commitmentId','agreementId','agreementEvidenceId','funderId','refundOwnerId'].every(k=>id(x[k])) || !pos(x.agreementVersion) || !pos(x.amount) || !window(x) || !assumption(x.hypothesis,'HypotheticalContribution',x.funderId)) return rejected('contribution_shape_scope_or_hypothesis');
    if(p.phase!=='Open' || !active(p,x.at) || !active(x,x.at)) return rejected('project_or_commitment_window');
    const a=snap.agreements.find(a=>a.agreementId===x.agreementId);
    if(!a || a.funderId!==x.funderId || a.version!==x.agreementVersion || a.evidenceId!==x.agreementEvidenceId || !active(a,x.at)) return rejected('agreement_link_or_window');
    if(x.amount>MAX_U64||x.validUntil>MAX_U64||r.hypotheses.length>=DUAL_LIMITS.incomes+1)return rejected('dual_contribution_limit');
    if(expand){
      const before=snap.commitments.find(c=>c.commitmentId===x.commitmentId);
      if(!before||before.status!=='Live'||before.version===MAX||x.commitmentVersion!==before.version||!eq(before,x,['agreementId','funderId','refundOwnerId','validFrom','validUntil'])||before.capital+x.amount>MAX_U64||evidenceIds(r).has(x.hypothesis.id))return rejected('amplification_identity_or_limit');
      const hash=digest(snap.snapshotId,'expandFunds',x),snapshotId=`spref-${hash}`;
      const commitment={...before,version:before.version+1n,capital:before.capital+x.amount,remaining:before.remaining+x.amount};
      const hypothesis={...x.hypothesis,at:x.at,commitmentId:x.commitmentId,amount:x.amount,agreementVersion:x.agreementVersion,agreementEvidenceId:x.agreementEvidenceId,previousSnapshotId:snap.snapshotId,digest:hash,snapshotId};
      return applied(new ReferenceState(token,{...r,snapshot:{...snap,snapshotId,context:{...c,at:x.at},commitments:snap.commitments.map(i=>i===before?commitment:i)},hypotheses:[...r.hypotheses,hypothesis]}),snapshotId);
    }
    if(snap.commitments.length>=limits.commitments) return rejected('commitment_cardinality');
    if(snap.commitments.some(c=>c.commitmentId===x.commitmentId) || evidenceIds(r).has(x.hypothesis.id)) return rejected('duplicate_identity_or_hypothesis');
    const hash=digest(snap.snapshotId,'commitFunds',x), snapshotId=`spref-${hash}`;
    const commitment={scenarioId:c.scenarioId,projectId:c.projectId,unitId:c.unitId,mode:'Hypothetical',commitmentId:x.commitmentId,agreementId:x.agreementId,funderId:x.funderId,refundOwnerId:x.refundOwnerId,version:1n,status:'Live',validFrom:x.validFrom,validUntil:x.validUntil,capital:x.amount,disbursed:0n,returned:0n,remaining:x.amount,recognized:0n};
    const next={...snap,snapshotId,context:{...c,at:x.at},commitments:[...snap.commitments,commitment]};
    const hypothesis={...x.hypothesis,at:x.at,commitmentId:x.commitmentId,amount:x.amount,agreementVersion:x.agreementVersion,agreementEvidenceId:x.agreementEvidenceId,previousSnapshotId:snap.snapshotId,digest:hash,snapshotId};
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

export const readAgreementRevisionPolicies=state=>ReferenceState.policies(state);
export const readRevisions=state=>ReferenceState.revisions(state);
export const prepareFinancialRevision=(state,command)=>ReferenceState.prepareRevision(state,command);
export const reviseFinancialTerms=(state,command,evidence)=>ReferenceState.revise(state,command,evidence);

export const prepareClosing=(state,command)=>ReferenceState.prepareClosing(state,command);
export const beginClosing=(state,command,evidence=[])=>ReferenceState.beginClosing(state,command,evidence);
export const retireCommitment=(state,command)=>ReferenceState.retire(state,command);
export const finishClosing=(state,command)=>ReferenceState.finishClosing(state,command);
export const readLifecycle=(state)=>ReferenceState.lifecycle(state);
export const readClosingAuthorities=(state)=>ReferenceState.closingAuthorities(state);

export const expandFunds=(state,command)=>ReferenceState.commit(state,command,true);
export const prepareRateRevision=(state,command)=>ReferenceState.prepareRate(state,command);
export const reviseRate=(state,command,evidence)=>ReferenceState.reviseRate(state,command,evidence);

export const prepareAdaptiveRevision=(state,command)=>ReferenceState.prepareAdaptive(state,command);
export const reviseAdaptiveTerms=(state,command,evidence)=>ReferenceState.reviseAdaptive(state,command,evidence);

export const preparePartition=(state,manifest,index,head)=>ReferenceState.preparePartition(state,manifest,index,head);
export const settlePartition=(state,manifest,index,head,evidence)=>ReferenceState.settlePartition(state,manifest,index,head,evidence);
export const readPartitionProgress=(state,planId)=>ReferenceState.partitionProgress(state,planId);

export const readAuthorityMandates=s=>ReferenceState.readAuthorityMandates(s);
export const prepareAuthorityMandate=(s,x)=>ReferenceState.prepareAuthority(s,x);
export const reviseAuthorityMandate=(s,x,e)=>ReferenceState.reviseAuthority(s,x,e);
