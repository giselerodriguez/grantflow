// Corpus declarativo independiente. No importa el modelo ni el solver.
export const dualScope=Object.freeze({scenarioId:'core09c',projectId:'P-DUAL',unitId:'ARS-quanta'});
const window={validFrom:0n,validUntil:100n};
export function dualGenesis(){
 const c={...dualScope};
 return {profile:'dual-adaptive/v1',mode:'Hypothetical',originSnapshotId:'dual-origin',context:{...c,at:0n},project:{...c,phase:'Open',...window},denomination:{currencyId:'ARS',assetId:'lovelace',unitId:c.unitId,Q:10n,p:3n,q:5n},openerId:'promoter',hypothesis:{kind:'HypotheticalGenesis',id:'H0',actorId:'promoter'},closingAuthorities:['promoter'],rate:{rateId:'R',sourceId:'accepted-quote',authorityId:'quote-authority',evidenceId:'R1',version:1n,p:3n,q:5n,validFrom:0n,validUntil:20n},agreements:[{...c,agreementId:'A',funderId:'uni',version:1n,evidenceId:'AG1',...window,totalLimit:100n,spent:0n,categories:[{categoryId:'health',limit:100n,spent:0n}],needs:[{needId:'N',categoryId:'health',limit:100n,spent:0n}]}],needs:[{...c,mode:'Hypothetical',needId:'N',categoryId:'health',beneficiaryId:'uni',recipientId:'supplier',valuationAuthorityId:'val',authorizationAuthorityId:'auth',coverage:'PARTIAL_ALLOWED',paid:0n,valuation:{version:1n,evidenceId:'V1',amount:100n,...window},authorization:{...c,needId:'N',version:1n,evidenceId:'U1',valuationVersion:1n,valuationEvidenceId:'V1',limit:100n,...window}}],agreementRevisionPolicies:[{...c,agreementId:'A',policyId:'P-A',version:1n,...window,requiredParties:['uni','partner'],grants:[{grantId:'g1',partyId:'uni',actorId:'rep-uni',action:'ReviseAgreementLimits',...window},{grantId:'g2',partyId:'partner',actorId:'rep-partner',action:'ReviseAgreementLimits',...window}]}],financialRules:[rule('obligation','ContributionObligation',{kind:'PERCENTAGE',p:2n,q:5n},250n),rule('ceiling','AuthorizationMaximum',{kind:'CAPPED_PERCENTAGE',p:1n,q:2n,cap:100n},250n)]};
}
function rule(ruleId,effect,formula,amount){const c={...dualScope};return {rule:{...c,mode:'Hypothetical',ruleId,version:1n,agreementId:'A',scopeKind:'Agreement',scopeId:'A',baseId:'base',baseVersion:1n,authorityId:'uni',evidenceId:`rule-${ruleId}`,...window,effect,formula,rounding:'FLOOR',exigibility:effect==='ContributionObligation'?{conditionId:'condition',exigibleFrom:50n,dueAt:70n}:null},base:{...c,baseId:'base',version:1n,amount}};}
// [C,D,R,S, P, H, tasa, V, U, máximo, versión compromiso, fase, pagos, ingresos]
export const dualCheckpoints=Object.freeze([
 [0n,0n,0n,0n,0n,0n,1n,100n,100n,100n,0n,'Open',0,0],
 [10n,0n,0n,10n,0n,0n,1n,100n,100n,100n,1n,'Open',0,1],
 [20n,0n,0n,20n,0n,0n,1n,100n,100n,100n,2n,'Open',0,2],
 [20n,5n,0n,15n,30n,30n,1n,100n,100n,100n,3n,'Open',1,2],
 [20n,5n,0n,15n,30n,30n,2n,100n,100n,100n,3n,'Open',1,2],
 [20n,7n,0n,13n,44n,44n,2n,100n,100n,100n,4n,'Open',2,2],
 [20n,7n,0n,13n,44n,44n,2n,40n,100n,100n,4n,'Open',2,2],
 [20n,7n,0n,13n,44n,44n,2n,40n,40n,100n,4n,'Open',2,2],
 [20n,7n,0n,13n,44n,44n,2n,40n,40n,40n,4n,'Open',2,2],
 [20n,7n,13n,0n,44n,44n,2n,40n,40n,40n,5n,'Open',2,2],
 [20n,7n,13n,0n,44n,44n,2n,40n,40n,40n,5n,'Closing',2,2],
 [20n,7n,13n,0n,44n,44n,2n,40n,40n,40n,5n,'Closed',2,2]
].map(Object.freeze));
