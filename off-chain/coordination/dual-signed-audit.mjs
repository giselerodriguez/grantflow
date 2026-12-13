// FIX-004D4 — H01. Sesión interna: no aceptar veredictos, claves privadas,
// observadores ni evaluadores del cliente. No firma, no transmite, no fase 1.
import assert from 'node:assert/strict';
import {createPublicKey,verify} from 'node:crypto';
import {cborSpans,v3LanguageView} from './dual-cbor-metrics.mjs';
import {imap,natural,bytes,set,refKey} from './dual-cbor-semantics.mjs';
import {minimumDualFee} from './dual-ledger-admission.mjs';
import {orderIntentDigest,unsignedTransactionDigest,admissionEnvironmentDigest} from './dual-sp-admission.mjs';
import {prepareMaintenanceTransaction} from './dual-maintenance-transaction.mjs';
import {prepareOwnedDualLedgerTransaction} from './dual-ledger-transaction.mjs';
import {auditAndAdmitMaintenance} from './dual-maintenance-admission.mjs';
import {auditAndAdmitOwnedSettlement} from './dual-owned-settlement-admission.mjs';
const raw=n=>n.raw.toString('hex');
const hex=(s,n)=>typeof s==='string'&&s.length===2*n&&/^[0-9a-f]+$/.test(s);
const spki=Buffer.from('302a300506032b6570032100','hex'); // RFC 8410 Ed25519
const same=(a,b,msg)=>assert.equal(raw(a),raw(b),msg);
function envelope(cbor){const t=cborSpans(cbor);assert.equal(t.raw[0],0x84,'Envelope no canónico');assert.equal(t.children.length,4);assert.equal(raw(t.children[2]),'f5','is_valid alterado');assert.equal(raw(t.children[3]),'f6','Auxiliar no permitido');return t;}
const sortRefs=us=>[...us].sort((a,b)=>refKey(a.input).localeCompare(refKey(b.input)));
function planFor(route,x,d){return route==='maintenance'?prepareMaintenanceTransaction({...x,params:x.meshParams},d.mesh,d.blake,d.timeAt):prepareOwnedDualLedgerTransaction(x,d.mesh,d.blake,d.timeAt);}
const keyHashes=(route,p)=>route==='maintenance'?p.intent.witnessKeyHashes:p.witnessKeyHashes;
const costDigest=costs=>unsignedTransactionDigest(v3LanguageView(costs).toString('hex'));
const strings=xs=>[...xs].sort();
function exactSet(xs,expected,label){assert.ok(Array.isArray(xs));assert.equal(new Set(xs).size,xs.length,label);assert.deepEqual(strings(xs),strings(expected),label);}
// Control puro de envelope. El contexto es un valor interno ya preadmitido.
// Este auxiliar NO es un gate de autorización, ni verifica procedencia.
export function inspectSignedEnvelope(unsigned,signed,expectedKeys,blake,keyHash){
 assert.ok(Array.isArray(expectedKeys)&&expectedKeys.length>0&&expectedKeys.length<=64&&expectedKeys.every(k=>hex(k,28))&&new Set(expectedKeys).size===expectedKeys.length,'Firmantes esperados inválidos');
 const u=envelope(unsigned),s=envelope(signed);same(u.children[0],s.children[0],'Cuerpo modificado: nueva admisión y firmas');
 const uw=imap(u.children[1]),sw=imap(s.children[1]);assert.equal(raw(u.children[1]).slice(0,4),'a105');assert.equal(uw.size,1);assert.equal(uw.get(5n)?.major,5);
 assert.equal(s.children[1].raw[0],0xa2,'Mapa firmado no canónico');assert.deepEqual([...sw.keys()],[0n,5n],'Sólo vkeys y redeemers canónicos');
 assert.equal(raw(s.children[1].children[0]),'00');assert.equal(raw(s.children[1].children[2]),'05');same(uw.get(5n),sw.get(5n),'Redeemers o ExUnits alterados');
 const v=sw.get(0n);assert.equal(v.major,6);assert.equal(v.arg,258n);assert.equal(raw(v).slice(0,6),'d90102');const a=v.children[0];assert.equal(a.major,4);assert.equal(a.arg,BigInt(expectedKeys.length),'Cantidad de vkeys distinta');
 const count=expectedKeys.length;assert.equal(raw(a).slice(0,count<24?2:4),count<24?(0x80+count).toString(16):'98'+count.toString(16).padStart(2,'0'),'Conjunto vkey no canónico');
 const bodyHash=blake(u.children[0].raw);assert.ok(hex(bodyHash,32));const msg=Buffer.from(bodyHash,'hex');const found=new Set(),wanted=new Set(expectedKeys);
 for(const w of a.children){assert.equal(w.major,4);assert.equal(w.arg,2n);assert.equal(w.raw.length,101);assert.equal(w.raw[0],0x82);const [pk,sig]=w.children;assert.equal(pk.major,2);assert.equal(sig.major,2);assert.equal(pk.payload.length,32);assert.equal(sig.payload.length,64);assert.equal(raw(pk).slice(0,4),'5820');assert.equal(raw(sig).slice(0,4),'5840');
  const hash=keyHash(Buffer.from(pk.payload));assert.ok(hex(hash,28)&&wanted.has(hash)&&!found.has(hash),'Vkey ajena o duplicada');
  const publicKey=createPublicKey({key:Buffer.concat([spki,pk.payload]),format:'der',type:'spki'});assert.ok(verify(null,msg,publicKey,sig.payload),'Firma Ed25519 inválida');found.add(hash);
 }
 exactSet([...found],expectedKeys,'Conjunto de firmantes distinto');
 return {bodyHash,signedDigest:unsignedTransactionDigest(signed),signedBytes:BigInt(s.raw.length),witnessCount:found.size,witnessKeyHashes:strings(found)};
}
// Entrada interna: el servicio deriva las observaciones y entrega una segunda
// observación consistente. El slot no es la hora declarada por el cliente.
// El resultado NO garantiza que el UTxO sobreviva hasta una futura inclusión.
export async function prepareSignedAudit(route,input,dependencies){
 assert.ok(['maintenance','settlement'].includes(route));
 const d={...dependencies};for(const k of ['blake','keyHash','timeAt','evaluateFinal','observeCurrent'])assert.equal(typeof d[k],'function',`Dependencia confiable ausente: ${k}`);
 const x=structuredClone(input),p=planFor(route,x,d),unsigned=x.cbor,keys=structuredClone(keyHashes(route,p));
 const verdict=await (route==='maintenance'?auditAndAdmitMaintenance:auditAndAdmitOwnedSettlement)(x,d);
 assert.equal(verdict.status,'TECHNICAL_PRE_ADMITTED','Preadmisión requerida');assert.equal(verdict.evaluation,'LOCAL_SUCCESS');assert.deepEqual(verdict.issues,[]);
 assert.equal(verdict.intentDigest,orderIntentDigest(p.intent));assert.equal(verdict.unsignedDigest,unsignedTransactionDigest(unsigned));assert.equal(verdict.environmentDigest,admissionEnvironmentDigest(x.environment));assert.equal(verdict.v3CostVectorDigest,costDigest(x.costs));
 // El conjunto efectivo deriva también del body auditado y del único pagador
 // de inputs de clave y colateral, no de una lista de testigos del cliente.
 const body=imap(cborSpans(unsigned).children[0]),required=body.has(14n)?set(body.get(14n)).map(bytes):[];
 exactSet(keys,[...new Set([...required,p.intent.payer])],'Testigos no corresponden al cuerpo y fondeo');
 const known=structuredClone(sortRefs(p.options.knownUtxos));const refs=known.map(u=>refKey(u.input));assert.equal(new Set(refs).size,refs.length);
 const requiredRegistration=p.intent.withdraw?[route==='maintenance'?p.intent.withdraw.hash:p.expected.withdrawal.hash]:[];
 const v=structuredClone(verdict),reserves=structuredClone(x.reserves),params=structuredClone(x.environment.parameters),intent=structuredClone(p.intent);
 // Los datos expuestos se copian; no se puede sustituir la evidencia privada.
 return {preadmission:structuredClone(v),witnessKeyHashes:[...keys],async auditSigned(signed){
  assert.ok(typeof signed==='string'&&signed.length/2<=Number(params.max_tx_size),'Tamaño firmado excedido');
  const m=inspectSignedEnvelope(unsigned,signed,keys,d.blake,d.keyHash);assert.equal(m.bodyHash,v.bodyHash);assert.ok(m.signedBytes<=v.signedUpperBytes,'Cota firmada superada');
  const marginBytes=BigInt(params.max_tx_size)-m.signedBytes;assert.ok(marginBytes>=reserves.reserveBytes,'Reserva de tamaño insuficiente');
  assert.ok(v.marginMem>=reserves.reserveMem&&v.marginSteps>=reserves.reserveSteps,'Reserva de ejecución insuficiente');
  const fee=natural(imap(cborSpans(signed).children[0]).get(2n));assert.equal(fee,v.fee);assert.ok(fee<=intent.maxFee,'Fee máximo excedido');
  const feeBreakdown=minimumDualFee(params,m.signedBytes,v.mem,v.steps,v.referenceScriptBytes);assert.ok(fee>=feeBreakdown.total,'Fee firmado insuficiente');
  // Una única reobservación del conjunto acotado. El servicio debe autenticar
  // disponibilidad, credenciales registradas, parámetros y slot del mismo tip.
  const fresh=structuredClone(await d.observeCurrent({refs:[...refs],registrationHashes:[...requiredRegistration],intentDigest:v.intentDigest}));
  assert.ok(Number.isSafeInteger(fresh.slot)&&fresh.slot>=x.slots.invalidBefore&&fresh.slot<x.slots.invalidHereafter,'Vigencia vencida o aún no iniciada');
  exactSet(fresh.unspentRefs,refs,'UTxO ausente, consumido o no reobservado');assert.ok(Array.isArray(fresh.rewardAccounts),'Observación de credenciales ausente');
  exactSet(fresh.rewardAccounts.map(a=>a.hash),requiredRegistration,'Credencial requerida no observada');
  for(const a of fresh.rewardAccounts){assert.equal(a.registered,true,'Credencial requerida no registrada');assert.equal(a.rewardLovelace,0n,'Saldo de recompensa fuera del perfil Withdraw cero');}
  const now=fresh.input;assert.equal(admissionEnvironmentDigest(now.environment),v.environmentDigest,'Entorno modificado: nueva admisión');assert.equal(costDigest(now.costs),v.v3CostVectorDigest,'Cost model modificado');assert.deepEqual(now.reserves,reserves,'Reservas modificadas');assert.deepEqual(now.slots,x.slots,'Slots modificados');assert.equal(now.expectedIntentDigest,v.intentDigest,'Autorización modificada');
  const current=planFor(route,now,d);assert.equal(orderIntentDigest(current.intent),v.intentDigest,'Intención o referencias modificadas');assert.deepEqual(sortRefs(current.options.knownUtxos),known,'Observación UTxO modificada');exactSet(keyHashes(route,current),keys,'Firmantes modificados');
  return {...m,status:'SIGNED_TECHNICAL_AUDITED',intentDigest:v.intentDigest,unsignedDigest:v.unsignedDigest,environmentDigest:v.environmentDigest,v3CostVectorDigest:v.v3CostVectorDigest,scriptDataHash:v.scriptDataHash,fee,feeBreakdown,marginFee:fee-feeBreakdown.total,marginBytes,mem:v.mem,steps:v.steps,marginMem:v.marginMem,marginSteps:v.marginSteps,referenceScriptBytes:v.referenceScriptBytes,signedUpperBytes:v.signedUpperBytes,observedSlot:fresh.slot,observedUtxoCount:refs.length,requiredRegistrationCount:requiredRegistration.length,signed:true,submitted:false,ledgerPhase1:false,deployable:false};
 }};
}
