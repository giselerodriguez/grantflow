// Sonda sintética, no API de custodia. Los scripts vienen de modularScripts
// (blueprint verificado, parámetros fijos del laboratorio).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {composeLinkedSettlement,con,dataRef} from '../../coordination/linked-settlement-builder.mjs';

const key=r=>`${r.txHash}#${r.outputIndex}`;
export function probeContext(input,mesh,scripts){
 assert.equal(input.networkMagic,1);
 assert.equal(input.seed.txHash,(100).toString(16).padStart(64,'0'));
 assert.equal(input.seed.outputIndex,0);
 assert.equal(input.opener,'11'.repeat(28));
 assert.equal(input.agreementHash,'55'.repeat(32));
 assert.equal(createHash('sha256').update(input.blueprintBytes).digest('hex'),input.expectedBlueprintSha256);
 assert.equal(scripts.blueprintSha256,input.expectedBlueprintSha256,'Scripts de otro blueprint');
 const {core,specialist}=scripts;
 for(const item of [core,specialist]){
  assert.equal(item.script.version,'V3');assert.match(item.hash,/^[0-9a-f]{56}$/);
  assert.equal(mesh.resolveScriptHash(item.script.code,'V3'),item.hash);
 }
 assert.notEqual(core.hash,specialist.hash);
 const x=mesh.serializePlutusScript(core.script,0),address=typeof x==='string'?x:x.address;
 assert.ok(address.startsWith('addr_test1'));assert.equal(mesh.deserializeAddress(address).scriptHash,core.hash);
 return {policy:core.hash,script:core.script,address,agreementHash:input.agreementHash};
}
export function prepareModularProbe(input,mesh,codec,scripts){
 const c=probeContext(input,mesh,scripts),specialist=scripts.specialist,holder=input.specialistReference;
 assert.match(holder?.input?.txHash??'',/^[0-9a-f]{64}$/);
 assert.ok(Number.isInteger(holder.input.outputIndex)&&holder.input.outputIndex>=0&&holder.input.outputIndex<=65535);
 const all=[input.root,...input.agreements,...input.commitments,...input.needs,input.predecessor,input.funding,input.collateral,input.referenceScript];
 assert.ok(all.every(u=>key(u.input)!==key(holder.input)),'Referencia especialista solapada');
 assert.equal(holder.output.scriptHash,specialist.hash);
 assert.equal(holder.output.scriptRef,mesh.resolveScriptRef(specialist.script));
 const plan=composeLinkedSettlement(input,mesh,codec,c);
 const anchors=plan.expected.spends.filter(x=>x.data.alternative===10);assert.equal(anchors.length,1);
 const data=con(0,[c.policy,dataRef(anchors[0].ref),c.agreementHash]);
 const rewardAddress=mesh.serializeRewardAddress(specialist.hash,true,0);
 // El destino explícito permite al SDK resolver la credencial de un script
 // referenciado. El auditor exige exactamente una retirada cero de ese hash.
 const part=mesh.withdrawal.plutus({rewardAddress,amount:0n,script:{reference:holder.input},redeemer:{data}});
 return {...plan,parts:[...plan.parts,part],options:{...plan.options,knownUtxos:[...plan.options.knownUtxos,holder]},
  expected:{...plan.expected,withdrawal:{hash:specialist.hash,ref:holder.input,data,rewardAddress}}};
}
