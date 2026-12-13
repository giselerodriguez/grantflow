import assert from 'node:assert/strict';
import {decode} from './preprod-cofunding-audit.mjs';
import {minimumCoin} from './modular-publication-audit.mjs';
import {measureDualCbor,ledgerScriptBytes} from '../../coordination/dual-cbor-metrics.mjs';
import {minimumDualFee} from '../../coordination/dual-ledger-admission.mjs';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
export async function auditRegistration({role,scripts,mesh,offline,chain,raw,params,costs,major,blake,emit}){
 assert.ok(['specialist','maintenance'].includes(role));const script=scripts[role];
 const payer='33'.repeat(28),address=mesh.serializeAddressObj(mesh.pubKeyAddress(payer),0),addressBytes=Buffer.from('60'+payer,'hex');
 const utxo=(n,coin)=>({input:{txHash:n.toString(16).padStart(64,'0'),outputIndex:0},output:{address,amount:[{unit:'lovelace',quantity:String(coin)}]}});
 const funding=utxo(403,500000000n),collateral=utxo(404,20000000n);
 const referenceCoin=minimumCoin(value=>mesh.output({address,value,scriptRef:script.script}),mesh.minCoin,chain.params);
 const holder=utxo(405,referenceCoin);holder.output.scriptHash=script.hash;holder.output.scriptRef=mesh.resolveScriptRef(script.script);
 const deposit=BigInt(raw.key_deposit),rewardAddress=mesh.serializeRewardAddress(script.hash,true,0);
 const cert=mesh.certificate.stakeRegistration({stake:rewardAddress,deposit,witness:{plutus:{reference:holder.input},redeemer:{data:mesh.mConStr0([])}}});
 const known=[funding,collateral,holder];const built=await offline.build([mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),cert],{payer:{changeAddress:address,utxos:[funding]},knownUtxos:known,topUpCollateral:false});
 const t=decode(built.tx),b=t.body,w=t.witness,refData=r=>[Buffer.from(r.txHash,'hex'),BigInt(r.outputIndex)];
 const required=[0n,1n,2n,4n,11n,13n,18n];assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>[...required,15n,16n,17n].includes(k)));
 if(b.has(15n))assert.equal(b.get(15n),0n);
 assert.deepEqual(b.get(0n),[refData(funding.input)]);assert.deepEqual(b.get(13n),[refData(collateral.input)]);assert.deepEqual(b.get(18n),[refData(holder.input)]);
 assert.deepEqual(b.get(4n),[[7n,[1n,Buffer.from(script.hash,'hex')],deposit]]);
 assert.deepEqual([...w.keys()],[5n]);const rs=w.get(5n);assert.equal(rs.size,1);const [[pointer,[datum,[mem,steps]]]]=[...rs];assert.deepEqual(pointer,[2n,0n]);assert.deepEqual(datum,{tag:121n,value:[]});assert.ok(mem>0n&&steps>0n);
 const fee=BigInt(built.fee);assert.equal(b.get(2n),fee);assert.equal(blake(t.bodyBytes),built.txHash);
 const ordinary=o=>{const v=o instanceof Map?[o.get(0n),o.get(1n)]:o;assert.equal(o instanceof Map?o.size:o.length,2);assert.deepEqual(v[0],addressBytes);assert.ok(typeof v[1]==='bigint'&&v[1]>0n);return v[1];};
 assert.equal(b.get(1n).length,1);const change=ordinary(b.get(1n)[0]);assert.equal(change+fee+deposit,500000000n);
 const total=b.get(17n)??20000000n;assert.ok(total>0n&&total<=20000000n&&total*100n>=fee*BigInt(raw.collateral_percent));if(b.has(16n)){assert.ok(b.has(17n));assert.equal(ordinary(b.get(16n))+total,20000000n);}else assert.equal(total,20000000n);
 const metrics=measureDualCbor(built.tx,BigInt(params.coins_per_utxo_size),costs,blake);assert.equal(metrics.bodyHash,built.txHash);for(const o of [...metrics.outputs,...(metrics.collateralReturn?[metrics.collateralReturn]:[])]){assert.ok(o.coin>=o.minCoin&&o.valueBytes<=Number(params.max_val_size));}
 const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(known);const ev=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major);const actions=await ev.evaluateTx(built.tx,known,[]);
 assert.equal(actions.length,1);const [a]=actions;assert.equal(a.tag,'CERT');assert.equal(a.index,0);for(const [n,limit] of [[a.budget.mem,mem],[a.budget.steps,steps]]){assert.ok(typeof n==='bigint'||Number.isSafeInteger(n));assert.ok(BigInt(n)>0n&&BigInt(n)<=limit);}
 const signed=BigInt(t.bytes)+107n,refs=ledgerScriptBytes(script.script.code),min=minimumDualFee(params,signed,mem,steps,refs);assert.ok(signed<=BigInt(params.max_tx_size)&&mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps)&&fee>=min.total);
 emit('PASS REGISTRO POR REFERENCIA SINTETICO',{role,hash:script.hash,tx_hash:built.txHash,unsigned_bytes:t.bytes,signed_upper_bytes:signed,mem,steps,reference_script_bytes:refs,fee_lovelace:fee,fee_breakdown:min,fee_margin:fee-min.total,reference_deposit:referenceCoin,stake_deposit:deposit,change_lovelace:change,script_data_hash:metrics.scriptDataHash,signed:false,submitted:false,ledger_phase1:false});
}
