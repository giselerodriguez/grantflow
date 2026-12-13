// ARCH-B3B experimental. No provider, firma ni envio.
// F4D1: única traducción de intención canónica a partes Mesh. Sin provider ni firma.
// Las observaciones, instancia, scripts y UTxOs auxiliares proceden de un lector
// de confianza. La correspondencia local no demuestra inclusión ni disponibilidad.
import assert from 'node:assert/strict';
import {hashPreimage} from './linked-settlement-builder.mjs';
import {projectObservedOwnedDual,prepareObservedOwnedDualOrder} from './dual-split-order-probe.mjs';

// Perfil restringido de preimágenes de identidad Aiken, no codec CBOR general.
export function dualIdentityPreimage(d){
 if(Array.isArray(d))return d.length?'9f'+d.map(dualIdentityPreimage).join('')+'ff':'80';
 if(d&&typeof d==='object'){assert.ok([0,1].includes(d.alternative)&&Array.isArray(d.fields),'Constructor fuera de perfil');return (d.alternative===0?'d879':'d87a')+dualIdentityPreimage(d.fields);}
 return hashPreimage(d);
}
export function dualIdentityHash(blake){return d=>{const h=blake(Buffer.from(dualIdentityPreimage(d),'hex'));assert.match(h,/^[0-9a-f]{64}$/);return h;};}
export function projectSplitSettlementLedger(observed,config,blake){return projectObservedOwnedDual(observed,config,dualIdentityHash(blake));}
const key=r=>{assert.match(r.txHash,/^[0-9a-f]{64}$/);assert.ok(Number.isInteger(r.outputIndex)&&r.outputIndex>=0&&r.outputIndex<=65535);return `${r.txHash}#${r.outputIndex}`;};
const ada=u=>{assert.ok(Array.isArray(u.output.amount)&&u.output.amount.length===1&&u.output.amount[0].unit==='lovelace');const q=u.output.amount[0].quantity;assert.match(q,/^[1-9][0-9]*$/);assert.ok(BigInt(q)<=2n**64n-1n);return BigInt(q);};
export function prepareSplitSettlementTransaction(args,mesh,blake,timeAt){return prepare(args,mesh,blake,timeAt,true);}
function prepare({observed,config,proposal,receipt,scripts,funding,collateral,policyReference,custodyReference,specialistReference,slots,maxFee},mesh,blake,timeAt,owned){
 assert.equal(config.networkId,0,'F4D1 sólo Preprod/testnet');
 const order=prepareObservedOwnedDualOrder(observed,config,dualIdentityHash(blake),proposal,receipt);
 if(owned){assert.ok(typeof maxFee==='bigint'&&maxFee>0n&&maxFee<=2n**64n-1n,'FEE_CAP inválido');assert.deepEqual(Object.keys(scripts).sort(),['custody','policy','settlement'],'Sólo P, C y Settlement');}
 const intent=order;
 assert.equal(scripts.policy.hash,config.policy);assert.equal(scripts.custody.hash,config.custody);assert.equal(new Set(Object.values(scripts).map(s=>s.hash)).size,3);
 for(const [s,u] of [[scripts.policy,policyReference],[scripts.custody,custodyReference],[scripts.settlement,specialistReference]]){
  assert.match(s.hash,/^[0-9a-f]{56}$/);assert.equal(s.script.version,'V3');assert.equal(mesh.resolveScriptHash(s.script.code,'V3'),s.hash);
  assert.equal(u.output.scriptHash,s.hash);assert.deepEqual(u.output.scriptRef,mesh.resolveScriptRef(s.script));ada(u);
  assert.ok(!u.output.plutusData&&!u.output.dataHash,'Datum auxiliar inesperado');
 }
 const payer=funding.output.address,payerHash=mesh.deserializeAddress(payer).pubKeyHash;
 assert.match(payerHash,/^[0-9a-f]{56}$/);assert.equal(payer,mesh.serializeAddressObj(mesh.pubKeyAddress(payerHash),0),'Pagador no enterprise testnet');
 assert.equal(collateral.output.address,payer);ada(funding);ada(collateral);
 for(const u of [funding,collateral])assert.ok(!u.output.scriptRef&&!u.output.scriptHash&&!u.output.plutusData&&!u.output.dataHash,'Entrada auxiliar no ordinaria');
 assert.ok(Number.isSafeInteger(slots.invalidBefore)&&Number.isSafeInteger(slots.invalidHereafter)&&slots.invalidBefore>=0&&slots.invalidHereafter>slots.invalidBefore);
 assert.equal(BigInt(timeAt(slots.invalidBefore)),intent.txWindow.validFrom);assert.equal(BigInt(timeAt(slots.invalidHereafter)),intent.txWindow.validUntil);
 const addr=h=>{assert.match(h,/^[67]0[0-9a-f]{56}$/);if(h.startsWith('70')){assert.equal(h,'70'+config.custody);return typeof coreAddress==='string'?coreAddress:coreAddress.address;}return mesh.serializeAddressObj(mesh.pubKeyAddress(h.slice(2)),0);};
 const coreAddress=mesh.serializePlutusScript(scripts.custody.script,0);
 const encodeData=d=>mesh.serializeData(d,'Mesh');
 const state=u=>({input:u.ref,output:{address:addr(u.address),amount:u.amount.map(a=>({unit:a.unit,quantity:String(a.quantity)})),plutusData:encodeData(u.datum.data)}});
 const byRef=new Map([...observed.financial,receipt.predecessor].map(u=>[key(u.ref),u]));
 const root=state(observed.root),states=intent.spends.map(s=>state(byRef.get(key(s.ref))));
 const knownUtxos=[root,...states,funding,collateral,policyReference,custodyReference,specialistReference];
 const observedRefs=[observed.root,...observed.financial,receipt.predecessor].map(u=>key(u.ref));
 const allRefs=[...observedRefs,...[funding,collateral,policyReference,custodyReference,specialistReference].map(u=>key(u.input))];
 assert.equal(new Set(allRefs).size,allRefs.length,'Referencias solapadas');
 if(owned)Object.assign(intent,{maxFee,slots:{...slots},funding:{ref:{...funding.input},coin:ada(funding)},collateral:{ref:{...collateral.input},coin:ada(collateral)},payer:payerHash,references:[{role:'policy',hash:scripts.policy.hash,ref:{...policyReference.input}},{role:'custody',hash:scripts.custody.hash,ref:{...custodyReference.input}},{role:'settlement',hash:scripts.settlement.hash,ref:{...specialistReference.input}}]});
 const source={reference:custodyReference.input};
 const parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),mesh.referenceInput({utxo:root}),mesh.validity(slots)];
 for(const [i,s] of intent.spends.entries())parts.push(mesh.spend.plutus({utxo:states[i],script:source,redeemer:{data:s.data}}));
 const outputs=intent.outputs.map(o=>({address:addr(o.address),value:Object.fromEntries(o.amount.map(a=>[a.unit,a.quantity])),data:o.datum.data}));
 for(const o of outputs)parts.push(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}));
 for(const keyHash of intent.requiredSigners)parts.push(mesh.guard.pubKey({keyHash}));
 parts.push(mesh.mint.plutus({script:{reference:policyReference.input},policyId:intent.policy,redeemer:{data:intent.mint.data},assets:intent.mint.assets}));
 assert.equal(intent.withdraw.amount,0n);
 const rewardAddress=mesh.serializeRewardAddress(scripts.settlement.hash,true,0),withdrawal={hash:scripts.settlement.hash,ref:specialistReference.input,data:intent.withdraw.data,rewardAddress};
 parts.push(mesh.withdrawal.plutus({rewardAddress,amount:0n,script:{reference:withdrawal.ref},redeemer:{data:withdrawal.data}}));
 return {intent,policyId:intent.policy,parts,input:{root,funding,collateral,referenceScript:policyReference,changeAddress:payer,receiptDeposit:intent.receiptDeposit},expected:{spends:intent.spends,outputs,signers:intent.requiredSigners,mint:intent.mint.assets,mintRedeemer:intent.mint.data,withdrawal,validity:slots},options:{payer:{changeAddress:payer,utxos:[funding]},topUpCollateral:false,knownUtxos},witnessKeyHashes:[...new Set([...intent.requiredSigners,payerHash])].sort()};
}
