import {dualGenesis} from './dual-vector.mjs';
import {capitalAndTerms} from './postgres-vector.mjs';
export const assetId='test-asset:minor';
export function eligibilityGenesis(){
 const g=dualGenesis();g.profile='dual-adaptive/v2';g.denomination.assetId=assetId;
 const n=structuredClone(g.needs[0]);Object.assign(n,{needId:'E',categoryId:'education',recipientId:'school'});
 Object.assign(n.valuation,{evidenceId:'VE1',amount:30n});Object.assign(n.authorization,{needId:'E',evidenceId:'UE1',valuationEvidenceId:'VE1',limit:30n});n.coverage='FULL_REQUIRED';g.needs.push(n);return g;
}
export function expandedAgreement(a){return {...structuredClone(a),version:a.version+1n,evidenceId:'AG2',categories:[...a.categories.map(x=>({...x})),{categoryId:'education',limit:30n,spent:0n}],needs:[...a.needs.map(x=>({...x})),{needId:'E',categoryId:'education',limit:30n,spent:0n}]};}
export const expected=Object.freeze({capital:20n,disbursed:10n,remaining:10n,recognized:60n,agreementSpent:60n,healthSpent:30n,educationSpent:30n,oldPaid:30n,newPaid:30n});
export function postgresEligibilityVector(){const g=eligibilityGenesis(),{opening,config}=capitalAndTerms(g,'W','ELIG');return {opening,config,expected};}
