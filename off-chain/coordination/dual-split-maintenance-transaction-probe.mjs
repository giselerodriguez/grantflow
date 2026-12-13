// FIX-004D1: traducción de intención de mantenimiento a partes Mesh.
// Sin provider, firma, envío, AE, GM ni imports de experiments.
import assert from 'node:assert/strict';
import {prepareSplitMaintenanceIntent} from './dual-split-maintenance-intent-probe.mjs';
const key=r=>`${r.txHash}#${r.outputIndex}`;
export function prepareSplitMaintenanceTransaction({observed,config,request,scripts,holders,slots,params},mesh,blake,timeAt){
 const intent=prepareSplitMaintenanceIntent(observed,config,request,blake);
 assert.ok(Number.isSafeInteger(slots.invalidBefore)&&Number.isSafeInteger(slots.invalidHereafter)&&slots.invalidBefore>=0&&slots.invalidBefore<slots.invalidHereafter,'Slots inválidos');
 assert.equal(BigInt(timeAt(slots.invalidBefore)),intent.txWindow.validFrom);assert.equal(BigInt(timeAt(slots.invalidHereafter)),intent.txWindow.validUntil);
 assert.ok(Array.isArray(holders)&&holders.length===intent.references.length,'Holders incompletos o adicionales');
 const holderByRef=new Map(holders.map(u=>[key(u.input),u]));assert.equal(holderByRef.size,holders.length);
 const refs=intent.references.map(r=>{
  const s=scripts[r.role],u=holderByRef.get(key(r.ref));assert.ok(s&&u,'Holder seleccionado no resuelto');assert.equal(s.hash,r.hash);assert.equal(s.script.version,'V3');assert.equal(mesh.resolveScriptHash(s.script.code,'V3'),r.hash);
  const code=mesh.resolveScriptRef(s.script);assert.equal(code,config[r.role+'ScriptRef']);assert.equal(u.output.scriptHash,r.hash);assert.equal(u.output.scriptRef,code);
  assert.ok(!u.output.plutusData&&!u.output.dataHash&&u.output.amount.length===1&&u.output.amount[0].unit==='lovelace'&&/^[1-9][0-9]*$/.test(u.output.amount[0].quantity)&&BigInt(u.output.amount[0].quantity)<=18446744073709551615n,'Holder fuera de perfil');
  return u;
 });
 const coreAddress=mesh.serializePlutusScript(scripts.custody.script,0),address=typeof coreAddress==='string'?coreAddress:coreAddress.address;
 assert.equal(mesh.deserializeAddress(address).scriptHash,intent.custody);
 const wallet=k=>mesh.serializeAddressObj(mesh.pubKeyAddress(k),0);
 const addr=h=>h.startsWith('70')?address:wallet(h.slice(2));
 const utxo=u=>({input:structuredClone(u.ref),output:{address:addr(u.address),amount:u.amount.map(a=>({unit:a.unit,quantity:String(a.quantity)})),...(u.datum?{plutusData:mesh.serializeData(u.datum.data,'Mesh')}:{})}});
 const target=utxo(observed.target),root=observed.root?utxo(observed.root):null,funding=utxo(observed.funding),collateral=utxo(observed.collateral);
 const changeAddress=wallet(intent.payer),parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),...(root?[mesh.referenceInput({utxo:root})]:[]),mesh.validity(slots),mesh.spend.plutus({utxo:target,script:{reference:refs[0].input},redeemer:{data:intent.spends[0].data}})];
 const outputs=intent.outputs.map(o=>({address:addr(o.address),value:Object.fromEntries(o.amount.map(a=>[a.unit,a.quantity])),data:o.datum.data}));
 for(const o of outputs){const part=mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}});assert.ok(o.value.lovelace>=BigInt(mesh.minCoin(part,params)),'MIN_ADA: requiere nueva propuesta de suplementos');parts.push(part);}
 for(const k of intent.requiredSigners)parts.push(mesh.guard.pubKey({keyHash:k}));
 if(intent.withdraw){const w=intent.withdraw;parts.push(mesh.withdrawal.plutus({rewardAddress:mesh.serializeRewardAddress(w.hash,true,0),amount:w.amount,script:{reference:refs[1].input},redeemer:{data:w.data}}));}
 return {intent,slots:{...slots},parts,options:{payer:{changeAddress,utxos:[funding]},topUpCollateral:false,knownUtxos:[target,...(root?[root]:[]),funding,collateral,...refs]},witnessKeyHashes:[...intent.witnessKeyHashes],status:'MAINTENANCE_PLAN_PREPARED',signed:false,submitted:false,ledgerPhase1:false,deployable:false};
}
