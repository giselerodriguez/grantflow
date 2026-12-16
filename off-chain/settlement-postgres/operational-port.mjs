// Siete operaciones sin recibo económico. Identidad suministrada por cliente,
// pero el comando, el ámbito y la identidad institucional se verifican de nuevo.
import {encodeProjectOpening,encodeIncomeAccreditation} from './capital-port-v2.mjs';
import {encodeTermsConfiguration,encodeConsentRegistration,encodePartitionConsentRegistration,encodeConsentCancellation,encodeConsentExpiration} from './transition-port-v2.mjs';
const encoders=Object.freeze({openProject:encodeProjectOpening,configureTerms:encodeTermsConfiguration,accreditIncome:encodeIncomeAccreditation,registerConsent:encodeConsentRegistration,registerPartitionConsent:encodePartitionConsentRegistration,cancelConsent:encodeConsentCancellation,expireConsents:encodeConsentExpiration});
export const isOperationalAction=k=>typeof k==='string'&&Object.hasOwn(encoders,k);
const id=v=>typeof v==='string'&&v.length>=1&&v.length<=128&&!/[^A-Za-z0-9._:-]/.test(v);
const operationId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)&&v.length===36;
function wire(w,op,k,p){
 if(!id(w)||!operationId(op)||!isOperationalAction(k))throw new TypeError('operational_identity');
 const body=encoders[k](p),scope=k==='registerConsent'?p.command.workspaceId:k==='registerPartitionConsent'?p.selection.manifest.scopeId:p.workspaceId;
 if(scope!==w)throw new TypeError('operational_scope');
 return [w,op,k,body];
}
export function createOperationalPort(client){
 if(!client||typeof client.query!=='function')throw new TypeError('SQL client');
 async function call(sql,args){const r=await client.query(sql,args);if(r?.rows?.length!==1||!r.rows[0].result||typeof r.rows[0].result!=='object'||Array.isArray(r.rows[0].result))throw new Error('operational_result');return r.rows[0].result;}
 return Object.freeze({
  async executeOperational(w,op,k,p){return call('SELECT gf_fin.execute_operational($1::gf_fin.ident,$2::uuid,$3::text,$4::jsonb) AS result',wire(w,op,k,p));},
  async reconcileOperational(w,op,k,p){const r=await call('SELECT gf_fin.reconcile_operational($1::gf_fin.ident,$2::uuid,$3::text,$4::jsonb) AS result',wire(w,op,k,p));if(!['Confirmed','Conflict','NotObserved'].includes(r.status)||(r.status==='Confirmed'?(!r.receipt||typeof r.receipt.status!=='string'||Object.keys(r).length!==2):Object.keys(r).length!==1))throw new Error('operational_result');return r;}
 });
}
