// Transporte y presentación. AE verifica el certificado; SP decide admisibilidad.
import { amount, isId, isDigest, object } from './contracts.ts';
import type { Obj, ScenarioView, WireAmount } from './contracts.ts';
import { parseInteger } from './financial.ts';
export type PlanRequest = {at:WireAmount;orderId:string;selection:string[]};
type Line = {commitmentId:string;needId:string;recipientId:string;funderId:string;amount:WireAmount};
type NeedProjection = {id:string;economicDemand:WireAmount;authorizedCapacity:WireAmount;projectedCapacity:WireAmount;allocated:WireAmount;uncovered:WireAmount;selected:boolean};
type Plan = {total:WireAmount;cutCapacity:WireAmount;economicDemand:WireAmount;uncovered:WireAmount;unused:WireAmount;remainingCapital:WireAmount;excludedCapital:WireAmount;projectedDemand:WireAmount;needs:NeedProjection[];lines:Line[];certificate:Obj};
export type PreparedOrder = {command:Obj;intentDigest:string;requiredActors:string[]};
export type SimulationResult = {status:'PreparedAllocation'|'NoAllocation'|'SettlementRejected';plan:Plan;prepared:PreparedOrder|null;reason:string|null}|{status:'SelectionInfeasible';upperBound:WireAmount;cutCapacity:WireAmount};
const int=(v:unknown)=>BigInt(amount(v).$bigint);
const ensure=(ok:unknown)=>{if(!ok)throw Error('Respuesta de simulación incompatible con la consulta. Actualizá el escenario.');};
function list(v:unknown,max:number):unknown[]{if(!Array.isArray(v)||v.length>max)throw Error('Colección de simulación inválida.');return v;}
function ids(v:unknown,max:number):string[]{const a=list(v,max);if(!a.every(isId)||new Set(a).size!==a.length)throw Error('Identidades de simulación inválidas.');return a;}
function sameIds(a:unknown,b:string[],max=512){const x=ids(a,max),s=new Set(b);return x.length===b.length&&x.every(k=>s.has(k));}
export function allocationRequest(v:ScenarioView,at:string,selection:string[]):PlanRequest{
  const t=parseInteger(at), needs=new Map(v.needs.map(n=>[n.id,n]));
  if(int(t)<int(v.context.at))throw Error('El instante no puede preceder al estado registrado.');
  if(!sameIds(selection,selection)||selection.some(k=>{const n=needs.get(k);return !n||n.coverage!=='FULL_REQUIRED'||int(n.valuation)<=int(n.paid);}))throw Error('Selección íntegra inválida.');
  return {at:t,orderId:`O-${crypto.randomUUID()}`,selection:[...selection]};
}
export function readSimulation(raw:unknown,v:ScenarioView,request:PlanRequest):SimulationResult{
  const r=object(raw), status=r.status;
  ensure(r.effectiveAuthorization===false);
  const scope=request.selection.length?'selected-full-only':'partial-only';
  if(status==='SelectionInfeasible'){
    ensure(request.selection.length&&r.snapshotId===v.snapshotId&&r.scope===scope&&sameIds(r.selection,request.selection));
    const upperBound=amount(r.relaxationUpperBound),cutCapacity=amount(r.cutCapacity);
    ensure(int(upperBound)===int(cutCapacity)&&int(upperBound)<=int(v.totals.remaining));
    return {status,upperBound,cutCapacity};
  }
  if(status!=='PreparedAllocation'&&status!=='NoAllocation'&&status!=='SettlementRejected')throw Error('No se obtuvo una asignación verificada.');
  const p=object(r.plan),ctx=object(p.context),s=object(p.solution);
  ensure(p.status==='OptimalProjected'&&p.effectiveAuthorization===false&&p.globalSelectionOptimality===false&&p.snapshotId===v.snapshotId&&p.scope===scope&&sameIds(p.selection,request.selection));
  ensure(ctx.projectId===v.context.projectId&&ctx.scenarioId===v.context.scenarioId&&ctx.unitId===v.unitId&&int(ctx.at)===int(request.at)&&s.status==='Optimal');
  const total=amount(p.total),cutCapacity=amount(p.cutCapacity),economicDemand=amount(p.economicDemand),uncovered=amount(p.uncovered),unused=amount(p.unused),remainingCapital=amount(p.remainingCapital),excludedCapital=amount(p.excludedCapital),projectedDemand=amount(p.projectedDemand);
  ensure(int(total)===int(cutCapacity)&&int(total)===int(s.total)&&int(economicDemand)===int(v.economicDemand)&&int(remainingCapital)===int(v.totals.remaining)&&int(uncovered)+int(total)===int(economicDemand)&&int(unused)+int(total)===int(remainingCapital)&&int(excludedCapital)<=int(unused)&&int(total)<=int(projectedDemand)&&int(projectedDemand)<=int(economicDemand));
  const byNeed=new Map(v.needs.map(n=>[n.id,n])), byCommitment=new Map(v.commitments.map(c=>[c.commitmentId,c])), credits=new Map<string,bigint>(), debits=new Map<string,bigint>(), pairs=new Map<string,Map<string,bigint>>();
  let lineTotal=0n;
  const lines=list(s.allocations,8704).map(rawLine=>{
    const l=object(rawLine),c=typeof l.sourceId==='string'?byCommitment.get(l.sourceId):undefined,n=typeof l.demandId==='string'?byNeed.get(l.demandId):undefined;
    if(!c||!n)throw Error('Relación de asignación desconocida.');
    const q=amount(l.amount),x=int(q);ensure(x>0n);
    let group=pairs.get(c.commitmentId);if(!group){group=new Map();pairs.set(c.commitmentId,group);}ensure(!group.has(n.id));group.set(n.id,x);
    credits.set(n.id,(credits.get(n.id)??0n)+x);debits.set(c.commitmentId,(debits.get(c.commitmentId)??0n)+x);lineTotal+=x;
    return {commitmentId:c.commitmentId,needId:n.id,recipientId:n.recipientId,funderId:c.funderId,amount:q};
  });
  ensure(lineTotal===int(total));for(const [k,q] of debits)ensure(q<=int(byCommitment.get(k)!.remaining));
  const seen=new Set<string>(), selection=new Set(request.selection);let projected=0n;
  const needs=list(p.needs,512).map(rawNeed=>{
    const a=object(rawNeed),n=typeof a.needId==='string'?byNeed.get(a.needId):undefined;
    if(!n||seen.has(n.id))throw Error('Necesidad de simulación inválida.');seen.add(n.id);
    const economicDemand=amount(a.economicDemand),authorizedCapacity=amount(a.authorizedCapacity),projectedCapacity=amount(a.projectedCapacity),allocated=amount(a.allocated),uncovered=amount(a.uncovered);
    const d=int(n.valuation)-int(n.paid),selected=request.selection.length?selection.has(n.id):n.coverage==='PARTIAL_ALLOWED';
    ensure(a.coverage===n.coverage&&a.selected===selected&&int(economicDemand)===(d>0n?d:0n)&&int(allocated)===(credits.get(n.id)??0n)&&int(allocated)+int(uncovered)===int(economicDemand)&&int(allocated)<=int(projectedCapacity)&&int(projectedCapacity)<=int(authorizedCapacity)&&int(authorizedCapacity)<=int(economicDemand)&& (selected||int(projectedCapacity)===0n)&&(!request.selection.length||!selected||int(uncovered)===0n));
    projected+=int(projectedCapacity);
    return {id:n.id,economicDemand,authorizedCapacity,projectedCapacity,allocated,uncovered,selected};
  });
  ensure(seen.size===byNeed.size&&projected===int(projectedDemand));
  const certificate=object(s.certificate);ids(certificate.agreementIds,512);ids(certificate.demandIds,512);list(certificate.categories,8192).forEach(c=>{const x=object(c);ensure(isId(x.agreementId)&&isId(x.categoryId));});
  const plan={total,cutCapacity,economicDemand,uncovered,unused,remainingCapital,excludedCapital,projectedDemand,needs,lines,certificate};
  if(status==='NoAllocation'){ensure(int(total)===0n&&!lines.length);return {status,plan,prepared:null,reason:null};}
  if(status==='SettlementRejected'){ensure(int(total)>0n&&typeof r.reason==='string');return {status,plan,prepared:null,reason:String(r.reason)};}
  const o=object(r.order),prep=object(r.prepared);
  ensure(int(total)>0n&&prep.status==='Prepared'&&prep.effectiveAuthorization===false&&int(prep.total)===int(total)&&o.mode==='Hypothetical'&&o.atomicity==='Atomic'&&o.expectedSnapshotId===v.snapshotId&&o.orderId===request.orderId&&o.projectId===v.projectId&&o.scenarioId===v.context.scenarioId&&o.unitId===v.unitId&&int(o.at)===int(request.at));
  const intentDigest=prep.intentDigest;if(!isDigest(intentDigest))throw Error('Huella de liquidación inválida.');
  const requiredActors=ids(prep.requiredActors,1024),expectedActors=new Set<string>();
  const orderSeen=new Set<string>();
  const orderLines=list(o.lines,8192).map(rawLine=>{const l=object(rawLine),c=typeof l.commitmentId==='string'?byCommitment.get(l.commitmentId):undefined,n=typeof l.needId==='string'?byNeed.get(l.needId):undefined;if(!c||!n)throw Error('Línea de orden inválida.');const k=JSON.stringify([c.commitmentId,n.id]),q=amount(l.amount);ensure(!orderSeen.has(k)&&pairs.get(c.commitmentId)?.get(n.id)===int(q)&&n.recipientId===l.recipientId);orderSeen.add(k);expectedActors.add(c.funderId);expectedActors.add(n.authorizationAuthorityId);return {commitmentId:c.commitmentId,needId:n.id,recipientId:n.recipientId,amount:q};});
  ensure(orderLines.length===lines.length&&requiredActors.length===expectedActors.size&&requiredActors.every(a=>expectedActors.has(a)));
  const command={...v.context,at:request.at,mode:'Hypothetical',expectedSnapshotId:v.snapshotId,orderId:request.orderId,atomicity:'Atomic',lines:orderLines};
  return {status,plan,prepared:{command,intentDigest,requiredActors},reason:null};
}
export function settlementOperation(prepared:PreparedOrder,confirmed:string[]):Obj{
  if(!sameIds(confirmed,prepared.requiredActors,1024)||!isDigest(prepared.intentDigest)||!prepared.requiredActors.length)throw Error('Confirmá individualmente todas las hipótesis de consentimiento.');
  return {kind:'Settlement',command:prepared.command,evidence:prepared.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`E-${crypto.randomUUID()}`,actorId,intentDigest:prepared.intentDigest}))};
}
