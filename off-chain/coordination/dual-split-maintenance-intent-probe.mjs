// FIX-004D1: intención canónica de mantenimiento V2 a partir de observaciones
// normalizadas del servicio. No autentica procedencia, no construye CBOR ni firma.
// No aceptar config/observaciones/hashData/objetos ejecutables desde HTTP.
import assert from 'node:assert/strict';
import {MAX_U64} from './dual-arithmetic.mjs';
import {validWindow,expiryTimeReached} from './dual-time.mjs';
import {decodeOwnedRoot,decodeOwnedFinancial} from './dual-owned-data.mjs';
import {decodeDualOrderNode} from './dual-ledger-data.mjs';
import {commitmentMaintenance} from './dual-maintenance-data.mjs';
import {STATE_KINDS,splitStateTopup,registryInfo} from './dual-split-state-maintenance-probe.mjs';
import {selectReference} from './dual-infrastructure.mjs';
import {dualIdentityHash} from './dual-ledger-transaction.mjs';
const hex=(s,n)=>typeof s==='string'&&s.length===2*n&&/^[0-9a-f]+$/.test(s);
const textHex=s=>Buffer.from(s,'utf8').toString('hex');
const uint=n=>typeof n==='bigint'&&n>=0n&&n<=MAX_U64;
const positive=n=>uint(n)&&n>0n;
const con=(...fields)=>({alternative:0,fields});
function shape(o,keys,label){assert.ok(o&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&Object.hasOwn(d,'value');}),label);}
function ref(r){shape(r,['txHash','outputIndex'],'Referencia inválida');assert.ok(hex(r.txHash,32)&&Number.isInteger(r.outputIndex)&&r.outputIndex>=0&&r.outputIndex<=65535,'Referencia inválida');return {...r};}
const key=r=>`${r.txHash}#${r.outputIndex}`;
const dataRef=r=>con(r.txHash,BigInt(r.outputIndex));
function amount(xs,n){assert.ok(Array.isArray(xs)&&xs.length===n&&Reflect.ownKeys(xs).length===n+1,'Valor no canónico');const m=new Map();for(let i=0;i<n;i++){const d=Object.getOwnPropertyDescriptor(xs,String(i));assert.ok(d&&Object.hasOwn(d,'value'));const x=d.value;shape(x,['unit','quantity'],'Activo inválido');assert.ok(typeof x.unit==='string'&&positive(x.quantity)&&!m.has(x.unit),'Activo repetido o inválido');m.set(x.unit,x.quantity);}return m;}
function output(address,coin,unit,data){assert.ok(positive(coin),'Salida fuera de dominio');return {address,amount:[{unit:'lovelace',quantity:coin},...(unit?[{unit,quantity:1n}]:[])],datum:{type:'inline',data},referenceScript:null};}
export function prepareSplitMaintenanceIntent(observed,config,request,blake){
 shape(config,['policy','custody','issuanceHash','agreementHash','settlementHash','maintenanceHash','networkMagic','custodyScriptRef','maintenanceScriptRef'],'Configuración inválida');
 const {policy,custody,issuanceHash,agreementHash,settlementHash,maintenanceHash}=config;
 assert.ok([policy,custody,issuanceHash,settlementHash,maintenanceHash].every(x=>hex(x,28))&&new Set([policy,custody,issuanceHash,settlementHash,maintenanceHash]).size===5&&hex(agreementHash,32)&&config.networkMagic===1,'Perfil P/C/I/S/M preprod inválido');
 for(const s of [config.custodyScriptRef,config.maintenanceScriptRef])assert.ok(typeof s==='string'&&s.length>0&&s.length<=131072,'Código de referencia inválido');
 shape(observed,['target','root','funding','collateral','txWindow','custodyObservations','maintenanceObservations'],'Observación incompleta');
 shape(request,['operation','kind','payer','sponsor','increase','paymentSupplement','maxFee'],'Petición inválida');
 const {operation,kind,payer,sponsor,increase,paymentSupplement,maxFee}=request;
 assert.ok(hex(payer,28)&&uint(increase)&&uint(paymentSupplement)&&positive(maxFee),'Importe o pagador inválido');
 const delegated=STATE_KINDS.includes(kind),refund=operation==='refund';
 assert.ok((refund&&kind==='commitment')||(operation==='topup'&&(kind==='commitment'||delegated)),'Operación no soportada');
 assert.ok(refund||increase>0n&&paymentSupplement===0n,'Top-up vacío o suplemento sin refund');
 const sponsored=increase>0n||paymentSupplement>0n;
 assert.equal(sponsor,sponsored?payer:null,'Aportante explícito debe ser el pagador');
 assert.ok(validWindow(observed.txWindow),'Ventana inválida');
 const address='70'+custody,wallet='60'+payer,seen=new Set(),hash=dualIdentityHash(blake);
 const named=(domain,k)=>hash(con(textHex(`GRANTFLOW/DUAL/${domain}/V1`),k));
 function add(r){r=ref(r);assert.ok(!seen.has(key(r)),'Referencias solapadas');seen.add(key(r));return r;}
 function state(u){shape(u,['ref','address','amount','datum','referenceScript'],'Estado no normalizado');const r=add(u.ref);assert.equal(u.address,address);assert.equal(u.referenceScript,null);shape(u.datum,['type','data'],'Datum inválido');assert.equal(u.datum.type,'inline');return {ref:r,data:u.datum.data,value:amount(u.amount,2)};}
 function verify(s,token,coin){const unit=policy+token;assert.ok(positive(coin)&&s.value.get('lovelace')===coin&&s.value.get(unit)===1n,'NFT o valor incompatible');return unit;}
 function rootInfo(s){const {root}=decodeOwnedRoot(s.data);assert.equal(root.projectPolicy,policy);assert.equal(root.agreementHash,agreementHash);assert.ok(['Open','Closing','Closed'].includes(root.phase),'Raíz inválida');verify(s,textHex('PROJECT'),root.technicalDeposit);return root;}
 const target=state(observed.target);
 let root,rootRef=null,token,coin,effect;
 if(kind==='root'){assert.equal(observed.root,null,'Raíz consumida no puede referenciarse');root=rootInfo(target);token=textHex('PROJECT');coin=root.technicalDeposit;}
 else {const r=state(observed.root);root=rootInfo(r);rootRef=r.ref;}
 if(kind==='commitment'){
  assert.ok(root.liveCommitments>0n&&root.phase!=='Closed','Raíz sin compromisos operativos');const {financial}=decodeOwnedFinancial(target.data);assert.equal(financial.kind,kind);const c=financial.commitment;
  token=named('COMMITMENT',dataRef(financial.seed));assert.equal(c.id,token);assert.equal(c.projectPolicy,policy);coin=c.balance+c.technicalDeposit;
  assert.ok(!refund||root.phase==='Closing'||expiryTimeReached(observed.txWindow,c.window),'Refund anticipado');
  effect=commitmentMaintenance(target.data,target.ref,{refund,increase,paymentSupplement,sponsor});
 }else{
  if(kind==='agreement'||kind==='need'){const {financial}=decodeOwnedFinancial(target.data);assert.equal(financial.kind,kind);const s=financial[kind];assert.equal(s.state.identity.projectPolicy,policy);coin=s.technicalDeposit;token=kind==='agreement'?named('AGREEMENT',s.state.identity.agreementId):named('NEED',s.state.identity.obligationKey);if(kind==='need'){assert.equal(s.authorization.projectPolicy,policy);assert.equal(s.authorization.obligationKey,s.state.identity.obligationKey);}}
  else if(['agreement-registry','need-registry'].includes(kind)){const n=registryInfo(target.data,kind,policy,blake);token=n.token;coin=n.coin;}
  else if(kind!=='root'){const n=decodeDualOrderNode(target.data);assert.equal(n.projectPolicy,policy);assert.equal(n.key===null,kind==='sentinel');token=n.key===null?textHex('DUAL_ORDERS'):named('RECEIPT',n.key);coin=n.technicalDeposit;}
  effect=splitStateTopup(target.data,kind,sponsor,increase,policy,blake);
 }
 const unit=verify(target,token,coin);
 function ada(u){shape(u,['ref','address','amount','datum','referenceScript'],'Fondeo no normalizado');const r=add(u.ref);assert.equal(u.address,wallet);assert.equal(u.datum,null);assert.equal(u.referenceScript,null);const coin=amount(u.amount,1).get('lovelace');assert.ok(positive(coin),'Fondeo no ADA');return {ref:r,coin};}
 const funding=ada(observed.funding),collateral=ada(observed.collateral);
 assert.ok(funding.coin>=increase+paymentSupplement+maxFee,'Fondeo insuficiente para importe y fee máximo');
 function holder(role,hash,scriptRef,observations){const selected=selectReference({hash,scriptRef,networkMagic:1},observations);assert.equal(selected.status,'REFERENCE_AVAILABLE',`${role}: REFERENCE_UNAVAILABLE`);return {role,hash,ref:add(selected.ref)};}
 const refs=[holder('custody',custody,config.custodyScriptRef,observed.custodyObservations)];
 let withdraw=null;
 if(delegated){const m=holder('maintenance',maintenanceHash,config.maintenanceScriptRef,observed.maintenanceObservations);refs.push(m);withdraw={hash:m.hash,ref:m.ref,amount:0n,data:con(policy,custody,dataRef(target.ref),agreementHash)};}
 else assert.deepEqual(observed.maintenanceObservations,[],'Refund/top-up compromiso no necesita Maintenance');
 const outputs=[output(address,effect.successorCoin,unit,effect.successor),...(effect.payment?[output('60'+effect.payment.recipient,effect.payment.coin,null,effect.payment.datum)]:[])];
 // La intención no acredita consentimiento firmado ni disponibilidad de un
 // UTxO; el adaptador deberá reobservar, auditar y evaluar el CBOR exacto.
 return structuredClone({profile:'dual-split-maintenance-intent/v1',networkMagic:1,policy,custody,issuanceHash,agreementHash,operation,kind,txWindow:observed.txWindow,rootRef,spends:[{ref:target.ref,data:delegated?{alternative:5,fields:[policy,sponsor,increase,BigInt(STATE_KINDS.indexOf(kind))]}:{alternative:4,fields:[policy,effect.redeemer]}}],references:refs,withdraw,outputs,requiredSigners:sponsored?[payer]:[],witnessKeyHashes:[payer],funding,collateral,payer,changeAddress:wallet,maxFee,principal:effect.principal,depositOwner:effect.depositOwner,increase,paymentSupplement,sponsor});
}
