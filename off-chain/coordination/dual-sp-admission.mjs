// F4C: gate puro, sin SDK, red, AE ni GM. No admite datos de un cliente HTTP.
// El adaptador F4D DEBE producir la evidencia después de auditar el CBOR exacto
// y evaluar sus scripts con el entorno observado. Los digests ligan objetos;
// no autentican evidencia ni reemplazan la auditoría semántica del adaptador.
import {createHash} from 'node:crypto';
import {MAX_U64} from './dual-arithmetic.mjs';
import {tieredReferenceFee,MAX_REFERENCE_BYTES,REFERENCE_STRIDE} from './reference-script-fee.mjs';

export class AdmissionEvidenceError extends Error {
  constructor(message){super(message);this.name='AdmissionEvidenceError';}
}
const check=(ok,message)=>{if(!ok)throw new AdmissionEvidenceError(message);};
const own=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&d.enumerable&&'value' in d;};
const plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
function shape(o,keys,label){check(plain(o)&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>own(o,k)),label);}
function array(xs,max,label){check(Array.isArray(xs)&&Object.getPrototypeOf(xs)===Array.prototype&&xs.length<=max&&Reflect.ownKeys(xs).length===xs.length+1,label);for(let i=0;i<xs.length;i++)check(own(xs,String(i)),label);return xs;}
const hex=(s,n)=>typeof s==='string'&&s.length===2*n&&!/[^0-9a-f]/.test(s);
const natural=(n,max=MAX_U64)=>typeof n==='bigint'&&n>=0n&&n<=max;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>natural(n)&&n>0n;
const sha=b=>createHash('sha256').update(b).digest('hex');
// Serialización tipada, orden de campos estable, separa bigint/string/number.
// Sólo DTOs acotados internos; no serializa Proxy, getters, Map ni CBOR.
function canonical(v){
  if(v===null)return ['null'];
  if(typeof v==='bigint')return ['bigint',String(v)];
  if(typeof v==='string'||typeof v==='boolean')return [typeof v,v];
  if(typeof v==='number'){check(Number.isSafeInteger(v),'número no entero seguro');return ['number',v];}
  if(Array.isArray(v))return ['array',array(v,65536,'array no canónico').map(canonical)];
  check(plain(v),'objeto no canónico');const keys=Reflect.ownKeys(v);check(keys.every(k=>typeof k==='string'&&own(v,k)),'propiedad no canónica');
  return ['object',keys.sort().map(k=>[k,canonical(v[k])])];
}
const digest=(domain,value)=>sha(JSON.stringify([domain,canonical(value)]));
export const orderIntentDigest=intent=>digest('GRANTFLOW/SP/INTENT/V1',intent);
export const admissionEnvironmentDigest=environment=>digest('GRANTFLOW/SP/ENVIRONMENT/V1',environment);
export function unsignedTransactionDigest(cborHex){check(typeof cborHex==='string'&&cborHex.length>0&&cborHex.length<=2*1024*1024&&cborHex.length%2===0&&!/[^0-9a-f]/.test(cborHex),'CBOR hex inválido');return sha(Buffer.from(cborHex,'hex'));}
function refKey(r){shape(r,['txHash','outputIndex'],'referencia inválida');check(hex(r.txHash,32)&&count(r.outputIndex)&&r.outputIndex<=65535,'referencia inválida');return `${r.txHash}#${r.outputIndex}`;}
const ceil=(n,d)=>(n+d-1n)/d;
const integerFields=['epoch','max_tx_size','min_fee_a','min_fee_b','coins_per_utxo_size','key_deposit','max_tx_ex_mem','max_tx_ex_steps','max_val_size','collateral_percent','max_collateral_inputs'];
const decimalFields=['price_mem','price_step','min_fee_ref_script_cost_per_byte'];
function decimal(s){
  check(typeof s==='string'&&s.length<=80,'precio inválido');const m=/^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s);check(m&&m[0]===s,'precio inválido');
  const exp=Number(m[3]??0)-(m[2]?.length??0);check(Number.isSafeInteger(exp)&&Math.abs(exp)<=64,'exponente inválido');
  const n=BigInt(m[1]+(m[2]??''));return exp<0?[n,10n**BigInt(-exp)]:[n*10n**BigInt(exp),1n];
}
function environmentLimits(env){
  shape(env,Object.hasOwn(env,'protocolMajor')?['networkMagic','parameters','costModels','protocolMajor']:['networkMagic','parameters','costModels'],'entorno inválido');
  if(Object.hasOwn(env,'protocolMajor'))check(count(env.protocolMajor)&&env.protocolMajor>=9&&env.protocolMajor<=11,'versión protocolaria fuera del perfil');check(count(env.networkMagic)&&env.networkMagic<=4294967295,'network magic inválido');
  shape(env.parameters,[...integerFields,...decimalFields],'parámetros incompletos');const p={};
  for(const k of integerFields){const s=env.parameters[k];check(typeof s==='string'&&s.length<=20&&s.length>0&&!/[^0-9]/.test(s),`parámetro inválido: ${k}`);p[k]=BigInt(s);check(natural(p[k]),`parámetro fuera de dominio: ${k}`);}
  for(const k of ['max_tx_size','max_tx_ex_mem','max_tx_ex_steps','max_val_size','max_collateral_inputs','collateral_percent','coins_per_utxo_size'])check(p[k]>0n,`límite inválido: ${k}`);
  for(const k of decimalFields)p[k]=decimal(env.parameters[k]);
  const cm=env.costModels;shape(cm,['rest','mesh','node','v8'],'cost models incompletos');
  for(const v of [cm.rest,cm.mesh]){shape(v,['serialization','entries','bytes','sha256'],'fingerprint inválido');check(v.serialization==='node:v8.serialize'&&count(v.entries)&&v.entries>0&&count(v.bytes)&&v.bytes>0&&hex(v.sha256,32),'fingerprint inválido');}
  check(typeof cm.node==='string'&&cm.node.length>0&&typeof cm.v8==='string'&&cm.v8.length>0,'versiones ausentes');return p;
}
function metricOutput(o,label){shape(o,['coin','minCoin','valueBytes'],label);check(positive(o.coin)&&positive(o.minCoin)&&count(o.valueBytes)&&o.valueBytes>0,label);}
// La política debe ser explícita; reserva absoluta en cada dimensión, cero
// sólo si el caller lo decide. No convierte fronteras de fixtures en límites.
export function admitDualSettlement(intent,cborHex,evidence,environment,policy){
  return admitSettlement(intent,cborHex,evidence,environment,policy,false);
}
export function admitOwnedDualSettlement(intent,cborHex,evidence,environment,policy){
  return admitSettlement(intent,cborHex,evidence,environment,policy,true);
}
function admitSettlement(intent,cborHex,evidence,environment,policy,owned){
  check(plain(intent)&&intent.profile===(owned?'dual-ledger-order/v2':'dual-ledger-order/v1'),'intención incompatible');
  if(owned)check(positive(intent.maxFee)&&evidence.witnessMode==='VKEY_ONLY_CANONICAL','perfil V2 o máximo fee incompatible');
  const p=environmentLimits(environment);shape(policy,['reserveBytes','reserveMem','reserveSteps'],'política explícita requerida');
  const dimensions=[['reserveBytes','max_tx_size'],['reserveMem','max_tx_ex_mem'],['reserveSteps','max_tx_ex_steps']];
  for(const [r,m] of dimensions)check(natural(policy[r])&&policy[r]<p[m],`reserva inválida: ${r}`);
  shape(evidence,['intentDigest','unsignedDigest','environmentDigest','bodyHash','evaluation','semanticAudit','witnessMode','witnessKeyHashes','fundingRefs','referenceRefs','budgets','outputs','fee','minimumFee','referenceScriptBytes','collateral'],'evidencia incompleta');
  const intentDigest=orderIntentDigest(intent),unsignedDigest=unsignedTransactionDigest(cborHex),environmentDigest=admissionEnvironmentDigest(environment);
  check(evidence.intentDigest===intentDigest&&evidence.unsignedDigest===unsignedDigest&&evidence.environmentDigest===environmentDigest,'evidencia no vinculada');
  check(hex(evidence.bodyHash,32)&&(evidence.evaluation==='LOCAL_SUCCESS'||(owned&&evidence.evaluation==='NOT_RUN'))&&evidence.semanticAudit===true&&['VKEY_ONLY','VKEY_ONLY_CANONICAL'].includes(evidence.witnessMode),'evaluación/auditoría/testigos no acreditados');
  if(evidence.witnessMode==='VKEY_ONLY_CANONICAL')check(Object.hasOwn(environment,'protocolMajor'),'falta versión protocolaria canónica');
  const used=new Set(),spends=new Set();
  function add(r){const k=refKey(r);check(!used.has(k),'referencias duplicadas o solapadas');used.add(k);return k;}
  for(const s of array(intent.spends,64,'spends inválidos'))spends.add(add(s.ref));
  check(spends.size>0,'spends vacíos');
  // F4D inicial: una entrada pagadora, referencias raíz/core/especialista.
  check(array(evidence.fundingRefs,1,'funding inválido').length===1,'funding ausente');for(const r of evidence.fundingRefs)add(r);
  check(array(evidence.referenceRefs,3,'referencias inválidas').length===3,'referencias incompletas');
  const refs=new Set(evidence.referenceRefs.map(add));check(refs.has(refKey(intent.rootRef)),'falta raíz de lectura');
  if(owned){check(refKey(evidence.fundingRefs[0])===refKey(intent.funding.ref),'fondeo V2 distinto');check(intent.references.length===2&&intent.references.every(r=>refs.has(refKey(r.ref))),'holders V2 distintos');}
  const signers=new Set();for(const k of array(evidence.witnessKeyHashes,64,'testigos inválidos')){check(hex(k,28)&&!signers.has(k),'testigo inválido o repetido');signers.add(k);}
  for(const k of array(intent.requiredSigners,64,'firmantes inválidos'))check(signers.has(k),'falta firmante requerido');
  check(signers.size>0,'testigos vacíos');
  if(owned){const wanted=new Set([...intent.requiredSigners,intent.payer]);check(wanted.size===signers.size&&[...wanted].every(k=>signers.has(k)),'testigos V2 distintos');}
  // Cota conservadora del laboratorio, sólo para vkeys sin scripts inline,
  // bootstraps, datums adicionales ni cambios de cuerpo durante la firma.
  const unsignedBytes=BigInt(cborHex.length/2);
  // El perfil canónico requiere mapa witness de un único campo (redeemers),
  // cabecera de mapa de un byte y futuro conjunto vkey CBOR definido/tag 258.
  // 6 = clave + tag + cabecera de array de hasta 64 elementos; cada vkey = 101.
  // Sólo el adaptador auditado puede acreditar este perfil; la firma final
  // deberá respetar esa forma, cantidad y cuerpo o volver a ser auditada.
  const signedUpperBytes=unsignedBytes+(evidence.witnessMode==='VKEY_ONLY_CANONICAL'?6n+101n*BigInt(signers.size):16n+110n*BigInt(signers.size));
  const remaining=new Set([...spends].map(k=>`spend:${k}`));remaining.add('mint');remaining.add('withdraw');
  let mem=0n,steps=0n;
  for(const b of array(evidence.budgets,66,'presupuestos inválidos')){
    shape(b,['purpose','ref','mem','steps'],'presupuesto inválido');check(positive(b.mem)&&positive(b.steps),'ExUnits inválidos');
    const k=b.purpose==='spend'?`spend:${refKey(b.ref)}`:b.purpose;
    check((b.purpose==='spend'||(['mint','withdraw'].includes(b.purpose)&&b.ref===null))&&remaining.delete(k),'redeemer inesperado o repetido');mem+=b.mem;steps+=b.steps;
  }
  check(remaining.size===0,'redeemer ausente');
  const issues=[];const limit=(code,actual,max)=>{if(actual>max)issues.push({code,actual,limit:max});};const floor=(code,actual,min,extra={})=>{if(actual<min)issues.push({code,actual,minimum:min,...extra});};
  for(const [code,actual,max,reserve] of [['TX_SIZE',signedUpperBytes,p.max_tx_size,policy.reserveBytes],['EX_MEM',mem,p.max_tx_ex_mem,policy.reserveMem],['EX_STEPS',steps,p.max_tx_ex_steps,policy.reserveSteps]]){
    if(actual>max)limit(code,actual,max);else limit(`${code}_RESERVE`,actual,max-reserve);
  }
  const outputs=array(intent.outputs,64,'salidas de intención inválidas');
  const actualOutputs=array(evidence.outputs,65,'salidas inválidas');check(actualOutputs.length===outputs.length||actualOutputs.length===outputs.length+1,'cantidad de salidas no coincide');
  for(const [i,o] of actualOutputs.entries()){
    metricOutput(o,'métricas de salida inválidas');if(i<outputs.length)check(o.coin===outputs[i].amount.find(a=>a.unit==='lovelace')?.quantity,'importe de salida alterado');
    floor('MIN_ADA',o.coin,o.minCoin,{outputIndex:i});if(BigInt(o.valueBytes)>p.max_val_size)issues.push({code:'VALUE_SIZE',actual:BigInt(o.valueBytes),limit:p.max_val_size,outputIndex:i});
  }
  check(positive(evidence.fee)&&positive(evidence.minimumFee)&&positive(evidence.referenceScriptBytes),'comisión o tamaño de referencia inválido');
  const [mn,md]=p.price_mem,[sn,sd]=p.price_step,[rn,rd]=p.min_fee_ref_script_cost_per_byte;
  const executionFee=ceil(mem*mn*sd+steps*sn*md,md*sd);
  // Modo histórico conserva su cota lineal. En el modo canónico versionado
  // la tarifa Conway exacta se comprueba también en el gate, no sólo adaptador.
  // minimumFee DEBE incluir el mínimo integral sobre la cota firmada.
  const canonicalFee=evidence.witnessMode==='VKEY_ONLY_CANONICAL';
  check(evidence.referenceScriptBytes<=(canonicalFee?MAX_REFERENCE_BYTES:REFERENCE_STRIDE),'referencias fuera del perfil de tarifa');
  const referenceFee=canonicalFee?tieredReferenceFee(evidence.referenceScriptBytes,rn,rd):ceil(evidence.referenceScriptBytes*rn,rd);
  const feeFloor=p.min_fee_b+p.min_fee_a*signedUpperBytes+executionFee+referenceFee;
  check(evidence.minimumFee>=feeFloor,'mínimo integral declarado inferior a cota independiente');floor('FEE',evidence.fee,evidence.minimumFee);if(owned)limit('FEE_CAP',evidence.fee,intent.maxFee);
  const c=evidence.collateral;shape(c,['inputs','total','return'],'colateral inválido');check(positive(c.total),'total de colateral inválido');
  let available=0n;for(const i of array(c.inputs,64,'inputs de colateral inválidos')){shape(i,['ref','coin'],'input de colateral inválido');add(i.ref);check(positive(i.coin),'moneda de colateral inválida');available+=i.coin;}
  check(c.inputs.length>0&&c.total<=available,'colateral sin respaldo');if(owned)check(c.inputs.length===1&&refKey(c.inputs[0].ref)===refKey(intent.collateral.ref)&&c.inputs[0].coin===intent.collateral.coin,'colateral V2 distinto');limit('COLLATERAL_INPUTS',BigInt(c.inputs.length),p.max_collateral_inputs);
  floor('COLLATERAL',c.total,ceil(evidence.fee*p.collateral_percent,100n));
  if(c.return===null)check(c.total===available,'retorno de colateral ausente');else{metricOutput(c.return,'retorno de colateral inválido');check(c.return.coin+c.total===available,'conservación de colateral');floor('COLLATERAL_RETURN_MIN_ADA',c.return.coin,c.return.minCoin);limit('COLLATERAL_RETURN_VALUE_SIZE',BigInt(c.return.valueBytes),p.max_val_size);}
  return {status:issues.length?'TECHNICAL_REJECTED':evidence.evaluation==='NOT_RUN'?'TECHNICAL_READY_FOR_EVALUATION':'TECHNICAL_PRE_ADMITTED',issues,intentDigest,unsignedDigest,environmentDigest,policyDigest:digest('GRANTFLOW/SP/POLICY/V1',policy),evidenceDigest:digest('GRANTFLOW/SP/EVIDENCE/V1',evidence),bodyHash:evidence.bodyHash,unsignedBytes,signedUpperBytes,mem,steps,fee:evidence.fee,minimumFee:evidence.minimumFee,feeFloor,collateral:c.total,marginBytes:p.max_tx_size-signedUpperBytes,marginMem:p.max_tx_ex_mem-mem,marginSteps:p.max_tx_ex_steps-steps,signed:false,submitted:false,ledgerPhase1:false,deployable:false};
}
