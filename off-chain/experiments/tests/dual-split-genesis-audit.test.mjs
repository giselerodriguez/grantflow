import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {genesisManifest} from '../lib/dual-lifecycle-genesis-fixture.mjs';
import {splitGenesisIntent,prepareSplitGenesis} from '../lib/dual-split-genesis-fixture.mjs';
import {auditGenesis} from '../lib/dual-lifecycle-genesis-audit.mjs';
import {lifecycleManifestHash} from '../../coordination/dual-lifecycle-identity.mjs';
import {v3LanguageView} from '../../coordination/dual-cbor-metrics.mjs';
import {verifyFinalEvaluation} from '../../coordination/dual-ledger-admission.mjs';
const blake=b=>createHash('sha256').update(b).digest('hex'); // doble explícito para CBOR de laboratorio
const core='aa'.repeat(28),maintenance='ff'.repeat(28),custody='bb'.repeat(28),scripts={policy:{hash:core,script:{code:'43010203',version:'V3'}},issuance:{hash:maintenance,script:{code:'420405',version:'V3'}},custody:{hash:custody,script:{code:'4106',version:'V3'}},settlement:{hash:'11'.repeat(28)},maintenance:{hash:'22'.repeat(28)}};
const slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:1785683200000n,validUntil:1785683260000n};
const params={max_tx_size:'16384',min_fee_a:'44',min_fee_b:'155381',coins_per_utxo_size:'4310',max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',max_val_size:'5000',collateral_percent:'150',price_mem:'0.0577',price_step:'0.0000721',min_fee_ref_script_cost_per_byte:'15'};
const costs=Array.from({length:350},(_,i)=>i-5),refBytes=28988n;
const hex=s=>Buffer.from(s,'hex');
const head=(m,x)=>{x=BigInt(x);const n=x<24n?0:x<=255n?1:x<=65535n?2:x<=0xffffffffn?4:8;if(!n)return Buffer.from([m*32+Number(x)]);const b=Buffer.alloc(n+1);b[0]=m*32+24+Math.log2(n);for(let i=n;i>0;i--){b[i]=Number(x&255n);x>>=8n;}return b;};
function enc(x){if(typeof x==='bigint')return x>=0n?head(0,x):head(1,-1n-x);if(Buffer.isBuffer(x))return Buffer.concat([head(2,x.length),x]);if(Array.isArray(x))return Buffer.concat([head(4,x.length),...x.map(enc)]);if(x instanceof Map)return Buffer.concat([head(5,x.size),...[...x].flatMap(([k,v])=>[enc(k),enc(v)])]);if(x===true)return hex('f5');if(x===null)return hex('f6');return Buffer.concat([head(6,x.tag),enc(x.value)]);}

const rd=r=>[hex(r.txHash),BigInt(r.outputIndex)];
const data=d=>typeof d==='bigint'||typeof d==='number'?BigInt(d):typeof d==='string'?hex(d):Array.isArray(d)?d.map(data):{tag:121n+BigInt(d.alternative),value:d.fields.map(data)};
function fixture(){
 const i=splitGenesisIntent(scripts,window,slots,blake),fee=2000000n,total=3000000n;
 const out=o=>{const [coin,nft]=o.amount;return new Map([[0n,hex(o.address)],[1n,[coin.quantity,new Map([[hex(i.policy),new Map([[hex(nft.unit.slice(56)),nft.quantity]])]])]],[2n,[1n,{tag:24n,value:enc(data(o.datum.data))}]]]);};
 const budgets=new Map([[[1n,0n],[data(i.mint),[100000n,10000000n]]],[[3n,0n],[data(i.withdraw),[1200000n,510000000n]]]]);
 const b=new Map([[0n,[rd(i.funding.ref)]],[1n,[...i.outputs.map(out),[hex('60'+i.payer),i.funding.coin-i.deposit-fee]]],[2n,fee],[3n,BigInt(slots.invalidHereafter)],[8n,BigInt(slots.invalidBefore)],[9n,new Map([[hex(i.policy),new Map(i.tokens.map(t=>[hex(t),1n]))]])],[11n,Buffer.alloc(32)],[13n,[rd(i.collateral.ref)]],[14n,{tag:258n,value:i.signers.map(hex)}],[18n,i.references.map(rd)],[16n,[hex('60'+i.payer),i.collateral.coin-total]],[17n,total],[5n,new Map([[hex('f0'+maintenance),0n]])]]),w=new Map([[5n,budgets]]);
 const encode=()=>{b.set(11n,hex(blake(Buffer.concat([enc(budgets),v3LanguageView(costs)]))));return enc([b,w,true,null]).toString('hex');};
 return {i,b,w,budgets,encode};
}
const run=x=>auditGenesis(x.encode(),x.i,params,costs,blake,refBytes);
test('manifest real coincide con identidad B2R',()=>{const real=b=>execFileSync('python3',['-c','import sys,hashlib; print(hashlib.blake2b(sys.stdin.buffer.read(),digest_size=32).hexdigest())'],{input:b,encoding:'utf8'}).trim();assert.equal(lifecycleManifestHash(genesisManifest(),real),'d6cb060b67eaebb1b77e3f39571c9e66ffa82b0e263a16a47448edd6531d1a6a');});
test('forma split del fixture genesis y cuatro depósitos',()=>{const x=fixture(),i=x.i;assert.equal(i.root.liveCommitments,0n);assert.equal(i.root.version,1n);assert.equal(i.root.phase,'Open');assert.equal(i.deposit,40000000n);assert.equal(new Set(i.tokens).size,4);assert.equal(i.signers.length,4);assert.deepEqual(i.mint.fields[0].fields[1],i.outputs[0].datum.data.fields[0]);assert.deepEqual(i.outputs[1].datum.data.fields[2],{alternative:0,fields:[{alternative:1,fields:[]},{alternative:1,fields:[]}]});});
test('partes Mesh y recursos con doble',()=>{const part=kind=>args=>({kind,args});const mesh={serializeAddressObj:k=>'60'+k,pubKeyAddress:k=>k,serializePlutusScript:()=>({address:'70'+custody}),deserializeAddress:a=>({scriptHash:a.slice(2)}),resolveScriptHash:c=>c==='43010203'?core:maintenance,resolveScriptRef:s=>s.code,minCoin:()=>2000000n,output:part('output'),spend:{pubKey:part('spend')},collateral:part('collateral'),validity:part('validity'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')},serializeRewardAddress:k=>'f0'+k};const p=prepareSplitGenesis(scripts,window,slots,mesh,blake,params);assert.equal(p.parts.length,13);assert.equal(p.options.knownUtxos.length,4);assert.equal(p.parts.filter(x=>x.kind==='output').length,4);assert.equal(p.parts.filter(x=>x.kind==='guard').length,4);assert.equal(p.parts.at(-2).args.assets[p.intent.tokens[0]],1n);assert.equal(p.parts.at(-1).args.amount,0n);});
test('auditor CBOR válido',()=>{const r=run(fixture());assert.equal(r.technicalDeposits,40000000n);assert.equal(r.change,458000000n);assert.equal(r.mem,1300000n);assert.equal(r.referenceScriptBytes,28988n);assert.equal(r.feeBreakdown.reference,444984n);assert.equal(r.signedUpperBytes,BigInt(r.unsignedBytes)+410n);assert.equal(r.budgets.length,2);});
for(const [name,edit] of [
 ['direccion P en vez de C',x=>x.b.get(1n)[0].set(0n,hex('70'+core))],
 ['mint constructor historico',x=>[...x.budgets.values()][0][0]=data({alternative:1,fields:x.i.mint.fields})],
 ['withdraw con C falso',x=>[...x.budgets.values()][1][0]=data({alternative:0,fields:[core,core,...x.i.withdraw.fields.slice(2)]})],
 ['semilla incorrecta',x=>x.b.set(0n,[rd(x.i.collateral.ref)])],
 ['holder duplicado',x=>x.b.get(18n)[1]=x.b.get(18n)[0]],
 ['holder omitido',x=>x.b.get(18n).pop()],
 ['certificado extra',x=>x.b.set(4n,[])],
 ['firma ausente',x=>x.b.get(14n).value.pop()],
 ['firma duplicada',x=>x.b.get(14n).value.push(x.b.get(14n).value[0])],
 ['withdraw positivo',x=>x.b.set(5n,new Map([[hex('f0'+maintenance),1n]]))],
 ['withdraw cruzado',x=>x.b.set(5n,new Map([[hex('f0'+core),0n]]))],
 ['token faltante',x=>{const t=[...x.b.get(9n).values()][0];t.delete([...t.keys()][0]);}],
 ['token cantidad distinta',x=>{const t=[...x.b.get(9n).values()][0];t.set([...t.keys()][0],2n);}],
 ['output omitido',x=>x.b.get(1n).splice(1,1)],
 ['titular alterado',x=>{const d=structuredClone(x.i.outputs[1].datum.data);d.fields[4]='99'.repeat(28);x.b.get(1n)[1].set(2n,[1n,{tag:24n,value:enc(data(d))}]);}],
 ['balance alterado',x=>x.b.get(1n)[4][1]++],
 ['colateral insuficiente',x=>{x.b.set(17n,1n);x.b.get(16n)[1]=x.i.collateral.coin-1n;}],
 ['fee sobre cap',x=>{x.b.set(2n,10000001n);x.b.get(1n)[4][1]=x.i.funding.coin-x.i.deposit-10000001n;}],
 ['fee insuficiente',x=>{x.b.set(2n,1n);x.b.get(1n)[4][1]=x.i.funding.coin-x.i.deposit-1n;}],
 ['redeemer alterado',x=>[...x.budgets.values()][0][0]=0n],
 ['presupuesto cero',x=>[...x.budgets.values()][0][1][0]=0n],
 ['redeemer ausente',x=>x.budgets.delete([...x.budgets.keys()][0])],
 ['testigo adicional',x=>x.w.set(0n,[])],
 ['ventana alterada',x=>x.b.set(3n,1n)]
])test('rechaza '+name,()=>{const x=fixture();edit(x);assert.throws(()=>run(x));});
test('verifica evaluación final de ambos propósitos',()=>{const t={witness:new Map([[5n,fixture().budgets]])};const a=[{tag:'MINT',index:0,budget:{mem:100000,steps:10000000}},{tag:'REWARD',index:0,budget:{mem:1200000,steps:510000000}}];verifyFinalEvaluation(t,a);assert.throws(()=>verifyFinalEvaluation(t,a.slice(0,1)));assert.throws(()=>verifyFinalEvaluation(t,[a[0],a[0]]));});

test('separa P, C e I en todo el intent',()=>{const i=fixture().i;assert.equal(i.policy,core);assert.equal(i.custody,custody);assert.equal(i.lifecycle,maintenance);assert.equal(i.mint.alternative,0);assert.equal(i.withdraw.alternative,0);assert.deepEqual(i.withdraw.fields.slice(0,2),[core,custody]);assert.ok(i.outputs.every(o=>o.address==='70'+custody&&o.amount[1].unit.startsWith(core)));});
test('rechaza identidades repetidas',()=>{for(const role of ['custody','issuance','settlement','maintenance'])assert.throws(()=>splitGenesisIntent({...scripts,[role]:scripts.policy},window,slots,blake));});
