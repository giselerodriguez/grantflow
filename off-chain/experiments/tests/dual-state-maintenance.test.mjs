import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {stateTopup,STATE_KINDS} from '../../coordination/dual-state-maintenance.mjs';
import {selectReference,registrationFundingTerms} from '../../coordination/dual-infrastructure.mjs';
import {decodeOwnedRoot,decodeOwnedFinancial} from '../../coordination/dual-owned-data.mjs';
import {decodeDualOrderNode} from '../../coordination/dual-ledger-data.mjs';
import {prepareStateFixture} from '../lib/dual-state-maintenance-fixture.mjs';
import {auditMaintenance} from '../lib/dual-maintenance-fixture.mjs';
import {sponsoredChange} from '../../coordination/dual-maintenance-data.mjs';
import {ownedFixture} from '../lib/dual-owned-fixture.mjs';
import {MAX_U64} from '../../coordination/dual-arithmetic.mjs';
const k=x=>x.repeat(28),h=x=>x.repeat(32),policy=k('aa'),payer=k('33');
const scripts={core:{hash:policy,script:{code:'00',version:'V3'}},specialist:{hash:k('dd')}};
const blake=b=>createHash('sha256').update(b).digest('hex'); // double, not ledger hash
const slots={invalidBefore:100,invalidHereafter:110},window={validFrom:10000n,validUntil:20000n};
const mesh={serializePlutusScript:()=>({address:'70'+policy}),serializeAddressObj:a=>a,pubKeyAddress:k=>'60'+k,serializeData:d=>d,resolveScriptRef:s=>s.code,output:o=>o,minCoin:()=>2500000n,spend:{pubKey:x=>({kind:'fund',...x}),plutus:x=>({kind:'script',...x})},collateral:x=>({kind:'collateral',...x}),referenceInput:x=>({kind:'reference',...x}),validity:x=>({kind:'validity',...x}),guard:{pubKey:x=>({kind:'guard',...x})}};
const f=ownedFixture(policy,'single',window,blake).f;
const data=kind=>kind==='root'?f.root.data:kind==='sentinel'?f.before.at(-1).data:kind==='receipt'?f.after.at(-1).data:f.before.slice(0,-1).find(s=>decodeOwnedFinancial(s.data).financial.kind===kind).data;
const decode=(kind,d)=>kind==='root'?decodeOwnedRoot(d):['agreement','need'].includes(kind)?decodeOwnedFinancial(d):decodeDualOrderNode(d);
const stripDeposit=(kind,d)=>{const x=decode(kind,d);if(kind==='root')delete x.root.technicalDeposit;else if(['agreement','need'].includes(kind))delete x.financial[kind].technicalDeposit;else delete x.technicalDeposit;return x;};
for(const [i,kind] of STATE_KINDS.entries()){
 test('top-up '+kind+' conserva todo excepto depósito',()=>{const d=data(kind),before=structuredClone(d),r=stateTopup(d,kind,payer,2000000n,policy);assert.deepEqual(stripDeposit(kind,r.successor),stripDeposit(kind,d));assert.equal(r.successorCoin,r.depositBefore+2000000n);assert.equal(r.principal,0n);assert.equal(r.payment,null);assert.deepEqual(r.redeemer,{alternative:5,fields:[payer,2000000n,BigInt(i)]});assert.deepEqual(d,before);});
 test('constructor '+kind+' usa referencia correcta y firmante',()=>{const p=prepareStateFixture(scripts,kind,window,slots,mesh,blake,{});assert.equal(p.options.knownUtxos.length,kind==='root'?4:5);assert.equal(p.root===null,kind==='root');assert.equal(p.parts.filter(x=>x.kind==='script').length,1);assert.equal(p.parts.filter(x=>x.kind==='guard').length,1);assert.equal(p.holder.input.txHash,BigInt(kind==='receipt'?92:82).toString(16).padStart(64,'0'));assert.notEqual(p.effect.depositOwner,payer);});
}
for(const [name,kind,sponsor,increase,p] of [['negativo','root',payer,-1n,policy],['cero','root',payer,0n,policy],['desborde','root',payer,MAX_U64,policy],['sin consentimiento','root',null,1n,policy],['Number','root',payer,1,policy],['política cruzada','root',payer,1n,k('bb')],['tipo cruzado','need',payer,1n,policy],['tipo inválido','commitment',payer,1n,policy]])test('rechaza '+name,()=>assert.throws(()=>stateTopup(data('root'),kind,sponsor,increase,p)));
test('sentinela no puede convertirse en recibo',()=>assert.throws(()=>stateTopup(data('sentinel'),'receipt',payer,1n,policy)));
test('recibo no puede convertirse en sentinela',()=>assert.throws(()=>stateTopup(data('receipt'),'sentinel',payer,1n,policy)));
const r=n=>({txHash:h(n),outputIndex:0}),expected={hash:policy,scriptRef:'00',networkMagic:1};
const obs=(n,changes={})=>({ref:r(n),scriptHash:policy,scriptRef:'00',networkMagic:1,unspent:true,...changes});
test('selección determinista de holder',()=>assert.deepEqual(selectReference(expected,[obs('02'),obs('01')]).ref,r('01')));
test('sustituye holder consumido con idéntico código',()=>assert.deepEqual(selectReference(expected,[obs('01',{unspent:false}),obs('02')]).ref,r('02')));
for(const [label,changes] of [['consumido',{unspent:false}],['red ajena',{networkMagic:0}],['hash ajeno',{scriptHash:k('bb')}],['bytes diferentes',{scriptRef:'01'}]])test('holder '+label+' no disponible',()=>assert.equal(selectReference(expected,[obs('01',changes)]).status,'REFERENCE_UNAVAILABLE'));
test('ningún holder no es revocación económica',()=>assert.deepEqual(selectReference(expected,[]),{status:'REFERENCE_UNAVAILABLE',ref:null}));
test('rechaza observaciones duplicadas',()=>assert.throws(()=>selectReference(expected,[obs('01'),obs('01')])));
test('rechaza fan-out superior a 16',()=>assert.throws(()=>selectReference(expected,Array.from({length:17},(_,i)=>obs(i.toString(16).padStart(2,'0'))))));
test('rechaza disponibilidad no acreditada por adaptador',()=>assert.throws(()=>selectReference(expected,[obs('01',{unspent:null})])));
const terms={specialistHash:k('dd'),networkMagic:1,deposit:2000000n,payer,acceptNoRefundRoute:true};
test('registro exige aceptación expresa, no autoriza fondos ni envío',()=>{const t=registrationFundingTerms(terms);assert.equal(t.registrationFundingAuthorized,false);assert.equal(t.unilateralDeregistrationAllowed,false);assert.equal(t.refundGuaranteed,false);});
test('registro sin aceptación explícita se rechaza',()=>assert.throws(()=>registrationFundingTerms({...terms,acceptNoRefundRoute:false})));
test('registro no confunde depósito con precio',()=>assert.throws(()=>registrationFundingTerms({...terms,deposit:2})));
const rawData=d=>typeof d==='string'?Buffer.from(d,'hex'):typeof d==='bigint'?d:Array.isArray(d)?d.map(rawData):{tag:121n+BigInt(d.alternative),value:d.fields.map(rawData)};
function auditor(kind){
 const p=prepareStateFixture(scripts,kind,window,slots,mesh,blake,{}),fee=1000000n,refData=r=>[Buffer.from(r.txHash,'hex'),BigInt(r.outputIndex)],addressBytes=a=>Buffer.from(a,'hex');
 const o=p.outputs[0],token=Object.keys(o.value).find(k=>k!=='lovelace');
 const out=new Map([[0n,addressBytes(o.address)],[1n,[o.value.lovelace,new Map([[Buffer.from(policy,'hex'),new Map([[Buffer.from(token.slice(56),'hex'),1n]])]])]],[2n,[1n,{tag:24n,value:Buffer.from([0])}]]]);
 const body=new Map([[0n,[refData(p.commitment.input),refData(p.funding.input)]],[1n,[out,[addressBytes(p.changeAddress),sponsoredChange(500000000n,fee,p.effect.increase,0n)]]],[2n,fee],[3n,110n],[8n,100n],[11n,Buffer.alloc(32)],[13n,[refData(p.collateral.input)]],[18n,[...(p.root?[refData(p.root.input)]:[]),refData(p.holder.input)]],[14n,[Buffer.from(payer,'hex')]]]);
 const tx={body,witness:new Map([[5n,new Map([[[0n,0n],[rawData(p.effect.redeemer),[100n,100n]]]])]]),bodyBytes:Buffer.from('test'),bytes:1000};
 const built={txHash:blake(tx.bodyBytes),fee};
 const run=()=>auditMaintenance(tx,built,p,{max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',collateral_percent:'150'},{blake,decodeData:()=>o.data,addressBytes});return {p,tx,run};
}
for(const kind of STATE_KINDS)test('auditor forma '+kind,()=>assert.equal(auditor(kind).run().mem,100n));
test('auditor raíz rechaza referencia extra',()=>{const {tx,run}=auditor('root');tx.body.get(18n).push([Buffer.alloc(32),0n]);assert.throws(run);});
test('auditor recibo rechaza holder obsoleto',()=>{const {tx,run}=auditor('receipt');tx.body.get(18n)[1]=[Buffer.from('52'.padStart(64,'0'),'hex'),0n];assert.throws(run);});
test('fixture de centinela conserva enlace no vacío',()=>{const p=prepareStateFixture(scripts,'sentinel',window,slots,mesh,blake,{});const old=decodeDualOrderNode(p.commitment.output.plutusData),next=decodeDualOrderNode(p.effect.successor);assert.ok(old.nextKey);assert.equal(next.nextKey,old.nextKey);assert.equal(next.key,null);});
