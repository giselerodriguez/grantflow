// Adaptador EXCLUSIVO de ensayo. Jamás se usa para ejecución efectiva.
import assert from 'node:assert/strict';
import * as sp from '../settlement-reference/index.mjs';
import {isQuantityField,canonicalQuantity} from './check.mjs';
function decode(o,k=''){if(isQuantityField(k))return BigInt(canonicalQuantity(o,k));if(Array.isArray(o))return o.map(v=>decode(v));if(o!==null&&typeof o==='object')return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,decode(v,k)]));return o;}
const encode=o=>JSON.parse(JSON.stringify(o,(_,v)=>typeof v==='bigint'?String(v):v));
const omit=(o,keys)=>Object.fromEntries(Object.entries(o).filter(([k])=>!keys.includes(k)));
export function createReferenceAdapter({incomeEvidence=false}={}){
  let state,scope,genesis;
  // Registro de entradas hipotéticas admitidas; nunca deducir el importe del saldo.
  // No acredita custodia, ni reconstruye ingresos desde una observación aislada.
  const admitted=new Map();
  const unscoped=o=>{for(const k of ['scenarioId','projectId','unitId'])assert.equal(o[k],scope[k],`scope ${k}`);return omit(o,['scenarioId','projectId','unitId']);};
  const need=n=>{assert.equal(n.mode,'Hypothetical');return {...omit(unscoped(n),['mode']),authorization:omit(unscoped(n.authorization),['needId'])};};
  const actors=r=>r.evidence.map(e=>e.actorId).sort();
  const consents=r=>r.evidence.map(e=>e.partyId?{evidenceId:e.evidenceId,actorId:e.actorId,partyId:e.partyId,grantId:e.grantId,bundleId:e.bundleId,validFrom:e.validFrom,validUntil:e.validUntil}:{evidenceId:e.id,actorId:e.actorId});
  return {profile:'nominal-absolute/v1',mode:'Hypothetical',apply(input,stepId){
    const op=decode(input);let r,a=[];
    if(op.kind==='Open'){
      assert(!state);genesis=op.genesis;scope={scenarioId:'core09a',projectId:genesis.projectId,unitId:genesis.unitId};
      const g={profile:'nominal-absolute/v1',mode:'Hypothetical',originSnapshotId:genesis.originId,context:{...scope,at:op.at},project:{...scope,...genesis.project},denomination:genesis.denomination,openerId:genesis.openerId,hypothesis:{kind:'HypotheticalGenesis',id:'H0',actorId:genesis.openerId},agreements:genesis.agreements.map(x=>({...scope,...x})),needs:genesis.needs.map(x=>({...scope,mode:'Hypothetical',...x,authorization:{...scope,needId:x.needId,...x.authorization}})),closingAuthorities:genesis.closingAuthorities,agreementRevisionPolicies:genesis.agreementRevisionPolicies.map(x=>({...scope,...x}))};
      r=sp.openProject(g);
    }else{
      const base={...scope,mode:'Hypothetical',expectedSnapshotId:sp.readSnapshot(state).snapshotId,at:op.at};
      if(op.kind==='CommitFunds'){r=sp.commitFunds(state,{...base,...omit(op,['kind','at']),hypothesis:{kind:'HypotheticalContribution',id:`H-${op.commitmentId}`,actorId:op.funderId}});a=[op.funderId];}
      else if(op.kind==='Settlement'){
        const x={...base,orderId:op.orderId,atomicity:op.atomicity,lines:op.lines};const p=sp.prepareSettlement(state,x);if(p.status!=='Prepared')return p;
        // Actores del fixture explícitos, nunca obtenidos de una decisión del motor.
        a=op.orderId==='O1'?['auth','coop','foundation','uni']:op.orderId==='O2'?['auth','uni']:[];
        assert.deepEqual(p.requiredActors,a);r=sp.settle(state,x,a.map((actorId,i)=>({kind:'HypotheticalSettlementConsent',id:`E-${stepId}-${i}`,actorId,intentDigest:p.intentDigest})));
      }else if(op.kind==='Revision'){
        const x={...base,kind:op.revisionKind,targetId:op.targetId,after:op.revisionKind==='Agreement'?{...scope,...op.after}:op.revisionKind==='Authorization'?{...scope,needId:op.targetId,...op.after}:op.after};const p=sp.prepareFinancialRevision(state,x);if(p.status!=='Prepared')return p;
        let e;if(x.kind==='Agreement'){assert.deepEqual([...p.requiredParties].sort(),['partner','uni']);e=['uni','partner'].map((partyId,i)=>({mode:'Hypothetical',evidenceId:`E-${stepId}-${i}`,bundleId:p.bundleId,grantId:`g${i+1}`,actorId:`rep-${partyId}`,partyId,digest:p.intentDigest,validFrom:0n,validUntil:100n}));}else{const actorId=x.kind==='Valuation'?'val':'auth';assert.deepEqual(p.requiredParties,[actorId]);e=[{kind:'HypotheticalNeedRevisionConsent',id:`E-${stepId}`,actorId,intentDigest:p.intentDigest}];}
        r=sp.reviseFinancialTerms(state,x,e);a=e.map(e=>e.actorId);
      }else if(op.kind==='BeginClosing'){const p=sp.prepareClosing(state,base);if(p.status!=='Prepared')return p;a=['promoter'];assert.deepEqual(p.requiredActors,a);r=sp.beginClosing(state,base,a.map(actorId=>({kind:'HypotheticalClosingConsent',id:`E-${stepId}`,actorId,intentDigest:p.intentDigest})));}
      else if(op.kind==='RetireCommitment')r=sp.retireCommitment(state,{...base,commitmentId:op.commitmentId});
      else if(op.kind==='FinishClosing')r=sp.finishClosing(state,base);
      else throw Error('unsupported_operation');
    }
    if(r.status!=='Applied')return r;
    assert.equal(r.effectiveAuthorization,false);
    if(incomeEvidence&&op.kind==='CommitFunds'){const h=sp.readReferenceInfo(r.state).hypotheses.find(h=>h.kind==='HypotheticalContribution'&&h.commitmentId===op.commitmentId);assert(h);assert.equal(h.actorId,op.funderId);assert.equal(h.at,op.at);assert.equal(h.id,`H-${op.commitmentId}`);admitted.set(h.id,{amount:op.amount,agreementVersion:op.agreementVersion,agreementEvidenceId:op.agreementEvidenceId});}
    state=r.state;return {status:r.status,effectiveAuthorization:r.effectiveAuthorization,externalEffect:false,actors:r.receipt?.evidence?actors(r.receipt):a};
  },observe(){
    const s=sp.readSnapshot(state),info=sp.readReferenceInfo(state);assert.equal(s.mode,'Hypothetical');assert.equal(s.profile,'nominal-absolute/v1');assert.equal(info.effectiveAuthorization,false);assert.equal(info.originSnapshotId,genesis.originId);unscoped(s.context);
    const check=r=>{assert.equal(r.mode,'Hypothetical');assert.equal(r.effectiveAuthorization,false);};
    const h=info.hypotheses[0];assert.equal(h.kind,'HypotheticalGenesis');
    return encode({projectId:s.project.projectId,originId:info.originSnapshotId,genesisEvidence:{evidenceId:h.id,actorId:h.actorId,at:h.at},denomination:info.denomination,project:unscoped(s.project),at:s.context.at,openerId:info.openerId,closingAuthorities:sp.readClosingAuthorities(state),agreementRevisionPolicies:sp.readAgreementRevisionPolicies(state).map(unscoped),agreements:s.agreements.map(unscoped),needs:s.needs.map(need),commitments:s.commitments.map(c=>{assert.equal(c.mode,'Hypothetical');return omit(unscoped(c),['mode']);}),contributions:info.hypotheses.filter(h=>h.kind==='HypotheticalContribution').map(h=>({commitmentId:h.commitmentId,actorId:h.actorId,at:h.at,evidenceId:h.id,...(incomeEvidence?admitted.get(h.id):{})})),settlements:sp.readSettlements(state).map(r=>{check(r);unscoped(r);assert.equal(r.assetId,info.denomination.assetId);return {orderId:r.orderId,at:r.at,atomicity:r.atomicity,lines:r.lines,payments:r.payments,total:r.total,actors:actors(r),consents:consents(r)};}),revisions:sp.readRevisions(state).map(r=>{check(r);unscoped(r.context);const term=x=>r.kind==='Agreement'?unscoped(x):r.kind==='Authorization'?omit(unscoped(x),['needId']):x;return {kind:r.kind,targetId:r.targetId,at:r.context.at,before:r.kind==='Agreement'?unscoped(r.before):need(r.before),after:term(r.after),actors:actors(r),consents:consents(r)};}),lifecycle:sp.readLifecycle(state).map(r=>{check(r);unscoped(r);if(r.kind==='HypotheticalBeginClosing')return {kind:'BeginClosing',at:r.at,reason:r.reason,actors:actors(r),consents:consents(r)};if(r.kind==='HypotheticalRetirement'){assert.equal(r.assetId,info.denomination.assetId);return {kind:'Retirement',...omit(unscoped(r),['kind','mode','effectiveAuthorization','previousSnapshotId','snapshotId','assetId'])};}assert.equal(r.kind,'HypotheticalFinishClosing');return {kind:'FinishClosing',at:r.at,retiredCommitments:r.retiredCommitments};})});
  }};
}
