import {partitionGenesis} from './partition-vector.mjs';
import {capitalAndTerms} from './postgres-vector.mjs';
// Cotas y valores esperados declarativos, no calculados por AE ni SP.
export function jointGenesis(n=2,all=false){
 const g=partitionGenesis(n,200n);for(const x of g.needs)x.coverage='FULL_REQUIRED';
 g.jointObligations=[{groupId:'G',needIds:n===2?['E','N']:all?g.needs.map(x=>x.needId):['N00','N01']}];return g;
}
export function postgresJointVector(n=2,all=false){return capitalAndTerms(jointGenesis(n,all),'W','JOINT');}
export const jointExpected=Object.freeze({capital:10n,paid:10n,recognized:60n});
