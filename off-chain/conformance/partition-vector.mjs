// Corpus declarativo. Importes esperados fijados sin ejecutar AE ni SP.
import {eligibilityGenesis} from './eligibility-vector.mjs';
import {capitalAndTerms} from './postgres-vector.mjs';
export function partitionGenesis(n=2,limit=100n){
 const g=eligibilityGenesis(),a=g.agreements[0];a.totalLimit=limit;
 if(n===2){a.categories.push({categoryId:'education',limit:30n,spent:0n});a.needs.push({needId:'E',categoryId:'education',limit:30n,spent:0n});g.needs[0].valuation.amount=30n;g.needs[0].authorization.limit=30n;return g;}
 if(n!==17)throw new RangeError('corpus');
 const template=g.needs[0];g.needs=Array.from({length:n},(_,i)=>{const k=String(i).padStart(2,'0'),x=structuredClone(template);x.needId='N'+k;x.valuation={...x.valuation,evidenceId:'V'+k,amount:6n};x.authorization={...x.authorization,needId:x.needId,evidenceId:'U'+k,valuationEvidenceId:'V'+k,limit:6n};return x;});
 a.categories[0].limit=200n;a.needs=g.needs.map(x=>({needId:x.needId,categoryId:'health',limit:6n,spent:0n}));g.financialRules[1].rule.formula.cap=200n;return g;
}
export function postgresPartitionVector(n=2,limit=100n){const g=partitionGenesis(n,limit);return capitalAndTerms(g,'W','PART');}
export const partitionCheckpoints=Object.freeze({two:[20n,10n,0n,10n,60n],seventeen:[17n,17n,0n,0n,102n]});
