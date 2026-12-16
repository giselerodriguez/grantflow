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
