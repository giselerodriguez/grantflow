// F4D2: puente interno. No aceptar plan, built, entorno ni evaluador de HTTP.
import assert from 'node:assert/strict';
import {tieredReferenceFee} from './reference-script-fee.mjs';
import {measureDualCbor,ledgerScriptBytes} from './dual-cbor-metrics.mjs';
import {admitDualSettlement,orderIntentDigest,unsignedTransactionDigest,admissionEnvironmentDigest} from './dual-sp-admission.mjs';
const ceil=(n,d)=>(n+d-1n)/d;
function decimal(s){const m=/^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s);assert.ok(m&&m[0]===s&&s.length<=80);const e=Number(m[3]??0)-(m[2]?.length??0);assert.ok(Number.isSafeInteger(e)&&Math.abs(e)<=64);const n=BigInt(m[1]+(m[2]??''));return e<0?[n,10n**BigInt(-e)]:[n*10n**BigInt(e),1n];}
export function minimumDualFee(params,bytes,mem,steps,referenceBytes){
 // Perfil restringido de dos scripts V3; tarifa Conway escalonada exacta.
 assert.ok(typeof referenceBytes==='bigint'&&referenceBytes>0n,'Referencias ausentes');
 const [mn,md]=decimal(params.price_mem),[sn,sd]=decimal(params.price_step),[rn,rd]=decimal(params.min_fee_ref_script_cost_per_byte);
 const base=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*bytes;
 const execution=ceil(mem*mn*sd+steps*sn*md,md*sd),reference=tieredReferenceFee(referenceBytes,rn,rd);
 return {base,execution,reference,total:base+execution+reference};
}
const ref=([h,i])=>{assert.ok(Buffer.isBuffer(h)&&h.length===32&&typeof i==='bigint'&&i>=0n&&i<=65535n);return {txHash:h.toString('hex'),outputIndex:Number(i)};};
const key=r=>`${r.txHash}#${r.outputIndex}`;
const integer=n=>{assert.ok(typeof n==='bigint'||Number.isSafeInteger(n));n=BigInt(n);assert.ok(n>0n);return n;};
export function verifyFinalEvaluation(tx,actions){
 assert.ok(Array.isArray(actions));const expected=new Map();
 for(const [[p,i],[,[m,s]]] of tx.witness.get(5n)){const id=`${p}:${i}`;assert.ok(!expected.has(id));expected.set(id,[m,s]);}
 const tags={SPEND:0,MINT:1,REWARD:3};
 for(const a of actions){assert.ok(Object.hasOwn(tags,a.tag)&&Number.isSafeInteger(a.index)&&a.index>=0,'Resultado de evaluación inválido');const id=`${tags[a.tag]}:${a.index}`,limit=expected.get(id);assert.ok(limit,'Evaluación duplicada o inesperada');assert.ok(integer(a.budget.mem)<=limit[0]&&integer(a.budget.steps)<=limit[1],'Presupuesto declarado insuficiente para CBOR final');expected.delete(id);}
 assert.equal(expected.size,0,'Evaluación incompleta');
}
export async function auditAndAdmitDual({plan,built,environment,policy,costs,scripts},{decode,blake,auditLinked,decodeData,addressBytes,evaluateFinal}){
 const cbor=built.tx,tx=decode(cbor),b=tx.body;
 const metrics=measureDualCbor(cbor,BigInt(environment.parameters.coins_per_utxo_size),costs,blake);
 assert.equal(metrics.bodyHash,built.txHash);
 const checked=auditLinked(tx,built,plan,plan.input,environment.parameters,{blake,decodeData,addressBytes,enforceBudget:false});
 // La segunda evaluación usa los bytes definitivos (no otra construcción).
 const actions=await evaluateFinal(cbor,plan.options.knownUtxos);verifyFinalEvaluation(tx,actions);
 assert.equal(built.tx,cbor,'CBOR mutado durante evaluación');
 const known=new Map(plan.options.knownUtxos.map(u=>[key(u.input),u]));
 const refs=b.get(18n).map(ref),fundingRefs=[plan.input.funding.input];
 let referenceScriptBytes=0n;const seen=new Set();
 for(const r of refs){const u=known.get(key(r));assert.ok(u,'Referencia no resuelta');if(!u.output.scriptHash){assert.ok(!u.output.scriptRef,'Script inesperado');continue;}
  const s=[scripts.core,scripts.specialist].find(s=>s.hash===u.output.scriptHash);assert.ok(s&&!seen.has(s.hash)&&s.script.version==='V3','Referencia de script inesperada');seen.add(s.hash);referenceScriptBytes+=ledgerScriptBytes(s.script.code);
 }
 assert.equal(seen.size,2,'Scripts de referencia incompletos');
 for(const r of b.get(0n).map(ref)){const u=known.get(key(r));assert.ok(u&&!u.output.scriptRef&&!u.output.scriptHash,'Script en entrada consumida no previsto');}
 const witnessKeyHashes=plan.witnessKeyHashes;assert.equal(new Set(witnessKeyHashes).size,witnessKeyHashes.length);assert.ok(witnessKeyHashes.length>0&&witnessKeyHashes.length<=64);
 const size=BigInt(tx.bytes)+6n+101n*BigInt(witnessKeyHashes.length);
 const feeBreakdown=minimumDualFee(environment.parameters,size,BigInt(checked.mem),BigInt(checked.steps),referenceScriptBytes);
 const budgets=checked.budgets.map(x=>{const [p,i]=x.id.split(':').map(Number);assert.ok([0,1,3].includes(p));return {purpose:p===0?'spend':p===1?'mint':'withdraw',ref:p===0?ref(b.get(0n)[i]):null,mem:BigInt(x.mem),steps:BigInt(x.steps)};});
 const collateralCoin=BigInt(plan.input.collateral.output.amount[0].quantity);
 const evidence={intentDigest:orderIntentDigest(plan.intent),unsignedDigest:unsignedTransactionDigest(cbor),environmentDigest:admissionEnvironmentDigest(environment),bodyHash:metrics.bodyHash,evaluation:'LOCAL_SUCCESS',semanticAudit:true,witnessMode:'VKEY_ONLY_CANONICAL',witnessKeyHashes,fundingRefs,referenceRefs:refs,budgets,outputs:metrics.outputs,fee:BigInt(checked.fee_lovelace),minimumFee:feeBreakdown.total,referenceScriptBytes,collateral:{inputs:[{ref:plan.input.collateral.input,coin:collateralCoin}],total:b.get(17n)??collateralCoin,return:metrics.collateralReturn}};
 const verdict=admitDualSettlement(plan.intent,cbor,evidence,environment,policy);assert.equal(verdict.signedUpperBytes,size);
 return {verdict,evidence,feeBreakdown,scriptDataHash:metrics.scriptDataHash,finalEvaluation:actions,checked};
}
