import {inspectPartitionPlan,reservedPartitionId} from '../economic-contracts/partition-plan.mjs';
// Puerto institucional de transiciones. Sin credenciales, retry, AE ni GM.
const max=(1n<<256n)-1n, max64=(1n<<64n)-1n;
const id=v=>{if(typeof v!=='string'||v.length<1||v.length>128||/[^A-Za-z0-9._:-]/.test(v))throw new TypeError('identifier');return v;};
const integer=(v,m=max)=>{if(typeof v!=='bigint'||v<0n||v>m)throw new TypeError('integer');return v.toString();};
const u=v=>integer(v),t=v=>integer(v,max64);
const literal=(...allowed)=>v=>{if(!allowed.includes(v))throw new TypeError('enum');return v;};
const nullable=fn=>v=>v===null?null:fn(v);
const array=(fn,n)=>v=>{if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length>n||Reflect.ownKeys(v).length!==v.length+1)throw new TypeError('array');return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!('value'in d))throw new TypeError('array field');return fn(d.value);});};
const record=(schema,v)=>{if(!v||Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length!==Object.keys(schema).length)throw new TypeError('record');const o={};for(const [k,fn] of Object.entries(schema)){const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!('value'in d))throw new TypeError('field:'+k);o[k]=fn(d.value);}return o;};
const data=(v,k)=>{const d=Object.getOwnPropertyDescriptor(v??{},k);if(!d?.enumerable||!('value'in d))throw new TypeError('field:'+k);return d.value;};
const obj=s=>v=>record(s,v);
const scope={workspaceId:id,projectId:id},window={validFrom:t,validUntil:t},version={version:u,evidenceId:id,...window};
const rate=obj({rateId:id,sourceId:id,authorityId:id,evidenceId:id,version:t,p:t,q:t,...window});
const valuation=obj({...version,amount:u});
const authorization=obj({...version,limit:u,valuationVersion:u,valuationEvidenceId:id});
const cat=obj({categoryId:id,limit:u}),rel=obj({needId:id,limit:u});
const grant=obj({partyId:id,actorId:id,grantId:id,action:literal('ReviseAgreementLimits'),...window});
const policy=obj({agreementId:id,policyId:id,version:u,...window,grants:array(grant,512)});
const mandateGrant=obj({partyId:id,actorId:id,grantId:id,action:literal('ReviseAgreementLimits','ReviseAgreementEligibility','ReviseAgreementEligibilityStatus'),...window});
const mandate=obj({agreementId:id,policyId:id,version:t,...window,requiredParties:array(id,512),grants:array(mandateGrant,512)});
const base=obj({baseId:id,version:u,amount:u});
const formula=v=>{switch(data(v,'kind')){case 'FIXED':return record({kind:literal('FIXED'),amount:u},v);case 'PERCENTAGE':return record({kind:literal('PERCENTAGE'),p:u,q:u},v);case 'CAPPED_PERCENTAGE':return record({kind:literal('CAPPED_PERCENTAGE'),p:u,q:u,cap:u},v);default:throw new TypeError('formula');}};
const rule=obj({ruleId:id,...version,agreementId:id,scopeKind:literal('Agreement','Category','Need'),scopeId:id,baseId:id,baseVersion:u,authorityId:id,effect:literal('ContributionObligation','AuthorizationMaximum'),formula,rounding:literal('FLOOR','CEIL'),exigibility:nullable(obj({conditionId:id,exigibleFrom:t,dueAt:t}))});
const need=obj({needId:id,categoryId:id,beneficiaryId:id,recipientId:id,valuationAuthorityId:id,authorizationAuthorityId:id,coverage:literal('PARTIAL_ALLOWED','FULL_REQUIRED'),valuation,authorization});
const config=v=>record({...scope,openerId:id,rate,agreements:array(obj({agreementId:id,funderId:id,evidenceId:id,...window,totalLimit:u}),511),needs:array(need,512),categories:array(obj({agreementId:id,categoryId:id,limit:u}),8192),relations:array(obj({agreementId:id,needId:id,categoryId:id,limit:u}),8192),bases:array(base,512),rules:array(rule,512),revisionPolicies:array(v=>Object.hasOwn(v??{},'requiredParties')?mandate(v):policy(v),512),closingActors:array(id,512),...(Object.hasOwn(v??{},'jointObligations')?{jointObligations:array(obj({groupId:id,needIds:array(id,512)}),256)}:{})},v);
const line=obj({commitmentId:id,needId:id,recipientId:id,amount:t,recognizedQuanta:u,commitmentVersion:u,agreementVersion:u,agreementEvidenceId:id,valuationVersion:u,valuationEvidenceId:id,authorizationVersion:u,authorizationEvidenceId:id});
const common={...scope,requestId:id,executorId:id,expectedHead:t,at:t};
const authority=obj({faculty:literal('ReviseRule','ReviseValuation','ReviseAuthorization','ReviseRate','AuthorizeSettlement'),holderId:id,representativeId:nullable(id),...version});
const after={ReviseAuthorityMandate:authority,RevokeAuthorityMandate:authority,ReviseRate:rate,ReviseValuation:valuation,ReviseAuthorization:authorization,ReviseAgreement:obj({...version,totalLimit:u,categories:array(cat,8192),relations:array(rel,8192)}),ReviseRule:obj({rule,base}),ReviseDelegation:policy};
function command(v){const op=data(v,'operation'),s={...common,operation:literal(op)};if(op==='Settle')return record({...s,validUntil:t,atomicity:literal('Atomic'),orderId:id,rateVersion:t,rateEvidenceId:id,lines:array(line,16)},v);if(op==='RevokeDelegation'||op==='ReviseDelegation'&&Object.hasOwn(data(v,'after'),'requiredParties'))return record({...s,targetId:id,after:mandate},v);if(['ReviseEligibilityStatus','ReviseEligibilityStatusDelegated'].includes(op))return record({...s,targetId:id,after:obj({...version,disabledCategories:array(id,8192),disabledNeeds:array(id,8192)})},v);if(['ReviseEligibility','ReviseEligibilityDelegated','ReviseAgreementDirect'].includes(op))return record({...s,targetId:id,after:after.ReviseAgreement},v);if(Object.hasOwn(after,op))return record({...s,targetId:id,after:after[op]},v);if(op==='RetireCommitment')return record({...s,commitmentId:id},v);if(op==='BeginClosing'||op==='FinishClosing')return record(s,v);throw new TypeError('operation');}
const consent=obj({actorId:id,evidenceId:id,...window,command});
const partitionManifest=v=>{inspectPartitionPlan(v);return v;};
const partitionSelection=obj({manifest:partitionManifest,index:v=>integer(v,255n),expectedHead:t,executorId:id});
const partitionConsent=obj({actorId:id,evidenceId:id,...window,selection:partitionSelection});
const partitionId=v=>{if(typeof v!=='string'||v.length!==72||!reservedPartitionId(v)||!/^[0-9a-f]{64}$/.test(v.slice(8)))throw new TypeError('partition plan id');return v;};
function encoded(fn,v,bytes){const result=JSON.stringify(fn(v));if(Buffer.byteLength(result)>bytes)throw new TypeError('payload bytes');return result;}
// El comparador de recibos utiliza exactamente los codecs de ejecución.
export const encodeTransitionMutation=(p,ids)=>[encoded(command,p,65536),encoded(array(id,512),ids,70000)];
export const encodePartitionMutation=(p,ids)=>[encoded(partitionSelection,p,524288),encoded(array(id,512),ids,70000)];
export const encodeTermsConfiguration=p=>encoded(config,p,8388608);
export const encodeConsentRegistration=p=>encoded(consent,p,70000);
export const encodePartitionConsentRegistration=p=>encoded(partitionConsent,p,524288);
export const encodeConsentCancellation=p=>encoded(obj({...scope,actorId:id,evidenceId:id}),p,1024);
export const encodeConsentExpiration=p=>encoded(obj({...scope,executorId:id}),p,1024);
function query(client){if(!client||typeof client.query!=='function')throw new TypeError('SQL client');return async(sql,args)=>{const r=await client.query(sql,args);if(r?.rows?.length!==1||!Object.hasOwn(r.rows[0],'result'))throw new Error('SQL result unknown');return r.rows[0].result;};}
export function createFinancialConfigurator(client){const q=query(client);return Object.freeze({configureTerms:p=>q('SELECT gf_fin.configure_terms($1::jsonb) AS result',[encodeTermsConfiguration(p)])});}
export function createFinancialConsenter(client){const q=query(client);return Object.freeze({registerPartitionConsent:p=>q('SELECT gf_fin.register_partition_consent($1::jsonb) AS result',[encodePartitionConsentRegistration(p)]),registerConsent:p=>q('SELECT gf_fin.register_consent($1::jsonb) AS result',[encodeConsentRegistration(p)]),cancelConsent:p=>q('SELECT gf_fin.cancel_consent($1::jsonb) AS result',[encodeConsentCancellation(p)])});}
export function createFinancialWriter(client){const q=query(client);return Object.freeze({applyPartition:(p,ids)=>q('SELECT gf_fin.apply_partition($1::jsonb,$2::jsonb) AS result',encodePartitionMutation(p,ids)),expireConsents:p=>q('SELECT gf_fin.expire_consents($1::jsonb) AS result',[encodeConsentExpiration(p)]),applyTransition:(p,ids)=>q('SELECT gf_fin.apply_transition($1::jsonb,$2::jsonb) AS result',encodeTransitionMutation(p,ids)),readReceipt:(w,j,r)=>q('SELECT gf_fin.read_receipt($1::gf_fin.ident,$2::gf_fin.ident,$3::gf_fin.ident) AS result',[id(w),id(j),id(r)])});}
export function createFinancialReader(client){const q=query(client);return Object.freeze({readPartitionProgress:(w,j,p)=>q('SELECT gf_fin.read_partition_progress($1::gf_fin.ident,$2::gf_fin.ident,$3::gf_fin.ident) AS result',[id(w),id(j),partitionId(p)]),readAuthorityMandates:(w,j)=>q('SELECT gf_fin.read_authority_mandates($1::gf_fin.ident,$2::gf_fin.ident) AS result',[id(w),id(j)]),readConsentUsage:(w,j)=>q('SELECT gf_fin.read_consent_usage($1::gf_fin.ident,$2::gf_fin.ident) AS result',[id(w),id(j)]),readObservation:(w,j)=>q("SELECT jsonb_build_object('capital',gf_fin.read_capital($1::gf_fin.ident,$2::gf_fin.ident),'terms',gf_fin.read_terms($1::gf_fin.ident,$2::gf_fin.ident)) AS result",[id(w),id(j)]),readGenesis:(w,j)=>q('SELECT gf_fin.read_genesis($1::gf_fin.ident,$2::gf_fin.ident) AS result',[id(w),id(j)]),readTransition:(w,j,h)=>q('SELECT gf_fin.read_transition($1::gf_fin.ident,$2::gf_fin.ident,$3::bigint) AS result',[id(w),id(j),t(h)])});}
