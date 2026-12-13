// ARCH-B3B: auditor experimental CBOR exacto; reconstruye desde DTO P/C.
// D3: auditor de liquidación V2. Dependencias y observaciones internas confiables.
// Nunca admite partes Mesh, built.fee ni un plan suministrado por el cliente.
import assert from 'node:assert/strict';
import {prepareSplitSettlementTransaction} from './dual-split-transaction-probe.mjs';
import {cborSpans,measureDualCbor,ledgerScriptBytes,v3LanguageView} from './dual-cbor-metrics.mjs';
import {natural,bytes,arr,set,map,imap,refKey,compareRef,refs,plutus,normal,protectedOutput,ordinary} from './dual-cbor-semantics.mjs';
import {minimumDualFee,verifyFinalEvaluation} from './dual-ledger-admission.mjs';
import {admitSplitSettlement,orderIntentDigest,unsignedTransactionDigest,admissionEnvironmentDigest} from './dual-split-admission-probe.mjs';
const lovelace=o=>o.amount.find(a=>a.unit==='lovelace').quantity;
function audit(cbor,plan,observed,receipt,env,costs,refBytes,blake){
 const i=plan.intent,p=env.parameters;
 assert.equal(env.networkMagic,1);assert.ok([9,10,11].includes(env.protocolMajor));
 assert.ok(cbor.length/2<=Number(p.max_tx_size),'Tamaño unsigned excedido');
 const metrics=measureDualCbor(cbor,BigInt(p.coins_per_utxo_size),costs,blake),top=cborSpans(cbor),b=imap(top.children[0]),w=imap(top.children[1]);
 const required=[0n,1n,2n,3n,5n,8n,9n,11n,13n,14n,18n];
 assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>required.includes(k)||[15n,16n,17n].includes(k)),'Campos inesperados');
 if(b.has(15n))assert.equal(natural(b.get(15n)),0n);
 const ins=refs(b.get(0n),[i.funding.ref,...i.spends.map(s=>s.ref)]);
 assert.deepEqual(ins,[...ins].sort(compareRef),'Orden inputs no canónico');
 refs(b.get(13n),[i.collateral.ref]);refs(b.get(18n),[i.rootRef,...i.references.map(r=>r.ref)]);
 assert.equal(natural(b.get(8n)),BigInt(i.slots.invalidBefore));assert.equal(natural(b.get(3n)),BigInt(i.slots.invalidHereafter));
 assert.deepEqual(set(b.get(14n)).map(bytes).sort(),i.requiredSigners);
 const withdrawal=map(b.get(5n),bytes,1);assert.equal(withdrawal.size,1);assert.equal(natural(withdrawal.get('f0'+i.references[2].hash)),0n);
 const policies=map(b.get(9n),bytes,1);assert.equal(policies.size,1);const tokens=map(policies.get(i.policy),bytes,1);assert.equal(tokens.size,1);assert.equal(natural(tokens.get(i.receiptToken)),1n);
 const fee=natural(b.get(2n));assert.ok(fee>0n);const change=i.funding.coin-i.receiptDeposit-fee;assert.ok(change>0n,'Cambio insuficiente');
 const outs=arr(b.get(1n));assert.equal(outs.length,i.outputs.length+1);i.outputs.forEach((o,j)=>protectedOutput(outs[j],o));ordinary(outs.at(-1),'60'+i.payer,change);
 // Contraste global independiente: sólo el NFT de recibo puede emitirse.
 const byRef=new Map([...observed.financial,receipt.predecessor].map(u=>[refKey(u.ref),u]));const consumed=i.spends.map(s=>byRef.get(refKey(s.ref)));assert.ok(consumed.every(Boolean));
 assert.equal(metrics.outputs.reduce((sum,o)=>sum+o.coin,0n)+fee,consumed.reduce((sum,o)=>sum+lovelace(o),i.funding.coin),'Conservación ADA');
 const assets=os=>{const m=new Map();for(const o of os)for(const a of o.amount)if(a.unit!=='lovelace')m.set(a.unit,(m.get(a.unit)??0n)+a.quantity);return m;};
 const before=assets(consumed);before.set(i.policy+i.receiptToken,1n);assert.deepEqual(assets(i.outputs),before,'Conservación NFT');
 const total=b.has(17n)?natural(b.get(17n)):i.collateral.coin;assert.ok(total>0n&&total<=i.collateral.coin);
 if(b.has(16n)){assert.ok(b.has(17n)&&total<i.collateral.coin);ordinary(b.get(16n),'60'+i.payer,i.collateral.coin-total);}else assert.equal(total,i.collateral.coin);
 const inputIndex=new Map(ins.map((key,index)=>[key,index])),spendByKey=new Map(i.spends.map(s=>[refKey(s.ref),s]));
 const expected=new Map(i.spends.map(s=>[`0:${inputIndex.get(refKey(s.ref))}`,s.data]));expected.set('1:0',i.mint.data);expected.set('3:0',i.withdraw.data);
 const rs=w.get(5n);assert.equal(rs.major,5);assert.equal(rs.children.length,2*expected.size);const redeemers=new Map(),budgets=[];let mem=0n,steps=0n;
 for(let j=0;j<rs.children.length;j+=2){const k=arr(rs.children[j]),v=arr(rs.children[j+1]);assert.equal(k.length,2);assert.equal(v.length,2);const purpose=natural(k[0]),index=natural(k[1]),id=`${purpose}:${index}`;assert.ok(expected.has(id),'Redeemer duplicado o ajeno');assert.deepEqual(plutus(v[0]),normal(expected.get(id)));expected.delete(id);const ex=arr(v[1]);assert.equal(ex.length,2);const m=natural(ex[0]),s=natural(ex[1]);assert.ok(m>0n&&s>0n);mem+=m;steps+=s;budgets.push({id,mem:m,steps:s});redeemers.set([purpose,index],[null,[m,s]]);}
 assert.equal(expected.size,0);
 const signedUpperBytes=BigInt(top.raw.length)+6n+101n*BigInt(plan.witnessKeyHashes.length),feeBreakdown=minimumDualFee(p,signedUpperBytes,mem,steps,refBytes);
 const evidence={intentDigest:orderIntentDigest(i),unsignedDigest:unsignedTransactionDigest(cbor),environmentDigest:admissionEnvironmentDigest(env),bodyHash:metrics.bodyHash,evaluation:'NOT_RUN',semanticAudit:true,witnessMode:'VKEY_ONLY_CANONICAL',witnessKeyHashes:plan.witnessKeyHashes,fundingRefs:[i.funding.ref],referenceRefs:[i.rootRef,...i.references.map(r=>r.ref)],budgets:budgets.map(x=>{const [tag,index]=x.id.split(':').map(Number);return {purpose:tag===0?'spend':tag===1?'mint':'withdraw',ref:tag===0?spendByKey.get(ins[index]).ref:null,mem:x.mem,steps:x.steps};}),outputs:metrics.outputs,fee,minimumFee:feeBreakdown.total,referenceScriptBytes:refBytes,collateral:{inputs:[{ref:i.collateral.ref,coin:i.collateral.coin}],total,return:metrics.collateralReturn}};
 return {evidence,redeemers,budgets,feeBreakdown,metrics,change};
}
export async function auditAndAdmitSplitSettlement(input,{mesh,blake,timeAt,evaluateFinal}){
 const x=structuredClone(input),{cbor,expectedIntentDigest,environment,costs,reserves}=x;
 assert.match(expectedIntentDigest,/^[0-9a-f]{64}$/);
 const plan=prepareSplitSettlementTransaction(x,mesh,blake,timeAt);assert.equal(orderIntentDigest(plan.intent),expectedIntentDigest,'Intención autorizada distinta');
 const refBytes=ledgerScriptBytes(x.scripts.policy.script.code)+ledgerScriptBytes(x.scripts.custody.script.code)+ledgerScriptBytes(x.scripts.settlement.script.code);
 const a=audit(cbor,plan,x.observed,x.receipt,environment,costs,refBytes,blake);
 let verdict=admitSplitSettlement(plan.intent,cbor,a.evidence,environment,reserves);
 if(verdict.status==='TECHNICAL_READY_FOR_EVALUATION'){
  const actions=await evaluateFinal(cbor,structuredClone(plan.options.knownUtxos));verifyFinalEvaluation({witness:new Map([[5n,a.redeemers]])},actions);
  a.evidence.evaluation='LOCAL_SUCCESS';verdict=admitSplitSettlement(plan.intent,cbor,a.evidence,environment,reserves);
 }
 return {...verdict,evaluation:a.evidence.evaluation,v3CostVectorDigest:unsignedTransactionDigest(v3LanguageView(costs).toString('hex')),scriptDataHash:a.metrics.scriptDataHash,referenceScriptBytes:refBytes,feeBreakdown:a.feeBreakdown,marginFee:a.evidence.fee-a.evidence.minimumFee,budgets:a.budgets,outputs:a.metrics.outputs,collateralReturn:a.metrics.collateralReturn,change:a.change};
}
