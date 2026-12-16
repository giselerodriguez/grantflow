// Aplicación, no SP. Proyecta una lectura SQL autorizada al contrato puro de AE/GM.
// El tag Hypothetical es sólo el tipo interno de una propuesta sin efecto.
import {authorityKey,authorityActor,indexAuthorityMandates} from '../economic-contracts/authority-mandates.mjs';
import {indexJointObligations,jointPartitionOK} from '../economic-contracts/joint-obligations.mjs';
import {planAllocation} from './allocation-projection-v3.mjs';
import {ADAPTIVE_PROFILE} from '../economic-contracts/adaptive-profile-v2.mjs';
import {createPartitionPlan,inspectPartitionPlan,PARTITION_LIMITS} from '../economic-contracts/partition-plan.mjs';
import {contains,DUAL_LIMITS,rateFactor} from '../economic-contracts/dual-profile.mjs';
const MAX=(1n<<256n)-1n, U64=(1n<<64n)-1n;
const fail=reason=>({status:'Rejected',reason,effectiveAuthorization:false});
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const uint=(x,m=MAX)=>typeof x==='bigint'&&x>=0n&&x<=m;
const num=x=>{if(typeof x!=='string'||x.length>78||!/^(0|[1-9][0-9]*)$/.test(x)||/[^0-9]/.test(x)||BigInt(x)>MAX)throw new TypeError('quantity');return BigInt(x);};
const numeric=new Set(['Q','head','lastAt','validFrom','validUntil','version','p','q','amount','cap','limit','spent','totalLimit','capital','disbursed','returned','remaining','recognized','paid','valuationVersion','baseVersion','exigibleFrom','dueAt']);
// La entrada es el JSON de una única lectura del puerto, no un DTO editable del navegador.
function decode(x,depth=0){
 if(depth>12)throw new TypeError('depth');
 if(x===null||typeof x==='string')return x;
 if(Array.isArray(x)){
  if(Object.getPrototypeOf(x)!==Array.prototype||x.length>8192||Reflect.ownKeys(x).length!==x.length+1)throw new TypeError('array');
  return Array.from({length:x.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d?.enumerable||!('value'in d))throw new TypeError('array value');return decode(d.value,depth+1);});
 }
 if(!x||Object.getPrototypeOf(x)!==Object.prototype)throw new TypeError('record');
 const pairs=[];for(const k of Reflect.ownKeys(x)){const d=Object.getOwnPropertyDescriptor(x,k);if(typeof k!=='string'||['__proto__','constructor','prototype'].includes(k)||!d?.enumerable||!('value'in d))throw new TypeError('field');pairs.push([k,numeric.has(k)?num(d.value):decode(d.value,depth+1)]);}return Object.fromEntries(pairs);
}
const shape=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;});
const key=(...parts)=>JSON.stringify(parts);
const group=(xs,field)=>{const m=new Map();for(const x of xs){const {agreementId,...rest}=x;if(!m.has(agreementId))m.set(agreementId,[]);m.get(agreementId).push(rest);}return m;};
const unique=(xs,field)=>{const m=new Map();for(const x of xs){if(!id(x[field])||m.has(x[field]))throw new TypeError('duplicate');m.set(x[field],x);}return m;};
function request(r){
 if(!shape(r,['workspaceId','projectId','requestId','executorId','orderId','at','validUntil','selection'])||!['workspaceId','projectId','requestId','executorId','orderId'].every(k=>id(r[k]))||!uint(r.at,U64)||!uint(r.validUntil,U64)||r.at>=r.validUntil||!Array.isArray(r.selection)||Object.getPrototypeOf(r.selection)!==Array.prototype||r.selection.length>512||Reflect.ownKeys(r.selection).length!==r.selection.length+1)throw new TypeError('request');
 const selection=Array.from({length:r.selection.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(r.selection,String(i));if(!d?.enumerable||!('value'in d)||!id(d.value))throw new TypeError('selection');return d.value;});
 if(new Set(selection).size!==selection.length)throw new TypeError('selection');return {...r,selection};
}
function prepare(observation,req,partitionGroups){
 try{
  const r=request(req),o=decode(observation);
  if(!shape(o,['workspaceId','projectId','profile','unitId','assetId','Q','head','lastAt','phase','validFrom','validUntil','rate','commitments','agreements','categories','relations','needs','rules',...(Object.hasOwn(o??{},'eligibilityRestrictions')?['eligibilityRestrictions']:[]),...(Object.hasOwn(o??{},'jointObligations')?['jointObligations']:[]),...(Object.hasOwn(o??{},'authorityMandates')?['authorityMandates']:[])])||o.workspaceId!==r.workspaceId||o.projectId!==r.projectId||o.profile!==ADAPTIVE_PROFILE||!id(o.assetId)||!id(o.unitId)||!uint(o.head,U64)||!uint(o.lastAt,U64)||r.at<o.lastAt)return fail('observation_scope_or_time');
  for(const [xs,limit] of [[o.agreements,512],[o.commitments,512],[o.needs,512],[o.categories,8192],[o.relations,8192],[o.rules,512]])if(!Array.isArray(xs)||xs.length>limit)return fail('observation_cardinality');
  if(o.phase!=='Open'||!contains(o,r.at,r.validUntil)||!o.rate||!contains(o.rate,r.at,r.validUntil))return fail('project_or_rate_window');
  const scope={scenarioId:r.workspaceId,projectId:r.projectId,unitId:o.unitId};const context={...scope,at:r.at};const mode='Hypothetical';
  const agreements=unique(o.agreements,'agreementId'),cs=unique(o.commitments,'commitmentId'),ns=unique(o.needs,'needId');
  const cats=group(o.categories),rels=group(o.relations);
  for(const a of [...cats.keys(),...rels.keys()])if(!agreements.has(a))return fail('orphan_scope');
  const snapshot={profile:o.profile,assetId:o.assetId,mode,snapshotId:`fin-head-${o.head}`,context,project:{...scope,phase:o.phase,validFrom:o.validFrom,validUntil:o.validUntil},Q:o.Q,rate:o.rate,...(Object.hasOwn(o,'eligibilityRestrictions')?{eligibilityRestrictions:o.eligibilityRestrictions}:{}),...(Object.hasOwn(o,'jointObligations')?{jointObligations:o.jointObligations}:{}),
    agreements:o.agreements.map(a=>({...a,...scope,categories:cats.get(a.agreementId)??[],needs:rels.get(a.agreementId)??[]})),commitments:o.commitments.map(c=>({...c,...scope,mode})),needs:o.needs.map(n=>({...n,...scope,mode,authorization:{...n.authorization,...scope,needId:n.needId}})),financialRules:o.rules.map(x=>({rule:{...x.rule,...scope,mode},base:{...x.base,...scope}}))};
  const plan=planAllocation(snapshot,r.selection);
  if(plan.status!=='OptimalProjected')return {...plan,effectiveAuthorization:false};
  if(plan.total===0n)return {status:'NoAllocation',plan,effectiveAuthorization:false};
  if(plan.solution.allocations.length>(partitionGroups===null?DUAL_LIMITS.lines:PARTITION_LIMITS.lines))return {status:'Unsupported',reason:partitionGroups===null?'atomic_line_limit':'partition_line_limit',plan,effectiveAuthorization:false};
  const k=rateFactor(o.rate,o.Q);if(k===null||plan.unitSemantics.k!==k)return fail('rate');
  // El proyector resuelve en un instante. No promete factibilidad de un intervalo
  // mayor: si alguna línea queda fuera, rechaza la propuesta completa (no recorta).
  const rulesByScope=new Map();for(const {rule} of o.rules)if(rule.effect==='AuthorizationMaximum'){
   const z=key(rule.agreementId,rule.scopeKind,rule.scopeId);if(!rulesByScope.has(z))rulesByScope.set(z,[]);rulesByScope.get(z).push(rule);
  }
  const mandates=indexAuthorityMandates(o.authorityMandates??[]);if(!mandates)return fail('authority_mandates');
  const settlementActor=n=>authorityActor(mandates.get(authorityKey('AuthorizeSettlement',n.needId)),n.authorizationAuthorityId,r.at,r.validUntil);
  const actors=new Set(),lines=[];
  for(const l of plan.solution.allocations){const c=cs.get(l.sourceId),a=agreements.get(c.agreementId),n=ns.get(l.demandId);
   if(![c,a,n.valuation,n.authorization].every(x=>contains(x,r.at,r.validUntil)))return fail('line_window');
   for(const z of [key(a.agreementId,'Agreement',a.agreementId),key(a.agreementId,'Category',n.categoryId),key(a.agreementId,'Need',n.needId)])if((rulesByScope.get(z)??[]).some(x=>!contains(x,r.at,r.validUntil)))return fail('rule_window');
   const actor=settlementActor(n);if(!actor)return fail('authority_mandate_window');actors.add(a.funderId);actors.add(actor);
   lines.push({commitmentId:c.commitmentId,needId:n.needId,recipientId:n.recipientId,amount:l.amount,recognizedQuanta:l.amount*k,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId});
  }
  if(partitionGroups!==null){
   const joint=indexJointObligations(o.jointObligations??[],o.needs);
   const counts=new Map();for(const l of lines){const g=joint.byNeed.get(l.needId);if(g)counts.set(g.groupId,(counts.get(g.groupId)??0)+1);}
   if([...counts.values()].some(n=>n>DUAL_LIMITS.lines))return {status:'Unsupported',reason:'joint_atomic_line_limit',plan,effectiveAuthorization:false};
   const manifest=createPartitionPlan({profile:o.profile,scopeId:r.workspaceId,projectId:r.projectId,unitId:o.unitId,assetId:o.assetId,at:String(r.at),validUntil:String(r.validUntil),rateVersion:String(o.rate.version),rateEvidenceId:o.rate.evidenceId},lines,partitionGroups),descriptor=inspectPartitionPlan(manifest);
   if(!jointPartitionOK(joint,manifest.lines))return fail('joint_partition_split');
   const partitions=descriptor.children.map(c=>({index:c.index,orderId:c.orderId,consentActors:[...new Set(c.lines.flatMap(l=>[agreements.get(cs.get(l.commitmentId).agreementId).funderId,settlementActor(ns.get(l.needId))]))].sort()}));
   return {status:'PreparedPartitionableProposal',effectiveAuthorization:false,externalTransfer:false,plan,manifest,planId:descriptor.planId,expectedHead:o.head,partitions};
  }
  return {status:'PreparedFinancialProposal',effectiveAuthorization:false,externalTransfer:false,consentActors:[...actors].sort(),plan,command:{workspaceId:r.workspaceId,projectId:r.projectId,requestId:r.requestId,executorId:r.executorId,expectedHead:o.head,at:r.at,operation:'Settle',validUntil:r.validUntil,atomicity:'Atomic',orderId:r.orderId,rateVersion:o.rate.version,rateEvidenceId:o.rate.evidenceId,lines}};
 }catch(e){if(e instanceof TypeError)return fail('malformed_observation_or_request');throw e;}
}
export function prepareFinancialAllocation(observation,req){return prepare(observation,req,null);}
// La selección de grupos es explícita. Una orden Atomic fallida nunca entra aquí automáticamente.
export function preparePartitionedFinancialAllocation(observation,req,groups){if(!Array.isArray(groups))return fail('partition_groups_required');return prepare(observation,req,groups);}
export async function planFinancialProject(reader,req){
 let r;try{r=request(req);}catch(e){if(e instanceof TypeError)return fail('request');throw e;}
 // Sin transacción SQL abierta durante el cálculo si el reader usa autocommit.
 const observation=await reader.readPlanning(r.workspaceId,r.projectId);
 return prepareFinancialAllocation(observation,r);
}
