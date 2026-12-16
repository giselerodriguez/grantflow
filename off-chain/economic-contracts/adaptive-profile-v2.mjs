// Perfil sucesor candidato de CORE-12A. No modifica dual-adaptive/v1.
import {createHash} from 'node:crypto';
export const ADAPTIVE_PROFILE = 'dual-adaptive/v2';
export const ELIGIBILITY_CONSENT_KIND = 'HypotheticalEligibilityConsent';
// Codec de intercambio, no valida autoridad ni aplica transiciones.
function canonical(x){
 if(typeof x==='bigint')return ['integer',x.toString()];
 if(Array.isArray(x))return ['array',x.map(canonical)];
 if(x!==null&&typeof x==='object')return ['object',Object.keys(x).sort().map(k=>[k,canonical(x[k])])];
 return ['scalar',x];
}
export function eligibilityDigest({assetId,command,before,policy,requiredActors}){
 return createHash('sha256').update(JSON.stringify(canonical({domain:'grantflow/agreement-eligibility/v2',profile:ADAPTIVE_PROFILE,assetId,command,before,policy,requiredActors}))).digest('hex');
}

// Estado de elegibilidad separado del máximo. Los ámbitos históricos nunca se borran.
export const ELIGIBILITY_STATUS_CONSENT_KIND='HypotheticalEligibilityStatusConsent';
const ident=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const exact=(x,ks)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;});
const canonicalIds=xs=>Array.isArray(xs)&&Object.getPrototypeOf(xs)===Array.prototype&&xs.length<=8192&&Reflect.ownKeys(xs).length===xs.length+1&&Array.from({length:xs.length},(_,i)=>Object.getOwnPropertyDescriptor(xs,String(i))).every((d,i)=>d?.enumerable&&'value'in d&&ident(d.value)&&(i===0||xs[i-1]<d.value));
export function eligibilityStatusDigest({assetId,command,before,policy,current,requiredActors}){
 return createHash('sha256').update(JSON.stringify(canonical({domain:'grantflow/agreement-eligibility-status/v2',profile:ADAPTIVE_PROFILE,assetId,command,before,policy,current,requiredActors}))).digest('hex');
}
// Valida únicamente la forma, pertenencia y cambio del conjunto de ámbitos.
export function validateEligibilityStatus(agreement,current,after){
 if(!exact(after,['version','evidenceId','validFrom','validUntil','disabledCategories','disabledNeeds'])||typeof after.version!=='bigint'||after.version!==agreement.version+1n||after.version>(1n<<64n)-1n||!ident(after.evidenceId)||after.evidenceId===agreement.evidenceId||after.validFrom!==agreement.validFrom||after.validUntil!==agreement.validUntil)return false;
 const cats=new Set(agreement.categories.map(x=>x.categoryId)),needs=new Set(agreement.needs.map(x=>x.needId));
 if(!exact(current,['disabledCategories','disabledNeeds'])||!canonicalIds(current.disabledCategories)||!canonicalIds(current.disabledNeeds)||!canonicalIds(after.disabledCategories)||!canonicalIds(after.disabledNeeds))return false;
 if(![current,after].every(x=>x.disabledCategories.length<cats.size&&x.disabledCategories.every(k=>cats.has(k))&&x.disabledNeeds.every(k=>needs.has(k))))return false;
 return JSON.stringify(current.disabledCategories)!==JSON.stringify(after.disabledCategories)||JSON.stringify(current.disabledNeeds)!==JSON.stringify(after.disabledNeeds);
}
// Proyección: valida estado de restricciones completo, sin eliminar filas históricas.
// Devuelve índices por acuerdo; null para observación inválida.
export function indexEligibilityRestrictions(agreements,rows){
 if(!Array.isArray(rows)||Object.getPrototypeOf(rows)!==Array.prototype||rows.length>512||Reflect.ownKeys(rows).length!==rows.length+1)return null;
 const a=new Map(agreements.map(x=>[x.agreementId,x])),out=new Map();
 for(let i=0;i<rows.length;i++){
  const d=Object.getOwnPropertyDescriptor(rows,String(i));if(!d?.enumerable||!('value'in d))return null;const r=d.value;
  if(!exact(r,['agreementId','disabledCategories','disabledNeeds'])||!ident(r.agreementId)||!canonicalIds(r.disabledCategories)||!canonicalIds(r.disabledNeeds)||out.has(r.agreementId))return null;
  const x=a.get(r.agreementId);if(!x||!Array.isArray(x.categories)||!Array.isArray(x.needs))return null;
  const cats=new Set(x.categories.map(c=>c.categoryId)),needs=new Set(x.needs.map(n=>n.needId));
  if(r.disabledCategories.length>=cats.size||!r.disabledCategories.every(k=>cats.has(k))||!r.disabledNeeds.every(k=>needs.has(k))||!r.disabledCategories.length&&!r.disabledNeeds.length)return null;
  out.set(r.agreementId,{categories:new Set(r.disabledCategories),needs:new Set(r.disabledNeeds)});
 }
 return out;
}

export const DIRECT_MAXIMUM_CONSENT_KIND='HypotheticalDirectMaximumConsent';
export function directMaximumDigest({assetId,command,before,policy,requiredActors}){
 return createHash('sha256').update(JSON.stringify(canonical({domain:'grantflow/agreement-direct-maximum/v2',profile:ADAPTIVE_PROFILE,assetId,command,before,policy,requiredActors}))).digest('hex');
}

// Mandatos de un acuerdo: los titulares no se deducen de los delegados activos.
// No incluye facultad de cambiar mandatos, transferir capital o consentir una liquidación.
export const AGREEMENT_FACULTIES=Object.freeze(['ReviseAgreementLimits','ReviseAgreementEligibility','ReviseAgreementEligibilityStatus']);
export const MANDATE_CONSENT_KIND='HypotheticalAgreementMandateConsent';
const mandateScope=['scenarioId','projectId','unitId','agreementId'];
const mandateU64=n=>typeof n==='bigint'&&n>=0n&&n<=(1n<<64n)-1n;
const mandateWindow=o=>mandateU64(o.validFrom)&&mandateU64(o.validUntil)&&o.validFrom<o.validUntil;
const mandateList=(a,n)=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length<=n&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable&&'value'in d);
export function validAgreementMandate(p,a){
 if(!exact(p,[...mandateScope,'policyId','version','validFrom','validUntil','requiredParties','grants'])||!mandateScope.every(k=>p[k]===a[k])||!ident(p.policyId)||!mandateU64(p.version)||p.version===0n||!mandateWindow(p)||!mandateList(p.requiredParties,512)||!mandateList(p.grants,512))return false;
 const parties=new Set(p.requiredParties),ids=new Set(),pairs=new Set(),actors=new Set();
 if(parties.size!==p.requiredParties.length||!p.requiredParties.every(ident)||!parties.has(a.funderId))return false;
 for(const g of p.grants){
  if(!exact(g,['grantId','partyId','actorId','action','validFrom','validUntil'])||![g.grantId,g.partyId,g.actorId].every(ident)||!parties.has(g.partyId)||!AGREEMENT_FACULTIES.includes(g.action)||!mandateWindow(g)||g.validFrom<p.validFrom||g.validUntil>p.validUntil||ids.has(g.grantId))return false;
  const pair=JSON.stringify([g.partyId,g.action]),actor=JSON.stringify([g.actorId,g.action]);if(pairs.has(pair)||actors.has(actor))return false;
  ids.add(g.grantId);pairs.add(pair);actors.add(actor);
 }
 return true;
}
export function agreementMandateParties(p,a){return p===null?[a.funderId]:validAgreementMandate(p,a)?[...p.requiredParties].sort():null;}
export function activeAgreementMandate(p,a,action,at){
 if(!validAgreementMandate(p,a)||!AGREEMENT_FACULTIES.includes(action)||!mandateU64(at)||!(p.validFrom<=at&&at<p.validUntil))return null;
 const grants=p.grants.filter(g=>g.action===action&&g.validFrom<=at&&at<g.validUntil);
 return grants.length===p.requiredParties.length?{...p,grants}:null;
}
export function validateMandateSuccessor(a,before,after,at,projectUntil){
 const parties=agreementMandateParties(before,a);
 if(!parties||!validAgreementMandate(after,a)||!mandateU64(at)||!mandateU64(projectUntil)||after.validFrom!==at||after.validUntil>projectUntil||after.version!==(before===null?1n:before.version+1n)||before!==null&&after.policyId!==before.policyId||JSON.stringify([...after.requiredParties].sort())!==JSON.stringify(parties))return false;
 return true;
}
export function mandateDigest({assetId,command,agreement,before,requiredActors}){
 return createHash('sha256').update(JSON.stringify(canonical({domain:'grantflow/agreement-mandate/v2',profile:ADAPTIVE_PROFILE,assetId,command,agreement,before,requiredActors}))).digest('hex');
}

export function ownMandateRevocationParty(a,before,after){
 if(!validAgreementMandate(before,a)||!validAgreementMandate(after,a)||after.policyId!==before.policyId||after.version!==before.version+1n||after.validFrom!==before.validFrom||after.validUntil!==before.validUntil||JSON.stringify([...after.requiredParties].sort())!==JSON.stringify([...before.requiredParties].sort())||after.grants.length>=before.grants.length)return null;
 const old=new Map(before.grants.map(g=>[g.grantId,g]));
 for(const g of after.grants){const b=old.get(g.grantId);if(!b||Object.keys(b).some(k=>b[k]!==g[k]))return null;old.delete(g.grantId);}
 const removed=new Set([...old.values()].map(g=>g.partyId));return removed.size===1?[...removed][0]:null;
}
