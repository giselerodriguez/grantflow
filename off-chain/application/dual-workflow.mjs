// Coordinación del perfil dual. No se expone en el laboratorio nominal v1.
import * as sp from '../settlement-reference/v2.mjs';
import {planAllocation} from './allocation-projection-v2.mjs';
import {DUAL_LIMITS} from '../economic-contracts/dual-profile.mjs';
const reject=reason=>({status:'Rejected',reason,effectiveAuthorization:false});
const shape=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&'value'in d;});
export function prepareDualAllocation(state,request){
  if(!shape(request,['at','validUntil','orderId','selection'])||typeof request.at!=='bigint'||typeof request.validUntil!=='bigint'||request.validUntil<=request.at)return reject('request');
  let s;try{s=sp.readSnapshot(state);}catch(e){if(e instanceof TypeError&&e.message==='reference_state_required')return reject('reference_state_required');throw e;}
  if(request.at<s.context.at)return reject('stale_time');
  const plan=planAllocation({...s,context:{...s.context,at:request.at}},request.selection);
  if(plan.status!=='OptimalProjected')return {...plan,effectiveAuthorization:false};
  if(plan.total===0n)return {status:'NoAllocation',plan,effectiveAuthorization:false};
  if(plan.solution.allocations.length>DUAL_LIMITS.lines)return {status:'Unsupported',reason:'atomic_line_limit',plan,effectiveAuthorization:false};
  const cs=new Map(s.commitments.map(c=>[c.commitmentId,c])),as=new Map(s.agreements.map(a=>[a.agreementId,a])),ns=new Map(s.needs.map(n=>[n.needId,n]));
  const lines=plan.solution.allocations.map(l=>{const c=cs.get(l.sourceId),a=as.get(c.agreementId),n=ns.get(l.demandId);return {commitmentId:c.commitmentId,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,needId:n.needId,recipientId:n.recipientId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId,amount:l.amount,recognizedQuanta:l.amount*plan.unitSemantics.k};});
  const order={...s.context,at:request.at,validUntil:request.validUntil,mode:'Hypothetical',expectedSnapshotId:s.snapshotId,orderId:request.orderId,atomicity:'Atomic',rateVersion:s.rate.version,rateEvidenceId:s.rate.evidenceId,lines};
  const prepared=sp.prepareSettlement(state,order);
  if(prepared.status!=='Prepared')return {status:'SettlementRejected',reason:prepared.reason,plan,effectiveAuthorization:false};
  if(prepared.total!==plan.total||prepared.recognizedTotal!==plan.recognizedTotal)return reject('projection_effect_mismatch');
  return {status:'PreparedAllocation',plan,order,prepared,effectiveAuthorization:false};
}
