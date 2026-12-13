// F4B. Frontera de estados NORMALIZADOS obtenidos por un lector de confianza.
// No prueba existencia, inclusión, finalidad, vigencia ni procedencia de emisión.
// config y hashData son dependencias de integración de confianza, NO datos HTTP.
// hashData: Blake2b-256(cbor.serialise(Data Aiken)); se inyecta para no acoplar AE/GM a Mesh.
// No consulta, reserva, firma, envía ni construye CBOR. No recibe objetos ejecutables/Proxy.
import {requireValid as check, requireBudget, OPERATING_LIMITS as L} from '../allocation-engine/model.mjs';
import {MAX_U64,MAX_QUANTA} from './dual-arithmetic.mjs';
import {authorizationResidual,composeAuthorizedSettlement} from './dual-authorization.mjs';
import {projectDual} from './dual-projection.mjs';
import {decodeDualProject,decodeDualFinancialDatum,decodeDualOrderNode,encodeDualProject,encodeDualFinancialDatum,encodeDualOrderNode,encodeDualCommitment,encodeDualAgreementPosition,encodeDualNeed,encodeDualAuthorizedNeed,encodeDualLine} from './dual-ledger-data.mjs';

import {decodeOwnedRoot,decodeOwnedFinancial,encodeOwnedFinancial,encodeOwnedOrder} from './dual-owned-data.mjs';

const con=(alternative,fields=[])=>({alternative,fields});
const rec=(...fields)=>con(0,fields);
const hex=s=>Buffer.from(s,'utf8').toString('hex');
const bytes=(v,n)=>typeof v==='string'&&v.length===2*n&&!/[^0-9a-f]/.test(v);
const positive=(v,max=MAX_U64)=>typeof v==='bigint'&&v>0n&&v<=max;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const own=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&d.enumerable&&'value' in d;};
function shape(o,keys,label){check(o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>own(o,k)),label);}
function dense(xs,max,label){check(Array.isArray(xs)&&Object.getPrototypeOf(xs)===Array.prototype,label);requireBudget(xs.length<=max,label);check(Reflect.ownKeys(xs).length===xs.length+1,label);for(let i=0;i<xs.length;i++)check(own(xs,String(i)),label);return xs;}
function ref(r){shape(r,['txHash','outputIndex'],'referencia inválida');check(bytes(r.txHash,32)&&Number.isInteger(r.outputIndex)&&r.outputIndex>=0&&r.outputIndex<=65535,'referencia inválida');return {...r};}
const key=r=>`${r.txHash}#${r.outputIndex}`;
const dataRef=r=>rec(r.txHash,BigInt(r.outputIndex));
const compareRef=(a,b)=>cmp(a.txHash,b.txHash)||a.outputIndex-b.outputIndex;
const win=w=>rec(w.validFrom,w.validUntil);
const sameWindow=(a,b)=>a.validFrom===b.validFrom&&a.validUntil===b.validUntil;
function context(config,hashData){
  shape(config,['policy','agreementHash','projectSeed','networkId'],'configuración inválida');
  check(bytes(config.policy,28)&&bytes(config.agreementHash,32)&&[0,1].includes(config.networkId)&&typeof hashData==='function','configuración inválida');
  const seed=ref(config.projectSeed),policy=config.policy,address=`7${config.networkId}${policy}`;
  const h=d=>{const v=hashData(d);check(bytes(v,32),'hash Data inválido');return v;};
  const named=(domain,k)=>h(rec(hex(`GRANTFLOW/DUAL/${domain}/V1`),k));
  return {policy,address,seed,agreementHash:config.agreementHash,networkId:config.networkId,h,named};
}
// DTO: address = bytes completos de dirección Shelley, no sólo payment credential.
// amount = pares {unit,quantity:bigint}; datum inline explícito; referenceScript:null.
function readOutput(u,c,seen){
  shape(u,['ref','address','amount','datum','referenceScript'],'UTxO no normalizado');
  const r=ref(u.ref),k=key(r);check(!seen.has(k),'referencia física repetida');seen.add(k);
  check(u.address===c.address&&u.referenceScript===null,'dirección o script de referencia incorrectos');
  shape(u.datum,['type','data'],'datum inválido');check(u.datum.type==='inline','se requiere datum inline');
  const amount=dense(u.amount,2,'valor inválido');check(amount.length===2,'valor debe contener ADA y un NFT');
  const value=new Map();for(const a of amount){shape(a,['unit','quantity'],'activo inválido');check(typeof a.unit==='string'&&positive(a.quantity)&&!value.has(a.unit),'activo duplicado o inválido');value.set(a.unit,a.quantity);}
  return {ref:r,key:k,data:u.datum.data,value};
}
function exactValue(o,c,token,coin,tokens){
  check(positive(coin)&&o.value.get('lovelace')===coin&&o.value.get(c.policy+token)===1n,'valor o NFT incompatible');
  check(!tokens.has(token),'identidad NFT repetida');tokens.add(token);
}
function readSnapshot(observed,config,hashData,owned=false){
  shape(observed,['root','financial','txWindow','selectedFull'],'observación inválida');
  const c=context(config,hashData),seen=new Set(),tokens=new Set();
  const ro=readOutput(observed.root,c,seen),wrappedRoot=owned?decodeOwnedRoot(ro.data):null,root=owned?wrappedRoot.root:decodeDualProject(ro.data);
  check(root.projectPolicy===c.policy&&root.agreementHash===c.agreementHash,'raíz ajena al proyecto configurado');
  exactValue(ro,c,hex('PROJECT'),root.technicalDeposit,tokens);
  const commitments=[],agreements=[],needs=[],authorizations=[],byRef=new Map();
  for(const u of dense(observed.financial,2*L.sources+L.demands,'cantidad de estados financieros')){
    const o=readOutput(u,c,seen),wrapped=owned?decodeOwnedFinancial(o.data):null,d=owned?wrapped.financial:decodeDualFinancialDatum(o.data);let token,coin;
    if(d.kind==='commitment'){
      const v=d.commitment;token=c.named('COMMITMENT',dataRef(d.seed));coin=v.balance+v.technicalDeposit;
      check(v.projectPolicy===c.policy&&v.id===token,'compromiso o semilla incompatible');
      requireBudget(commitments.length<L.sources,'compromisos');commitments.push({...v,ref:o.key});
    }else if(d.kind==='agreement'){
      const v=d.agreement;token=c.named('AGREEMENT',v.state.identity.agreementId);coin=v.technicalDeposit;
      check(v.state.identity.projectPolicy===c.policy,'acuerdo ajeno');
      requireBudget(agreements.length<L.sources,'acuerdos');agreements.push({...v,ref:o.key});
    }else{
      const v=d.need;token=c.named('NEED',v.state.identity.obligationKey);coin=v.technicalDeposit;
      check(v.state.identity.projectPolicy===c.policy,'necesidad ajena');
      requireBudget(needs.length<L.demands,'necesidades');
      needs.push({ref:o.key,state:v.state,technicalDeposit:v.technicalDeposit,authorizedResidual:authorizationResidual(v.state,v.authorization)});authorizations.push(v.authorization);
    }
    exactValue(o,c,token,coin,tokens);byRef.set(o.key,{...o,datum:d,token,coin,...(owned?{depositOwner:wrapped.depositOwner}:{})});
  }
  // El contexto común procede de los datums de necesidad, NO de la raíz.
  // F1/F2A exigen una versión, evidencia y ventana comunes. No se inventan.
  check(authorizations.length>0,'no hay contexto de autorización individual');
  const a=authorizations[0];
  check(authorizations.every(x=>x.version===a.version&&x.evidenceHash===a.evidenceHash&&sameWindow(x.window,a.window)),'autorizaciones de contextos distintos');
  let authRef=needs[0].ref;for(const n of needs)if(n.ref<authRef)authRef=n.ref;
  const snapshot={profile:'dual-snapshot/root-bound-v2',project:{policy:c.policy,ref:ro.key,phase:root.phase,currency:Buffer.from(root.currency,'hex').toString('ascii'),Q:root.Q,window:root.projectWindow},rate:{ref:ro.key,version:root.rateVersion,p:root.p,q:root.q,evidenceHash:root.rateEvidence,window:root.rateWindow},authorization:{ref:authRef,version:a.version,evidenceHash:a.evidenceHash,window:a.window,authorityWindow:root.authorityWindow,rulesWindow:root.rulesWindow},txWindow:observed.txWindow,commitments,agreements,needs,selectedFull:[...dense(observed.selectedFull,L.demands,'selección íntegra')].sort(cmp)};
  return {c,ro,root,snapshot,authorizations,byRef,seen,tokens,rootOwner:wrappedRoot?.depositOwner};
}
// No devuelve un handle de confianza mutable. El constructor vuelve a derivar
// el snapshot desde la misma observación y contrasta el contextHash de AE.
export function projectObservedDual(observed,config,hashData){
  const {snapshot}=readSnapshot(observed,config,hashData);return {snapshot,projection:projectDual(snapshot)};
}
export function projectObservedOwnedDual(observed,config,hashData){
  const {snapshot}=readSnapshot(observed,config,hashData,true);return {snapshot,projection:projectDual(snapshot)};
}
const out=(address,coin,token,policy,data)=>({address,amount:[{unit:'lovelace',quantity:coin},...(token===null?[]:[{unit:policy+token,quantity:1n}])],datum:{type:'inline',data},referenceScript:null});
// predecessor se observa por separado: el registro no cambia capacidades AE.
// Su actualización no permite alterar silenciosamente la identidad de orden.
export function prepareObservedDualOrder(observed,config,hashData,proposal,receipt){
  return prepareOrder(observed,config,hashData,proposal,receipt,false);
}
export function prepareObservedOwnedDualOrder(observed,config,hashData,proposal,receipt){
  return prepareOrder(observed,config,hashData,proposal,receipt,true);
}
function prepareOrder(observed,config,hashData,proposal,receipt,owned){
  const {c,ro,root,snapshot,authorizations,byRef,seen,tokens,rootOwner}=readSnapshot(observed,config,hashData,owned);
  shape(receipt,['predecessor','orderId','technicalDeposit','depositOwner'],'petición de recibo inválida');
  const {orderId,technicalDeposit,depositOwner}=receipt;
  check(bytes(orderId,32)&&bytes(depositOwner,28)&&positive(technicalDeposit),'petición de recibo inválida');
  const pred=readOutput(receipt.predecessor,c,seen),node=decodeDualOrderNode(pred.data);
  check(node.projectPolicy===c.policy&&(node.key===null||node.key<orderId)&&(node.nextKey===null||orderId<node.nextKey),'intervalo del registro incompatible');
  const predToken=node.key===null?hex('DUAL_ORDERS'):c.named('RECEIPT',node.key);
  exactValue(pred,c,predToken,node.technicalDeposit,tokens);
  const receiptToken=c.named('RECEIPT',orderId);check(!tokens.has(receiptToken),'colisión de token de recibo');
  const {plan,authorizedNeeds}=composeAuthorizedSettlement(snapshot,proposal,authorizations);
  const {nominalTotal,recognizedTotal}=plan.receiptDraft;
  check(positive(nominalTotal,MAX_QUANTA)&&positive(recognizedTotal,MAX_QUANTA),'totales fuera de dominio');
  const cs=plan.commitments.map(x=>byRef.get(x.inputRef)),as=plan.agreements.map(x=>byRef.get(x.inputRef)),ns=authorizedNeeds.map(x=>byRef.get(x.inputRef));
  const physical=[...cs,...as,...ns].map(x=>x.ref).sort(compareRef);
  const lineData=plan.receiptDraft.lines.map(encodeDualLine);
  const ctx=rec(c.policy,root.Q,root.p,root.q,win(snapshot.txWindow),win(root.projectWindow),win(root.rateWindow),win(snapshot.authorization.window),win(root.authorityWindow),win(root.rulesWindow));
  const common=rec(snapshot.authorization.version,snapshot.authorization.evidenceHash,win(snapshot.authorization.window));
  const needBefore=new Map(snapshot.needs.map(n=>[n.ref,n]));
  const selected=snapshot.selectedFull;
  const batch=rec(ctx,cs.map(x=>encodeDualCommitment(x.datum.commitment)),as.map(x=>encodeDualAgreementPosition(x.datum.agreement)),ns.map(x=>{const n=needBefore.get(x.key);return rec(encodeDualNeed(n.state),n.technicalDeposit,n.authorizedResidual);}),selected,lineData,nominalTotal,recognizedTotal);
  const content=c.h(rec(hex('GRANTFLOW/DUAL/RECEIPTED-ORDER/V1'),orderId,c.h(rec(hex('GRANTFLOW/DUAL/ORDER/V1'),c.policy,dataRef(ro.ref),physical.map(dataRef),ctx,common,selected,lineData))));
  const baseOrder=rec(encodeDualProject(root),batch,common,ns.map(x=>encodeDualAuthorizedNeed(x.datum.need)),cs.map(x=>dataRef(x.datum.seed)),rec(dataRef(pred.ref),orderId,technicalDeposit,depositOwner));
  const order=owned?encodeOwnedOrder(baseOrder,rootOwner,[...cs,...as,...ns].map(x=>x.depositOwner)):baseOrder;
  const financialData=(b,d)=>owned?encodeOwnedFinancial(d,b.depositOwner):encodeDualFinancialDatum(d);
  const anchor=cs[0].ref; // plan canónico por ID; primera línea ordenada por compromiso.
  const outputs=[];
  for(const x of plan.commitments){const b=byRef.get(x.inputRef);outputs.push(out(c.address,x.state.balance+x.state.technicalDeposit,b.token,c.policy,financialData(b,{kind:'commitment',seed:b.datum.seed,commitment:x.state})));}
  for(const x of plan.agreements){const b=byRef.get(x.inputRef);outputs.push(out(c.address,x.technicalDeposit,b.token,c.policy,financialData(b,{kind:'agreement',agreement:x})));}
  for(const x of authorizedNeeds){const b=byRef.get(x.inputRef);outputs.push(out(c.address,x.technicalDeposit,b.token,c.policy,financialData(b,{kind:'need',need:x})));}
  outputs.push(out(c.address,node.technicalDeposit,predToken,c.policy,encodeDualOrderNode({...node,nextKey:orderId})),out(c.address,technicalDeposit,receiptToken,c.policy,encodeDualOrderNode({projectPolicy:c.policy,key:orderId,nextKey:node.nextKey,receipt:{contentHash:content,nominalTotal,recognizedTotal},technicalDeposit,depositOwner})));
  for(const p of plan.payments){check(positive(p.lovelace),'pago agregado fuera de uint64');outputs.push(out(`6${c.networkId}${p.recipient}`,p.lovelace,null,c.policy,rec(hex('GRANTFLOW/DUAL/PAYMENT/V1'),c.policy,content,p.recipient)));}
  const spends=[...physical,pred.ref].sort(compareRef).map(r=>({ref:r,data:key(r)===key(anchor)?con(0,[order]):con(1,[dataRef(anchor)])}));
  return {profile:owned?'dual-ledger-order/v2':'dual-ledger-order/v1',contextHash:proposal.contextHash,policy:c.policy,rootRef:ro.ref,financialRefs:physical,predecessorRef:pred.ref,anchor,order,spends,outputs,contentHash:content,orderId,receiptToken,receiptDeposit:technicalDeposit,nominalTotal,recognizedTotal,requiredSigners:[...new Set([root.orderAuthority,depositOwner,...plan.requiredFunderSigners])].sort(cmp),mint:{assets:{[receiptToken]:1n},data:rec(dataRef(anchor))},withdraw:{amount:0n,data:rec(c.policy,dataRef(anchor),dataRef(c.seed),c.agreementHash)},txWindow:{...snapshot.txWindow}};
}
