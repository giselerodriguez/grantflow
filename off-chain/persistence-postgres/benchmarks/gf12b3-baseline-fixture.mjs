// Fixture sintético del perfil vigente. No implementa otro AE ni otro SP.
import {jointGenesis} from '../../conformance/joint-obligation-vector.mjs';
import {capitalAndTerms} from '../../conformance/postgres-vector.mjs';
import {encodeCanonical} from '../codec.mjs';
import {encodeProjectOpening,encodeIncomeAccreditation,encodeIncomeMutation} from '../../settlement-postgres/capital-port-v2.mjs';
import {encodeTermsConfiguration,encodeTransitionMutation,encodeConsentRegistration} from '../../settlement-postgres/transition-port-v2.mjs';
import {randomUUID} from 'node:crypto';
const times=new Set(['at','validFrom','validUntil','agreementValidFrom','agreementValidUntil','exigibleFrom','dueAt']);
function shift(x,base){if(Array.isArray(x))return x.map(v=>shift(v,base));if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,times.has(k)?base+v*60000n:shift(v,base)]));return x;}
export function fixture(n,project,base,{settlements=0}={}){
 if(!Number.isInteger(n)||n<1||n>512||!Number.isInteger(settlements)||settlements<0||settlements>1000)throw Error('fixture bounds');
 const g=jointGenesis(17,false),a=g.agreements[0],tpl=g.needs[0],units=BigInt(settlements||1),needLimit=6n*units,cap=BigInt(n)*needLimit;
 g.needs=Array.from({length:n},(_,i)=>{const k=String(i).padStart(3,'0'),x=structuredClone(tpl);x.needId='N'+k;x.coverage=settlements?'PARTIAL_ALLOWED':'FULL_REQUIRED';x.valuation={...x.valuation,evidenceId:'V'+k,amount:needLimit};x.authorization={...x.authorization,needId:x.needId,evidenceId:'U'+k,valuationEvidenceId:x.valuation.evidenceId,limit:needLimit};return x;});
 a.totalLimit=cap;a.categories[0].limit=cap;a.needs=g.needs.map(x=>({needId:x.needId,categoryId:'health',limit:needLimit,spent:0n}));g.financialRules[1].rule.formula.cap=cap;for(const r of g.financialRules)r.base.amount=cap*2n;
 g.jointObligations=settlements||n<2?[]:[{groupId:'G',needIds:['N000','N001']}];
 const {opening,config}=capitalAndTerms(shift(g,base),'W',project);
 return {opening,config,n,amount:BigInt(n)*units,selection:g.needs.map(x=>x.needId),settlements};
}
export function funding(f,at){const o=f.opening,common={workspaceId:o.workspaceId,projectId:o.projectId,commitmentId:'C',agreementId:o.agreementId,funderId:o.funderId,refundOwnerId:'refund',amount:f.amount,evidenceId:'I-'+o.projectId};return {
 proof:{...common,sourceId:'source',externalRef:'external-'+o.projectId,assetId:o.assetId,creditedAt:at,evidenceSha256:'a'.repeat(64)},
 command:{...common,requestId:'income-'+o.projectId,operation:'CommitFunds',expectedHead:0n,at,agreementVersion:1n,agreementEvidenceId:o.agreementEvidenceId,commitmentVersion:0n,validFrom:at,validUntil:o.validUntil}
};}
export function order(f,index,at){const o=f.opening,r=f.config.rate;
 return {workspaceId:o.workspaceId,projectId:o.projectId,requestId:'order-'+index,executorId:'executor',operation:'Settle',expectedHead:BigInt(index+1),at,validUntil:at+30000n,atomicity:'Atomic',orderId:'O-'+index,rateVersion:r.version,rateEvidenceId:r.evidenceId,lines:f.config.needs.map(n=>({commitmentId:'C',needId:n.needId,recipientId:n.recipientId,amount:1n,recognizedQuanta:6n,commitmentVersion:BigInt(index+1),agreementVersion:1n,agreementEvidenceId:o.agreementEvidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId}))};
}
export const consent=(p,actor)=>({actorId:actor,evidenceId:'cons-'+p.requestId+'-'+actor,validFrom:p.at,validUntil:p.validUntil,command:p});
export const op=(kind,p)=>[p.command?.workspaceId??p.workspaceId,randomUUID(),kind,p];
// Smoke local de forma, dominios y codecs; no declara acreditación SQL.
export function checkFixture(f,at){const {proof,command}=funding(f,at);encodeProjectOpening(f.opening);encodeTermsConfiguration(f.config);encodeIncomeAccreditation(proof);encodeIncomeMutation(command);encodeCanonical(op('configureTerms',f.config));if(f.settlements){const p=order(f,0,at);encodeTransitionMutation(p,['cons-order-0-auth','cons-order-0-uni']);encodeConsentRegistration(consent(p,'auth'));}return true;}
