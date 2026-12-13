import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {ownedFixture} from '../lib/dual-owned-fixture.mjs';
import {decodeOwnedRoot,decodeOwnedFinancial,decodeOwnedOrder,encodeOwnedRoot,encodeOwnedFinancial,encodeOwnedOrder} from '../../coordination/dual-owned-data.mjs';
const blake=b=>createHash('sha256').update(b).digest('hex'); // doble, no acredita criptografía
const policy='aa'.repeat(28),window={validFrom:1785683200000n,validUntil:1785683260000n};
const setup=s=>ownedFixture(policy,s,window,blake);
const scenarios=Object.keys(JSON.parse(readFileSync(new URL('../fixtures/dual-ledger-data-c5h.json',import.meta.url),'utf8')));
for(const s of scenarios)test(`ABI v2 conserva economía ${s}`,()=>{
 const {old,f,owners,rootOwner}=setup(s);
 const r=decodeOwnedRoot(f.root.data);assert.equal(r.depositOwner,rootOwner);assert.deepEqual(encodeOwnedRoot(r.root,r.depositOwner),f.root.data);assert.deepEqual(f.root.data.fields[0],old.root.data);
 const o=decodeOwnedOrder(f.order);assert.deepEqual(o.order,old.order);assert.deepEqual(o.owners,[...owners.values()]);assert.equal(o.rootOwner,rootOwner);
 for(const [current,previous] of [[f.before,old.before],[f.after,old.after]])for(const [i,x] of current.entries()){
  const prev=previous[i];assert.equal(x.coin,prev.coin);assert.equal(x.token,prev.token);
  if(owners.has(x.token)){const d=decodeOwnedFinancial(x.data);assert.equal(d.depositOwner,owners.get(x.token));assert.deepEqual(x.data.fields[0],prev.data);assert.deepEqual(encodeOwnedFinancial(d.financial,d.depositOwner),x.data);}else assert.deepEqual(x,prev);
 }
 assert.deepEqual(f.signers,old.signers);assert.deepEqual(f.payments,old.payments);assert.equal(f.content,old.content);assert.equal(f.total,old.total);assert.equal(f.recognized,old.recognized);
});
const {old,f,rootOwner,owners}=setup('single');const list=[...owners.values()];
for(const [name,fn] of [
 ['root legacy',()=>decodeOwnedRoot(old.root.data)],
 ['financial legacy',()=>decodeOwnedFinancial(old.before[0].data)],
 ['owner ausente',()=>encodeOwnedRoot(decodeOwnedRoot(f.root.data).root,undefined)],
 ['owner corto',()=>encodeOwnedFinancial(decodeOwnedFinancial(f.before[0].data).financial,'00')],
 ['owner mayúsculas',()=>encodeOwnedOrder(old.order,'AA'.repeat(28),list)],
 ['owner no hex',()=>encodeOwnedOrder(old.order,'zz'.repeat(28),list)],
 ['lista corta',()=>encodeOwnedOrder(old.order,rootOwner,list.slice(1))],
 ['lista larga',()=>encodeOwnedOrder(old.order,rootOwner,[...list,rootOwner])],
 ['lista dispersa',()=>encodeOwnedOrder(old.order,rootOwner,new Array(list.length))],
 ['order legacy',()=>decodeOwnedOrder(old.order)],
 ['root como financial',()=>decodeOwnedFinancial(f.root.data)],
 ['financial como root',()=>decodeOwnedRoot(f.before[0].data)],
 ['payload root alterado',()=>decodeOwnedRoot({alternative:0,fields:[old.before[0].data,rootOwner]})],
])test(`rechaza ${name}`,()=>assert.throws(fn));
test('un titular puede financiar varios estados, no es identidad del estado',()=>assert.deepEqual(decodeOwnedOrder(encodeOwnedOrder(old.order,rootOwner,list.map(()=>rootOwner))).owners,list.map(()=>rootOwner)));

// Contrasta las partes del constructor experimental, sin fingir serialización real.
import {prepareOwnedFixture} from '../lib/dual-owned-fixture.mjs';
const scripts={core:{hash:policy,script:{code:policy,version:'V3'}},specialist:{hash:'bb'.repeat(28),script:{code:'bb'.repeat(28),version:'V3'}}};
const part=kind=>args=>({kind,args});
const serializeData=d=>JSON.stringify(d,(_,v)=>typeof v==='bigint'?String(v):v);
const mesh={serializeData,resolveScriptRef:s=>s.code,serializePlutusScript:s=>({address:'70'+s.code}),pubKeyAddress:k=>k,serializeAddressObj:k=>'60'+k,serializeRewardAddress:k=>'f0'+k,spend:{pubKey:part('key'),plutus:part('spend')},collateral:part('collateral'),referenceInput:part('reference'),validity:part('validity'),output:part('output'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')}};
const slots={invalidBefore:130000000,invalidHereafter:130000060};
for(const s of ['distributed-6','full-4','recipients-5'])test(`partes Mesh con doble de SDK ${s}`,()=>{
 const {f,plan,old}=prepareOwnedFixture(scripts,s,window,slots,mesh,blake);
 assert.equal(plan.input.root.output.plutusData,serializeData(f.root.data));
 assert.equal(plan.expected.spends.length,f.before.length);
 const anchor=plan.expected.spends.find(x=>x.ref.txHash===f.anchor.txHash&&x.ref.outputIndex===f.anchor.outputIndex);
 assert.deepEqual(anchor.data,{alternative:0,fields:[f.order]});
 for(const state of f.before){const u=plan.options.knownUtxos.find(x=>x.input.txHash===state.ref.txHash&&x.input.outputIndex===state.ref.outputIndex);assert.equal(u.output.plutusData,serializeData(state.data));}
 assert.deepEqual(plan.expected.outputs.map(x=>x.data),[...f.after.map(x=>x.data),...f.payments.map(x=>x.data)]);
 assert.deepEqual(plan.expected.signers,old.signers);assert.deepEqual(plan.expected.mintRedeemer,old.mintRedeemer);assert.deepEqual(plan.expected.withdrawal.data,old.forward);
});
