import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {splitLifecycleIntent,prepareSplitLifecycle,auditSplitLifecycle} from '../lib/dual-split-lifecycle-fixture.mjs';
import {v3LanguageView} from '../../coordination/dual-cbor-metrics.mjs';
const blake=b=>createHash('sha256').update(b).digest('hex'); // doble explícito para CBOR de laboratorio
const core='aa'.repeat(28),maintenance='ff'.repeat(28),custody='bb'.repeat(28),scripts={policy:{hash:core,script:{code:'43010203',version:'V3'}},issuance:{hash:maintenance,script:{code:'420405',version:'V3'}},custody:{hash:custody,script:{code:'4106',version:'V3'}},settlement:{hash:'11'.repeat(28)},maintenance:{hash:'22'.repeat(28)}};
const slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:1785683200000n,validUntil:1785683260000n};
const params={max_tx_size:'16384',min_fee_a:'44',min_fee_b:'155381',coins_per_utxo_size:'4310',max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',max_val_size:'5000',collateral_percent:'150',price_mem:'0.0577',price_step:'0.0000721',min_fee_ref_script_cost_per_byte:'15'};
const costs=Array.from({length:350},(_,i)=>i-5);
const hex=s=>Buffer.from(s,'hex');
const head=(m,x)=>{x=BigInt(x);const n=x<24n?0:x<=255n?1:x<=65535n?2:x<=0xffffffffn?4:8;if(!n)return Buffer.from([m*32+Number(x)]);const b=Buffer.alloc(n+1);b[0]=m*32+24+Math.log2(n);for(let i=n;i>0;i--){b[i]=Number(x&255n);x>>=8n;}return b;};
function enc(x){if(typeof x==='bigint')return x>=0n?head(0,x):head(1,-1n-x);if(Buffer.isBuffer(x))return Buffer.concat([head(2,x.length),x]);if(Array.isArray(x))return Buffer.concat([head(4,x.length),...x.map(enc)]);if(x instanceof Map)return Buffer.concat([head(5,x.size),...[...x].flatMap(([k,v])=>[enc(k),enc(v)])]);if(x===true)return hex('f5');if(x===null)return hex('f6');return Buffer.concat([head(6,x.tag),enc(x.value)]);}

const rd=r=>[hex(r.txHash),BigInt(r.outputIndex)];
const data=d=>typeof d==='bigint'||typeof d==='number'?BigInt(d):typeof d==='string'?hex(d):Array.isArray(d)?d.map(data):{tag:121n+BigInt(d.alternative),value:d.fields.map(data)};
const modes=['issue-agreement','issue-need','begin-closing','close-financial','extinguish'];
function fixture(mode){
 const i=splitLifecycleIntent(scripts,mode,window,slots,blake),fee=2000000n,total=3000000n;
 const out=o=>{const [coin,nft]=o.amount;return new Map([[0n,hex(o.address)],[1n,nft?[coin.quantity,new Map([[hex(i.policy),new Map([[hex(nft.unit.slice(56)),nft.quantity]])]])]:coin.quantity],[2n,[1n,{tag:24n,value:enc(data(o.datum.data))}]]]);};
 const budgets=new Map(i.spends.map((s,j)=>[[0n,BigInt(j+1)],[data(s),[100000n,10000000n]]]));if(i.mint)budgets.set([1n,0n],[data(i.mint),[100000n,10000000n]]);if(i.withdraw)budgets.set([3n,0n],[data(i.withdraw),[100000n,10000000n]]);
 const b=new Map([[0n,[rd(i.funding.ref),...i.states.map(s=>rd(s.ref))]],[1n,[...i.outputs.map(out),[hex('60'+i.payer),i.totalIn-i.totalOut-fee]]],[2n,fee],[3n,BigInt(slots.invalidHereafter)],[8n,BigInt(slots.invalidBefore)],[11n,Buffer.alloc(32)],[13n,[rd(i.collateral.ref)]],[14n,{tag:258n,value:i.signers.map(hex)}],[18n,[...i.references,...i.holders].map(s=>rd(s.ref))],[16n,[hex('60'+i.payer),i.collateral.coin-total]],[17n,total]]);
 if(i.mint)b.set(9n,new Map([[hex(i.policy),new Map(Object.entries(i.minted).map(([t,n])=>[hex(t),n]))]]));if(i.withdraw)b.set(5n,new Map([[hex('f0'+i.issuance),0n]]));const w=new Map([[5n,budgets]]);
 return {i,b,w,budgets,encode:()=>{b.set(11n,hex(blake(Buffer.concat([enc(budgets),v3LanguageView(costs)]))));return enc([b,w,true,null]).toString('hex');}};
}
const run=x=>auditSplitLifecycle(x.encode(),x.i,params,costs,blake);
for(const mode of modes){
 test(`${mode}: expected economic effects`,()=>{const i=fixture(mode).i,issue=mode.startsWith('issue'),end=mode==='extinguish';assert.equal(i.states.length,end?4:1);assert.equal(i.outputs.length,issue?3:end?4:1);assert.equal(i.totalOut,issue?31000000n:end?40000000n:11000000n);assert.equal(i.roles.length,issue?3:end?2:1);assert.equal(i.references.length,issue?1:0);assert.equal(i.signers.length,issue?5:1);assert.deepEqual(Object.values(i.minted),issue?[1n,1n]:end?[-1n,-1n,-1n,-1n]:[]);});
 test(`${mode}: CBOR accepted`,()=>{const x=fixture(mode),r=run(x);assert.equal(r.change,x.i.totalIn-x.i.totalOut-2000000n);assert.equal(r.budgets.length,x.budgets.size);assert.equal(r.rootConsumed,!mode.startsWith('issue'));});
 for(const [name,edit] of [
 ['wrong output address',x=>x.b.get(1n)[0].set(0n,hex('60'+x.i.payer))],
 ['wrong output datum',x=>x.b.get(1n)[0].set(2n,[1n,{tag:24n,value:enc(data({alternative:0,fields:[]}))}])],
 ['missing reference',x=>x.b.get(18n).pop()],
 ['missing signer',x=>x.b.get(14n).value.pop()],
 ['wrong spend redeemer',x=>[...x.budgets.values()][0][0]=data({alternative:7,fields:[]})],
 ['unauthorized certificate',x=>x.b.set(4n,[])],
 ['bad change',x=>x.b.get(1n).at(-1)[1]-=1n],
 ['memory overflow',x=>[...x.budgets.values()][0][1][0]=17500001n],
 ['bad collateral return',x=>x.b.get(16n)[1]-=1n],
 ])test(`${mode}: rejects ${name}`,()=>{const x=fixture(mode);edit(x);assert.throws(()=>run(x));});
}
for(const mode of ['issue-agreement','issue-need','extinguish'])test(`${mode}: rejects wrong mint quantity`,()=>{const x=fixture(mode),ts=[...x.b.get(9n).values()][0];ts.set([...ts.keys()][0],2n);assert.throws(()=>run(x));});
for(const mode of ['issue-agreement','issue-need'])test(`${mode}: rejects nonzero withdraw`,()=>{const x=fixture(mode);x.b.set(5n,new Map([[hex('f0'+x.i.issuance),1n]]));assert.throws(()=>run(x));});

for(const mode of modes)test(`${mode}: Mesh parts with explicit doubles`,()=>{
 const part=kind=>args=>({kind,args});const mesh={serializeAddressObj:k=>'60'+k,pubKeyAddress:k=>k,serializePlutusScript:()=>({address:'70'+custody}),deserializeAddress:a=>({scriptHash:a.slice(2)}),resolveScriptHash:c=>Object.values(scripts).find(s=>s.script?.code===c).hash,resolveScriptRef:s=>s.code,minCoin:()=>2000000n,serializeData:d=>enc(data(d)).toString('hex'),output:part('output'),spend:{pubKey:part('funding'),plutus:part('spend')},referenceInput:part('reference'),collateral:part('collateral'),validity:part('validity'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')},serializeRewardAddress:k=>'f0'+k};
 const p=prepareSplitLifecycle(scripts,mode,window,slots,mesh,blake,params),i=p.intent;
 for(const [k,n] of [['spend',i.states.length],['reference',i.references.length],['output',i.outputs.length],['guard',i.signers.length],['mint',i.mint?1:0],['withdraw',i.withdraw?1:0]])assert.equal(p.parts.filter(x=>x.kind===k).length,n);
 assert.equal(p.options.knownUtxos.length,2+i.states.length+i.references.length+i.holders.length);
 assert.deepEqual(p.parts.filter(x=>x.kind==='spend').map(x=>x.args.redeemer.data),i.spends);
});
