import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {dualFixture,dualPreimage,prepareDualVertical,scenarios} from '../lib/dual-vertical-fixture.mjs';
import {con,dataRef} from '../../coordination/linked-settlement-builder.mjs';
import {ref,ada} from '../lib/linked-settlement-fixture.mjs';
// Doble de hash/SDK. No prueba BLAKE2b ni ejecución Mesh/Aiken.
const hash=b=>createHash('sha256').update(b).digest('hex'),policy='aa'.repeat(28),window={validFrom:1700000000000n,validUntil:1700000060000n};
const f=s=>dualFixture(policy,s,window,hash);
const sum=xs=>xs.reduce((a,b)=>a+b,0n);
const part=kind=>args=>({kind,...args});
const scripts={core:{hash:policy,script:{code:'aa',version:'V3'}},specialist:{hash:'bb'.repeat(28),script:{code:'bb',version:'V3'}}};
const mesh={serializePlutusScript:()=>({address:'script'}),serializeAddressObj:k=>'wallet'+k,pubKeyAddress:k=>k,resolveScriptRef:s=>s.code,serializeRewardAddress:h=>'stake'+h,spend:{pubKey:part('pubKey'),plutus:part('spend')},collateral:part('collateral'),referenceInput:part('reference'),validity:part('validity'),output:part('out'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')}};
const slots={invalidBefore:130000000,invalidHereafter:130000060},encode=d=>JSON.stringify(d,(_,v)=>typeof v==='bigint'?String(v):v);
const plan=s=>prepareDualVertical(f(s),mesh,scripts,encode,slots);
for(const [s,count,agreementCount,spends,signers] of [['single',1,1,4,3],['shared',2,1,5,3],['cooperative',2,2,6,4]]){
 test(`${s}: estados, principales, reconocimientos y depósito`,()=>{const x=f(s);assert.equal(x.before.length,spends);assert.equal(x.after.length,spends+1);assert.equal(x.total,BigInt(count)*10n*ada);assert.equal(x.recognized,x.total*7n);assert.equal(sum(x.before.map(y=>y.coin))+x.receiptDeposit,sum(x.after.map(y=>y.coin))+sum(x.payments.map(y=>y.lovelace)));assert.equal(x.order.fields[1].fields[2].length,agreementCount);assert.equal(x.signers.length,signers);assert.equal(x.payments.length,1);});
 test(`${s}: una única orden, mint y withdraw obligatorios`,()=>{const x=plan(s),sp=x.parts.filter(p=>p.kind==='spend');assert.equal(sp.length,spends);assert.equal(sp.filter(p=>p.redeemer.data.alternative===0).length,1);assert.equal(x.parts.filter(p=>p.kind==='mint').length,1);assert.equal(x.parts.filter(p=>p.kind==='withdraw').length,1);assert.equal(x.parts.find(p=>p.kind==='withdraw').amount,0n);assert.deepEqual(x.expected.validity,slots);assert.equal(x.options.knownUtxos.length,spends+5);assert.equal(x.expected.outputs.length,spends+2);});
 test(`${s}: mismos datos y referencias canónicas`,()=>{const x=f(s);assert.deepEqual(x,f(s));assert.deepEqual(x.financialRefs.map(r=>r.txHash),x.financialRefs.map(r=>r.txHash).sort());assert.equal(new Set(x.before.map(y=>y.ref.txHash)).size,spends);assert.equal(new Set(x.after.map(y=>y.token)).size,spends+1);assert.deepEqual(x.forward.fields[1],dataRef(x.anchor));assert.deepEqual(x.forward.fields[2],dataRef(ref(100)));assert.deepEqual(x.mintRedeemer.fields[0],dataRef(x.anchor));});
}
test('selección íntegra y dos acuerdos independientes',()=>{const b=f('cooperative').order.fields[1].fields;assert.equal(b[4].length,1);assert.equal(b[5].length,2);assert.notEqual(b[5][0].fields[1],b[5][1].fields[1]);});
test('acuerdo compartido no duplica presupuesto',()=>{const b=f('shared').order.fields[1].fields;assert.equal(b[2].length,1);assert.equal(b[2][0].fields[0].fields[2].fields[0],140n*ada);});
test('cambio de política o intervalo cambia hash de orden',()=>{assert.notEqual(f('single').content,dualFixture('ab'.repeat(28),'single',window,hash).content);assert.notEqual(f('single').content,dualFixture(policy,'single',{...window,validUntil:window.validUntil+1000n},hash).content);});
test('preimagen: constructores y listas vacías, no JSON',()=>{assert.equal(dualPreimage(con(0,[[1n,2n],[],con(1)])),'d8799f9f0102ff80d87a80ff');assert.equal(dualPreimage(con(0,[policy])),'d8799f581c'+policy+'ff');});
test('preimagen rechaza constructor no previsto, negativos y exceso de uint64',()=>{for(const x of [con(2),-1n,2n**64n])assert.throws(()=>dualPreimage(x));});
test('rechazo de escenario, política o ventana inválidos',()=>{assert.throws(()=>dualFixture(policy,'other',window,hash));assert.throws(()=>dualFixture('00','single',window,hash));assert.throws(()=>dualFixture(policy,'single',{validFrom:1000n,validUntil:1000n},hash));assert.equal(scenarios.length,3);});
