import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v3.mjs';
import {createPartitionPlan} from '../economic-contracts/partition-plan.mjs';
import {scenarioGenesis,sharedExpected} from './common-profile-final-vector.mjs';
const ok=r=>{assert.equal(r.status,'Applied',r.reason);return r.state;};
export function compareScenario(){
 const g=scenarioGenesis(),scope={scenarioId:g.context.scenarioId,projectId:g.context.projectId,unitId:g.context.unitId};let s=ok(sp.openProject(g));const read=()=>sp.readSnapshot(s),head=()=>read().snapshotId,ctx=at=>({...scope,mode:'Hypothetical',expectedSnapshotId:head(),at});
 s=ok(sp.commitFunds(s,{...ctx(0n),commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount:4n,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'I-C',actorId:'uni'}}));
 const points=[],snap=()=>{const z=read(),c=z.commitments[0],n=z.needs,m=sp.readAuthorityMandates(s)[0];const a=[c.capital,c.disbursed,c.returned,c.remaining,c.recognized,c.version,...['N00','N01','N02'].map(id=>n.find(x=>x.needId===id).paid),m?.version??0n].map(String);assert.equal(c.capital,c.disbursed+c.returned+c.remaining);assert.equal(z.agreements[0].spent,c.recognized);assert.equal(n.reduce((a,b)=>a+b.paid,0n),c.recognized);points.push(a);};snap();
 const ev=(p,kind)=>{assert.equal(p.status,'Prepared',p.reason);return p.requiredActors.map(actorId=>({kind,id:`${p.intentDigest}-${actorId}`,actorId,intentDigest:p.intentDigest}));};
 const mandate=(rep,at,version)=>{const x={...ctx(at),targetId:'N02',after:{faculty:'AuthorizeSettlement',holderId:'auth',representativeId:rep,version,evidenceId:`mandate-${version}`,validFrom:at,validUntil:100n}};s=ok(sp.reviseAuthorityMandate(s,x,ev(sp.prepareAuthorityMandate(s,x),'HypotheticalAuthorityMandateConsent')));snap();};
 mandate('rep-new',1n,1n);
 const z=read(),ls=['N00','N01','N02'].map(needId=>{const n=z.needs.find(n=>n.needId===needId);return {commitmentId:'C',needId,recipientId:n.recipientId,amount:1n,recognizedQuanta:6n,commitmentVersion:1n,agreementVersion:1n,agreementEvidenceId:'AG1',valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId};});
 const pair=l=>({commitmentId:l.commitmentId,needId:l.needId}),m=createPartitionPlan({profile:z.profile,scopeId:scope.scenarioId,projectId:scope.projectId,unitId:scope.unitId,assetId:z.assetId,at:'10',validUntil:'11',rateVersion:'1',rateEvidenceId:'R1'},ls,[[pair(ls[0]),pair(ls[1])],[pair(ls[2])]]);
 const old=ev(sp.preparePartition(s,m,1,head()),'HypotheticalSettlementConsent');s=ok(sp.settlePartition(s,m,0,head(),ev(sp.preparePartition(s,m,0,head()),'HypotheticalSettlementConsent')));snap();mandate(null,10n,2n);
 const prev=read();assert.equal(sp.settlePartition(s,m,1,head(),old).status,'Rejected');assert.deepEqual(read(),prev);
 s=ok(sp.settlePartition(s,m,1,head(),ev(sp.preparePartition(s,m,1,head()),'HypotheticalSettlementConsent')));snap();
 s=ok(sp.retireCommitment(s,{...ctx(30n),commitmentId:'C'}));snap();assert.deepEqual(points,sharedExpected);return points;
}
