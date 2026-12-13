// FIX-005B2B: laboratorio sintético, no constructor de producto.
import assert from 'node:assert/strict';
import {con} from '../../coordination/linked-settlement-builder.mjs';
import {encodeDualProject,encodeDualOrderNode} from '../../coordination/dual-ledger-data.mjs';
import {encodeOwnedRoot} from '../../coordination/dual-owned-data.mjs';
import {encodeLifecycleManifest,lifecycleManifestHash,lifecycleSentinels} from '../../coordination/dual-lifecycle-identity.mjs';
import {minimumCoin} from './modular-publication-audit.mjs';
export const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
export const genesisManifest=()=>({version:1n,seed:ref(100),agreementHash:'55'.repeat(32),opener:'bb'.repeat(28),agreementIssuer:'ee'.repeat(28),needIssuer:'ee'.repeat(28),agreementReviser:'ee'.repeat(28),authorizationAuthority:'ee'.repeat(28),rateAuthority:'ee'.repeat(28),earlyCloser:null});
const ascii=s=>Buffer.from(s,'ascii').toString('hex');
const rec=(...f)=>con(0,f);
export function genesisIntent(scripts,window,slots,blake){
 const policy=scripts.core.hash,lifecycle=scripts.maintenance.hash;
 assert.ok([policy,lifecycle].every(h=>/^[0-9a-f]{56}$/.test(h))&&policy!==lifecycle);
 const manifest=genesisManifest(),manifestHash=lifecycleManifestHash(manifest,blake),payer='cc'.repeat(28),owner='dd'.repeat(28),coin=10000000n;
 const w={validFrom:window.validFrom-1000n,validUntil:window.validUntil+1000n};
 const root={projectPolicy:policy,phase:'Open',version:1n,agreementHash:manifest.agreementHash,liveCommitments:0n,currency:ascii('USD'),Q:10n,p:7n,q:10n,rateVersion:1n,rateEvidence:manifest.agreementHash,orderAuthority:manifest.authorizationAuthority,authorityEvidence:manifest.agreementHash,rulesEvidence:manifest.agreementHash,projectWindow:w,rateWindow:w,authorityWindow:w,rulesWindow:w,technicalDeposit:coin};
 const empty=rec(con(1,[]),con(1,[])),deposit=()=>rec(coin,owner);
 const tokens=[ascii('PROJECT'),lifecycleSentinels.agreement,lifecycleSentinels.need,ascii('DUAL_ORDERS')];
 const datums=[encodeOwnedRoot(root,owner),rec(policy,con(0,[]),empty,coin,owner),rec(policy,con(1,[]),empty,coin,owner),encodeDualOrderNode({projectPolicy:policy,key:null,nextKey:null,receipt:null,technicalDeposit:coin,depositOwner:owner})];
 const outputs=tokens.map((token,j)=>({address:'70'+policy,amount:[{unit:'lovelace',quantity:coin},{unit:policy+token,quantity:1n}],datum:{type:'inline',data:datums[j]}}));
 return {policy,lifecycle,manifestHash,manifest,payer,owner,root,slots:{...slots},tokens,outputs,deposit:4n*coin,signers:[...new Set([manifest.opener,payer,owner,root.orderAuthority])].sort(),funding:{ref:manifest.seed,coin:500000000n},collateral:{ref:ref(101),coin:100000000n},references:[ref(102),ref(103)],maxFee:10000000n,mint:con(1,[rec(encodeLifecycleManifest(manifest),encodeDualProject(root),owner,deposit(),deposit(),deposit())]),withdraw:con(1,[policy,rec(manifest.seed.txHash,BigInt(manifest.seed.outputIndex)),manifest.agreementHash,manifestHash])};
}
export function prepareGenesis(scripts,window,slots,mesh,blake,params){
 const i=genesisIntent(scripts,window,slots,blake),wallet=mesh.serializeAddressObj(mesh.pubKeyAddress(i.payer),0),raw=mesh.serializePlutusScript(scripts.core.script,0),address=typeof raw==='string'?raw:raw.address;
 assert.equal(mesh.deserializeAddress(address).scriptHash,i.policy);
 const utxo=(input,coin)=>({input,output:{address:wallet,amount:[{unit:'lovelace',quantity:String(coin)}]}});
 const funding=utxo(i.funding.ref,i.funding.coin),collateral=utxo(i.collateral.ref,i.collateral.coin);
 const holders=[scripts.core,scripts.maintenance].map((s,j)=>{assert.equal(mesh.resolveScriptHash(s.script.code,'V3'),s.hash);const coin=minimumCoin(value=>mesh.output({address:wallet,value,scriptRef:s.script}),mesh.minCoin,params),u=utxo(i.references[j],coin);u.output.scriptHash=s.hash;u.output.scriptRef=mesh.resolveScriptRef(s.script);return u;});
 const parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),mesh.validity(slots)];
 for(const o of i.outputs){const part=mesh.output({address,value:Object.fromEntries(o.amount.map(a=>[a.unit,a.quantity])),datum:o.datum});assert.ok(o.amount[0].quantity>=BigInt(mesh.minCoin(part,params)),'Depósito genesis insuficiente');parts.push(part);}
 for(const keyHash of i.signers)parts.push(mesh.guard.pubKey({keyHash}));
 parts.push(mesh.mint.plutus({script:{reference:holders[0].input},policyId:i.policy,redeemer:{data:i.mint},assets:Object.fromEntries(i.tokens.map(t=>[t,1n]))}),mesh.withdrawal.plutus({rewardAddress:mesh.serializeRewardAddress(i.lifecycle,true,0),amount:0n,script:{reference:holders[1].input},redeemer:{data:i.withdraw}}));
 return {intent:i,parts,options:{payer:{changeAddress:wallet,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding,collateral,...holders]}};
}
