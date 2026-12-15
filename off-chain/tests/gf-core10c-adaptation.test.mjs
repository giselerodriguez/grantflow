import test from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v2.mjs';
import {dualGenesis,dualScope as scope} from '../conformance/dual-vector.mjs';
import {planAllocation} from '../application/allocation-projection-v2.mjs';
import {verifyDualObservation} from '../conformance/dual-reference-check.mjs';
const snap=sp.readSnapshot;
const ok=x=>{assert.equal(x.status,'Applied',x.reason);return x.state;};
const base=(s,at)=>({...scope,mode:'Hypothetical',expectedSnapshotId:snap(s).snapshotId,at});
const cons=(s,x,actors=['partner','uni'])=>{const p=sp.prepareAdaptiveRevision(s,x);assert.equal(p.status,'Prepared',p.reason);assert.deepEqual(p.requiredActors,['partner','uni']);return actors.map(actorId=>({kind:'HypotheticalAdaptiveRevisionConsent',id:`${x.kind}-${x.at}-${actorId}`,actorId,intentDigest:p.intentDigest}));};
const verify=s=>verifyDualObservation(snap(s),sp.readReferenceInfo(s),sp.readSettlements(s),sp.readLifecycle(s),sp.readRevisions(s));
function funded(){let s=ok(sp.openProject(dualGenesis()));s=ok(sp.commitFunds(s,{...base(s,0n),commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount:20n,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'I1',actorId:'uni'}}));const z=snap(s),n=z.needs[0];const o={...base(s,10n),validUntil:11n,orderId:'O1',atomicity:'Atomic',rateVersion:1n,rateEvidenceId:'R1',lines:[{commitmentId:'C',commitmentVersion:1n,agreementVersion:1n,agreementEvidenceId:'AG1',needId:n.needId,recipientId:n.recipientId,valuationVersion:1n,valuationEvidenceId:'V1',authorizationVersion:1n,authorizationEvidenceId:'U1',amount:5n,recognizedQuanta:30n}]};const p=sp.prepareSettlement(s,o);assert.equal(p.status,'Prepared',p.reason);return ok(sp.settle(s,o,p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`O1-${actorId}`,actorId,intentDigest:p.intentDigest}))));}
function rule(s,at=11n){const x=structuredClone(snap(s).financialRules[1]);x.rule={...x.rule,version:2n,evidenceId:'rule-new',baseVersion:2n,validFrom:at,formula:{kind:'CAPPED_PERCENTAGE',p:1n,q:2n,cap:40n}};x.base={...x.base,version:2n,amount:80n};return {...base(s,at),kind:'Rule',targetId:'ceiling',after:x};}
function policy(s,at=12n){const after=sp.readAgreementRevisionPolicies(s)[0];after.version++;after.validFrom=at;after.grants=after.grants.map(g=>({...g,validFrom:at,...(g.partyId==='uni'?{actorId:'rep-new',grantId:'g-new'}:{})}));return {...base(s,at),kind:'Delegation',targetId:'A',after};}
test('10C Reference revisa fórmula y base por titulares; pago anterior y otra base intactos',()=>{
 const s=funded(),x=rule(s),e=cons(s,x);const t=ok(sp.reviseAdaptiveTerms(s,x,e));assert.equal(snap(t).agreements[0].spent,30n);assert.equal(snap(t).needs[0].paid,30n);assert.equal(snap(t).financialRules[0].base.amount,250n);assert.equal(snap(t).financialRules[1].base.amount,80n);assert.equal(planAllocation(snap(t)).total,1n);assert.deepEqual(sp.readSettlements(t),sp.readSettlements(s));assert.equal(sp.readRevisions(t)[0].before.base.amount,250n);verify(t);verify(s);
});
test('10C Reference revisión rechaza delegado, replay, ámbito y base histórica conflictiva',()=>{
 const s=funded(),x=rule(s),e=cons(s,x);for(const bad of [[],[{...e[0],actorId:'rep-partner'},e[1]],e.map(v=>({...v,id:'duplicate'}))])assert.equal(sp.reviseAdaptiveTerms(s,x,bad).status,'Rejected');
 for(const mutate of [v=>v.after.rule.authorityId='other',v=>v.after.rule.scopeId='other',v=>v.after.rule.version=3n,v=>{v.after.rule.baseVersion=1n;v.after.base.version=1n;},v=>v.after.rule.evidenceId='rule-obligation']){const b=structuredClone(x);mutate(b);assert.equal(sp.prepareAdaptiveRevision(s,b).status,'Rejected');}
 const t=ok(sp.reviseAdaptiveTerms(s,x,e));assert.equal(sp.reviseAdaptiveTerms(t,x,e).status,'Rejected');const x2={...rule(t,12n),after:structuredClone(snap(t).financialRules[1])};x2.after.rule.version=3n;x2.after.rule.validFrom=12n;x2.after.rule.evidenceId='rule-ceiling';assert.equal(sp.prepareAdaptiveRevision(t,x2).status,'Rejected');verify(t);
});
test('10C Reference cambia delegado sin ampliar partes ni facultades unilateralmente',()=>{
 const s=funded(),x=policy(s),e=cons(s,x);assert.equal(sp.reviseAdaptiveTerms(s,x,[{...e[0],actorId:'rep-partner'},e[1]]).status,'Rejected');
 const bad=structuredClone(x);bad.after.grants[0].actorId=bad.after.grants[1].actorId;assert.equal(sp.prepareAdaptiveRevision(s,bad).status,'Rejected');
 const t=ok(sp.reviseAdaptiveTerms(s,x,e));assert.equal(sp.readAgreementRevisionPolicies(t)[0].grants[0].actorId,'rep-new');assert.equal(sp.readAgreementRevisionPolicies(s)[0].grants[0].actorId,'rep-uni');assert.equal(snap(t).agreements[0].spent,30n);verify(t);
 const after={...snap(t).agreements[0],version:2n,evidenceId:'AG-new',totalLimit:40n};const cmd={...base(t,13n),kind:'Agreement',targetId:'A',after};const p=sp.prepareFinancialRevision(t,cmd);assert.equal(p.status,'Prepared',p.reason);
 const evidence=sp.readAgreementRevisionPolicies(t)[0].grants.map(g=>({mode:'Hypothetical',evidenceId:`max-${g.actorId}`,bundleId:p.bundleId,grantId:g.grantId,actorId:g.actorId,partyId:g.partyId,digest:p.intentDigest,validFrom:12n,validUntil:100n}));
 assert.equal(sp.reviseFinancialTerms(t,cmd,[{...evidence[0],actorId:'rep-uni'},evidence[1]]).status,'Rejected');const u=ok(sp.reviseFinancialTerms(t,cmd,evidence));assert.equal(snap(u).agreements[0].spent,30n);verify(u);
});
