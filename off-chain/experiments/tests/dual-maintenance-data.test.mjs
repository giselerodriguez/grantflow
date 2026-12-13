import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeOwnedFinancial,decodeOwnedFinancial} from '../../coordination/dual-owned-data.mjs';
import {commitmentMaintenance,sponsoredChange} from '../../coordination/dual-maintenance-data.mjs';
import {MAX_U64} from '../../coordination/dual-arithmetic.mjs';
const k=x=>x.repeat(28),h=x=>x.repeat(32),owner=k('ee'),sponsor=k('cc'),ref={txHash:h('01'),outputIndex:2};
const c={id:h('02'),projectPolicy:k('aa'),agreementId:h('03'),funder:k('bb'),contributed:100n,disbursed:60n,refunded:10n,balance:30n,technicalDeposit:10n,window:{validFrom:10n,validUntil:100n}};
const d=(changes={})=>encodeOwnedFinancial({kind:'commitment',seed:ref,commitment:{...c,...changes}},owner);
const p={refund:true,increase:2n,paymentSupplement:1n,sponsor};
const plan=(changes={},data=d())=>commitmentMaintenance(data,ref,{...p,...changes});
test('refund completo separa principal, depósito y suplemento',()=>{const a=plan();const next=decodeOwnedFinancial(a.successor);assert.equal(next.depositOwner,owner);assert.deepEqual(next.financial.commitment,{...c,balance:0n,refunded:40n,technicalDeposit:12n});assert.equal(a.principal,30n);assert.equal(a.successorCoin,12n);assert.equal(a.payment.coin,31n);assert.equal(a.payment.recipient,c.funder);assert.equal(a.payment.datum.fields.at(-1),30n);assert.deepEqual(a.redeemer,{alternative:4,fields:[sponsor,2n,1n]});});
test('topup no modifica contabilidad económica',()=>{const a=plan({refund:false,paymentSupplement:0n});assert.deepEqual(decodeOwnedFinancial(a.successor).financial.commitment,{...c,technicalDeposit:12n});assert.equal(a.payment,null);assert.equal(a.principal,0n);assert.equal(a.successorCoin,42n);assert.equal(a.redeemer.alternative,3);});
test('refund sin suplemento conserva representación histórica 2',()=>{const a=plan({increase:0n,paymentSupplement:0n,sponsor:null});assert.deepEqual(a.redeemer,{alternative:2,fields:[0n]});assert.equal(a.successorCoin,10n);});
test('sólo suplemento de pago',()=>assert.equal(plan({increase:0n}).successorCoin,10n));
test('sólo incremento de depósito',()=>assert.equal(plan({paymentSupplement:0n}).payment.coin,30n));
test('topup con saldo cero',()=>assert.equal(plan({refund:false,paymentSupplement:0n},d({balance:0n,refunded:40n})).successorCoin,12n));
for(const [name,changes] of [['sin sponsor',{sponsor:null}],['sponsor inválido',{sponsor:'ff'}],['suplemento negativo',{paymentSupplement:-1n}],['incremento negativo',{increase:-1n}],['Number',{increase:2}],['overflow',{increase:MAX_U64}],['pago sin refund',{refund:false}],['topup vacío',{refund:false,increase:0n,paymentSupplement:0n,sponsor:null}],['sponsor sobrante',{increase:0n,paymentSupplement:0n}]])test('rechaza '+name,()=>assert.throws(()=>plan(changes)));
test('refund saldo cero',()=>assert.throws(()=>plan({},d({balance:0n,refunded:40n}))));
test('cambio exacto',()=>assert.equal(sponsoredChange(10n,1n,2n,1n),6n));
test('cambio cero',()=>assert.equal(sponsoredChange(4n,1n,2n,1n),0n));
test('fondeo insuficiente',()=>assert.throws(()=>sponsoredChange(3n,1n,2n,1n)));
test('sin modificar objetos observados',()=>{const raw=d(),before=structuredClone(raw);plan({},raw);assert.deepEqual(raw,before);});

// Doble determinista de Mesh. Sólo acredita constructor y auditor; no CBOR,
// min-ADA real, UPLC ni firmas. No se simula como si fuese un ledger.
import {createHash} from 'node:crypto';
import {prepareMaintenanceFixture,auditMaintenance} from '../lib/dual-maintenance-fixture.mjs';
const blake=b=>createHash('sha256').update(b).digest('hex');
const scripts={core:{hash:k('aa'),script:{code:'00',version:'V3'}},specialist:{hash:k('dd')}};
const mesh={serializePlutusScript:()=>({address:'70'+scripts.core.hash}),serializeAddressObj:a=>a,pubKeyAddress:k=>'60'+k,serializeData:d=>d,resolveScriptRef:s=>s.code,output:o=>o,minCoin:o=>Object.keys(o.value).some(k=>k!=='lovelace')?2500000n:1500000n,spend:{pubKey:x=>({kind:'fund',...x}),plutus:x=>({kind:'script',...x})},collateral:x=>({kind:'collateral',...x}),referenceInput:x=>({kind:'reference',...x}),validity:x=>({kind:'validity',...x}),guard:{pubKey:x=>({kind:'guard',...x})}};
const slots={invalidBefore:100,invalidHereafter:110},window={validFrom:10000n,validUntil:20000n};
const fixture=mode=>prepareMaintenanceFixture(scripts,mode,window,slots,mesh,blake,{});
for(const mode of ['refund','topup','refund-topup'])test('constructor sintético '+mode,()=>{
 const p=fixture(mode);assert.equal(p.options.knownUtxos.length,5);assert.equal(p.parts.filter(x=>x.kind==='script').length,1);assert.equal(p.parts.filter(x=>x.kind==='guard').length,mode==='refund'?0:1);assert.equal(p.effect.sponsor,mode==='refund'?null:p.payer);assert.notEqual(p.effect.depositOwner,p.payer);
 if(mode==='refund-topup'){assert.equal(p.effect.principal,500000n);assert.equal(p.effect.increase,1500000n);assert.equal(p.effect.paymentSupplement,1000000n);assert.equal(p.effect.payment.coin,1500000n);assert.equal(p.effect.successorCoin,2500000n);}
});
const rawData=d=>typeof d==='string'?Buffer.from(d,'hex'):typeof d==='bigint'?d:Array.isArray(d)?d.map(rawData):{tag:121n+BigInt(d.alternative),value:d.fields.map(rawData)};
function auditFixture(mode){
 const p=fixture(mode),fee=1000000n,refData=r=>[Buffer.from(r.txHash,'hex'),BigInt(r.outputIndex)],addressBytes=a=>Buffer.from(a,'hex');
 const datums=new Map();const outs=p.outputs.map((o,i)=>{const token=Object.keys(o.value).find(k=>k!=='lovelace'),coin=o.value.lovelace,encoded=Buffer.from([i]);datums.set(encoded.toString('hex'),o.data);return new Map([[0n,addressBytes(o.address)],[1n,token?[coin,new Map([[Buffer.from(p.policy,'hex'),new Map([[Buffer.from(token.slice(56),'hex'),1n]])]])]:coin],[2n,[1n,{tag:24n,value:encoded}]]]);});
 outs.push([addressBytes(p.changeAddress),sponsoredChange(500000000n,fee,p.effect.increase,p.effect.paymentSupplement)]);
 const body=new Map([[0n,[refData(p.commitment.input),refData(p.funding.input)]],[1n,outs],[2n,fee],[3n,110n],[8n,100n],[11n,Buffer.alloc(32)],[13n,[refData(p.collateral.input)]],[18n,[refData(p.root.input),refData(p.holder.input)]]]);
 if(p.sponsored)body.set(14n,[Buffer.from(p.payer,'hex')]);
 const witness=new Map([[5n,new Map([[[0n,0n],[rawData(p.effect.redeemer),[100n,100n]]]])]]),bodyBytes=Buffer.from('test');
 const tx={body,witness,bodyBytes,bytes:1000},built={txHash:blake(bodyBytes),fee};
 const run=()=>auditMaintenance(tx,built,p,{max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',collateral_percent:'150'},{blake,decodeData:s=>datums.get(s),addressBytes});return {p,tx,run};
}
for(const mode of ['refund','topup','refund-topup'])test('auditor de forma '+mode,()=>assert.equal(auditFixture(mode).run().mem,100n));
test('auditor rechaza ausencia de consentimiento',()=>{const {tx,run}=auditFixture('refund-topup');tx.body.delete(14n);assert.throws(run);});
test('auditor rechaza retiro especialista',()=>{const {tx,run}=auditFixture('refund-topup');tx.body.set(5n,new Map());assert.throws(run);});
test('auditor rechaza principal alterado',()=>{const {tx,run}=auditFixture('refund-topup');tx.body.get(1n)[1].set(1n,1n);assert.throws(run);});
test('auditor rechaza referencia ausente',()=>{const {tx,run}=auditFixture('refund-topup');tx.body.get(18n).pop();assert.throws(run);});
test('auditor rechaza cambio ajeno',()=>{const {tx,run}=auditFixture('topup');tx.body.get(1n).at(-1)[0]=Buffer.alloc(29);assert.throws(run);});
