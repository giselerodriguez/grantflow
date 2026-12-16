// GM: prepara consentimiento, no acredita firmas, no muta SP ni emite permisos.
import {checkAgreementRevision,evaluateAgreement} from './index.mjs';
import {prepareRevisionConsent,checkHypotheticalRevisionConsent} from './revision-consent.mjs';
import {ADAPTIVE_PROFILE,ELIGIBILITY_CONSENT_KIND,eligibilityDigest,ELIGIBILITY_STATUS_CONSENT_KIND,eligibilityStatusDigest,validateEligibilityStatus,DIRECT_MAXIMUM_CONSENT_KIND,directMaximumDigest} from '../economic-contracts/adaptive-profile-v2.mjs';
const scope=['scenarioId','projectId','unitId'];
const max=(1n<<64n)-1n;
const maxVersion=(1n<<256n)-1n;
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const uint=x=>typeof x==='bigint'&&x>=0n&&x<=max;
const shape=(x,ks)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;});
const dense=(xs,n)=>Array.isArray(xs)&&Object.getPrototypeOf(xs)===Array.prototype&&xs.length<=n&&Reflect.ownKeys(xs).length===xs.length+1&&Array.from({length:xs.length},(_,i)=>Object.getOwnPropertyDescriptor(xs,String(i))).every(d=>d?.enumerable&&'value'in d);
const denied=reason=>({status:'Denied',reason,effectiveAuthorization:false});
const matches=(x,y,ks)=>ks.every(k=>x[k]===y[k]);
const window=x=>uint(x.validFrom)&&uint(x.validUntil)&&x.validFrom<x.validUntil;
function maximumOnly(snapshot,after){
 const prepared=prepareRevisionConsent(snapshot,after);
 if(prepared.status!=='PreparedHypothetical')return prepared;
 if(snapshot.agreement.categories.length!==after.categories.length||snapshot.agreement.needs.length!==after.needs.length)return denied('eligibility_requires_direct_consent');
 return prepared;
}
export const prepareMaximumRevisionConsent=maximumOnly;
export function checkMaximumRevisionConsent(snapshot,after,evidence){
 const p=maximumOnly(snapshot,after);return p.status==='PreparedHypothetical'?checkHypotheticalRevisionConsent(snapshot,after,evidence):p;
}
function parties(policy,before){
 if(policy===null)return [before.funderId];
 if(!shape(policy,[...scope,'agreementId','policyId','version','validFrom','validUntil','requiredParties','grants'])||!matches(policy,before,[...scope,'agreementId'])||!id(policy.policyId)||typeof policy.version!=='bigint'||policy.version<1n||policy.version>maxVersion||!window(policy)||!dense(policy.requiredParties,512)||!dense(policy.grants,512))return null;
 const required=new Set(policy.requiredParties),seen=new Set(),ids=new Set();
 if(required.size!==policy.requiredParties.length||!policy.requiredParties.every(id)||!required.has(before.funderId))return null;
 for(const g of policy.grants){if(!shape(g,['grantId','partyId','actorId','action','validFrom','validUntil'])||![g.grantId,g.partyId,g.actorId].every(id)||g.action!=='ReviseAgreementLimits'||!required.has(g.partyId)||ids.has(g.grantId)||!window(g)||g.validFrom<policy.validFrom||g.validUntil>policy.validUntil)return null;seen.add(g.partyId);ids.add(g.grantId);}
 return seen.size===required.size?[...required].sort():null;
}
// Observación económica explícita, sin dependencias de Reference o PostgreSQL.
export function prepareEligibilityConsent(observation,x){
 if(!shape(observation,['profile','assetId','snapshotId','context','agreement','policy'])||observation.profile!==ADAPTIVE_PROFILE||!id(observation.assetId)||!id(observation.snapshotId)||!shape(observation.context,[...scope,'at'])||!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||x.kind!=='Eligibility'||x.expectedSnapshotId!==observation.snapshotId||!uint(x.at)||!uint(observation.context.at)||x.at<observation.context.at||!matches(x,observation.context,scope))return denied('eligibility_scope');
 const {agreement:before,policy,assetId}=observation,after=x.after,context={...observation.context,at:x.at};
 if(checkAgreementRevision(before,after,context).status!=='StructurallyConsistent'||evaluateAgreement(before,context).status!=='Evaluated'||before.agreementId!==x.targetId||!matches(before,after,['validFrom','validUntil','totalLimit'])||!uint(after.version))return denied('eligibility_structure');
 const cats=new Map(after.categories.map(c=>[c.categoryId,c]));const rels=new Map(after.needs.map(n=>[n.needId,n]));
 if(before.categories.some(c=>cats.get(c.categoryId).limit!==c.limit)||before.needs.some(n=>rels.get(n.needId).limit!==n.limit))return denied('eligibility_existing_maximum');
 if(before.categories.length===after.categories.length&&before.needs.length===after.needs.length)return denied('eligibility_no_expansion');
 const requiredActors=parties(policy,before);if(!requiredActors)return denied('eligibility_policy');
 return {status:'PreparedHypothetical',intentDigest:eligibilityDigest({assetId,command:x,before,policy,requiredActors}),bundleId:after.evidenceId,requiredActors,consentKind:ELIGIBILITY_CONSENT_KIND,effectiveAuthorization:false};
}
function checkDirectConsent(p,evidence){
 if(p.status!=='PreparedHypothetical')return p;
 if(!dense(evidence,512)||evidence.length!==p.requiredActors.length)return denied('eligibility_consent');
 const actors=new Set(p.requiredActors),ids=new Set([p.bundleId]);
 for(const e of evidence){if(!shape(e,['kind','id','actorId','intentDigest'])||e.kind!==p.consentKind||!id(e.id)||ids.has(e.id)||!actors.delete(e.actorId)||e.intentDigest!==p.intentDigest)return denied('eligibility_consent');ids.add(e.id);}
 return {status:'HypotheticalConsentSatisfied',intentDigest:p.intentDigest,effectiveAuthorization:false};
}
export const checkEligibilityConsent=(observation,x,evidence)=>checkDirectConsent(prepareEligibilityConsent(observation,x),evidence);

export function prepareEligibilityStatusConsent(observation,x){
 if(!shape(observation,['profile','assetId','snapshotId','context','agreement','policy','current'])||observation.profile!==ADAPTIVE_PROFILE||!id(observation.assetId)||!id(observation.snapshotId)||!shape(observation.context,[...scope,'at'])||!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||x.kind!=='EligibilityStatus'||x.expectedSnapshotId!==observation.snapshotId||!uint(x.at)||!uint(observation.context.at)||x.at<observation.context.at||!matches(x,observation.context,scope))return denied('eligibility_status_scope');
 const {agreement:before,policy,assetId,current}=observation,context={...observation.context,at:x.at};
 if(evaluateAgreement(before,context).status!=='Evaluated'||before.agreementId!==x.targetId||!validateEligibilityStatus(before,current,x.after))return denied('eligibility_status_successor');
 const requiredActors=parties(policy,before);if(!requiredActors)return denied('eligibility_policy');
 return {status:'PreparedHypothetical',intentDigest:eligibilityStatusDigest({assetId,command:x,before,policy,current,requiredActors}),bundleId:x.after.evidenceId,requiredActors,consentKind:ELIGIBILITY_STATUS_CONSENT_KIND,effectiveAuthorization:false};
}
export const checkEligibilityStatusConsent=(observation,x,evidence)=>checkDirectConsent(prepareEligibilityStatusConsent(observation,x),evidence);
export function prepareDirectMaximumConsent(observation,x){
 if(!shape(observation,['profile','assetId','snapshotId','context','agreement','policy'])||observation.profile!==ADAPTIVE_PROFILE||!id(observation.assetId)||!id(observation.snapshotId)||!shape(observation.context,[...scope,'at'])||!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||x.kind!=='AgreementDirect'||x.expectedSnapshotId!==observation.snapshotId||!uint(x.at)||!uint(observation.context.at)||x.at<observation.context.at||!matches(x,observation.context,scope))return denied('direct_maximum_scope');
 const {agreement:before,policy,assetId}=observation,after=x.after,context={...observation.context,at:x.at};
 if(checkAgreementRevision(before,after,context).status!=='StructurallyConsistent'||evaluateAgreement(before,context).status!=='Evaluated'||before.agreementId!==x.targetId||!matches(before,after,['validFrom','validUntil'])||!uint(after.version))return denied('direct_maximum_structure');
 if(before.categories.length!==after.categories.length||before.needs.length!==after.needs.length)return denied('eligibility_requires_direct_consent');
 const requiredActors=parties(policy,before);if(!requiredActors)return denied('eligibility_policy');
 return {status:'PreparedHypothetical',intentDigest:directMaximumDigest({assetId,command:x,before,policy,requiredActors}),bundleId:after.evidenceId,requiredActors,consentKind:DIRECT_MAXIMUM_CONSENT_KIND,effectiveAuthorization:false};
}
export const checkDirectMaximumConsent=(observation,x,evidence)=>checkDirectConsent(prepareDirectMaximumConsent(observation,x),evidence);
