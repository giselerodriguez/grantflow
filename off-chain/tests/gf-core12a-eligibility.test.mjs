import test from 'node:test';
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/v3.mjs';
import * as historic from '../settlement-reference/v2.mjs';
import * as gm from '../governance-model/revision-consent-v2.mjs';
import {prepareRevisionConsent as oldPrepare} from '../governance-model/revision-consent.mjs';
import {planAllocation} from '../application/allocation-projection-v3.mjs';
import {prepareFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {createFinancialWriter,createFinancialConsenter} from '../settlement-postgres/transition-port-v2.mjs';
import {createCapitalConfigurator} from '../settlement-postgres/capital-port-v2.mjs';
import {eligibilityGenesis,expandedAgreement,assetId,expected,postgresEligibilityVector} from '../conformance/eligibility-vector.mjs';
import {dualGenesis,dualScope as scope} from '../conformance/dual-vector.mjs';
const snap=sp.readSnapshot;
const ok=r=>{assert.equal(r.status,'Applied',r.reason);return r.state;};
const base=(s,at)=>({...scope,mode:'Hypothetical',expectedSnapshotId:snap(s).snapshotId,at});
const order=(s,needId='N',at=10n,amount=5n)=>{const z=snap(s),a=z.agreements[0],c=z.commitments[0],n=z.needs.find(x=>x.needId===needId);return {...base(s,at),orderId:`O-${needId}`,atomicity:'Atomic',validUntil:at+1n,rateVersion:z.rate.version,rateEvidenceId:z.rate.evidenceId,lines:[{commitmentId:c.commitmentId,needId,recipientId:n.recipientId,amount,recognizedQuanta:amount*6n,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId}]};};
function settle(s,o){const p=sp.prepareSettlement(s,o);assert.equal(p.status,'Prepared',p.reason);return ok(sp.settle(s,o,p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`${o.orderId}-${actorId}`,actorId,intentDigest:p.intentDigest}))));}
function funded(g=eligibilityGenesis()){let s=ok(sp.openProject(g));s=ok(sp.commitFunds(s,{...base(s,0n),commitmentId:'C',agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG1',funderId:'uni',refundOwnerId:'refund',amount:20n,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:'I1',actorId:'uni'}}));return settle(s,order(s));}
function revision(s){return {...base(s,11n),kind:'Eligibility',targetId:'A',after:expandedAgreement(snap(s).agreements[0])};}
function obs(s){const z=snap(s);return {profile:z.profile,assetId:z.assetId,snapshotId:z.snapshotId,context:z.context,agreement:z.agreements[0],policy:sp.readAgreementRevisionPolicies(s)[0]??null};}
function consent(s,x){const p=gm.prepareEligibilityConsent(obs(s),x),v=sp.prepareAdaptiveRevision(s,x);assert.equal(p.status,'PreparedHypothetical',p.reason);assert.equal(v.status,'Prepared',v.reason);assert.equal(p.intentDigest,v.intentDigest);assert.deepEqual(p.requiredActors,v.requiredActors);return p.requiredActors.map(actorId=>({kind:p.consentKind,id:`elig-${actorId}`,actorId,intentDigest:p.intentDigest}));}
function legacySnapshot(s,x){const o=obs(s);return {mode:'Hypothetical',snapshotId:o.snapshotId,context:{...o.context,at:x.at},agreement:o.agreement,policy:o.policy};}
function unchanged(s,fn){const z=snap(s),h=sp.readRevisions(s),p=sp.readSettlements(s);assert.equal(fn().status,'Rejected');assert.deepEqual(snap(s),z);assert.deepEqual(sp.readRevisions(s),h);assert.deepEqual(sp.readSettlements(s),p);}

test('12A: nuevo perfil y activo explícito; estado e historial anteriores no se reinterpretan',()=>{
 const g=eligibilityGenesis(),s=funded(g);assert.equal(snap(s).assetId,assetId);assert.equal(sp.readSettlements(s)[0].assetId,assetId);
 assert.equal(historic.openProject(g).status,'Rejected');assert.equal(sp.openProject(dualGenesis()).status,'Rejected');
 const old=historic.openProject(dualGenesis());assert.equal(old.status,'Applied');assert.equal(sp.prepareSettlement(old.state,{}).status,'Rejected');
 const p=planAllocation(snap(s));assert.equal(p.status,'OptimalProjected',p.reason);assert.equal(p.unitSemantics.capital,assetId);assert.equal(p.effectiveAuthorization,false);
 assert.equal(planAllocation(snap(s),['E']).status,'SelectionInfeasible');
});
test('12A: la delegación de máximos no concede nuevas categorías ni relaciones',()=>{
 const s=funded(),x={...revision(s),kind:'Agreement'},legacy=legacySnapshot(s,x);
 assert.equal(oldPrepare(legacy,x.after).status,'PreparedHypothetical'); // caracteriza sólo el camino histórico
 assert.equal(gm.prepareMaximumRevisionConsent(legacy,x.after).reason,'eligibility_requires_direct_consent');
 assert.equal(sp.prepareFinancialRevision(s,x).reason,'eligibility_requires_direct_consent');
 unchanged(s,()=>sp.reviseFinancialTerms(s,x,[]));
});
test('12A: titulares directos amplían elegibilidad; AE y liquidación posterior conservan histórico',()=>{
 const s=funded(),x=revision(s),e=consent(s,x);
 assert.deepEqual(e.map(x=>x.actorId),['partner','uni']);assert.equal(gm.checkEligibilityConsent(obs(s),x,e).status,'HypotheticalConsentSatisfied');
 const t=ok(sp.reviseAdaptiveTerms(s,x,e)),before=snap(s),after=snap(t);
 assert.equal(after.agreements[0].spent,30n);assert.equal(after.agreements[0].categories[1].spent,0n);assert.equal(after.agreements[0].needs[1].spent,0n);
 assert.deepEqual(after.commitments,before.commitments);assert.deepEqual(after.needs,before.needs);assert.deepEqual(sp.readSettlements(t),sp.readSettlements(s));
 assert.deepEqual(sp.readRevisions(t)[0].before,before.agreements[0]);
 const p=planAllocation(after,['E']);assert.equal(p.status,'OptimalProjected',p.reason);assert.equal(p.total,5n);assert.equal(p.recognizedTotal,30n);
 const o=order(t,'E',12n);unchanged(t,()=>sp.settle(t,o,[]));assert.equal(sp.prepareSettlement(t,order(t,'E',12n,4n)).reason,'full_required');
 const u=settle(t,o),z=snap(u),c=z.commitments[0],a=z.agreements[0];
 assert.deepEqual({capital:c.capital,disbursed:c.disbursed,remaining:c.remaining,recognized:c.recognized,agreementSpent:a.spent,healthSpent:a.categories[0].spent,educationSpent:a.categories[1].spent,oldPaid:z.needs[0].paid,newPaid:z.needs[1].paid},expected);
 assert.equal(c.capital,c.disbursed+c.remaining+c.returned);assert.equal(sp.readSettlements(u)[0].recognizedTotal,30n);
});
test('12A: rechazo independiente de delegados, consentimiento parcial, contenido adulterado, replay y evidencia de ingreso',()=>{
 const s=funded(),x=revision(s),e=consent(s,x);
 for(const bad of [[],e.slice(0,1),[{...e[0],actorId:'rep-partner'},e[1]],e.map(z=>({...z,id:'duplicated'})),[{...e[0],id:'I1'},e[1]],[{...e[0],id:x.after.evidenceId},e[1]],[{...e[0],intentDigest:'0'.repeat(64)},e[1]]])unchanged(s,()=>sp.reviseAdaptiveTerms(s,x,bad));
 const changed=structuredClone(x);changed.after.needs[1].limit=29n;unchanged(s,()=>sp.reviseAdaptiveTerms(s,changed,e));
 const t=ok(sp.reviseAdaptiveTerms(s,x,e));unchanged(t,()=>sp.reviseAdaptiveTerms(t,x,e));
 const v=revision(s);v.after.evidenceId='I1';assert.equal(sp.prepareAdaptiveRevision(s,v).status,'Rejected');
});
test('12A: no borra ámbitos ni consumos, no cambia máximos previos ni acepta destino inexistente',()=>{
 const s=funded(),x=revision(s);
 for(const mutate of [z=>z.after.categories.shift(),z=>z.after.needs.shift(),z=>z.after.spent=0n,z=>z.after.categories[0].spent=0n,z=>z.after.needs[0].limit=99n,z=>z.after.totalLimit=101n,z=>z.after.needs[1].spent=1n,z=>z.after.needs[1].needId='missing',z=>z.after.needs[1].categoryId='health',z=>z.after.needs.push({...z.after.needs[1]}),z=>z.at=100n,z=>z.after.validUntil=101n]){const bad=structuredClone(x);mutate(bad);assert.equal(sp.prepareAdaptiveRevision(s,bad).status,'Rejected');}
});
test('12A: revisión ordinaria de máximos conserva delegación y acumulados',()=>{
 const s=funded(),x={...base(s,11n),kind:'Agreement',targetId:'A',after:{...snap(s).agreements[0],version:2n,evidenceId:'AG2',totalLimit:40n}};
 const legacy=legacySnapshot(s,x),p=gm.prepareMaximumRevisionConsent(legacy,x.after),v=sp.prepareFinancialRevision(s,x);assert.equal(p.status,'PreparedHypothetical');assert.equal(p.digest,v.intentDigest);
 const e=legacy.policy.grants.map(g=>({mode:'Hypothetical',evidenceId:`max-${g.actorId}`,bundleId:p.bundleId,grantId:g.grantId,actorId:g.actorId,partyId:g.partyId,digest:p.digest,validFrom:0n,validUntil:100n}));
 assert.equal(gm.checkMaximumRevisionConsent(legacy,x.after,e).status,'HypotheticalConsentSatisfied');
 const t=ok(sp.reviseFinancialTerms(s,x,e));assert.equal(snap(t).agreements[0].spent,30n);assert.equal(snap(t).agreements[0].totalLimit,40n);
});
test('12A: ausencia de política no crea delegación; titular directo único',()=>{
 const g=eligibilityGenesis();delete g.agreementRevisionPolicies;const s=funded(g),x=revision(s),e=consent(s,x);assert.deepEqual(e.map(z=>z.actorId),['uni']);assert.equal(sp.reviseAdaptiveTerms(s,x,e).status,'Applied');
});
test('12A: puertos SQL sucesores parametrizados y exactos; sin ejecución ante forma inválida',async()=>{
 const calls=[],client={async query(sql,args){calls.push({sql,args});return {rows:[{result:{status:'mock'}}]};}};
 const {opening}=postgresEligibilityVector();await createCapitalConfigurator(client).openProject(opening);assert.match(calls[0].sql,/open_capital_project_v2\(\$1::jsonb\)/);assert.equal(JSON.parse(calls[0].args[0]).assetId,assetId);
 const cmd={workspaceId:'W',projectId:'ELIG',requestId:'R',executorId:'executor',operation:'ReviseEligibility',expectedHead:2n,at:11n,targetId:'A',after:{version:2n,evidenceId:'AG2',validFrom:0n,validUntil:100n,totalLimit:100n,categories:[{categoryId:'health',limit:100n},{categoryId:'education',limit:30n}],relations:[{needId:'N',limit:100n},{needId:'E',limit:30n}]}};
 await createFinancialConsenter(client).registerConsent({actorId:'uni',evidenceId:'e-uni',validFrom:0n,validUntil:100n,command:cmd});await createFinancialWriter(client).applyTransition(cmd,['e-uni','e-partner']);
 assert.match(calls[2].sql,/apply_transition\(\$1::jsonb,\$2::jsonb\)/);assert.equal(JSON.parse(calls[2].args[0]).after.categories[1].limit,'30');
 assert.throws(()=>createFinancialWriter(client).applyTransition({...cmd,authorized:true},[]),TypeError);assert.equal(calls.length,3);
});

test('12A: lectura contable simulada al planificador sucesor, sin confundir propuesta con ejecución',()=>{
 const {opening,config}=postgresEligibilityVector(),{workspaceId,projectId,unitId,assetId,Q,validFrom,validUntil}=opening;
 const c={commitmentId:'C',agreementId:'A',funderId:'uni',refundOwnerId:'refund',version:2n,status:'Live',validFrom:0n,validUntil:30n,capital:20n,disbursed:5n,returned:0n,remaining:15n,recognized:30n};
 const a={agreementId:'A',funderId:'uni',version:2n,evidenceId:'AG2',validFrom,validUntil,totalLimit:100n,spent:30n};
 const categories=[{agreementId:'A',categoryId:'health',limit:100n,spent:30n},{agreementId:'A',categoryId:'education',limit:30n,spent:0n}];
 const relations=[{agreementId:'A',needId:'N',categoryId:'health',limit:100n,spent:30n},{agreementId:'A',needId:'E',categoryId:'education',limit:30n,spent:0n}];
 const o=JSON.parse(JSON.stringify({workspaceId,projectId,profile:'dual-adaptive/v2',unitId,assetId,Q,head:3n,lastAt:11n,phase:'Open',validFrom,validUntil,rate:config.rate,commitments:[c],agreements:[a],categories,relations,needs:config.needs.map(n=>({...n,paid:n.needId==='N'?30n:0n})),rules:config.rules.map(rule=>({rule,base:config.bases.find(x=>x.baseId===rule.baseId&&x.version===rule.baseVersion)}))},(_,v)=>typeof v==='bigint'?String(v):v));
 const req={workspaceId,projectId,requestId:'r',executorId:'executor',orderId:'O-E',at:12n,validUntil:13n,selection:['E']};
 const x=prepareFinancialAllocation(o,req);assert.equal(x.status,'PreparedFinancialProposal',x.reason);assert.equal(x.plan.unitSemantics.capital,assetId);assert.equal(x.plan.recognizedTotal,30n);assert.equal(x.command.expectedHead,3n);assert.equal(x.command.lines[0].needId,'E');assert.equal(x.effectiveAuthorization,false);assert.equal(x.externalTransfer,false);
 assert.equal(prepareFinancialAllocation({...o,profile:'dual-adaptive/v1'},req).status,'Rejected');
});
