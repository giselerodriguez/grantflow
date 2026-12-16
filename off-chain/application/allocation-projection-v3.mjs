// GF-CORE-03D: proyección nominal hipotética. No autoriza ni ejecuta efectos.
import {evaluateJointSelection} from '../governance-model/joint-selection.mjs';
import { evaluateAgreement } from '../governance-model/index.mjs';
import {rateFactor,evaluateProfileRules,profileMaximum} from '../economic-contracts/dual-profile.mjs';
import {ADAPTIVE_PROFILE,indexEligibilityRestrictions} from '../economic-contracts/adaptive-profile-v2.mjs';
import {MAX_U64} from '../economic-contracts/dual-arithmetic.mjs';
import { evaluateNeed } from '../governance-model/valuation.mjs';
import { OPERATING_LIMITS as limits, solveBounded, verifyOptimality } from '../allocation-engine/index.mjs';

export const PROJECTION_API_VERSION = 'hypothetical-allocation-projection/v3';
const scope = ['scenarioId','projectId','unitId'];
const max = (1n << 256n) - 1n;
const uint = x => typeof x === 'bigint' && x >= 0n && x <= max;
const id = x => typeof x === 'string' && x.length > 0 && x.length <= 128 && !/[^A-Za-z0-9._:-]/.test(x);
const shape = (o, keys) => o !== null && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype && Reflect.ownKeys(o).length === keys.length && keys.every(k => { const d=Object.getOwnPropertyDescriptor(o,k); return d?.enumerable && 'value' in d; });
const dense = (a, n) => Array.isArray(a) && Object.getPrototypeOf(a) === Array.prototype && a.length <= n && Reflect.ownKeys(a).length === a.length+1 && Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable && 'value' in d);
const same = (a,b) => scope.every(k=>a[k]===b[k]);
const window = x => uint(x.validFrom) && uint(x.validUntil) && x.validFrom < x.validUntil;
const active = (x,t) => x.validFrom <= t && t < x.validUntil;
const min = (a,b) => a<b?a:b;
const invalid = reason => ({status:'InvalidInput',reason});
const unsupported = reason => ({status:'Unsupported',reason});
const unknown = reason => ({status:'Unknown',reason});
const sum = xs => xs.reduce((a,b)=>a+b,0n);
const bump = (map,key,n) => map.set(key,(map.get(key)??0n)+n);
// Perfil completo de máximos absolutos ya materializados. Los hechos de entrada
// son hipotéticos suministrados por la aplicación, no evidencia autenticada.
export function projectAllocation(snapshot, selection=[]) {
  const dual=Object.getOwnPropertyDescriptor(snapshot??{},'profile')?.value===ADAPTIVE_PROFILE;
  if (!shape(snapshot,['profile','assetId','mode','snapshotId','context','project','agreements','commitments','needs','rate','Q','financialRules',...(Object.hasOwn(snapshot??{},'eligibilityRestrictions')?['eligibilityRestrictions']:[]),...(Object.hasOwn(snapshot??{},'jointObligations')?['jointObligations']:[])])) return invalid('snapshot_shape');
  if (!dual || snapshot.mode!=='Hypothetical'||!id(snapshot.assetId)) return unsupported('profile_or_mode');
  const {context:c,project:p,agreements:as,commitments:cs,needs:ns}=snapshot;
  if (!id(snapshot.snapshotId) || !shape(c,[...scope,'at']) || !scope.every(k=>id(c[k])) || !uint(c.at) || !shape(p,[...scope,'phase','validFrom','validUntil']) || !same(p,c) || !window(p) || !['Open','Closing','Closed'].includes(p.phase)) return invalid('context_or_project');
  for (const [list,n] of [[as,limits.sources],[cs,limits.sources],[ns,limits.demands],[selection,limits.demands]]) {
    if (Array.isArray(list) && list.length>n) return unknown('snapshot_cardinality');
    if (!dense(list,n)) return invalid('snapshot_array');
  }
  const selected=new Set(selection);
  if (selected.size!==selection.length || !selection.every(id)) return invalid('selection');
  const k=rateFactor(snapshot.rate,snapshot.Q);
  if(k===null||c.at>MAX_U64||p.validUntil>MAX_U64)return invalid('dual_rate');
  let rules;
  const maximum=(a,kind,key,limit)=>profileMaximum(rules,a,kind,key,limit);
  const rem=(limit,spent)=>limit>spent?limit-spent:0n;
  const projectActive=p.phase==='Open' && active(p,c.at)&&active(snapshot.rate,c.at);
  const needs=new Map(), agreements=new Map(), committed=new Map(), needSpent=new Map(), seen=new Set();
  for (const n of ns) {
    const g=evaluateNeed(n,c);
    if (g.status!=='Evaluated' || needs.has(g.needId)) return invalid('need_or_duplicate');
    needs.set(g.needId,g);
  }
  for (const k of selected) if (needs.get(k)?.coverage!=='FULL_REQUIRED' || needs.get(k).demand===0n) return invalid('selection_need');
  const joint=evaluateJointSelection(Object.hasOwn(snapshot,'jointObligations')?snapshot.jointObligations:[],ns,needs,selected);
  if(joint.status!=='Evaluated')return invalid(joint.reason);
  let categoryCount=0, relationCount=0;
  const aRows=[];
  for (const a of as) {
    // Acotar el trabajo global ANTES de invocar GM por cada acuerdo.
    if (!shape(a,[...scope,'agreementId','funderId','version','evidenceId','validFrom','validUntil','totalLimit','spent','categories','needs']) || !Array.isArray(a.categories) || !Array.isArray(a.needs)) return invalid('agreement_shape');
    categoryCount+=a.categories.length; relationCount+=a.needs.length;
    if (categoryCount>limits.relations || relationCount>limits.relations) return unknown('agreement_scope_cardinality');
    const g=evaluateAgreement(a,c);
    if (!['Evaluated','Inactive'].includes(g.status) || agreements.has(a.agreementId)) return invalid('agreement_or_duplicate');
    agreements.set(a.agreementId,{a,g});
  }
  const restricted=indexEligibilityRestrictions(as,Object.hasOwn(snapshot,'eligibilityRestrictions')?snapshot.eligibilityRestrictions:[]);if(!restricted)return invalid('eligibility_restrictions');
  rules=evaluateProfileRules(snapshot.financialRules,as,c);
  if(!rules)return invalid('dual_rules');
  for(const {a,g} of agreements.values()){
    const categories=projectActive&&g.status==='Evaluated' ? a.categories.map(x=>({id:x.categoryId,capacity:restricted.get(a.agreementId)?.categories.has(x.categoryId)?0n:rem(maximum(a.agreementId,'Category',x.categoryId,x.limit),x.spent)/k})) : a.categories.map(x=>({id:x.categoryId,capacity:0n}));
    aRows.push({id:a.agreementId,capacity:projectActive&&g.status==='Evaluated'?rem(maximum(a.agreementId,'Agreement',a.agreementId,a.totalLimit),a.spent)/k:0n,categories});
    for (const n of a.needs) {
      if (needs.get(n.needId)?.categoryId!==n.categoryId) return invalid('agreement_need_link');
      bump(needSpent,n.needId,n.spent);
    }
  }
  const sources=[]; let available=0n, excluded=0n;
  for (const x of cs) {
    if (!shape(x,[...scope,'mode','commitmentId','agreementId','funderId','refundOwnerId','version','status','validFrom','validUntil','capital','disbursed','returned','remaining','recognized']) || !same(x,c) || x.mode!=='Hypothetical' || !['commitmentId','agreementId','funderId','refundOwnerId'].every(k=>id(x[k])) || !uint(x.version) || x.version===0n || !window(x) || !['Live','Retired'].includes(x.status) || !['capital','disbursed','returned','remaining'].every(k=>uint(x[k])) || (!uint(x.recognized)||x.capital>MAX_U64) || x.capital===0n || x.capital!==x.disbursed+x.returned+x.remaining || (x.status==='Retired' && x.remaining!==0n) || seen.has(x.commitmentId)) return invalid('commitment_or_duplicate');
    const link=agreements.get(x.agreementId);
    if (!link || link.a.funderId!==x.funderId) return invalid('commitment_agreement_link');
    seen.add(x.commitmentId); bump(committed,x.agreementId,x.recognized);
    available+=x.remaining;
    const eligible=projectActive && x.status==='Live' && active(x,c.at) && link.g.status==='Evaluated';
    if (!eligible) excluded+=x.remaining;
    sources.push({id:x.commitmentId,agreementId:x.agreementId,capacity:eligible?x.remaining:0n});
  }
  for (const [k,{a}] of agreements) if ((committed.get(k)??0n)!==a.spent) return invalid('commitment_agreement_history');
  for (const n of ns) if ((needSpent.get(n.needId)??0n)!==n.paid) return invalid('agreement_need_history');
  if (p.phase==='Closed' && cs.some(x=>x.status==='Live')) return invalid('closed_live_commitments');
  const demandRows=[], diagnostic=[];
  for (const g of needs.values()) {
    const chosen=selected.size?selected.has(g.needId):g.coverage==='PARTIAL_ALLOWED';
    const cap=chosen&&projectActive&&(g.coverage!=='FULL_REQUIRED'||g.demand%k===0n)?g.capacity/k:0n;
    demandRows.push({id:g.needId,categoryId:g.categoryId,amount:cap});
    diagnostic.push({needId:g.needId,coverage:g.coverage,economicDemand:g.demand,authorizedCapacity:g.capacity,projectedCapacity:cap,selected:chosen,nonRepresentable:g.demand%k});
  }
  const caps=new Map(demandRows.map(d=>[d.id,d.amount]));
  const eligibility=[];
  for (const [agreementId,{a,g}] of agreements) {
    if (!projectActive || g.status!=='Evaluated' || g.remaining===0n) continue;
    for (const n of a.needs) {
      const disabled=restricted.get(a.agreementId);if(disabled?.categories.has(n.categoryId)||disabled?.needs.has(n.needId))continue;
      const cap=min(rem(maximum(a.agreementId,'Need',n.needId,n.limit),n.spent)/k,caps.get(n.needId));
      if (cap>0n) eligibility.push({agreementId,demandId:n.needId,capacity:cap});
    }
  }
  return {status:'Projected',snapshotId:snapshot.snapshotId,context:{...c},selection:[...selection],scope:selected.size?'selected-full-only':'partial-only',problem:{profile:'max-flow/v2',sources,demands:demandRows,agreements:aRows,eligibility},needs:diagnostic,remainingCapital:available,excludedCapital:excluded,unitSemantics:{capital:snapshot.assetId,budget:'quanta',Q:snapshot.Q,k,rateVersion:snapshot.rate.version,rateEvidenceId:snapshot.rate.evidenceId},rules:rules.evaluations};
}

export function planAllocation(snapshot,selection=[]) {
  const projection=projectAllocation(snapshot,selection);
  if (projection.status!=='Projected') return projection;
  const solution=solveBounded(projection.problem);
  if (solution.status!=='Optimal') return solution;
  const verified=verifyOptimality(projection.problem,solution);
  if (verified.status!=='Optimal') return unknown('verification');
  const funded=new Map();
  for (const line of solution.allocations) bump(funded,line.demandId,line.amount);
  const k=projection.unitSemantics?.k??1n;
  const needs=projection.needs.map(n=>({...n,allocated:funded.get(n.needId)??0n,uncovered:n.economicDemand-(funded.get(n.needId)??0n)*k,...(projection.unitSemantics?{recognized:(funded.get(n.needId)??0n)*k}:{})}));
  // No se entrega una propuesta parcial para una selección indivisible fallida.
  if (projection.selection.length && needs.some(n=>n.selected&&n.uncovered!==0n)) return {status:'SelectionInfeasible',snapshotId:projection.snapshotId,scope:projection.scope,selection:projection.selection,relaxationUpperBound:verified.total,cutCapacity:verified.cutCapacity,effectiveAuthorization:false};
  return {status:'OptimalProjected',snapshotId:projection.snapshotId,context:projection.context,scope:projection.scope,selection:projection.selection,problem:projection.problem,solution,needs,total:verified.total,cutCapacity:verified.cutCapacity,economicDemand:sum(needs.map(n=>n.economicDemand)),projectedDemand:sum(needs.map(n=>n.projectedCapacity)),uncovered:sum(needs.map(n=>n.uncovered)),remainingCapital:projection.remainingCapital,excludedCapital:projection.excludedCapital,unused:projection.remainingCapital-verified.total,effectiveAuthorization:false,globalSelectionOptimality:false,...(projection.unitSemantics?{unitSemantics:projection.unitSemantics,recognizedTotal:verified.total*k,rules:projection.rules}:{})};
}
