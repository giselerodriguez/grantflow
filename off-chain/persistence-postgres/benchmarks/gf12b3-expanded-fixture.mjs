// Escenarios densos declarativos, sin modificar los fixtures acreditados.
import {fixture,funding,order,consent,op} from './gf12b3-baseline-fixture.mjs';
import {encodeProjectOpening,encodeIncomeAccreditation,encodeIncomeMutation} from '../../settlement-postgres/capital-port-v2.mjs';
import {encodeTermsConfiguration,encodePartitionConsentRegistration,encodePartitionMutation} from '../../settlement-postgres/transition-port-v2.mjs';
import {inspectPartitionPlan} from '../../economic-contracts/partition-plan.mjs';
import {randomUUID} from 'node:crypto';
export {fixture,order,consent,op};
export const actor=i=>i===0?'uni':`uni-${i}`;
export const agreement=i=>i===0?'A':`A-${i}`;
export const commitment=i=>i===0?'C':`C-${i}`;
export const subject=i=>i===0?'user-funder':`user-funder-${i}`;
export function denseFixture(n,m,project,base){
 if(![64,128].includes(n)||![4,16].includes(m)||n%m)throw Error('dense bounds');
 const f=fixture(n,project,base),c=f.config,limit=6n*BigInt(n/m),o=f.opening;
 o.totalLimit=limit;f.amount=BigInt(n);f.funders=m;
 const categories=structuredClone(c.categories),relations=structuredClone(c.relations),rules=structuredClone(c.rules),policies=structuredClone(c.revisionPolicies),bases=structuredClone(c.bases);
 c.agreements=[];c.categories=[];c.relations=[];c.rules=[];c.revisionPolicies=[];c.bases=bases.map(x=>({...x,amount:2n*limit}));
 for(let i=0;i<m;i++){
  const a=agreement(i),u=actor(i),suffix=i?`-${i}`:'';
  if(i)c.agreements.push({agreementId:a,funderId:u,evidenceId:o.agreementEvidenceId+suffix,validFrom:o.agreementValidFrom,validUntil:o.agreementValidUntil,totalLimit:limit});
  c.categories.push(...categories.map(x=>({...x,agreementId:a,limit})));c.relations.push(...relations.map(x=>({...x,agreementId:a})));
  c.rules.push(...rules.map(x=>({...structuredClone(x),ruleId:x.ruleId+suffix,evidenceId:x.evidenceId+suffix,agreementId:a,scopeId:a,authorityId:u,formula:{...x.formula,...(Object.hasOwn(x.formula,'cap')?{cap:limit}:{})}})));
  c.revisionPolicies.push(...policies.map(x=>({...structuredClone(x),agreementId:a,policyId:x.policyId+suffix,grants:x.grants.map(g=>({...g,grantId:g.grantId+suffix,partyId:g.partyId==='uni'?u:g.partyId,actorId:g.actorId==='rep-uni'?'rep-'+u:g.actorId}))})));
 }
 encodeProjectOpening(o);encodeTermsConfiguration(c);return f;
}
export function denseFunding(f,i,at){
 const o=f.opening,suffix=i?`-${i}`:'',amount=f.amount/BigInt(f.funders),x=funding({...f,opening:{...o,agreementId:agreement(i),funderId:actor(i),agreementEvidenceId:o.agreementEvidenceId+suffix},amount},at);
 for(const p of [x.proof,x.command]){p.commitmentId=commitment(i);p.evidenceId+=suffix;}
 x.proof.externalRef+=suffix;x.command.requestId+=suffix;x.command.expectedHead=BigInt(i);encodeIncomeAccreditation(x.proof);encodeIncomeMutation(x.command);return x;
}
export function partitionGroups(f){const groups=[];for(let i=0;i<f.selection.length;i+=16)groups.push(f.selection.slice(i,i+16).map(needId=>({commitmentId:'C',needId})));return groups;}
export function partitionSteps(manifest,head){
 const d=inspectPartitionPlan(manifest),steps=[];
 for(const child of d.children){const i=child.index,q={manifest,index:BigInt(i),expectedHead:BigInt(head)+BigInt(i),executorId:'executor'},ids=['auth','uni'].map(a=>`part-cons-${i}-${a}`);
  for(const [k,a,who] of [[0,'auth','approver'],[1,'uni','funder']]){const p={actorId:a,evidenceId:ids[k],validFrom:BigInt(manifest.at),validUntil:BigInt(manifest.validUntil),selection:q};encodePartitionConsentRegistration(p);steps.push({name:'partition-consent-'+a,action:'executeOperational',args:[manifest.scopeId,randomUUID(),'registerPartitionConsent',p],who,expectedStatus:'Consented'});}
  encodePartitionMutation(q,ids);steps.push({name:'applyPartition',action:'applyPartition',args:[q,ids],who:'main',expectedStatus:'Accounted',expectedIndex:String(i),expectedSuccessor:String(q.expectedHead+1n)});
 }return steps;
}
// Observación declarativa sólo para el oráculo local; no reemplaza readPlanning SQL.
export function observation(f){const o=f.opening,c=f.config,m=f.funders??1;return JSON.parse(JSON.stringify({workspaceId:'W',projectId:o.projectId,profile:'dual-adaptive/v2',unitId:o.unitId,assetId:o.assetId,Q:o.Q,head:BigInt(m),lastAt:o.at,phase:'Open',validFrom:o.validFrom,validUntil:o.validUntil,rate:c.rate,commitments:Array.from({length:m},(_,i)=>({commitmentId:commitment(i),agreementId:agreement(i),funderId:actor(i),refundOwnerId:'refund',version:1n,status:'Live',validFrom:o.at,validUntil:o.validUntil,capital:f.amount/BigInt(m),disbursed:0n,returned:0n,remaining:f.amount/BigInt(m),recognized:0n})),agreements:[{agreementId:'A',funderId:o.funderId,evidenceId:o.agreementEvidenceId,validFrom:o.agreementValidFrom,validUntil:o.agreementValidUntil,totalLimit:o.totalLimit},...c.agreements].map(x=>({...x,version:1n,spent:0n})),categories:c.categories.map(x=>({...x,spent:0n})),relations:c.relations.map(x=>({...x,spent:0n})),needs:c.needs.map(x=>({...x,paid:0n})),rules:c.rules.map(rule=>({rule,base:c.bases.find(x=>x.baseId===rule.baseId&&x.version===rule.baseVersion)})),eligibilityRestrictions:[],jointObligations:c.jointObligations},(_,v)=>typeof v==='bigint'?String(v):v));}
export const planningRequest=(f,at)=>({workspaceId:'W',projectId:f.opening.projectId,requestId:'plan-'+f.opening.projectId,executorId:'executor',orderId:'plan-'+f.opening.projectId,at,validUntil:at+60000n,selection:f.selection});
