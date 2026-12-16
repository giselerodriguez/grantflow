// Corpus de frontera y comparación común. Los esperados no se derivan de SP.
import {initialMandateGenesis,faculties} from './initial-mandates-vector.mjs';
import {capitalAndTerms} from './postgres-vector.mjs';
import {jointGenesis} from './joint-obligation-vector.mjs';
export function grantGenesis(n){
 const g=initialMandateGenesis(),template=structuredClone(g.agreements[0]),policy=structuredClone(g.agreementRevisionPolicies[0]);g.agreements=[];g.agreementRevisionPolicies=[];
 for(let i=0,left=n;left>0;i++){
  const count=Math.min(left,512),agreementId=i===0?'A':`A${i}`,a={...structuredClone(template),agreementId,evidenceId:i===0?template.evidenceId:`AG-extra-${i}`};
  const requiredParties=Array.from({length:count},(_,k)=>k===0?'uni':`p${k}`);
  g.agreements.push(a);g.agreementRevisionPolicies.push({...structuredClone(policy),agreementId,policyId:`policy${i}`,requiredParties,grants:requiredParties.map((partyId,k)=>({grantId:`g${k}`,partyId,actorId:`rep${k}`,action:faculties[0],validFrom:0n,validUntil:100n}))});left-=count;
 }
 return g;
}
export function grantWire(n){const g=grantGenesis(n),v=capitalAndTerms(g,'W','CAP');v.config.revisionPolicies=g.agreementRevisionPolicies.map(({scenarioId,projectId,unitId,...p})=>p);return v;}
export const sharedExpected=Object.freeze([
 ['4','0','0','4','0','1','0','0','0','0'],
 ['4','0','0','4','0','1','0','0','0','1'],
 ['4','2','0','2','12','2','6','6','0','1'],
 ['4','2','0','2','12','2','6','6','0','2'],
 ['4','3','0','1','18','3','6','6','6','2'],
 ['4','3','1','0','18','4','6','6','6','2']
]);
export const scenarioGenesis=()=>jointGenesis(17);
