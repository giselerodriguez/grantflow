// FIX-004C2. Top-up de cinco estados, un Spend y un aportante.
import assert from 'node:assert/strict';
import {ownedFixture} from './dual-owned-fixture.mjs';
import {selectReference} from '../../coordination/dual-infrastructure.mjs';
import {stateTopup} from '../../coordination/dual-state-maintenance.mjs';
import {decodeOwnedFinancial} from '../../coordination/dual-owned-data.mjs';
import {decodeDualOrderNode} from '../../coordination/dual-ledger-data.mjs';
const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
export function prepareStateFixture(scripts,kind,window,slots,mesh,blake,params){
 const {f}=ownedFixture(scripts.core.hash,'single',window,blake),policy=scripts.core.hash;
 const raw=mesh.serializePlutusScript(scripts.core.script,0),address=typeof raw==='string'?raw:raw.address;
 const payer=f.payer,changeAddress=mesh.serializeAddressObj(mesh.pubKeyAddress(payer),0);
 const source=kind==='root'?f.root:kind==='sentinel'?{...f.after.at(-2),ref:ref(84)}:kind==='receipt'?{...f.after.at(-1),ref:ref(83)}:f.before.slice(0,-1).find(s=>decodeOwnedFinancial(s.data).financial.kind===kind);
 assert.ok(source&&source.ref); // Receipt fixture: no prueba de procedencia.
 // El registro histórico usa al payer como titular; aquí se separan ambos.
 let data=source.data;
 if(['sentinel','receipt'].includes(kind)){const n=decodeDualOrderNode(data);assert.equal(n.key===null,kind==='sentinel');data={...data,fields:[...data.fields.slice(0,4),'64'.repeat(28)]};}
 const utxo=(r,a,n,token,d)=>({input:r,output:{address:a,amount:[{unit:'lovelace',quantity:String(n)},...(token?[{unit:policy+token,quantity:'1'}]:[])],...(d?{plutusData:mesh.serializeData(d,'Mesh')}:{})}});
 const effect=stateTopup(data,kind,payer,2000000n,policy);
 assert.notEqual(effect.depositOwner,payer);assert.equal(effect.depositBefore,source.coin);
 const commitment=utxo(source.ref,address,source.coin,source.token,data),root=kind==='root'?null:utxo(f.root.ref,address,f.root.coin,f.root.token,f.root.data);
 const funding=utxo(ref(80),changeAddress,500000000n),collateral=utxo(ref(81),changeAddress,100000000n),holder=utxo(ref(82),changeAddress,100000000n);
 holder.output.scriptHash=policy;holder.output.scriptRef=mesh.resolveScriptRef(scripts.core.script);
 // Simular desaparición de un holder y reconstrucción con otro de idéntico código.
 const expected={hash:policy,scriptRef:holder.output.scriptRef,networkMagic:1};
 const old={ref:holder.input,scriptHash:policy,scriptRef:holder.output.scriptRef,networkMagic:1,unspent:kind!=='receipt'};
 const observations=kind==='receipt'?[old,{...old,ref:ref(92),unspent:true}]:[old];
 const selected=selectReference(expected,observations);assert.equal(selected.status,'REFERENCE_AVAILABLE');holder.input=selected.ref;
 const outputs=[{address,value:{lovelace:effect.successorCoin,[policy+source.token]:1n},data:effect.successor}];
 const output=mesh.output({address,value:outputs[0].value,datum:{type:'inline',data:effect.successor}});
 assert.ok(effect.successorCoin>=BigInt(mesh.minCoin(output,params)));
 const parts=[mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),...(root?[mesh.referenceInput({utxo:root})]:[]),mesh.validity(slots),mesh.spend.plutus({utxo:commitment,script:{reference:holder.input},redeemer:{data:effect.redeemer}}),output,mesh.guard.pubKey({keyHash:payer})];
 return {effect,outputs,payer,changeAddress,commitment,root,funding,collateral,holder,slots,policy,parts,options:{payer:{changeAddress,utxos:[funding]},topUpCollateral:false,knownUtxos:[commitment,...(root?[root]:[]),funding,collateral,holder]},sponsored:true,depositBefore:effect.depositBefore,balanceBefore:0n};
}
