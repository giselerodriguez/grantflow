// Auditor de laboratorio: contraste CBOR del fixture, no prueba de procedencia.
import assert from 'node:assert/strict';
import {cborSpans,measureDualCbor} from '../../coordination/dual-cbor-metrics.mjs';
import {natural,bytes,arr,set,map,imap,refs,plutus,normal,protectedOutput,ordinary} from '../../coordination/dual-cbor-semantics.mjs';
import {minimumDualFee} from '../../coordination/dual-ledger-admission.mjs';
export function auditGenesis(cbor,i,p,costs,blake,refBytes){
 assert.ok(cbor.length/2<=Number(p.max_tx_size));
 const metrics=measureDualCbor(cbor,BigInt(p.coins_per_utxo_size),costs,blake),top=cborSpans(cbor),b=imap(top.children[0]),w=imap(top.children[1]);
 const required=[0n,1n,2n,3n,5n,8n,9n,11n,13n,14n,18n];assert.ok(required.every(k=>b.has(k))&&[...b.keys()].every(k=>required.includes(k)||[15n,16n,17n].includes(k)));
 if(b.has(15n))assert.equal(natural(b.get(15n)),0n);
 refs(b.get(0n),[i.funding.ref]);refs(b.get(13n),[i.collateral.ref]);refs(b.get(18n),i.references);
 assert.equal(natural(b.get(8n)),BigInt(i.slots.invalidBefore));assert.equal(natural(b.get(3n)),BigInt(i.slots.invalidHereafter));
 assert.deepEqual(set(b.get(14n)).map(bytes).sort(),i.signers);
 const wd=map(b.get(5n),bytes,1);assert.equal(wd.size,1);assert.equal(natural(wd.get('f0'+i.lifecycle)),0n);
 const policies=map(b.get(9n),bytes,1);assert.equal(policies.size,1);const tokens=map(policies.get(i.policy),bytes,4);assert.equal(tokens.size,4);for(const t of i.tokens)assert.equal(natural(tokens.get(t)),1n);
 const fee=natural(b.get(2n));assert.ok(fee>0n&&fee<=i.maxFee);const change=i.funding.coin-i.deposit-fee;assert.ok(change>0n);
 const outs=arr(b.get(1n));assert.equal(outs.length,5);i.outputs.forEach((o,j)=>protectedOutput(outs[j],o));ordinary(outs[4],'60'+i.payer,change);
 assert.equal(metrics.outputs.reduce((s,o)=>s+o.coin,0n)+fee,i.funding.coin);
 const total=b.has(17n)?natural(b.get(17n)):i.collateral.coin;assert.ok(total>0n&&total<=i.collateral.coin&&total*100n>=fee*BigInt(p.collateral_percent));
 if(b.has(16n)){assert.ok(b.has(17n)&&total<i.collateral.coin);ordinary(b.get(16n),'60'+i.payer,i.collateral.coin-total);}else assert.equal(total,i.collateral.coin);
 const expected=new Map([['1:0',i.mint],['3:0',i.withdraw]]),rs=w.get(5n),budgets=[];assert.equal(rs.major,5);assert.equal(rs.children.length,4);
 let mem=0n,steps=0n;
 for(let j=0;j<rs.children.length;j+=2){const k=arr(rs.children[j]),v=arr(rs.children[j+1]);assert.equal(k.length,2);assert.equal(v.length,2);const id=`${natural(k[0])}:${natural(k[1])}`;assert.ok(expected.has(id));assert.deepEqual(plutus(v[0]),normal(expected.get(id)));expected.delete(id);const ex=arr(v[1]);assert.equal(ex.length,2);const m=natural(ex[0]),s=natural(ex[1]);assert.ok(m>0n&&s>0n);mem+=m;steps+=s;budgets.push({id,mem:m,steps:s});}
 assert.equal(expected.size,0);const signedUpperBytes=BigInt(top.raw.length)+6n+101n*BigInt(i.signers.length);
 assert.ok(signedUpperBytes<=BigInt(p.max_tx_size)&&mem<=BigInt(p.max_tx_ex_mem)&&steps<=BigInt(p.max_tx_ex_steps));
 for(const o of [...metrics.outputs,...(metrics.collateralReturn?[metrics.collateralReturn]:[])])assert.ok(o.coin>=o.minCoin&&o.valueBytes<=Number(p.max_val_size));
 const feeBreakdown=minimumDualFee(p,signedUpperBytes,mem,steps,refBytes);assert.ok(fee>=feeBreakdown.total,'Fee genesis insuficiente');
 return {...metrics,unsignedBytes:top.raw.length,signedUpperBytes,mem,steps,budgets,fee,feeBreakdown,marginFee:fee-feeBreakdown.total,marginMem:BigInt(p.max_tx_ex_mem)-mem,marginSteps:BigInt(p.max_tx_ex_steps)-steps,marginBytes:BigInt(p.max_tx_size)-signedUpperBytes,referenceScriptBytes:refBytes,change,collateralTotal:total,technicalDeposits:i.deposit,witnessCount:i.signers.length};
}
