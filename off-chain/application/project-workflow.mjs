// GF-CORE-05: coordinación nominal hipotética; no posee capacidades efectivas.
import * as SP from '../settlement-reference/index.mjs';
import { planAllocation, PROJECTION_API_VERSION } from './allocation-projection.mjs';
import { AE_API_VERSION } from '../allocation-engine/index.mjs';
import { GM_API_VERSION } from '../governance-model/index.mjs';
import { VALUATION_API_VERSION, checkValuationRevision, checkAuthorizationRevision } from '../governance-model/valuation.mjs';
import { REVISION_CONSENT_API_VERSION, prepareRevisionConsent, checkHypotheticalRevisionConsent } from '../governance-model/revision-consent.mjs';

export const WORKFLOW_API_VERSION = 'hypothetical-project-workflow/v1';
export const VERSIONS = Object.freeze({workflow:WORKFLOW_API_VERSION,profile:'nominal-absolute/v1',projection:PROJECTION_API_VERSION,ae:AE_API_VERSION,gm:GM_API_VERSION,valuation:VALUATION_API_VERSION,agreementConsent:REVISION_CONSENT_API_VERSION,sp:SP.SP_REFERENCE_API_VERSION});
const MAX=(1n<<256n)-1n;
const uint=x=>typeof x==='bigint'&&x>=0n&&x<=MAX;
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const shape=(o,keys)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&'value'in d;});
const reject=reason=>({status:'Rejected',reason,effectiveAuthorization:false});
const mismatch=reason=>({status:'ConformanceMismatch',reason,effectiveAuthorization:false});
function snapshot(state){try{return SP.readSnapshot(state);}catch(e){if(e instanceof TypeError&&e.message==='reference_state_required')return null;throw e;}}
const commandBase=(s,at)=>({...s.context,at,mode:'Hypothetical',expectedSnapshotId:s.snapshotId});

export function openHypotheticalProject(genesis){return SP.openProject(genesis);}

// Una consulta futura utiliza un reloj hipotético explícito sin avanzar la cabeza.
// La orden se construye desde el estado privado, nunca desde un plan del cliente.
export function prepareProjectAllocation(state,request){
  const s=snapshot(state);
  if(!s||!shape(request,['at','orderId','selection'])||!uint(request.at)||request.at<s.context.at||!id(request.orderId))return reject('allocation_request');
  const plan=planAllocation({...s,context:{...s.context,at:request.at}},request.selection);
  if(plan.status!=='OptimalProjected')return {...plan,effectiveAuthorization:false};
  if(plan.total===0n)return {status:'NoAllocation',plan,effectiveAuthorization:false};
  const needs=new Map(s.needs.map(n=>[n.needId,n]));
  const order={...commandBase(s,request.at),orderId:request.orderId,atomicity:'Atomic',lines:plan.solution.allocations.map(a=>({commitmentId:a.sourceId,needId:a.demandId,recipientId:needs.get(a.demandId).recipientId,amount:a.amount}))};
  const prepared=SP.prepareSettlement(state,order);
  if(prepared.status!=='Prepared')return {status:'SettlementRejected',reason:prepared.reason,plan,effectiveAuthorization:false};
  if(prepared.total!==plan.total)return mismatch('allocation_total');
  return {status:'PreparedAllocation',plan,order,prepared,effectiveAuthorization:false};
}

// SP valida la forma y la procedencia de la cabeza primero. GM comprueba
// independientemente la semántica compartida; no se igualan garantías extra de SP.
function revisionCheck(state,command){
  const prepared=SP.prepareFinancialRevision(state,command);
  if(prepared.status!=='Prepared')return {result:prepared};
  const s=SP.readSnapshot(state),context={...s.context,at:command.at};
  if(command.kind==='Agreement'){
    const agreement=s.agreements.find(a=>a.agreementId===command.targetId);
    const policy=SP.readAgreementRevisionPolicies(state).find(p=>p.agreementId===command.targetId);
    const input={mode:'Hypothetical',snapshotId:s.snapshotId,context,agreement,policy};
    const gm=prepareRevisionConsent(input,command.after);
    if(gm.status!=='PreparedHypothetical'||gm.digest!==prepared.intentDigest||gm.bundleId!==prepared.bundleId||JSON.stringify(gm.requiredParties)!==JSON.stringify(prepared.requiredParties))return {result:mismatch('agreement_revision')};
    return {result:prepared,input};
  }
  const before=s.needs.find(n=>n.needId===command.targetId);
  const valuation=command.kind==='Valuation';
  const after={...before,[valuation?'valuation':'authorization']:command.after};
  const gm=(valuation?checkValuationRevision:checkAuthorizationRevision)(before,after,context);
  return {result:gm.status==='StructurallyConsistent'?prepared:mismatch('need_revision')};
}
export function prepareProjectRevision(state,command){return revisionCheck(state,command).result;}
export function prepareProjectClosing(state,command){return SP.prepareClosing(state,command);}

// Discriminante cerrado, reutilizable por un futuro registro de comandos.
// No hay rebase automático, conversión de modalidades ni emisión de evidencia.
export function applyProjectOperation(state,operation){
  if(operation===null||typeof operation!=='object')return reject('operation_shape');
  const kind=Object.getOwnPropertyDescriptor(operation,'kind')?.value;
  switch(kind){
    case 'CommitFunds':
    case 'RetireCommitment':
    case 'FinishClosing': {
      if(!shape(operation,['kind','command']))return reject('operation_shape');
      const fn=kind==='CommitFunds'?SP.commitFunds:kind==='RetireCommitment'?SP.retireCommitment:SP.finishClosing;
      return fn(state,operation.command);
    }
    case 'Settlement':
    case 'Revision':
    case 'BeginClosing': {
      if(!shape(operation,['kind','command','evidence']))return reject('operation_shape');
      const {command,evidence}=operation;
      if(kind==='Settlement')return SP.settle(state,command,evidence);
      if(kind==='BeginClosing')return SP.beginClosing(state,command,evidence);
      const check=revisionCheck(state,command);
      if(check.result.status!=='Prepared')return check.result;
      if(check.input){
        const gm=checkHypotheticalRevisionConsent(check.input,command.after,evidence);
        if(gm.status!=='HypotheticalConsentSatisfied')return reject('gm_revision_consent');
      }
      return SP.reviseFinancialTerms(state,command,evidence);
    }
    default:return reject('unsupported_operation');
  }
}

// Vista de lectura: no serializa el objeto privado ni expone referencias mutables.
export function inspectProject(state){
  const s=SP.readSnapshot(state),info=SP.readReferenceInfo(state);
  const demand=s.needs.reduce((a,n)=>a+(n.valuation.amount>n.paid?n.valuation.amount-n.paid:0n),0n);
  const historicalExcess=s.needs.reduce((a,n)=>a+(n.paid>n.valuation.amount?n.paid-n.valuation.amount:0n),0n);
  return {mode:'Hypothetical',profile:s.profile,versions:VERSIONS,snapshot:s,originSnapshotId:info.originSnapshotId,totals:info.totals,economicDemand:demand,historicalExcess,liveCommitments:s.commitments.filter(c=>c.status==='Live').length,effectiveAuthorization:false};
}
