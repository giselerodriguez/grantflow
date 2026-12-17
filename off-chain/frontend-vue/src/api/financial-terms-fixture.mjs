// Datos exclusivamente de ensayo, compartidos por prueba de codec y recorrido HTTP/SQL.
export const actors=[{actorId:'promoter',organizationId:'U1'}];
const local=(t)=>{const d=new Date(t),p=x=>String(x).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;};
export function termsFixture(now=Date.now()){
 const end=local(now+1800000),authEnd=local(now+900000),rateEnd=local(now+1200000);
 return {openerId:'promoter',rate:{rateId:'RATE',sourceId:'SOURCE',authorityId:'FX',evidenceId:'RATE-E',p:'3',q:'2',validUntil:rateEnd},closingActors:['closer'],
 needs:['N1','N2'].map((needId,i)=>({needId,categoryId:'CAT',beneficiaryId:'BEN-'+i,recipientId:'REC-'+i,valuationAuthorityId:'VAL',authorizationAuthorityId:'AUTH',coverage:'FULL_REQUIRED',valuation:{evidenceId:'V-'+i,amount:'900719925474099301',validUntil:end},authorization:{evidenceId:'U-'+i,limit:'900719925474099300',validUntil:authEnd}})),
 agreements:[{agreementId:'B',funderId:'F2',evidenceId:'AG-B',totalLimit:'900719925474099301',validUntil:end}],categories:['A','B'].map(agreementId=>({agreementId,categoryId:'CAT',limit:'900719925474099301'})),relations:['A','B'].flatMap(agreementId=>['N1','N2'].map(needId=>({agreementId,needId,categoryId:'CAT',limit:'900719925474099301'}))),
 bases:[{baseId:'BASE',amount:'1000'}],rules:[{ruleId:'MAX',agreementId:'A',scopeKind:'Agreement',scopeId:'A',baseId:'BASE',authorityId:'F',evidenceId:'RULE-MAX',validFrom:'',validUntil:end,effect:'AuthorizationMaximum',formulaKind:'CAPPED_PERCENTAGE',amount:'',p:'1',q:'2',cap:'400',rounding:'FLOOR',conditionId:'',exigibleFrom:'',dueAt:''},{ruleId:'OBL',agreementId:'B',scopeKind:'Need',scopeId:'N2',baseId:'BASE',authorityId:'F2',evidenceId:'RULE-OBL',validFrom:'',validUntil:end,effect:'ContributionObligation',formulaKind:'FIXED',amount:'500',p:'',q:'',cap:'',rounding:'CEIL',conditionId:'DUE',exigibleFrom:local(now+60000),dueAt:authEnd}],
 revisionPolicies:[{agreementId:'A',policyId:'POL',validUntil:end,requiredParties:['F','BEN-0'],grants:[{partyId:'F',actorId:'REV-F',grantId:'G1',action:'ReviseAgreementLimits',validUntil:authEnd},{partyId:'BEN-0',actorId:'REV-B',grantId:'G2',action:'ReviseAgreementEligibility',validUntil:authEnd}]}],jointObligations:[{groupId:'J',needIds:['N2','N1']}]};
}
export function termsObservation(now=Date.now()){
 return {capital:{workspaceId:'W',projectId:'P',profile:'dual-adaptive/v2',phase:'Open',head:'0',capital:'0',lastAt:String(now-1000),Q:'10',assetId:'asset',unitId:'ARS-centavo',currencyId:'ARS'},terms:{termsReady:false},agreements:[{agreementId:'A',funderId:'F',evidenceId:'AG-A',validUntil:String(now+3600000),totalLimit:'900719925474099301'}],needs:[],commitments:[]};
}
