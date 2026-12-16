import test from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v3.mjs';
import * as gm from '../governance-model/revision-consent-v2.mjs';
import {planAllocation} from '../application/allocation-projection-v3.mjs';
import {prepareFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {createFinancialConsenter,createFinancialWriter} from '../settlement-postgres/transition-port-v2.mjs';
import {eligibilityGenesis,assetId,postgresEligibilityVector} from '../conformance/eligibility-vector.mjs';
import {dualScope as scope} from '../conformance/dual-vector.mjs';
const snap=sp.readSnapshot;
const ok=r=>{assert.equal(r.status,'Applied',r.reason);return r.state;};
const ctx=(s,at)=>({...scope,mode:'Hypothetical',expectedSnapshotId:snap(s).snapshotId,at});
const reject=(s,run,reason)=>{const old=snap(s),h=sp.readRevisions(s),receipts=sp.readSettlements(s);const r=run();assert.equal(r.status,'Rejected');if(reason)assert.equal(r.reason,reason);assert.deepEqual(snap(s),old);assert.deepEqual(sp.readRevisions(s),h);assert.deepEqual(sp.readSettlements(s),receipts);};
function genesis(policy='present'){
 const g=eligibilityGenesis();g.agreements[0].categories.push({categoryId:'education',limit:30n,spent:0n});g.agreements[0].needs.push({needId:'E',categoryId:'education',limit:30n,spent:0n});
 if(policy==='absent')delete g.agreementRevisionPolicies;
 if(policy==='expired'){const p=g.agreementRevisionPolicies[0];p.validUntil=11n;p.grants.forEach(x=>x.validUntil=11n);}
 return g;
}
function funded(policy){let s=ok(sp.openProject(genesis(policy)));return ok(sp.commitFunds(s,{...ctx(s,0n),commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount:20n,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'I1',actorId:'uni'}}));}
function order(s,needId='N',at=10n,amount=5n,id='O1'){
 const z=snap(s),a=z.agreements[0],c=z.commitments[0],n=z.needs.find(x=>x.needId===needId);
 return {...ctx(s,at),orderId:id,atomicity:'Atomic',validUntil:at+1n,rateVersion:z.rate.version,rateEvidenceId:z.rate.evidenceId,lines:[{commitmentId:c.commitmentId,needId,recipientId:n.recipientId,amount,recognizedQuanta:amount*6n,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId}]};
}
function settlementEvidence(s,o){const p=sp.prepareSettlement(s,o);assert.equal(p.status,'Prepared',p.reason);return p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`${o.orderId}-${actorId}`,actorId,intentDigest:p.intentDigest}));}
function settle(s,o){return ok(sp.settle(s,o,settlementEvidence(s,o)));}
function observation(s,status=false){const z=snap(s),a=z.agreements[0],r=z.eligibilityRestrictions?.find(x=>x.agreementId===a.agreementId);return {profile:z.profile,assetId:z.assetId,snapshotId:z.snapshotId,context:z.context,agreement:a,policy:sp.readAgreementRevisionPolicies(s)[0]??null,...(status?{current:{disabledCategories:r?.disabledCategories??[],disabledNeeds:r?.disabledNeeds??[]}}:{})};}
function status(s,cats,needs,at=11n){const a=snap(s).agreements[0];return {...ctx(s,at),kind:'EligibilityStatus',targetId:'A',after:{version:a.version+1n,evidenceId:`AG${a.version+1n}`,validFrom:a.validFrom,validUntil:a.validUntil,disabledCategories:cats,disabledNeeds:needs}};}
function maximum(s,at=12n,direct=false){const a=snap(s).agreements[0];return {...ctx(s,at),kind:direct?'AgreementDirect':'Agreement',targetId:'A',after:{...a,version:a.version+1n,evidenceId:`AG${a.version+1n}`,categories:a.categories.map(x=>x.categoryId==='health'?{...x,limit:120n}:x),needs:a.needs.map(x=>x.needId==='N'?{...x,limit:120n}:x)}};}
function directEvidence(s,x){const isStatus=x.kind==='EligibilityStatus',o=observation(s,isStatus),p=isStatus?gm.prepareEligibilityStatusConsent(o,x):gm.prepareDirectMaximumConsent(o,x),v=sp.prepareAdaptiveRevision(s,x);assert.equal(p.status,'PreparedHypothetical',p.reason);assert.equal(v.status,'Prepared',v.reason);assert.equal(p.intentDigest,v.intentDigest);assert.deepEqual(p.requiredActors,v.requiredActors);const e=p.requiredActors.map(actorId=>({kind:p.consentKind,id:`${x.after.evidenceId}-${actorId}`,actorId,intentDigest:p.intentDigest}));assert.equal((isStatus?gm.checkEligibilityStatusConsent(o,x,e):gm.checkDirectMaximumConsent(o,x,e)).status,'HypotheticalConsentSatisfied');return e;}
function direct(s,x){return ok(sp.reviseAdaptiveTerms(s,x,directEvidence(s,x)));}
function delegated(s,x){const o=observation(s),p=gm.prepareMaximumRevisionConsent({mode:'Hypothetical',snapshotId:o.snapshotId,context:{...o.context,at:x.at},agreement:o.agreement,policy:o.policy},x.after);assert.equal(p.status,'PreparedHypothetical',p.reason);const v=sp.prepareFinancialRevision(s,x);assert.equal(p.digest,v.intentDigest);return ok(sp.reviseFinancialTerms(s,x,o.policy.grants.map(g=>({mode:'Hypothetical',evidenceId:`${x.after.evidenceId}-${g.actorId}`,bundleId:p.bundleId,grantId:g.grantId,actorId:g.actorId,partyId:g.partyId,digest:p.digest,validFrom:0n,validUntil:100n}))));}

test('12A: restricción explícita de categoría conserva máximos, consumo e histórico; AE y SP excluyen destino',()=>{
 const s0=funded(),s=settle(s0,order(s0)),x=status(s,['health'],[]),e=directEvidence(s,x),t=ok(sp.reviseAdaptiveTerms(s,x,e));
 assert.deepEqual(e.map(x=>x.actorId),['partner','uni']);
 const before=snap(s),after=snap(t);assert.deepEqual(after.agreements[0],{...before.agreements[0],version:2n,evidenceId:'AG2'});assert.deepEqual(after.commitments,before.commitments);assert.deepEqual(after.needs,before.needs);assert.deepEqual(sp.readSettlements(t),sp.readSettlements(s));
 assert.deepEqual(after.eligibilityRestrictions,[{agreementId:'A',disabledCategories:['health'],disabledNeeds:[]}]);assert.deepEqual(sp.readRevisions(t)[0].previousRestrictions,{disabledCategories:[],disabledNeeds:[]});
 const p=planAllocation(after);assert.equal(p.status,'OptimalProjected',p.reason);assert.equal(p.total,0n);assert.equal(planAllocation(after,['E']).total,5n);
 reject(t,()=>sp.settle(t,order(t,'N',12n,5n,'O2'),[]),'ineligible_line');assert.equal(planAllocation(before).total>0n,true);
});
test('12A: delegado de máximos no habilita destinos y rehabilitar categoría no rehabilita necesidad bloqueada',()=>{
 let s=funded();s=settle(s,order(s));s=direct(s,status(s,['health'],['N']));s=delegated(s,maximum(s));
 assert.equal(snap(s).agreements[0].categories[0].limit,120n);assert.equal(snap(s).agreements[0].categories[0].spent,30n);assert.equal(planAllocation(snap(s)).total,0n);
 reject(s,()=>sp.settle(s,order(s,'N',13n,5n,'O2'),[]),'ineligible_line');s=direct(s,status(s,[],['N'],13n));assert.equal(planAllocation(snap(s)).total,0n);
 reject(s,()=>sp.settle(s,order(s,'N',14n,5n,'O2'),[]),'ineligible_line');s=direct(s,status(s,[],[],14n));assert.deepEqual(snap(s).eligibilityRestrictions,[]);
 s=settle(s,order(s,'N',15n,5n,'O2'));s=settle(s,order(s,'E',16n,5n,'O3'));const z=snap(s),c=z.commitments[0],a=z.agreements[0];
 assert.deepEqual([c.capital,c.disbursed,c.returned,c.remaining,c.recognized,a.spent,a.categories[0].spent,a.categories[1].spent,z.needs[0].paid,z.needs[1].paid],[20n,15n,0n,5n,90n,90n,60n,30n,60n,30n]);
});
test('12A: restricción rechaza facultades insuficientes, alcance adulterado, duplicados, replay y no-op',()=>{
 const s=funded(),x=status(s,['health'],[]),e=directEvidence(s,x);
 for(const bad of [[],e.slice(0,1),e.map(z=>({...z,actorId:`rep-${z.actorId}`})),[{...e[0],id:'I1'},e[1]],e.map(z=>({...z,id:x.after.evidenceId}))])reject(s,()=>sp.reviseAdaptiveTerms(s,x,bad));
 for(const [cats,needs] of [[[],[]],[['education','health'],[]],[['missing'],[]],[[],['missing']],[[],['N','N']],[['health','health'],[]],[[],['N','E']]]){const bad=status(s,cats,needs);assert.equal(sp.prepareAdaptiveRevision(s,bad).status,'Rejected');assert.notEqual(gm.prepareEligibilityStatusConsent(observation(s,true),bad).status,'PreparedHypothetical');}
 const wrong=structuredClone(x);wrong.after.disabledNeeds=['N'];reject(s,()=>sp.reviseAdaptiveTerms(s,wrong,e));
 const t=ok(sp.reviseAdaptiveTerms(s,x,e));reject(t,()=>sp.reviseAdaptiveTerms(t,x,e));assert.equal(sp.prepareAdaptiveRevision(t,status(t,['health'],[],12n)).status,'Rejected');
 const invalid=structuredClone(x);invalid.after.validUntil=101n;assert.equal(sp.prepareAdaptiveRevision(s,invalid).status,'Rejected');
});
test('12A: el consentimiento previo no revive tras restringir y rehabilitar',()=>{
 const s=funded(),old=order(s,'N',15n,5n,'old'),e=settlementEvidence(s,old);let t=direct(s,status(s,[],['N'],11n));t=direct(t,status(t,[],[],12n));
 const fresh=order(t,'N',15n,5n,'old');assert.notEqual(sp.prepareSettlement(t,fresh).intentDigest,e[0].intentDigest);reject(t,()=>sp.settle(t,fresh,e),'settlement_consent');
 assert.equal(sp.prepareSettlement(t,{...old,expectedSnapshotId:snap(t).snapshotId}).status,'Rejected');assert.equal(sp.settle(t,fresh,settlementEvidence(t,fresh)).status,'Applied');
});
test('12A: titulares directos pueden revisar máximos sin delegación vigente; ausencia no concede facultades a terceros',()=>{
 for(const policy of ['absent','expired','present']){
  const s=funded(policy),x=maximum(s,12n,true),e=directEvidence(s,x);assert.deepEqual(e.map(z=>z.actorId),policy==='absent'?['uni']:['partner','uni']);
  if(policy!=='present')assert.equal(sp.prepareFinancialRevision(s,{...x,kind:'Agreement'}).status,'Rejected');
  const wrong=structuredClone(x);wrong.after.categories.push({categoryId:'new',limit:1n,spent:0n});assert.equal(sp.prepareAdaptiveRevision(s,wrong).status,'Rejected');
  reject(s,()=>sp.reviseAdaptiveTerms(s,x,e.map(z=>({...z,actorId:`rep-${z.actorId}`}))));
  const t=ok(sp.reviseAdaptiveTerms(s,x,e));assert.equal(snap(t).agreements[0].needs[0].limit,120n);assert.deepEqual(sp.readAgreementRevisionPolicies(t),sp.readAgreementRevisionPolicies(s));
 }
});
test('12A: ninguna restricción bloquea retiro vencido ni crea saldo; ramas aisladas',()=>{
 const s=funded(),t=direct(s,status(s,[],['E','N']));assert.equal(planAllocation(snap(t)).total,0n);assert.equal(planAllocation(snap(s)).total>0n,true);
 const u=ok(sp.retireCommitment(t,{...ctx(t,30n),commitmentId:'C'}));const c=snap(u).commitments[0];assert.deepEqual([c.capital,c.disbursed,c.returned,c.remaining],[20n,0n,20n,0n]);assert.equal(snap(s).commitments[0].remaining,20n);
});
test('12A: proyección rechaza observaciones de restricciones inválidas; puerto acepta sólo DTO explícito parametrizado',async()=>{
 const s=funded(),z=snap(s);for(const restrictions of [null,[{agreementId:'missing',disabledCategories:['health'],disabledNeeds:[]}],[{agreementId:'A',disabledCategories:[],disabledNeeds:['missing']}],[{agreementId:'A',disabledCategories:['education','health'],disabledNeeds:[]}]])assert.equal(planAllocation({...z,eligibilityRestrictions:restrictions}).status,'InvalidInput');
 const calls=[],client={async query(sql,args){calls.push({sql,args});return {rows:[{result:{status:'mock'}}]};}};
 const x={workspaceId:'W',projectId:'P',requestId:'R',executorId:'executor',operation:'ReviseEligibilityStatus',expectedHead:1n,at:11n,targetId:'A',after:{version:2n,evidenceId:'AG2',validFrom:0n,validUntil:100n,disabledCategories:['health'],disabledNeeds:['N']}};
 await createFinancialConsenter(client).registerConsent({actorId:'uni',evidenceId:'e-uni',validFrom:0n,validUntil:100n,command:x});await createFinancialWriter(client).applyTransition(x,['e-uni','e-partner']);
 assert.match(calls[1].sql,/apply_transition\(\$1::jsonb,\$2::jsonb\)/);assert.deepEqual(JSON.parse(calls[1].args[0]).after.disabledNeeds,['N']);assert.throws(()=>createFinancialWriter(client).applyTransition({...x,after:{...x.after,spent:0n}},[]),TypeError);assert.equal(calls.length,2);
});
test('12A: planificador institucional interpreta restricciones sin confundirlas con máximos ni transferencias',()=>{
 const {opening,config}=postgresEligibilityVector(),{workspaceId,projectId,unitId,assetId,Q,validFrom,validUntil}=opening;
 const c={commitmentId:'C',agreementId:'A',funderId:'uni',refundOwnerId:'refund',version:2n,status:'Live',validFrom:0n,validUntil:30n,capital:20n,disbursed:5n,returned:0n,remaining:15n,recognized:30n};
 const a={agreementId:'A',funderId:'uni',version:2n,evidenceId:'AG2',validFrom,validUntil,totalLimit:100n,spent:30n};
 const categories=[{agreementId:'A',categoryId:'health',limit:100n,spent:30n},{agreementId:'A',categoryId:'education',limit:30n,spent:0n}],relations=[{agreementId:'A',needId:'N',categoryId:'health',limit:100n,spent:30n},{agreementId:'A',needId:'E',categoryId:'education',limit:30n,spent:0n}];
 const o=JSON.parse(JSON.stringify({workspaceId,projectId,profile:'dual-adaptive/v2',unitId,assetId,Q,head:3n,lastAt:11n,phase:'Open',validFrom,validUntil,rate:config.rate,commitments:[c],agreements:[a],categories,relations,needs:config.needs.map(n=>({...n,paid:n.needId==='N'?30n:0n})),rules:config.rules.map(rule=>({rule,base:config.bases.find(x=>x.baseId===rule.baseId&&x.version===rule.baseVersion)})),eligibilityRestrictions:[{agreementId:'A',disabledCategories:['health'],disabledNeeds:['E']}]},(_,v)=>typeof v==='bigint'?String(v):v));
 const req={workspaceId,projectId,requestId:'r',executorId:'executor',orderId:'O',at:12n,validUntil:13n,selection:[]};assert.equal(prepareFinancialAllocation(o,req).status,'NoAllocation');assert.equal(prepareFinancialAllocation(o,{...req,selection:['E']}).status,'SelectionInfeasible');assert.equal(o.categories[0].limit,'100');assert.equal(prepareFinancialAllocation({...o,eligibilityRestrictions:null},req).status,'InvalidInput');
});
