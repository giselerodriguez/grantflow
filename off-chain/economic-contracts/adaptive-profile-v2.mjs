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
