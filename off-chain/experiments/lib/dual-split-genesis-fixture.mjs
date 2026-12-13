// ARCH-B3A: expected effects only; no transformation of a real Transaction.
import assert from 'node:assert/strict';
import {con} from '../../coordination/linked-settlement-builder.mjs';
import {genesisIntent} from './dual-lifecycle-genesis-fixture.mjs';
import {minimumCoin} from './modular-publication-audit.mjs';
export function splitGenesisIntent(scripts,window,slots,blake){
 const {policy,custody,issuance,settlement,maintenance}=scripts;
 const hashes=[policy,custody,issuance,settlement,maintenance].map(s=>s?.hash);
 assert.ok(hashes.every(h=>typeof h==='string'&&/^[0-9a-f]{56}$/.test(h))&&new Set(hashes).size===5,'Identidades P/C/I/S/M invalidas');
 // The historical intent is a pure economic fixture, not an actual transaction.
 const i=genesisIntent({core:policy,maintenance:issuance},window,slots,blake);
 return {...i,custody:custody.hash,outputs:i.outputs.map(o=>({...o,address:'70'+custody.hash})),mint:con(0,i.mint.fields),withdraw:con(0,[i.policy,custody.hash,con(0,[i.manifest.seed.txHash,BigInt(i.manifest.seed.outputIndex)]),i.manifest.agreementHash,i.manifestHash])};
}
export function prepareSplitGenesis(scripts,window,slots,mesh,blake,params){
 const i=splitGenesisIntent(scripts,window,slots,blake),wallet=mesh.serializeAddressObj(mesh.pubKeyAddress(i.payer),0);
 const raw=mesh.serializePlutusScript(scripts.custody.script,0),address=typeof raw==='string'?raw:raw.address;
 assert.equal(mesh.deserializeAddress(address).scriptHash,i.custody);
 const utxo=(input,coin)=>({input,output:{address:wallet,amount:[{unit:'lovelace',quantity:String(coin)}]}});
 const funding=utxo(i.funding.ref,i.funding.coin),collateral=utxo(i.collateral.ref,i.collateral.coin);
 const holders=[scripts.policy,scripts.issuance].map((s,j)=>{assert.equal(mesh.resolveScriptHash(s.script.code,'V3'),s.hash);const coin=minimumCoin(value=>mesh.output({address:wallet,value,scriptRef:s.script}),mesh.minCoin,params),u=utxo(i.references[j],coin);u.output.scriptHash=s.hash;u.output.scriptRef=mesh.resolveScriptRef(s.script);return u;});
 const parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),mesh.validity(slots)];
 for(const o of i.outputs){const part=mesh.output({address,value:Object.fromEntries(o.amount.map(a=>[a.unit,a.quantity])),datum:o.datum});assert.ok(o.amount[0].quantity>=BigInt(mesh.minCoin(part,params)),'Deposito genesis insuficiente');parts.push(part);}
 for(const keyHash of i.signers)parts.push(mesh.guard.pubKey({keyHash}));
 parts.push(mesh.mint.plutus({script:{reference:holders[0].input},policyId:i.policy,redeemer:{data:i.mint},assets:Object.fromEntries(i.tokens.map(t=>[t,1n]))}),mesh.withdrawal.plutus({rewardAddress:mesh.serializeRewardAddress(i.lifecycle,true,0),amount:0n,script:{reference:holders[1].input},redeemer:{data:i.withdraw}}));
 return {intent:i,parts,options:{payer:{changeAddress:wallet,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding,collateral,...holders]}};
}
