import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareSplitMaintenanceIntent} from '../../coordination/dual-split-maintenance-intent-probe.mjs';
import {prepareSplitMaintenanceTransaction} from '../../coordination/dual-split-maintenance-transaction-probe.mjs';
import {prepareSplitMaintenanceFixture} from '../lib/dual-split-maintenance-fixture.mjs';
import {prepareSplitDelegatedFixture} from '../lib/dual-split-delegated-fixture.mjs';
import {STATE_KINDS} from '../../coordination/dual-split-state-maintenance-probe.mjs';
import {decodeOwnedRoot,encodeOwnedRoot} from '../../coordination/dual-owned-data.mjs';
import {orderIntentDigest} from '../../coordination/dual-sp-admission.mjs';
const k=x=>x.repeat(28),policy=k('aa'),payer=k('33'),blake=b=>createHash('sha256').update(b).digest('hex'); // double; no identidad ledger
const scripts={policy:{hash:policy},issuance:{hash:k('99')},custody:{hash:k('bb'),script:{code:'00',version:'V3'}},settlement:{hash:k('dd')},maintenance:{hash:k('ee'),script:{code:'01',version:'V3'}}};
const slots={invalidBefore:100,invalidHereafter:200},window={validFrom:10000n,validUntil:20000n};
const mesh={serializeRewardAddress:k=>'f0'+k,withdrawal:{plutus:x=>({kind:'withdraw',...x})},serializePlutusScript:()=>({address:'70'+k('bb')}),deserializeAddress:a=>({scriptHash:a.slice(2)}),serializeAddressObj:a=>a,pubKeyAddress:k=>'60'+k,serializeData:d=>d,resolveScriptRef:s=>s.code,resolveScriptHash:c=>c==='00'?k('bb'):k('ee'),output:o=>o,minCoin:()=>2500000n,spend:{pubKey:x=>({kind:'fund',...x}),plutus:x=>({kind:'script',...x})},collateral:x=>({kind:'collateral',...x}),referenceInput:x=>({kind:'reference',...x}),validity:x=>({kind:'validity',...x}),guard:{pubKey:x=>({kind:'guard',...x})}};
const params={};
function setup(mode){
 const delegated=STATE_KINDS.includes(mode),p=(delegated?prepareSplitDelegatedFixture:prepareSplitMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,params);
 const normalize=u=>u?{ref:u.input,address:u.output.address,amount:u.output.amount.map(a=>({unit:a.unit,quantity:BigInt(a.quantity)})),datum:u.output.plutusData?{type:'inline',data:u.output.plutusData}:null,referenceScript:null}:null;
 const observation=u=>({ref:u.input,scriptHash:u.output.scriptHash,scriptRef:u.output.scriptRef,networkMagic:1,unspent:true});
 const observed={target:normalize(p.commitment),root:normalize(p.root),funding:normalize(p.funding),collateral:normalize(p.collateral),txWindow:window,custodyObservations:[observation(p.holder)],maintenanceObservations:delegated?[observation(p.delegation.holder)]:[]};
 const config={policy,custody:k('bb'),issuanceHash:scripts.issuance.hash,agreementHash:'55'.repeat(32),settlementHash:scripts.settlement.hash,maintenanceHash:scripts.maintenance.hash,networkMagic:1,custodyScriptRef:'00',maintenanceScriptRef:'01'};
 const request={operation:mode.startsWith('refund')?'refund':'topup',kind:delegated?mode:'commitment',payer,sponsor:p.effect.sponsor,increase:p.effect.increase,paymentSupplement:p.effect.paymentSupplement,maxFee:1000000n};
 return {p,observed,config,request,scripts:structuredClone(scripts),holders:delegated?[p.holder,p.delegation.holder]:[p.holder],slots,params};
}
const run=x=>prepareSplitMaintenanceIntent(x.observed,x.config,x.request,blake);
const build=x=>prepareSplitMaintenanceTransaction(x,mesh,blake,s=>s*100);
for(const mode of [...STATE_KINDS,'refund','topup','refund-topup']){
 test('intención diferencial '+mode,()=>{const x=setup(mode),p=x.p,old=structuredClone(x.observed),i=run(x);assert.deepEqual(i.spends[0].data,p.effect.redeemer);assert.deepEqual(i.outputs.map(o=>({address:o.address,value:Object.fromEntries(o.amount.map(a=>[a.unit,a.quantity])),data:o.datum.data})),p.outputs);assert.deepEqual(i.withdraw?.data??null,p.delegation?.data??null);assert.deepEqual(i.requiredSigners,p.sponsored?[payer]:[]);assert.deepEqual(i.rootRef,p.root?.input??null);assert.deepEqual(x.observed,old);assert.equal(i.principal,p.effect.principal);assert.equal(i.depositOwner,p.effect.depositOwner);});
 test('partes Mesh diferenciales '+mode,()=>{const x=setup(mode),r=build(x);assert.deepEqual(r.parts,x.p.parts);assert.deepEqual(r.options,x.p.options);assert.equal(r.deployable,false);assert.equal(r.signed,false);});
}
for(const [name,mode,mutate] of [
 ['NFT alterado','agreement',x=>x.observed.target.amount[1].unit=policy+'ff'.repeat(32)],
 ['valor alterado','root',x=>x.observed.target.amount[0].quantity++],
 ['activo duplicado','need',x=>x.observed.target.amount[1].unit='lovelace'],
 ['política cruzada','receipt',x=>x.config.policy=k('bb')],
 ['estado en P','refund',x=>x.observed.target.address='70'+policy],
 ['raíz en P','receipt',x=>x.observed.root.address='70'+policy],
 ['holder P','refund',x=>x.observed.custodyObservations[0].scriptHash=policy],
 ['registro de tipo cruzado','need-registry',x=>x.observed.target.datum.data.fields[1].alternative=0],
 ['registro con NFT falso','agreement-registry',x=>x.observed.target.amount[1].unit=policy+'ff'.repeat(32)],
 ['registro con enlaces inválidos','agreement-registry',x=>x.observed.target.datum.data.fields[2].fields=[{alternative:0,fields:['aa'.repeat(32)]},{alternative:0,fields:['aa'.repeat(32)]}]],
 ['acuerdo cruzado','root',x=>x.config.agreementHash='66'.repeat(32)],
 ['root referenciada y consumida','root',x=>x.observed.root=x.observed.target],
 ['root ausente','receipt',x=>x.observed.root=null],
 ['refund anticipado','refund',x=>x.observed.txWindow={validFrom:9999n,validUntil:20000n}],
 ['aportante no identificado','topup',x=>x.request.sponsor=null],
 ['aportante distinto del pagador','root',x=>x.request.sponsor=k('44')],
 ['fee no acotada','refund',x=>x.request.maxFee=0n],
 ['fondeo insuficiente','refund-topup',x=>x.observed.funding.amount[0].quantity=100n],
 ['fondos de otro titular','topup',x=>x.observed.funding.address='60'+k('44')],
 ['colateral solapado','refund',x=>x.observed.collateral.ref=x.observed.funding.ref],
 ['holder solapado','root',x=>x.observed.custodyObservations[0].ref=x.observed.target.ref],
 ['holder indisponible','refund',x=>x.observed.custodyObservations[0].unspent=false],
 ['maintenance indisponible','receipt',x=>x.observed.maintenanceObservations=[]],
 ['especialista innecesario','refund',x=>x.observed.maintenanceObservations=x.observed.custodyObservations],
 ['identidades de especialistas iguales','root',x=>x.config.maintenanceHash=x.config.settlementHash],
 ['operación terminal no implementada','refund',x=>x.request.operation='retire'],
 ['suplemento sin refund','root',x=>x.request.paymentSupplement=1n],
 ['depósito sin incremento','root',x=>x.request.increase=0n],
 ['red no soportada','root',x=>x.config.networkMagic=0]
])test('rechaza '+name,()=>{const x=setup(mode);mutate(x);assert.throws(()=>run(x));});
test('root Closing permite refund antes de vencimiento',()=>{const x=setup('refund'),{root,depositOwner}=decodeOwnedRoot(x.observed.root.datum.data);x.observed.root.datum.data=encodeOwnedRoot({...root,phase:'Closing'},depositOwner);x.observed.txWindow={validFrom:9000n,validUntil:9500n};assert.equal(run(x).principal,20000000n);});
test('root Closed rechaza recuperación estructural',()=>{const x=setup('refund'),{root,depositOwner}=decodeOwnedRoot(x.observed.root.datum.data);x.observed.root.datum.data=encodeOwnedRoot({...root,phase:'Closed'},depositOwner);assert.throws(()=>run(x));});
test('sustituir referencia física cambia intención, no los efectos',()=>{const x=setup('receipt'),a=run(x),old=x.observed.custodyObservations[0];old.unspent=false;x.observed.custodyObservations.push({...old,unspent:true,ref:{txHash:'ab'.repeat(32),outputIndex:0}});const b=run(x);assert.notEqual(orderIntentDigest(a),orderIntentDigest(b));assert.deepEqual(a.outputs,b.outputs);assert.deepEqual(a.spends,b.spends);});
test('fee máxima vinculada a intención',()=>{const x=setup('refund'),a=run(x);x.request.maxFee++;assert.notEqual(orderIntentDigest(a),orderIntentDigest(run(x)));});
for(const [name,mode,mutate] of [
 ['holder faltante','root',x=>x.holders.pop()],
 ['holder código incorrecto','root',x=>x.holders[0].output.scriptRef='ff'],
 ['script hash incorrecto','root',x=>x.scripts.maintenance.script.code='00'],
 ['holder extra','refund',x=>x.holders.push(x.holders[0])],
 ['slot discrepante','refund',x=>x.slots={...x.slots,invalidBefore:101}],
 ['mínimo no cubierto','refund-topup',x=>x.request.increase--]
])test('adaptador rechaza '+name,()=>{const x=setup(mode);mutate(x);assert.throws(()=>build(x));});

test('Closed admite topup técnico conservando fase',()=>{const x=setup('root'),{root,depositOwner}=decodeOwnedRoot(x.observed.target.datum.data);x.observed.target.datum.data=encodeOwnedRoot({...root,phase:'Closed',liveCommitments:0n},depositOwner);const i=run(x);assert.equal(decodeOwnedRoot(i.outputs[0].datum.data).root.phase,'Closed');});
