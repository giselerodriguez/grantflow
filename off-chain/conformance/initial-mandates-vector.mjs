// Corpus de constitución: no importa GM/SP ni obtiene esperados de los motores.
import {eligibilityGenesis} from './eligibility-vector.mjs';
import {capitalAndTerms} from './postgres-vector.mjs';
export const faculties=['ReviseAgreementLimits','ReviseAgreementEligibility','ReviseAgreementEligibilityStatus'];
export function initialMandateGenesis(kind='empty'){
 const g=eligibilityGenesis(),p=g.agreementRevisionPolicies[0],old=p.grants;
 p.grants=kind==='empty'?[]:kind==='partial'?[{...old[0],action:faculties[1]}]:kind==='multiple'?faculties.slice(1).flatMap(action=>old.map(x=>({...x,action,grantId:`${action}-${x.partyId}`}))):old;
 return g;
}
export function postgresInitialMandatesVector(kind='empty'){
 // El traductor histórico queda intacto; el wire nuevo explicita titulares.
 const g=initialMandateGenesis(kind),legacy=eligibilityGenesis(),{opening,config}=capitalAndTerms(legacy,'W','INITIAL');
 config.revisionPolicies=g.agreementRevisionPolicies.map(({scenarioId,projectId,unitId,...p})=>p);
 return {opening,config};
}
