import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {STATE_KINDS} from '../../coordination/dual-state-maintenance.mjs';
import {prepareDelegatedFixture} from '../lib/dual-delegated-maintenance-fixture.mjs';
import {auditDelegatedMaintenance} from '../lib/dual-delegated-maintenance-audit.mjs';
import {sponsoredChange} from '../../coordination/dual-maintenance-data.mjs';
const k=x=>x.repeat(28),h=x=>x.repeat(32),policy=k('aa'),payer=k('33');
const scripts={core:{hash:policy,script:{code:'00',version:'V3'}},specialist:{hash:k('dd')},maintenance:{hash:k('ee'),script:{code:'01',version:'V3'}}};
const blake=b=>createHash('sha256').update(b).digest('hex'); // double, not ledger hash
const slots={invalidBefore:100,invalidHereafter:110},window={validFrom:10000n,validUntil:20000n};
const mesh={serializeRewardAddress:k=>'f0'+k,withdrawal:{plutus:x=>({kind:'withdraw',...x})},serializePlutusScript:()=>({address:'70'+policy}),serializeAddressObj:a=>a,pubKeyAddress:k=>'60'+k,serializeData:d=>d,resolveScriptRef:s=>s.code,output:o=>o,minCoin:()=>2500000n,spend:{pubKey:x=>({kind:'fund',...x}),plutus:x=>({kind:'script',...x})},collateral:x=>({kind:'collateral',...x}),referenceInput:x=>({kind:'reference',...x}),validity:x=>({kind:'validity',...x}),guard:{pubKey:x=>({kind:'guard',...x})}};
const rawData=d=>typeof d==='string'?Buffer.from(d,'hex'):typeof d==='bigint'?d:Array.isArray(d)?d.map(rawData):{tag:121n+BigInt(d.alternative),value:d.fields.map(rawData)};
function auditor(kind){
 const p=prepareDelegatedFixture(scripts,kind,window,slots,mesh,blake,{}),fee=1000000n,refData=r=>[Buffer.from(r.txHash,'hex'),BigInt(r.outputIndex)],addressBytes=a=>Buffer.from(a,'hex');
 const o=p.outputs[0],token=Object.keys(o.value).find(k=>k!=='lovelace');
 const out=new Map([[0n,addressBytes(o.address)],[1n,[o.value.lovelace,new Map([[Buffer.from(policy,'hex'),new Map([[Buffer.from(token.slice(56),'hex'),1n]])]])]],[2n,[1n,{tag:24n,value:Buffer.from([0])}]]]);
 const body=new Map([[0n,[refData(p.commitment.input),refData(p.funding.input)]],[1n,[out,[addressBytes(p.changeAddress),sponsoredChange(500000000n,fee,p.effect.increase,0n)]]],[2n,fee],[3n,110n],[8n,100n],[11n,Buffer.alloc(32)],[13n,[refData(p.collateral.input)]],[18n,[...(p.root?[refData(p.root.input)]:[]),refData(p.holder.input),refData(p.delegation.holder.input)]],[14n,[Buffer.from(payer,'hex')]],[5n,new Map([[Buffer.from(p.delegation.rewardAddress,'hex'),0n]])]]);
 const tx={body,witness:new Map([[5n,new Map([[[0n,0n],[rawData(p.effect.redeemer),[100n,100n]]],[[3n,0n],[rawData(p.delegation.data),[200n,300n]]]])]]),bodyBytes:Buffer.from('test'),bytes:1000};
 const built={txHash:blake(tx.bodyBytes),fee};
 const run=()=>auditDelegatedMaintenance(tx,built,p,{max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',collateral_percent:'150'},{blake,decodeData:()=>o.data,addressBytes});return {p,tx,run};
}
for(const kind of STATE_KINDS){test('composición '+kind,()=>{const {p,run}=auditor(kind);assert.equal(p.parts.filter(x=>x.kind==='withdraw').length,1);assert.equal(p.options.knownUtxos.length,kind==='root'?5:6);assert.equal(run().mem,300n);assert.equal(run().steps,400n);});}
for(const [name,mutate] of [
 ['retiro ausente',x=>x.tx.body.delete(5n)],
 ['credencial cruzada',x=>x.tx.body.set(5n,new Map([[Buffer.from('f0'+scripts.specialist.hash,'hex'),0n]]))],
 ['retiro no cero',x=>x.tx.body.set(5n,new Map([[Buffer.from(x.p.delegation.rewardAddress,'hex'),1n]]))],
 ['referencia ausente',x=>x.tx.body.get(18n).pop()],
 ['referencia obsoleta',x=>x.tx.body.get(18n)[1]=[Buffer.alloc(32),0n]],
 ['redeemer ausente',x=>{const m=x.tx.witness.get(5n);m.delete([...m.keys()][1]);}],
 ['redeemer adicional',x=>x.tx.witness.get(5n).set([1n,0n],[rawData(x.p.effect.redeemer),[1n,1n]])],
 ['redeemer cruzado',x=>{const m=x.tx.witness.get(5n);m.get([...m.keys()][1])[0]=rawData(x.p.effect.redeemer);}],
 ['índice cruzado',x=>{const m=x.tx.witness.get(5n),key=[...m.keys()][1],v=m.get(key);m.delete(key);m.set([3n,1n],v);}],
 ['presupuesto cero',x=>{const m=x.tx.witness.get(5n);m.get([...m.keys()][1])[1][0]=0n;}]
])test('rechaza '+name,()=>{const x=auditor('receipt');mutate(x);assert.throws(x.run);});
import {compareInfrastructure} from '../lib/dual-infrastructure-cost.mjs';
const costFixture=()=>({publications:{core:{deposit_lovelace:'10',fee_lovelace:'2'},specialist:{deposit_lovelace:'20',fee_lovelace:'3'},maintenance:{deposit_lovelace:'5',fee_lovelace:'1'}},registrations:{specialist:{stake_deposit:'2',fee_lovelace:'1'},maintenance:{stake_deposit:'2',fee_lovelace:'1'}},c1:{publication_core:{deposit_lovelace:'15',fee_lovelace:'3'},publication_specialist_inherited:{deposit_lovelace:'20',fee_lovelace:'3'},parameters:{key_deposit:'2'},maintenance:{refund:{fee_lovelace:'10'}},scenarios:{}},c2:{maintenance:{refund:{fee_lovelace:'12'},root:{fee_lovelace:'6'}},scenarios:{}},operations:{refund:{fee_lovelace:'9'},root:{fee_lovelace:'8'}}});
test('capital y comisiones iniciales separados',()=>{const x=compareInfrastructure(costFixture());assert.equal(x.total_capital,39n);assert.equal(x.delta_capital_vs_c1,2n);assert.equal(x.total_setup_fees,8n);assert.equal(x.operations.refund.capital_equivalent_operations_vs_c1,2n);});
test('C2 no publicable y operaciones sin contrafactual C1',()=>{const x=compareInfrastructure(costFixture());assert.equal(x.operations.root.saving_vs_c1,null);assert.equal(x.operations.root.saving_vs_unpublishable_c2,-2n);assert.equal(x.operations.root.capital_equivalent_operations_vs_c1,null);assert.equal(x.comparison_c2_counterfactual,true);});
test('sin ahorro no se inventa amortización',()=>{const f=costFixture();f.operations.refund.fee_lovelace='11';assert.equal(compareInfrastructure(f).operations.refund.capital_equivalent_operations_vs_c1,null);});
