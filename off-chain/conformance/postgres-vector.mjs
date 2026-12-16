// Traducción declarativa del corpus común a comandos del puerto PostgreSQL.
// No importa ningún motor ni calcula los resultados esperados a partir de él.
import {dualGenesis,dualCheckpoints} from './dual-vector.mjs';
const omit=(o,...ks)=>Object.fromEntries(Object.entries(o).filter(([k])=>!ks.includes(k)));
const scoped=(o,...more)=>omit(o,'scenarioId','projectId','unitId',...more);
export function capitalAndTerms(g=dualGenesis(),workspaceId='W',projectId=g.project.projectId){
 const a=g.agreements[0];if(!a)throw new Error('primer acuerdo requerido por apertura 10A');
 const opening={workspaceId,projectId,openerId:g.openerId,currencyId:g.denomination.currencyId,unitId:g.denomination.unitId,assetId:g.denomination.assetId,Q:g.denomination.Q,at:g.context.at,validFrom:g.project.validFrom,validUntil:g.project.validUntil,agreementId:a.agreementId,funderId:a.funderId,agreementEvidenceId:a.evidenceId,agreementValidFrom:a.validFrom,agreementValidUntil:a.validUntil,totalLimit:a.totalLimit};
 const bases=new Map();for(const x of g.financialRules){const b=scoped(x.base),key=JSON.stringify([b.baseId,String(b.version)]);if(bases.has(key)&&bases.get(key).amount!==b.amount)throw new Error('base conflict');bases.set(key,b);}
 const config={workspaceId,projectId,openerId:g.openerId,rate:g.rate,agreements:g.agreements.slice(1).map(a=>scoped(a,'version','spent','categories','needs')),needs:g.needs.map(n=>({...scoped(n,'mode','paid'),authorization:scoped(n.authorization,'needId')})),categories:g.agreements.flatMap(a=>a.categories.map(c=>({agreementId:a.agreementId,...omit(c,'spent')}))),relations:g.agreements.flatMap(a=>a.needs.map(n=>({agreementId:a.agreementId,...omit(n,'spent')}))),bases:[...bases.values()],rules:g.financialRules.map(x=>scoped(x.rule,'mode')),revisionPolicies:g.agreementRevisionPolicies.map(x=>({agreementId:x.agreementId,policyId:x.policyId,version:x.version,validFrom:x.validFrom,validUntil:x.validUntil,grants:x.grants.map(y=>({...y}))})),closingActors:[...g.closingAuthorities],...(Object.hasOwn(g,'jointObligations')?{jointObligations:structuredClone(g.jointObligations)}:{})};
 // El adaptador admite una delegación de máximos por cada parte, sin descartar partes.
 for(const p of g.agreementRevisionPolicies){const parties=p.grants.map(x=>x.partyId);if(parties.length!==p.requiredParties.length||new Set(parties).size!==parties.length||p.requiredParties.some(x=>!parties.includes(x)))throw new Error('policy not representable');}
 return {opening,config};
}
export function postgresVector(){
 const g=dualGenesis(),{opening,config}=capitalAndTerms(g),scope={workspaceId:opening.workspaceId,projectId:opening.projectId};
 const cmd=(operation,h,at,extra={})=>({...scope,requestId:`tx-${h}`,executorId:'executor',operation,expectedHead:BigInt(h),at:BigInt(at),...extra});
 const line=(amount,k,version)=>({commitmentId:'C',needId:'N',recipientId:'supplier',amount:BigInt(amount),recognizedQuanta:BigInt(amount*k),commitmentVersion:BigInt(version),agreementVersion:1n,agreementEvidenceId:'AG1',valuationVersion:1n,valuationEvidenceId:'V1',authorizationVersion:1n,authorizationEvidenceId:'U1'});
 const order=(h,at,id,r,e,l)=>cmd('Settle',h,at,{validUntil:BigInt(at+1),atomicity:'Atomic',orderId:id,rateVersion:BigInt(r),rateEvidenceId:e,lines:[l]});
 const revise=(op,h,at,targetId,after)=>cmd(op,h,at,{targetId,after});
 const transitions=[
 [order(2,10,'O1',1,'R1',line(5,6,2)),['auth','uni']],
 [revise('ReviseRate',3,20,'R',{...g.rate,version:2n,evidenceId:'R2',p:7n,q:10n,validFrom:20n,validUntil:100n}),['quote-authority']],
 [order(4,20,'O2',2,'R2',line(2,7,3)),['auth','uni']],
 [revise('ReviseValuation',5,21,'N',{...g.needs[0].valuation,version:2n,evidenceId:'V2',amount:40n,validFrom:21n}),['val']],
 [revise('ReviseAuthorization',6,21,'N',{...config.needs[0].authorization,version:2n,evidenceId:'U2',valuationVersion:2n,valuationEvidenceId:'V2',limit:40n,validFrom:21n}),['auth']],
 [revise('ReviseAgreement',7,22,'A',{version:2n,evidenceId:'AG2',validFrom:0n,validUntil:100n,totalLimit:40n,categories:[{categoryId:'health',limit:100n}],relations:[{needId:'N',limit:100n}]}),['rep-uni','rep-partner']],
 [cmd('RetireCommitment',8,30,{commitmentId:'C'}),[]],
 [cmd('BeginClosing',9,100),[]],
 [cmd('FinishClosing',10,100),[]]
 ];
 return {opening,config,transitions,checkpoints:dualCheckpoints};
}
