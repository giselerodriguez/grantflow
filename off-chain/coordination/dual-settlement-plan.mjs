// FIX-003F2A: composición económica pura. No autentica UTxO, firmas,
// autorización ni vigencia del ledger. No es una orden ni un constructor CBOR.
import {requireValid, requireBudget, ContractError} from '../allocation-engine/model.mjs';
import {projectDual} from './dual-projection.mjs';
import {recognize, MAX_U64} from './dual-arithmetic.mjs';
import {debitDualAgreement, MAX_LINES} from './dual-agreement.mjs';
import {creditDualNeed} from './dual-valuation.mjs';
import {withinWindow} from './dual-time.mjs';

// Cota provisional de lote indiviso; no acredita ejecutabilidad Cardano.
export const MAX_ORDER_LINES = MAX_LINES;
const require = requireValid;
const shape=(o,keys)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&
  Reflect.ownKeys(o).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&d.enumerable&&'value' in d;});
const hex32=x=>typeof x==='string'&&x.length===64&&!/[^0-9a-f]/.test(x);
const windowOf=x=>({validFrom:x.validFrom,validUntil:x.validUntil});
const ordered=m=>[...m.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0);
const accumulate=(m,key,amount)=>m.set(key,(m.get(key)??0n)+amount);
const proposalKeys=['contextHash','rateRef','rateVersion','authorizationRef','authorizationVersion','k','lines','nominalTotal','recognizedTotal','mathematicalStatus'];
const lineKeys=['commitmentId','commitmentRef','agreementId','agreementRef','agreementVersion','needId','needRef','valuationVersion','recipient','lovelace','quanta'];

// Consume exclusivamente una propuesta F1 y el snapshot normalizado del que
// proviene. La etiqueta matemática no es prueba de factibilidad ni de optimalidad.
// Revalida efectos directamente, sin resolver AE ni confiar en su certificado.
export function composeDualSettlement(snapshot, proposal){
  require(shape(proposal,proposalKeys),'propuesta dual inválida');
  const lines=proposal.lines;
  require(Array.isArray(lines)&&Object.getPrototypeOf(lines)===Array.prototype&&lines.length>0,'lote vacío o inválido');
  requireBudget(lines.length<=MAX_ORDER_LINES,'lote indiviso fuera de cota provisional');
  require(Reflect.ownKeys(lines).length===lines.length+1&&Array.from({length:lines.length},(_,i)=>Object.getOwnPropertyDescriptor(lines,String(i))).every(d=>d&&d.enumerable&&'value' in d),'lista de líneas no densa');
  const p=projectDual(snapshot);
  require(proposal.contextHash===p.contextHash&&proposal.k===p.k&&proposal.rateRef===snapshot.rate.ref&&proposal.rateVersion===snapshot.rate.version&&proposal.authorizationRef===snapshot.authorization.ref&&proposal.authorizationVersion===snapshot.authorization.version,'contexto, cotización o autorización diferente');
  require(['Optimal','Feasible'].includes(proposal.mathematicalStatus),'estado matemático no soportado');
  const cs=new Map(snapshot.commitments.map(c=>[c.id,c]));
  const as=new Map(snapshot.agreements.map(a=>[a.state.identity.agreementId,a]));
  const ns=new Map(snapshot.needs.map(n=>[n.state.identity.obligationKey,n]));
  const selected=new Set(snapshot.selectedFull), tx=snapshot.txWindow;
  const debits=new Map(), charges=new Map(), credits=new Map(), payments=new Map(), signers=new Set();
  let nominalTotal=0n,recognizedTotal=0n,previous='';
  for(const l of lines){
    require(shape(l,lineKeys)&&hex32(l.commitmentId)&&hex32(l.needId),'línea inválida');
    const pair=l.commitmentId+l.needId;
    require(pair>previous,'líneas repetidas o no canónicas');previous=pair;
    const c=cs.get(l.commitmentId),a=as.get(l.agreementId),n=ns.get(l.needId);
    require(c&&a&&n&&c.agreementId===l.agreementId&&c.ref===l.commitmentRef&&a.ref===l.agreementRef&&n.ref===l.needRef&&a.state.terms.version===l.agreementVersion&&n.state.valuation.version===l.valuationVersion&&n.state.identity.recipient===l.recipient,'identidad, referencia, versión o destinatario diferente');
    require(withinWindow(tx,c.window)&&withinWindow(tx,windowOf(a.state.terms))&&withinWindow(tx,windowOf(n.state.valuation)),'participante fuera de vigencia');
    require(n.state.identity.mode!=='FULL_REQUIRED'||selected.has(l.needId),'necesidad íntegra no seleccionada');
    const q=recognize(p.k,l.lovelace);
    require(q!==null&&q>0n&&l.quanta===q,'reconocimiento de línea inválido');
    accumulate(debits,c.id,l.lovelace);accumulate(credits,l.needId,l.lovelace);accumulate(payments,l.recipient,l.lovelace);
    if(!charges.has(l.agreementId))charges.set(l.agreementId,[]);
    charges.get(l.agreementId).push({obligationKey:l.needId,category:n.state.identity.category,lovelace:l.lovelace});
    signers.add(c.funder);nominalTotal+=l.lovelace;recognizedTotal+=q;
  }
  require(nominalTotal===proposal.nominalTotal&&recognizedTotal===proposal.recognizedTotal&&recognizedTotal===p.k*nominalTotal,'totales de propuesta diferentes');
  // No se modifica la entrada ni se construyen referencias de salida ficticias.
  const commitments=ordered(debits).map(([id,amount])=>{
    const {ref,...before}=cs.get(id);
    require(amount<=before.balance&&before.disbursed+amount<=MAX_U64,'saldo insuficiente');
    const state={...before,window:{...before.window},disbursed:before.disbursed+amount,balance:before.balance-amount};
    require(state.contributed===state.disbursed+state.refunded+state.balance,'conservación nominal');
    return {inputRef:ref,state,debitedLovelace:amount};
  });
  const agreements=ordered(charges).map(([id,ls])=>{
    const a=as.get(id),state=debitDualAgreement(a.state,a.state.terms.version,p.k,ls);
    require(state!==null,'límite compartido o elegibilidad de acuerdo');
    return {inputRef:a.ref,state,technicalDeposit:a.technicalDeposit,recognized:state.budget.spent-a.state.budget.spent};
  });
  const needs=ordered(credits).map(([id,amount])=>{
    const n=ns.get(id),state=creditDualNeed(n.state,n.state.valuation.version,p.k,amount,n.authorizedResidual);
    require(state!==null,'demanda, autorización global o cobertura íntegra insuficiente');
    const recognized=state.paid-n.state.paid;
    return {inputRef:n.ref,state,technicalDeposit:n.technicalDeposit,recognized,authorizationResidualAfter:n.authorizedResidual-recognized};
  });
  for(const id of selected)require(credits.has(id),'selección íntegra omitida');
  const payout=ordered(payments).map(([recipient,lovelace])=>({recipient,lovelace}));
  const sum=(xs,key)=>xs.reduce((t,x)=>t+x[key],0n);
  require(sum(commitments,'debitedLovelace')===nominalTotal&&sum(payout,'lovelace')===nominalTotal&&sum(agreements,'recognized')===recognizedTotal&&sum(needs,'recognized')===recognizedTotal,'conservación agregada');
  // Residual de autorización es un efecto esperado, no un nuevo estado autenticado.
  // El recibo es evidencia económica preparatoria, no identidad de orden/recibo NFT.
  return {profile:'dual-settlement-plan/v1',contextHash:p.contextHash,commitments,agreements,needs,payments:payout,requiredFunderSigners:[...signers].sort(),
    receiptDraft:{projectPolicy:snapshot.project.policy,projectRef:snapshot.project.ref,currency:snapshot.project.currency,Q:snapshot.project.Q,rate:{...snapshot.rate,window:{...snapshot.rate.window}},k:p.k,authorizationRef:snapshot.authorization.ref,authorizationVersion:snapshot.authorization.version,txWindow:{...tx},lines:lines.map(l=>({...l})),nominalTotal,recognizedTotal}};
}

// Comparación exacta sobre datos planos. No leer getters ni ignorar campos
// ocultos; recorre la estructura esperada (acotada), no un árbol arbitrario.
function sameData(expected,candidate){
  if(expected===null||typeof expected!=='object')return expected===candidate;
  if(candidate===null||typeof candidate!=='object'||Object.getPrototypeOf(expected)!==Object.getPrototypeOf(candidate))return false;
  const keys=Reflect.ownKeys(expected);
  return Reflect.ownKeys(candidate).length===keys.length&&keys.every(k=>{
    const a=Object.getOwnPropertyDescriptor(expected,k),b=Object.getOwnPropertyDescriptor(candidate,k);
    return b&&'value' in b&&a.enumerable===b.enumerable&&sameData(a.value,b.value);
  });
}
// Verifica un plan suministrado contra el sucesor derivado, no autoriza su ejecución.
export function validDualSettlementPlan(snapshot,proposal,candidate){
  try{return sameData(composeDualSettlement(snapshot,proposal),candidate);}
  catch(e){if(e instanceof ContractError)return false;throw e;}
}
