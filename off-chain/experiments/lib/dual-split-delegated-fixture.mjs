import assert from 'node:assert/strict';
import {prepareSplitStateFixture} from './dual-split-state-fixture.mjs';
import {con} from '../../coordination/linked-settlement-builder.mjs';
export function prepareSplitDelegatedFixture(scripts,kind,window,slots,mesh,blake,params){
 const p=prepareSplitStateFixture(scripts,kind,window,slots,mesh,blake,params);
 assert.notEqual(scripts.maintenance.hash,scripts.settlement.hash);
 assert.notEqual(scripts.maintenance.hash,scripts.custody.hash);
 const holder={input:{txHash:'5e'.padStart(64,'0'),outputIndex:0},output:{address:p.changeAddress,amount:[{unit:'lovelace',quantity:'100000000'}],scriptHash:scripts.maintenance.hash,scriptRef:mesh.resolveScriptRef(scripts.maintenance.script)}};
 const target=p.commitment.input;
 const data=con(0,[p.policy,scripts.custody.hash,con(0,[target.txHash,BigInt(target.outputIndex)]),'55'.repeat(32)]);
 const rewardAddress=mesh.serializeRewardAddress(scripts.maintenance.hash,true,0);
 p.parts.push(mesh.withdrawal.plutus({rewardAddress,amount:0n,script:{reference:holder.input},redeemer:{data}}));
 p.options.knownUtxos.push(holder);
 return {...p,delegation:{holder,data,hash:scripts.maintenance.hash,rewardAddress}};
}
