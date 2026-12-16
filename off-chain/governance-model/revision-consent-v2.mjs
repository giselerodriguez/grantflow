// GM: prepara consentimiento, no acredita firmas, no muta SP ni emite permisos.
import {checkAgreementRevision,evaluateAgreement} from './index.mjs';
import {prepareRevisionConsent,checkHypotheticalRevisionConsent} from './revision-consent.mjs';
import {ADAPTIVE_PROFILE,ELIGIBILITY_CONSENT_KIND,eligibilityDigest,ELIGIBILITY_STATUS_CONSENT_KIND,eligibilityStatusDigest,validateEligibilityStatus,DIRECT_MAXIMUM_CONSENT_KIND,directMaximumDigest,agreementMandateParties,activeAgreementMandate,validateMandateSuccessor,mandateDigest,MANDATE_CONSENT_KIND,ownMandateRevocationParty} from '../economic-contracts/adaptive-profile-v2.mjs';
const scope=['scenarioId','projectId','unitId'];
const max=(1n<<64n)-1n;
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const uint=x=>typeof x==='bigint'&&x>=0n&&x<=max;
const shape=(x,ks)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;});
const dense=(xs,n)=>Array.isArray(xs)&&Object.getPrototypeOf(xs)===Array.prototype&&xs.length<=n&&Reflect.ownKeys(xs).length===xs.length+1&&Array.from({length:xs.length},(_,i)=>Object.getOwnPropertyDescriptor(xs,String(i))).every(d=>d?.enumerable&&'value'in d);
const denied=reason=>({status:'Denied',reason,effectiveAuthorization:false});
const matches=(x,y,ks)=>ks.every(k=>x[k]===y[k]);
function maximumOnly(snapshot,after){
 if(!shape(snapshot,['mode','snapshotId','context','agreement','policy'])||snapshot.mode!=='Hypothetical'||!shape(snapshot.context,[...scope,'at'])||checkAgreementRevision(snapshot.agreement,after,snapshot.context).status!=='StructurallyConsistent')return denied('maximum_structure');
 const policy=activeAgreementMandate(snapshot.policy,snapshot.agreement,'ReviseAgreementLimits',snapshot.context.at);
 if(!policy)return denied('maximum_mandate');
 const prepared=prepareRevisionConsent({...snapshot,policy},after);
 if(prepared.status!=='PreparedHypothetical')return prepared;
 if(snapshot.agreement.categories.length!==after.categories.length||snapshot.agreement.needs.length!==after.needs.length)return denied('eligibility_requires_direct_consent');
 return prepared;
}
export const prepareMaximumRevisionConsent=maximumOnly;
export function checkMaximumRevisionConsent(snapshot,after,evidence){
 const p=maximumOnly(snapshot,after);return p.status==='PreparedHypothetical'?checkHypotheticalRevisionConsent({...snapshot,policy:activeAgreementMandate(snapshot.policy,snapshot.agreement,'ReviseAgreementLimits',snapshot.context.at)},after,evidence):p;
}
function parties(policy,before){return agreementMandateParties(policy,before);}
function actors(policy,before,kind,at){
 const action=kind==='EligibilityDelegated'?'ReviseAgreementEligibility':kind==='EligibilityStatusDelegated'?'ReviseAgreementEligibilityStatus':null;
 if(!action)return parties(policy,before);
 const selected=activeAgreementMandate(policy,before,action,at);return selected?selected.grants.map(g=>g.actorId).sort():null;
}
// Observación económica explícita, sin dependencias de Reference o PostgreSQL.
export function prepareEligibilityConsent(observation,x){
 if(!shape(observation,['profile','assetId','snapshotId','context','agreement','policy'])||observation.profile!==ADAPTIVE_PROFILE||!id(observation.assetId)||!id(observation.snapshotId)||!shape(observation.context,[...scope,'at'])||!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||!['Eligibility','EligibilityDelegated'].includes(x.kind)||x.expectedSnapshotId!==observation.snapshotId||!uint(x.at)||!uint(observation.context.at)||x.at<observation.context.at||!matches(x,observation.context,scope))return denied('eligibility_scope');
 const {agreement:before,policy,assetId}=observation,after=x.after,context={...observation.context,at:x.at};
 if(checkAgreementRevision(before,after,context).status!=='StructurallyConsistent'||evaluateAgreement(before,context).status!=='Evaluated'||before.agreementId!==x.targetId||!matches(before,after,['validFrom','validUntil','totalLimit'])||!uint(after.version))return denied('eligibility_structure');
 const cats=new Map(after.categories.map(c=>[c.categoryId,c]));const rels=new Map(after.needs.map(n=>[n.needId,n]));
 if(before.categories.some(c=>cats.get(c.categoryId).limit!==c.limit)||before.needs.some(n=>rels.get(n.needId).limit!==n.limit))return denied('eligibility_existing_maximum');
 if(before.categories.length===after.categories.length&&before.needs.length===after.needs.length)return denied('eligibility_no_expansion');
 const requiredActors=actors(policy,before,x.kind,x.at);if(!requiredActors)return denied('eligibility_policy');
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
 if(!shape(observation,['profile','assetId','snapshotId','context','agreement','policy','current'])||observation.profile!==ADAPTIVE_PROFILE||!id(observation.assetId)||!id(observation.snapshotId)||!shape(observation.context,[...scope,'at'])||!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||!['EligibilityStatus','EligibilityStatusDelegated'].includes(x.kind)||x.expectedSnapshotId!==observation.snapshotId||!uint(x.at)||!uint(observation.context.at)||x.at<observation.context.at||!matches(x,observation.context,scope))return denied('eligibility_status_scope');
 const {agreement:before,policy,assetId,current}=observation,context={...observation.context,at:x.at};
 if(evaluateAgreement(before,context).status!=='Evaluated'||before.agreementId!==x.targetId||!validateEligibilityStatus(before,current,x.after))return denied('eligibility_status_successor');
 const requiredActors=actors(policy,before,x.kind,x.at);if(!requiredActors)return denied('eligibility_policy');
 return {status:'PreparedHypothetical',intentDigest:eligibilityStatusDigest({assetId,command:x,before,policy,current,requiredActors}),bundleId:x.after.evidenceId,requiredActors,consentKind:ELIGIBILITY_STATUS_CONSENT_KIND,effectiveAuthorization:false};
}
export const checkEligibilityStatusConsent=(observation,x,evidence)=>checkDirectConsent(prepareEligibilityStatusConsent(observation,x),evidence);
export function prepareDirectMaximumConsent(observation,x){
 if(!shape(observation,['profile','assetId','snapshotId','context','agreement','policy'])||observation.profile!==ADAPTIVE_PROFILE||!id(observation.assetId)||!id(observation.snapshotId)||!shape(observation.context,[...scope,'at'])||!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||x.kind!=='AgreementDirect'||x.expectedSnapshotId!==observation.snapshotId||!uint(x.at)||!uint(observation.context.at)||x.at<observation.context.at||!matches(x,observation.context,scope))return denied('direct_maximum_scope');
 const {agreement:before,policy,assetId}=observation,after=x.after,context={...observation.context,at:x.at};
 if(checkAgreementRevision(before,after,context).status!=='StructurallyConsistent'||evaluateAgreement(before,context).status!=='Evaluated'||before.agreementId!==x.targetId||!matches(before,after,['validFrom','validUntil'])||!uint(after.version))return denied('direct_maximum_structure');
 if(before.categories.length!==after.categories.length||before.needs.length!==after.needs.length)return denied('eligibility_requires_direct_consent');
 const requiredActors=actors(policy,before,x.kind,x.at);if(!requiredActors)return denied('eligibility_policy');
 return {status:'PreparedHypothetical',intentDigest:directMaximumDigest({assetId,command:x,before,policy,requiredActors}),bundleId:after.evidenceId,requiredActors,consentKind:DIRECT_MAXIMUM_CONSENT_KIND,effectiveAuthorization:false};
}
export const checkDirectMaximumConsent=(observation,x,evidence)=>checkDirectConsent(prepareDirectMaximumConsent(observation,x),evidence);

export function prepareMandateConsent(observation,x){
 if(!shape(observation,['profile','assetId','snapshotId','context','agreement','policy','projectUntil'])||observation.profile!==ADAPTIVE_PROFILE||!id(observation.assetId)||!id(observation.snapshotId)||!shape(observation.context,[...scope,'at'])||!shape(x,[...scope,'mode','expectedSnapshotId','at','kind','targetId','after'])||x.mode!=='Hypothetical'||!['Delegation','RevokeDelegation'].includes(x.kind)||x.expectedSnapshotId!==observation.snapshotId||!uint(x.at)||!uint(observation.context.at)||x.at<observation.context.at||!matches(x,observation.context,scope))return denied('mandate_scope');
 const {agreement,policy:before,assetId,projectUntil}=observation;
 if(evaluateAgreement(agreement,{...observation.context,at:x.at}).status!=='Evaluated'||agreement.agreementId!==x.targetId||!uint(projectUntil)||x.at>=projectUntil)return denied('mandate_scope');
 let requiredActors;
 if(x.kind==='RevokeDelegation'){const party=ownMandateRevocationParty(agreement,before,x.after);if(!party)return denied('mandate_revocation');requiredActors=[party];}
 else{if(!validateMandateSuccessor(agreement,before,x.after,x.at,projectUntil))return denied('mandate_successor');requiredActors=parties(before,agreement);}
 const intentDigest=mandateDigest({assetId,command:x,agreement,before,requiredActors});
 return {status:'PreparedHypothetical',intentDigest,bundleId:`mandate-${intentDigest}`,requiredActors,consentKind:MANDATE_CONSENT_KIND,effectiveAuthorization:false};
}
export const checkMandateConsent=(observation,x,evidence)=>checkDirectConsent(prepareMandateConsent(observation,x),evidence);
