// FIX-004D2: auditoría del CBOR efectivo contra intención previamente autorizada.
// Entrada interna de servicio: observaciones, configuración, SDK y evaluador confiables.
// No recibe plan del constructor ni evidencia del cliente. No firma ni envía.
import assert from 'node:assert/strict';
import {prepareMaintenanceTransaction} from './dual-maintenance-transaction.mjs';
import {cborSpans,measureDualCbor,ledgerScriptBytes,v3LanguageView} from './dual-cbor-metrics.mjs';
import {minimumDualFee,verifyFinalEvaluation} from './dual-ledger-admission.mjs';
import {orderIntentDigest,unsignedTransactionDigest,admissionEnvironmentDigest} from './dual-sp-admission.mjs';
import {MAX_U64} from './dual-arithmetic.mjs';
import {sponsoredChange} from './dual-maintenance-data.mjs';
const uint=n=>{assert.ok(typeof n==='bigint'&&n>=0n&&n<=MAX_U64,'Entero fuera de dominio');return n;};
const natural=n=>{assert.equal(n?.major,0,'CBOR natural requerido');return uint(n.arg);};
const bytes=n=>{assert.equal(n?.major,2,'CBOR bytes requerido');return n.payload.toString('hex');};
const arr=n=>{assert.equal(n?.major,4,'CBOR array requerido');return n.children;};
const set=n=>arr(n?.major===6&&n.arg===258n?n.children[0]:n);
function map(n,key,max){assert.equal(n?.major,5,'CBOR mapa requerido');assert.ok(n.children.length<=2*max,'Mapa fuera de perfil');const m=new Map();for(let j=0;j<n.children.length;j+=2){const k=key(n.children[j]);assert.ok(!m.has(k),'Clave duplicada');m.set(k,n.children[j+1]);}return m;}
const imap=n=>map(n,natural,24);
const refKey=r=>`${r.txHash}#${r.outputIndex}`;
// Orden de TxIn del ledger: hash y luego índice numérico, no textual.
const compareRef=(a,b)=>(a.slice(0,64)<b.slice(0,64)?-1:a.slice(0,64)>b.slice(0,64)?1:0)||Number(a.slice(65))-Number(b.slice(65));
function decodedRef(n){const a=arr(n);assert.equal(a.length,2);const h=bytes(a[0]),i=natural(a[1]);assert.equal(h.length,64);assert.ok(i<=65535n);return `${h}#${i}`;}
function refs(n,expected){const actual=set(n).map(decodedRef);assert.deepEqual([...actual].sort(),expected.map(refKey).sort(),'Referencias distintas');return actual;}
function plutus(n){if(n.major===0)return n.arg;if(n.major===1)return -1n-n.arg;if(n.major===2)return bytes(n);if(n.major===4)return arr(n).map(plutus);assert.equal(n.major,6,'Plutus Data fuera de perfil');let alternative,fields;if(n.arg>=121n&&n.arg<=127n){alternative=Number(n.arg-121n);fields=arr(n.children[0]);}else if(n.arg>=1280n&&n.arg<=1400n){alternative=Number(n.arg-1280n+7n);fields=arr(n.children[0]);}else {assert.equal(n.arg,102n);const a=arr(n.children[0]);assert.equal(a.length,2);const alt=natural(a[0]);assert.ok(alt<=BigInt(Number.MAX_SAFE_INTEGER));alternative=Number(alt);fields=arr(a[1]);}return {alternative,fields:fields.map(plutus)};}
const normal=d=>typeof d==='number'?BigInt(d):typeof d==='bigint'||typeof d==='string'?d:Array.isArray(d)?d.map(normal):{alternative:d.alternative,fields:d.fields.map(normal)};
function value(n,amount){const coin=amount.find(a=>a.unit==='lovelace').quantity,assets=amount.filter(a=>a.unit!=='lovelace');if(!assets.length){assert.equal(natural(n),coin);return;}assert.equal(assets.length,1);const a=arr(n);assert.equal(a.length,2);assert.equal(natural(a[0]),coin);const policies=map(a[1],bytes,1),policy=assets[0].unit.slice(0,56);assert.equal(policies.size,1);const tokens=map(policies.get(policy),bytes,1);assert.equal(tokens.size,1);assert.equal(natural(tokens.get(assets[0].unit.slice(56))),assets[0].quantity);}
function protectedOutput(n,o){const m=imap(n);assert.equal(m.size,3);assert.equal(bytes(m.get(0n)),o.address);value(m.get(1n),o.amount);const d=arr(m.get(2n));assert.equal(d.length,2);assert.equal(natural(d[0]),1n);assert.equal(d[1].major,6);assert.equal(d[1].arg,24n);assert.deepEqual(plutus(cborSpans(bytes(d[1].children[0]))),normal(o.datum.data),'Datum distinto');}
function ordinary(n,address,coin){let a;if(n.major===5){const m=imap(n);assert.equal(m.size,2);a=[m.get(0n),m.get(1n)];}else a=arr(n);assert.equal(a.length,2);assert.equal(bytes(a[0]),address);assert.equal(natural(a[1]),coin);}
const integers=['epoch','max_tx_size','min_fee_a','min_fee_b','coins_per_utxo_size','key_deposit','max_tx_ex_mem','max_tx_ex_steps','max_val_size','collateral_percent','max_collateral_inputs'];
function limits(environment,reserves){assert.equal(environment.networkMagic,1);assert.ok([9,10,11].includes(environment.protocolMajor));const p=environment.parameters;for(const k of integers){assert.ok(typeof p[k]==='string'&&/^[0-9]{1,20}$/.test(p[k]),`Parámetro inválido: ${k}`);uint(BigInt(p[k]));}for(const k of ['max_tx_size','coins_per_utxo_size','max_tx_ex_mem','max_tx_ex_steps','max_val_size','collateral_percent','max_collateral_inputs'])assert.ok(BigInt(p[k])>0n);for(const k of ['price_mem','price_step','min_fee_ref_script_cost_per_byte'])assert.ok(typeof p[k]==='string'&&p[k].length<=80&&/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(p[k]));assert.deepEqual(Object.keys(reserves).sort(),['reserveBytes','reserveMem','reserveSteps']);for(const v of Object.values(reserves))uint(v);return p;}
// La auditoría no utiliza las partes Mesh, built.fee ni built.txHash.
function audit(cbor,intent,target,slots,environment,costs,referenceBytes,reserves,blake){
 const p=limits(environment,reserves);assert.ok(cbor.length/2<=Number(p.max_tx_size),'CBOR supera máximo unsigned');
 const metrics=measureDualCbor(cbor,BigInt(p.coins_per_utxo_size),costs,blake),top=cborSpans(cbor),b=imap(top.children[0]),w=imap(top.children[1]);
 const required=[0n,1n,2n,3n,8n,11n,13n,18n,...(intent.withdraw?[5n]:[]),...(intent.requiredSigners.length?[14n]:[])];
 assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>required.includes(k)||[14n,15n,16n,17n].includes(k)),'Campos inesperados del cuerpo');
 if(b.has(15n))assert.equal(natural(b.get(15n)),0n);
 const ins=refs(b.get(0n),[intent.funding.ref,intent.spends[0].ref]);assert.deepEqual(ins,[...ins].sort(compareRef),'Orden de inputs no canónico');refs(b.get(13n),[intent.collateral.ref]);refs(b.get(18n),[...(intent.rootRef?[intent.rootRef]:[]),...intent.references.map(r=>r.ref)]);
 assert.equal(natural(b.get(8n)),BigInt(slots.invalidBefore));assert.equal(natural(b.get(3n)),BigInt(slots.invalidHereafter));
 assert.deepEqual(b.has(14n)?set(b.get(14n)).map(bytes):[],intent.requiredSigners,'Firmantes requeridos distintos');
 if(intent.withdraw){const m=map(b.get(5n),bytes,1);assert.equal(m.size,1);assert.equal(natural(m.get('f0'+intent.withdraw.hash)),0n);}
 const fee=natural(b.get(2n));assert.ok(fee>0n);const change=sponsoredChange(intent.funding.coin,fee,intent.increase,intent.paymentSupplement);
 const outputs=arr(b.get(1n));assert.equal(outputs.length,intent.outputs.length+(change>0n?1:0));intent.outputs.forEach((o,i)=>protectedOutput(outputs[i],o));if(change>0n)ordinary(outputs.at(-1),intent.changeAddress,change);
 // Contraste aritmético independiente del constructor de efectos: el principal
 // sale del estado, mientras suplementos y fee salen del fondeo externo.
 const targetCoin=target.amount.find(a=>a.unit==='lovelace').quantity;
 assert.equal(metrics.outputs[0].coin,targetCoin-intent.principal+intent.increase,'Conservación del estado');
 assert.deepEqual(intent.outputs[0].amount.filter(a=>a.unit!=='lovelace'),target.amount.filter(a=>a.unit!=='lovelace'),'Conservación NFT');
 if(intent.operation==='refund'){assert.ok(intent.principal>0n);assert.equal(metrics.outputs[1].coin,intent.principal+intent.paymentSupplement,'Conservación del pago');}else assert.equal(intent.principal,0n);
 assert.equal(metrics.outputs.reduce((sum,o)=>sum+o.coin,0n)+fee,targetCoin+intent.funding.coin,'Conservación global ADA');
 const total=b.has(17n)?natural(b.get(17n)):intent.collateral.coin;assert.ok(total>0n&&total<=intent.collateral.coin&&total*100n>=fee*BigInt(p.collateral_percent));assert.ok(BigInt(p.max_collateral_inputs)>=1n);
 if(b.has(16n)){assert.ok(b.has(17n)&&total<intent.collateral.coin);ordinary(b.get(16n),intent.changeAddress,intent.collateral.coin-total);}else assert.equal(total,intent.collateral.coin);
 const index=ins.indexOf(refKey(intent.spends[0].ref)),expected=new Map([[`0:${index}`,intent.spends[0].data],...(intent.withdraw?[['3:0',intent.withdraw.data]]:[])]);
 const rs=w.get(5n);assert.equal(rs.major,5);assert.equal(rs.children.length,2*expected.size);const redeemers=new Map(),budgets=[];let mem=0n,steps=0n;
 for(let j=0;j<rs.children.length;j+=2){const k=arr(rs.children[j]),v=arr(rs.children[j+1]);assert.equal(k.length,2);assert.equal(v.length,2);const purpose=natural(k[0]),i=natural(k[1]),id=`${purpose}:${i}`;assert.ok(expected.has(id),'Redeemer duplicado o ajeno');assert.deepEqual(plutus(v[0]),normal(expected.get(id)));expected.delete(id);const ex=arr(v[1]);assert.equal(ex.length,2);const m=natural(ex[0]),s=natural(ex[1]);assert.ok(m>0n&&s>0n);mem+=m;steps+=s;budgets.push({id,mem:m,steps:s});redeemers.set([purpose,i],[null,[m,s]]);}
 assert.equal(expected.size,0);assert.equal(intent.witnessKeyHashes.length,1);assert.equal(intent.witnessKeyHashes[0],intent.payer);
 const signedUpperBytes=BigInt(top.raw.length)+107n,feeBreakdown=minimumDualFee(p,signedUpperBytes,mem,steps,referenceBytes);
 const marginBytes=BigInt(p.max_tx_size)-signedUpperBytes,marginMem=BigInt(p.max_tx_ex_mem)-mem,marginSteps=BigInt(p.max_tx_ex_steps)-steps,marginFee=fee-feeBreakdown.total;
 const issues=[];if(fee>intent.maxFee)issues.push('FEE_CAP');if(marginFee<0n)issues.push('FEE');if(marginBytes<reserves.reserveBytes)issues.push('SIZE_RESERVE');if(marginMem<reserves.reserveMem)issues.push('EX_MEM_RESERVE');if(marginSteps<reserves.reserveSteps)issues.push('EX_STEPS_RESERVE');
 for(const o of [...metrics.outputs,...(metrics.collateralReturn?[metrics.collateralReturn]:[])]){if(o.coin<o.minCoin)issues.push('MIN_ADA');if(BigInt(o.valueBytes)>BigInt(p.max_val_size))issues.push('VALUE_SIZE');}
 return {redeemers,result:{issues:[...new Set(issues)],bodyHash:metrics.bodyHash,scriptDataHash:metrics.scriptDataHash,unsignedBytes:top.raw.length,signedUpperBytes,referenceScriptBytes:referenceBytes,mem,steps,budgets,fee,feeBreakdown,marginFee,marginBytes,marginMem,marginSteps,change,collateralTotal:total,outputs:metrics.outputs,collateralReturn:metrics.collateralReturn}};
}
export async function auditAndAdmitMaintenance(input,{mesh,blake,timeAt,evaluateFinal}){
 // Copia privada antes del await: no confiar en objetos mutables del constructor.
 const x=structuredClone(input),{cbor,expectedIntentDigest,environment,costs,reserves}=x;
 limits(environment,reserves);assert.match(expectedIntentDigest,/^[0-9a-f]{64}$/);
 // D1 comparte derivación y transporte de observaciones; ninguna de sus partes
 // de construcción se usa como evidencia de la semántica del CBOR efectivo.
 const plan=prepareMaintenanceTransaction({...x,params:x.meshParams},mesh,blake,timeAt),intent=plan.intent;
 const intentDigest=orderIntentDigest(intent);assert.equal(intentDigest,expectedIntentDigest,'Intención autorizada distinta');
 const referenceBytes=intent.references.reduce((sum,r)=>sum+ledgerScriptBytes(x.scripts[r.role].script.code),0n);
 const {redeemers,result}=audit(cbor,intent,x.observed.target,plan.slots,environment,costs,referenceBytes,reserves,blake);
 const bindings={intentDigest,unsignedDigest:unsignedTransactionDigest(cbor),environmentDigest:admissionEnvironmentDigest(environment),v3CostVectorDigest:unsignedTransactionDigest(v3LanguageView(costs).toString('hex'))};
 let evaluation='NOT_RUN';if(!result.issues.length){const actions=await evaluateFinal(cbor,structuredClone(plan.options.knownUtxos));verifyFinalEvaluation({witness:new Map([[5n,redeemers]])},actions);evaluation='LOCAL_SUCCESS';}
 return {...bindings,...result,evaluation,status:result.issues.length?'TECHNICAL_REJECTED':'TECHNICAL_PRE_ADMITTED',reserves:{...reserves},signed:false,submitted:false,ledgerPhase1:false,deployable:false};
}
