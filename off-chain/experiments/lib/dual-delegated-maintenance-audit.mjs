import assert from 'node:assert/strict';
import {sponsoredChange} from '../../coordination/dual-maintenance-data.mjs';
import {fromCbor,normal} from './linked-cbor-audit.mjs';
const key=r=>`${r.txHash}#${r.outputIndex}`;
const keyDecoded=([h,i])=>`${h.toString('hex')}#${i}`;
export function auditDelegatedMaintenance(t,built,p,params,{blake,decodeData,addressBytes}){
 const b=t.body,w=t.witness;
 assert.ok(p.delegation);
 const required=[5n,0n,1n,2n,3n,8n,11n,13n,18n,...(p.sponsored?[14n]:[])];
 assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>[...required,14n,15n,16n,17n].includes(k)),'Campos inesperados de refund/topup');
 if(b.has(15n))assert.equal(b.get(15n),0n);
 assert.deepEqual((b.get(14n)??[]).map(k=>k.toString('hex')),p.sponsored?[p.payer]:[]);
 assert.deepEqual(b.get(5n),new Map([[Buffer.from('f0'+p.delegation.hash,'hex'),0n]]));
 assert.deepEqual(b.get(0n).map(keyDecoded).sort(),[key(p.commitment.input),key(p.funding.input)].sort());
 assert.deepEqual(b.get(18n).map(keyDecoded).sort(),[...(p.root?[key(p.root.input)]:[]),key(p.holder.input),key(p.delegation.holder.input)].sort());
 assert.deepEqual(b.get(13n).map(keyDecoded),[key(p.collateral.input)]);
 assert.equal(b.get(3n),BigInt(p.slots.invalidHereafter));assert.equal(b.get(8n),BigInt(p.slots.invalidBefore));
 assert.equal(blake(t.bodyBytes),built.txHash);
 const fee=BigInt(built.fee);assert.equal(b.get(2n),fee);assert.ok(fee>0n);
 const change=sponsoredChange(BigInt(p.funding.output.amount[0].quantity),fee,p.effect.increase,p.effect.paymentSupplement);
 const ordinary=(o,address,amount)=>{const fields=o instanceof Map?[o.get(0n),o.get(1n)]:o;assert.equal(o instanceof Map?o.size:o.length,2);assert.deepEqual(fields,[addressBytes(address),amount]);};
 const outs=b.get(1n);assert.equal(outs.length,p.outputs.length+(change>0n?1:0));
 for(const [i,o] of p.outputs.entries()){
  const actual=outs[i];assert.ok(actual instanceof Map&&actual.size===3);assert.deepEqual(actual.get(0n),addressBytes(o.address));
  const nft=Object.keys(o.value).find(k=>k!=='lovelace'),coin=o.value.lovelace;
  assert.deepEqual(actual.get(1n),nft?[coin,new Map([[Buffer.from(p.policy,'hex'),new Map([[Buffer.from(nft.slice(56),'hex'),1n]])]])]:coin);
  const d=actual.get(2n);assert.equal(d[0],1n);assert.equal(d[1].tag,24n);assert.deepEqual(decodeData(d[1].value.toString('hex')),normal(o.data));
 }
 if(change>0n)ordinary(outs.at(-1),p.changeAddress,change);
 assert.ok(w instanceof Map&&w.size===1&&w.has(5n));const rs=w.get(5n);assert.ok(rs instanceof Map&&rs.size===2);
 const rows=[...rs];const spend=rows.find(([k])=>k[0]===0n),withdraw=rows.find(([k])=>k[0]===3n);
 assert.ok(spend&&withdraw);const [[,index],[data,[sm,ss]]]=spend;
 assert.equal(keyDecoded(b.get(0n)[Number(index)]),key(p.commitment.input));assert.deepEqual(fromCbor(data),normal(p.effect.redeemer));
 const [[,wi],[wd,[wm,ws]]]=withdraw;assert.equal(wi,0n);assert.deepEqual(fromCbor(wd),normal(p.delegation.data));
 for(const n of [sm,ss,wm,ws])assert.ok(n>0n);
 const mem=sm+wm,steps=ss+ws;assert.ok(mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps));
 const collateral=BigInt(p.collateral.output.amount[0].quantity),total=b.get(17n)??collateral;
 assert.ok(total>0n&&total<=collateral&&total*100n>=fee*BigInt(params.collateral_percent));
 if(b.has(16n)){assert.ok(b.has(17n));ordinary(b.get(16n),p.changeAddress,collateral-total);}else assert.equal(total,collateral);
 return {unsigned_bytes:t.bytes,fee_lovelace:fee,mem,steps,tx_hash:built.txHash,spend_index:index,change_lovelace:change,budgets:[{id:`0:${index}`,mem:sm,steps:ss},{id:"3:0",mem:wm,steps:ws}]};
}
