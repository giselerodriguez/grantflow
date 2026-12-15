// GF-CORE-09A: fixture declarativo independiente de AE, GM y SP.
// Cantidades en unidades mínimas, serializadas como cadenas decimales.
const q = n => String(BigInt(n)*100000000n);
const win = {validFrom:'0',validUntil:'100'};
const need = (needId,categoryId,n) => ({needId,categoryId,beneficiaryId:'uni',recipientId:`supplier-${needId}`,valuationAuthorityId:'val',authorizationAuthorityId:'auth',coverage:'PARTIAL_ALLOWED',paid:'0',valuation:{version:'1',evidenceId:`V-${needId}`,amount:q(n),...win},authorization:{version:'1',evidenceId:`U-${needId}`,valuationVersion:'1',valuationEvidenceId:`V-${needId}`,limit:q(n),...win}});
const agreement = (agreementId,funderId,n,categoryId,needId) => ({agreementId,funderId,version:'1',evidenceId:`AG-${agreementId}`,...win,totalLimit:q(n),spent:'0',categories:[{categoryId,limit:q(n),spent:'0'}],needs:[{needId,categoryId,limit:q(n),spent:'0'}]});
const line = (commitmentId,needId,n) => ({commitmentId,needId,recipientId:`supplier-${needId}`,amount:q(n)});
export function nominalVector() {
  const genesis={projectId:'P-EXT',unitId:'ARS-centavo',originId:'origin-09A',denomination:{currencyId:'ARS',assetId:'test-ARS',unitId:'ARS-centavo',Q:'1',p:'1',q:'1'},project:{phase:'Open',...win},openerId:'promoter',closingAuthorities:['promoter'],agreementRevisionPolicies:[{agreementId:'A',policyId:'policy-A',version:'1',...win,requiredParties:['uni','partner'],grants:[{grantId:'g1',partyId:'uni',actorId:'rep-uni',action:'ReviseAgreementLimits',...win},{grantId:'g2',partyId:'partner',actorId:'rep-partner',action:'ReviseAgreementLimits',...win}]}],agreements:[agreement('A','uni',5,'salud','Salud'),agreement('B','foundation',4,'edu','Educacion'),agreement('C','coop',3,'infra','Infraestructura')],needs:[need('Salud','salud',3),need('Educacion','edu',2),need('Infraestructura','infra',5)]};
  const steps=[];
  // Estados esperados completos escritos a partir del vector GF-CORE-01,
  // no a partir del resultado de un motor. Las copias son checkpoints del fixture.
  const state={projectId:genesis.projectId,originId:genesis.originId,genesisEvidence:{evidenceId:'H0',actorId:genesis.openerId,at:'0'},denomination:structuredClone(genesis.denomination),project:structuredClone(genesis.project),at:'0',openerId:genesis.openerId,closingAuthorities:structuredClone(genesis.closingAuthorities),agreementRevisionPolicies:structuredClone(genesis.agreementRevisionPolicies),agreements:structuredClone(genesis.agreements),needs:structuredClone(genesis.needs),commitments:[],contributions:[],settlements:[],revisions:[],lifecycle:[]};
  const add=(id,operation,expectedActors=[])=>steps.push({id,operation,expectedActors,expected:structuredClone(state)});
  add('open',{kind:'Open',at:'0',genesis});
  for(const [commitmentId,agreementId,funderId,n,refundOwnerId] of [['A1','A','uni',3,'uni'],['A2','A','uni',2,'uni'],['B1','B','foundation',4,'foundation'],['C1','C','coop',3,'coop']]){
    const data={commitmentId,agreementId,funderId,refundOwnerId,amount:q(n),agreementVersion:'1',agreementEvidenceId:`AG-${agreementId}`,...win};
    state.commitments.push({commitmentId,agreementId,funderId,refundOwnerId,version:'1',status:'Live',...win,capital:q(n),disbursed:'0',returned:'0',remaining:q(n)});
    state.contributions.push({commitmentId,actorId:funderId,at:'0',evidenceId:`H-${commitmentId}`});
    add(`fund-${commitmentId}`,{kind:'CommitFunds',at:'0',...data},[funderId]);
  }
  const o1=[line('A1','Salud',3),line('B1','Educacion',2),line('C1','Infraestructura',3)];
  state.at='10';
  for(const [i,d,s] of [[0,3,0],[2,2,2],[3,3,0]]) Object.assign(state.commitments[i],{version:'2',disbursed:q(d),remaining:q(s)});
  for(const [i,n] of [[0,3],[1,2],[2,3]]){state.needs[i].paid=q(n);const a=state.agreements[i];a.spent=q(n);a.categories[0].spent=q(n);a.needs[0].spent=q(n);}
  state.settlements.push({orderId:'O1',at:'10',atomicity:'Atomic',lines:o1,payments:[{recipientId:'supplier-Salud',amount:q(3)},{recipientId:'supplier-Educacion',amount:q(2)},{recipientId:'supplier-Infraestructura',amount:q(3)}],total:q(8),actors:['auth','coop','foundation','uni'],consents:['auth','coop','foundation','uni'].map((actorId,i)=>({evidenceId:`E-O1-${i}`,actorId}))});
  add('O1',{kind:'Settlement',at:'10',orderId:'O1',atomicity:'Atomic',lines:o1},['auth','coop','foundation','uni']);
  state.at='20';
  const valBefore=structuredClone(state.needs[2]), valAfter={...valBefore.valuation,version:'2',evidenceId:'V2',amount:q(6),validFrom:'20'};
  state.needs[2].valuation=valAfter;
  state.revisions.push({kind:'Valuation',targetId:'Infraestructura',at:'20',before:valBefore,after:valAfter,actors:['val'],consents:[{evidenceId:'E-valuation',actorId:'val'}]});
  add('valuation',{kind:'Revision',revisionKind:'Valuation',at:'20',targetId:'Infraestructura',after:valAfter},['val']);
  const authBefore=structuredClone(state.needs[2]),authAfter={...authBefore.authorization,version:'2',evidenceId:'U2',valuationVersion:'2',valuationEvidenceId:'V2',limit:q(6),validFrom:'20'};
  state.needs[2].authorization=authAfter;
  state.revisions.push({kind:'Authorization',targetId:'Infraestructura',at:'20',before:authBefore,after:authAfter,actors:['auth'],consents:[{evidenceId:'E-authorization',actorId:'auth'}]});
  add('authorization',{kind:'Revision',revisionKind:'Authorization',at:'20',targetId:'Infraestructura',after:authAfter},['auth']);
  const aBefore=structuredClone(state.agreements[0]),aAfter={...structuredClone(aBefore),version:'2',evidenceId:'AG-A2',categories:[...aBefore.categories,{categoryId:'infra',limit:q(2),spent:'0'}],needs:[...aBefore.needs,{needId:'Infraestructura',categoryId:'infra',limit:q(2),spent:'0'}]};
  state.agreements[0]=aAfter;
  state.revisions.push({kind:'Agreement',targetId:'A',at:'20',before:aBefore,after:structuredClone(aAfter),actors:['rep-partner','rep-uni'],consents:['uni','partner'].map((partyId,i)=>({evidenceId:`E-agreement-${i}`,actorId:`rep-${partyId}`,partyId,grantId:`g${i+1}`,bundleId:'AG-A2',...win}))});
  add('agreement',{kind:'Revision',revisionKind:'Agreement',at:'20',targetId:'A',after:structuredClone(aAfter)},['rep-partner','rep-uni']);
  const o2=[line('A2','Infraestructura',2)];
  Object.assign(state.commitments[1],{version:'2',disbursed:q(2),remaining:'0'});state.needs[2].paid=q(5);state.agreements[0].spent=q(5);state.agreements[0].categories[1].spent=q(2);state.agreements[0].needs[1].spent=q(2);
  state.settlements.push({orderId:'O2',at:'20',atomicity:'Atomic',lines:o2,payments:[{recipientId:'supplier-Infraestructura',amount:q(2)}],total:q(2),actors:['auth','uni'],consents:['auth','uni'].map((actorId,i)=>({evidenceId:`E-O2-${i}`,actorId}))});
  add('O2',{kind:'Settlement',at:'20',orderId:'O2',atomicity:'Atomic',lines:o2},['auth','uni']);
  state.at='30';state.project.phase='Closing';state.lifecycle.push({kind:'BeginClosing',at:'30',reason:'EarlyConsent',actors:['promoter'],consents:[{evidenceId:'E-begin-close',actorId:'promoter'}]});
  add('begin-close',{kind:'BeginClosing',at:'30'},['promoter']);
  for(const c of state.commitments){const amount=c.commitmentId==='B1'?q(2):'0';c.status='Retired';c.returned=amount;c.remaining='0';c.version='3';state.lifecycle.push({kind:'Retirement',at:'30',reason:'ProjectClosing',commitmentId:c.commitmentId,agreementId:c.agreementId,refundOwnerId:c.refundOwnerId,amount,beforeVersion:'2',afterVersion:'3',payments:amount==='0'?[]:[{recipientId:c.refundOwnerId,amount}]});add(`retire-${c.commitmentId}`,{kind:'RetireCommitment',at:'30',commitmentId:c.commitmentId});}
  state.project.phase='Closed';state.lifecycle.push({kind:'FinishClosing',at:'30',retiredCommitments:4});add('finish-close',{kind:'FinishClosing',at:'30'});
  return {contract:'grantflow/conformance/v1',profile:'nominal-absolute/v1',caseId:'P-EXT-09A',steps};
}
