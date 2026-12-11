import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {check,decode} from './preprod-cofunding-audit.mjs';
import {sameSnapshot} from './preprod-saturation-need-plan.mjs';
import {defineCase,audit} from './preprod-saturation-settlement.mjs';
import {blake2b} from '@noble/hashes/blake2b';

export const planSha='6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5';
export const pilotSha='b992d47e8907d9e22727112f2cd4d9e25324e4d70a2f41800828a8b483cacac6';
export const sha=x=>createHash('sha256').update(x).digest('hex');
export const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v instanceof Map?Object.fromEntries(v):v,2)+'\n';
const ref=u=>`${u.tx_hash}#${u.output_index}`;
export function sameState(a,b){
 if(!sameSnapshot(a,b))return false;
 for(const s of [a,b]){const us=Object.values(s).flat();if(new Set(us.map(ref)).size!==us.length||us.some(u=>typeof u.block!=='string'||!/^[0-9a-f]{64}$/.test(u.block)))return false;}
 return Object.keys(a).every(k=>{const blocks=new Map(b[k].map(u=>[ref(u),u.block]));return a[k].every(u=>blocks.get(ref(u))===u.block);});
}
function natural(x){check((typeof x==='bigint'&&x>=0n)||(typeof x==='number'&&Number.isSafeInteger(x)&&x>=0)||(typeof x==='string'&&/^(0|[1-9]\d*)$/.test(x)),'Unidad inválida');return BigInt(x);}
function normalize(x){const es=x instanceof Map?[...x]:Object.entries(x??{});const result={};for(const [k,v] of es.sort(([a],[b])=>a<b?-1:a>b?1:0)){check(/^(SPEND:(0|[1-9]\d*)|MINT:0)$/.test(k)&&!Object.hasOwn(result,k),'Propósito de evaluación inválido');const m=natural(v?.mem),s=natural(v?.steps);check(m>0n&&s>0n,'Presupuesto nulo');result[k]={mem:String(m),steps:String(s)};}return result;}
const sameBudgets=(a,b)=>json(normalize(a))===json(normalize(b));
export function verifyTrace(r,d,p,tx){
 check(r.serializationCalls.length>0,'Sin serializaciones');
 const serials=new Set();for(const [i,s] of r.serializationCalls.entries()){check(s.index===i&&typeof s.cbor==='string'&&/^(?:[0-9a-f]{2})+$/i.test(s.cbor)&&s.bytes===s.cbor.length/2&&s.sha256===sha(Buffer.from(s.cbor,'hex')),'Serialización inválida');decode(s.cbor);serials.add(s.cbor);}
 check(r.serializationCalls.at(-1).cbor===tx,'Última serialización distinta');
 const calls=r.evaluatorCalls;check(calls.length===2&&calls.every(e=>e.status==='returned'&&e.candidateCbors?.length===1&&serials.has(e.candidateCbors[0]))&&calls[1].candidateCbors[0]===tx,'Evaluación incompleta o candidata distinta');
 const last=decode(tx),first=decode(calls[0].candidateCbors[0]);
 // La estimación inicial puede variar en fee, cambio, colateral y script-data hash, no en la economía.
 for(const k of [0n,9n,13n,14n,18n])check(isDeepStrictEqual(first.body.get(k),last.body.get(k)),'Contexto inicial distinto');
 check(isDeepStrictEqual(first.body.get(1n).slice(0,-1),last.body.get(1n).slice(0,-1)),'Salidas económicas iniciales distintas');
 const dataOnly=w=>[...w.get(5n)].map(([k,[rd]])=>[k,rd]);
 check(isDeepStrictEqual(dataOnly(first.witness),dataOnly(last.witness)),'Redeemers iniciales distintos');
 const rs=last.witness.get(5n);check(rs instanceof Map&&rs.size===d.redeemersExpected,'Redeemers distintos');const budgets={};for(const [[purpose,index],[,[m,s]]] of rs){const k=purpose===0n?`SPEND:${index}`:purpose===1n&&index===0n?'MINT:0':null;check(k&&!Object.hasOwn(budgets,k),'Redeemer inválido');budgets[k]={mem:String(m),steps:String(s)};}
 check(calls.every(e=>sameBudgets(e.result,budgets)),'Evaluaciones divergentes');
 const mem=Object.values(budgets).reduce((s,v)=>s+BigInt(v.mem),0n),steps=Object.values(budgets).reduce((s,v)=>s+BigInt(v.steps),0n),estimatedSignedBytes=last.bytes+5+101*d.signers.length;
 return {budgets:normalize(budgets),mem:String(mem),steps:String(steps),estimatedSignedBytes,limits:{memory:mem>natural(p.max_tx_ex_mem),cpu:steps>natural(p.max_tx_ex_steps),size:estimatedSignedBytes>Number(p.max_tx_size)}};
}
export function auditBuilt(r,d,p){
 check(r.unsignedCborSha256===sha(Buffer.from(r.unsignedCbor,'hex')),'SHA de CBOR distinto');const trace=verifyTrace(r,d,p,r.unsignedCbor);check(!Object.values(trace.limits).some(Boolean),'Candidato fuera de límite');const checked=audit(r.unsignedCbor,d,p,BigInt(r.fee),r.txHash);check(sameBudgets(checked.budgets,trace.budgets),'Presupuestos distintos');check(r.builderExUnits&&natural(r.builderExUnits.mem)===BigInt(trace.mem)&&natural(r.builderExUnits.steps)===BigInt(trace.steps),'Totales del constructor distintos');return checked;
}
export function auditGuard(r,d,p,error){
 // No se clasifica un error del proveedor, de transporte o de scripts como saturación.
 check(error?.code==='EXUNITS_EXCEEDED','Error no atribuible al guard de ExUnits');
 const tx=r.evaluatorCalls.at(-1)?.candidateCbors?.[0];check(typeof tx==='string','Candidato del guard ausente');const trace=verifyTrace(r,d,p,tx);check(trace.limits.memory||trace.limits.cpu,'Guard sin exceso comprobado');
 check(natural(error.details?.mem)===BigInt(trace.mem)&&natural(error.details?.steps)===BigInt(trace.steps),'Detalle del guard distinto de evaluación');
 const decoded=decode(tx),hash=Buffer.from(blake2b(decoded.bodyBytes,{dkLen:32})).toString('hex');
 // Sólo para auditoría estructural del candidato intermedio; los límites reales quedan registrados.
 const relaxed={...p,max_tx_ex_mem:trace.mem,max_tx_ex_steps:trace.steps,max_tx_size:Math.max(Number(p.max_tx_size),trace.estimatedSignedBytes)};
 const checked=audit(tx,d,relaxed,decoded.body.get(2n),hash);
 return {status:'build_guard_exunits_exceeded',candidateSha256:sha(Buffer.from(tx,'hex')),candidateTxHash:hash,candidateAudit:checked,trace};
}
export function verifyPilot(r,b,p){
 check(r.experiment==='GF-PREPROD-P9-C-PILOT'&&r.status==='built_pending_independent_audit'&&r.planSha===planSha&&r.network==='preprod'&&r.networkMagic===1&&r.signed===false&&r.submitted===false&&r.stateUnchanged===true,'Piloto incompatible');
 check(sameState(r.before,b.after)&&sameState(r.after,b.after),'Estado piloto distinto');const d=defineCase(b,p,'C1-N1-L1');check(json(d)===json(r.definition),'Definición piloto distinta');const a=auditBuilt(r,d,r.parameters);check(json(a)===json(r.cborAudit),'Auditoría piloto distinta');return a;
}
