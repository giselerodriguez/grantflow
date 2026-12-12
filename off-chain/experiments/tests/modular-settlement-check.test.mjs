import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {con,dataRef} from '../../coordination/linked-settlement-builder.mjs';
import {linkedFixture,ref,ada} from '../lib/linked-settlement-fixture.mjs';
import {probeContext,prepareModularProbe} from '../lib/modular-settlement-plan.mjs';
import {auditLinked,fromCbor} from '../lib/linked-cbor-audit.mjs';
// Dobles: estos datos no son scripts compilados, ni CBOR real, ni BLAKE2b.
const hash=b=>createHash('sha256').update(b).digest('hex');
const encode=d=>Buffer.from(JSON.stringify(d,(_,v)=>typeof v==='bigint'?{$int:String(v)}:v)).toString('hex');
const decodeData=s=>JSON.parse(Buffer.from(s,'hex').toString(),(_,v)=>v&&typeof v==='object'&&'$int'in v?BigInt(v.$int):v);
const codec={decodeData,blake:hash};
const bp=Buffer.from('synthetic blueprint placeholder');
const core={hash:'ab'.repeat(28),script:{code:'abcd',version:'V3'}},specialist={hash:'cd'.repeat(28),script:{code:'cdef',version:'V3'}};
const scripts={blueprintSha256:hash(bp),core,specialist};
const address='addr_test1script',part=kind=>args=>({kind,...args});
const mesh={resolveScriptHash:code=>code===core.script.code?core.hash:code===specialist.script.code?specialist.hash:'',serializePlutusScript:()=>({address}),deserializeAddress:a=>a===address?{scriptHash:core.hash}:{pubKeyHash:a.slice(10)},serializeAddressObj:k=>'addr_test1'+k,pubKeyAddress:k=>k,resolveScriptRef:s=>s.code+'01',serializeRewardAddress:h=>'stake_test1'+h,spend:{pubKey:part('pubKey'),plutus:part('spend')},collateral:part('collateral'),referenceInput:part('ref'),output:part('out'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')}};
const addressBytes=a=>Buffer.from(a===address?'70'+core.hash:'60'+a.slice(10),'hex');
function fixture(){const {input}=linkedFixture(bp,mesh,codec,encode,(i,m)=>probeContext(i,m,scripts));input.specialistReference={input:ref(11),output:{address:input.changeAddress,amount:[{unit:'lovelace',quantity:'100000000'}],scriptHash:specialist.hash,scriptRef:mesh.resolveScriptRef(specialist.script)}};return input;}
const plan=i=>prepareModularProbe(i,mesh,codec,scripts);
const refData=r=>[Buffer.from(r.txHash,'hex'),BigInt(r.outputIndex)];
function cborData(d){if(typeof d==='string')return Buffer.from(d,'hex');if(typeof d==='bigint')return d;if(Array.isArray(d))return d.map(cborData);const n=d.alternative;return {tag:BigInt(n<7?121+n:1280+n-7),value:d.fields.map(cborData)};}
const params={max_tx_size:16384,max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',collateral_percent:150,min_fee_a:44,min_fee_b:155381};
function sample(){const input=fixture(),p=plan(input),e=p.expected,fee=2n*ada;
 const refs=[input.funding.input,...e.spends.map(s=>s.ref)].sort((a,b)=>a.txHash.localeCompare(b.txHash));
 const redeemers=new Map(e.spends.map(s=>[[0n,BigInt(refs.findIndex(r=>r.txHash===s.ref.txHash))],[cborData(s.data),[100n,200n]]]));
 redeemers.set([1n,0n],[cborData(e.mintRedeemer),[100n,200n]]);redeemers.set([3n,0n],[cborData(e.withdrawal.data),[100n,200n]]);
 const outs=e.outputs.map(o=>{const token=Object.keys(o.value).find(k=>k!=='lovelace');return new Map([[0n,addressBytes(o.address)],[1n,token?[o.value.lovelace,new Map([[Buffer.from(core.hash,'hex'),new Map([[Buffer.from(token.slice(56),'hex'),1n]])]])]:o.value.lovelace],[2n,[1n,{tag:24n,value:Buffer.from(encode(o.data),'hex')}]]]);});
 outs.push([addressBytes(input.changeAddress),100n*ada-input.receiptDeposit-fee]);
 const body=new Map([[0n,refs.map(refData)],[1n,outs],[2n,fee],[5n,new Map([[Buffer.from('f0'+specialist.hash,'hex'),0n]])],[9n,new Map([[Buffer.from(core.hash,'hex'),new Map(Object.entries(e.mint).map(([k,v])=>[Buffer.from(k,'hex'),v]))]])],[11n,Buffer.alloc(32)],[13n,[refData(input.collateral.input)]],[14n,e.signers.map(k=>Buffer.from(k,'hex'))],[18n,[input.root,input.referenceScript,input.specialistReference].map(u=>refData(u.input))],[17n,3n*ada],[16n,[addressBytes(input.changeAddress),17n*ada]]]);
 const bodyBytes=Buffer.from('synthetic decoded body'),t={body,witness:new Map([[5n,redeemers]]),bodyBytes,bytes:4000},built={fee,txHash:hash(bodyBytes)};
 return {input,p,t,built,redeemers,raw:{...params}};
}
const audit=({input,p,t,built,raw})=>auditLinked(t,built,p,input,raw,{blake:hash,decodeData,addressBytes});
test('plan modular conserva seis spends y nueve salidas, añade un withdraw cero',()=>{const i=fixture(),p=plan(i);assert.equal(i.solution.total,130n*ada);assert.equal(p.expected.spends.length,6);assert.equal(p.expected.outputs.length,9);assert.equal(p.options.knownUtxos.length,11);const w=p.parts.filter(x=>x.kind==='withdraw');assert.equal(w.length,1);assert.equal(w[0].amount,0n);assert.deepEqual(w[0].script,{reference:i.specialistReference.input});assert.deepEqual(w[0].redeemer.data,con(0,[core.hash,dataRef(p.expected.spends[0].ref),i.agreementHash]));});
test('plan no altera entrada',()=>{const i=fixture(),before=encode({...i,blueprintBytes:undefined});plan(i);assert.equal(encode({...i,blueprintBytes:undefined}),before);});
for(const [name,mutate] of [
 ['referencia ausente',i=>delete i.specialistReference],['referencia solapada',i=>i.specialistReference.input=i.root.input],['hash incorrecto',i=>i.specialistReference.output.scriptHash=core.hash],['script incorrecto',i=>i.specialistReference.output.scriptRef='00'],['seed incorrecto',i=>i.seed=ref(101)],['blueprint distinto',i=>i.blueprintBytes=Buffer.from('bad')],['acuerdo incorrecto',i=>i.agreementHash='00'.repeat(32)],['mainnet',i=>i.networkMagic=764824073],['contexto obsoleto',i=>i.contextHash='00'.repeat(32)],['solución alterada',i=>i.solution.allocations[0].amount+=1n]
])test('plan rechaza '+name,()=>{const i=fixture();mutate(i);assert.throws(()=>plan(i));});
test('auditor acepta ocho redeemers, suma y cota firmada',()=>{const x=sample(),r=audit(x);assert.equal(r.mem,'800');assert.equal(r.steps,'1600');assert.equal(r.estimated_signed_bytes,4236);assert.equal(r.budgets.length,8);});
for(const [name,mutate] of [
 ['withdraw ausente',x=>x.t.body.delete(5n)],['withdraw positivo',x=>x.t.body.set(5n,new Map([[Buffer.from('f0'+specialist.hash,'hex'),1n]]))],['credencial de clave',x=>x.t.body.set(5n,new Map([[Buffer.from('e0'+specialist.hash,'hex'),0n]]))],['especialista ajeno',x=>x.t.body.set(5n,new Map([[Buffer.from('f0'+core.hash,'hex'),0n]]))],['withdraw adicional',x=>x.t.body.get(5n).set(Buffer.from('f0'+core.hash,'hex'),0n)],['referencia omitida',x=>x.t.body.get(18n).pop()],['referencia adicional',x=>x.t.body.get(18n).push(refData(ref(99)))],['redeemer omitido',x=>x.redeemers.delete([...x.redeemers.keys()].at(-1))],['propósito incorrecto',x=>{const k=[...x.redeemers.keys()].at(-1);k[0]=2n;}],['índice incorrecto',x=>{const k=[...x.redeemers.keys()].at(-1);k[1]=1n;}],['ancla incorrecta',x=>{const v=[...x.redeemers.values()].at(-1);v[0].value[1]=cborData(dataRef(ref(99)));}],['política incorrecta',x=>{[...x.redeemers.values()].at(-1)[0].value[0]=Buffer.alloc(28);}],['acuerdo incorrecto',x=>{[...x.redeemers.values()].at(-1)[0].value[2]=Buffer.alloc(32);}],['exunits cero',x=>{[...x.redeemers.values()].at(-1)[1][0]=0n;}],['exunits excedidos',x=>{x.raw.max_tx_ex_mem='799';}],['tamaño excedido',x=>{x.raw.max_tx_size=4235;}],['colateral insuficiente',x=>{x.t.body.set(17n,1n);}],['retorno colateral incorrecto',x=>{x.t.body.get(16n)[1]-=1n;}],['cambio alterado',x=>{x.t.body.get(1n).at(-1)[1]-=1n;}],['pago alterado',x=>{x.t.body.get(1n).find(o=>o instanceof Map&&typeof o.get(1n)==='bigint').set(1n,1n);}],['mint alterado',x=>{[...x.t.body.get(9n).values()][0].set(Buffer.alloc(32),1n);}],['firma inesperada',x=>x.t.witness.set(0n,[])],['script inline inesperado',x=>x.t.witness.set(7n,[])],['certificado inesperado',x=>x.t.body.set(4n,[])],['hash incorrecto',x=>x.built.txHash='00'.repeat(32)]
])test('auditor rechaza '+name,()=>{const x=sample();mutate(x);assert.throws(()=>audit(x));});
test('constructor 10 se decodifica como 10, no 1162',()=>assert.deepEqual(fromCbor({tag:1283n,value:[]}),con(10)));

test('auditor admite ventana exacta únicamente si el plan la exige',()=>{const x=sample();x.p.expected.validity={invalidBefore:100,invalidHereafter:200};x.t.body.set(8n,100n);x.t.body.set(3n,200n);assert.equal(audit(x).mem,'800');});
test('auditor rechaza intervalo adulterado o ausente',()=>{for(const mode of ['wrong','missing','unexpected']){const x=sample();if(mode!=='unexpected')x.p.expected.validity={invalidBefore:100,invalidHereafter:200};if(mode!=='missing'){x.t.body.set(8n,100n);x.t.body.set(3n,201n);}assert.throws(()=>audit(x));}});
test('auditor informa presupuesto estructural antes de rechazar exceso',()=>{const x=sample();x.raw.max_tx_ex_mem='799';let result;assert.throws(()=>auditLinked(x.t,x.built,x.p,x.input,x.raw,{blake:hash,decodeData,addressBytes,reportBudget:r=>{result=r;}}));assert.equal(result.mem,'800');assert.equal(result.budgets.length,8);});

test('F4D2 delega límites técnicos al gate sin desactivar auditoría semántica',()=>{const x=sample();x.raw.max_tx_ex_mem='799';const call=()=>auditLinked(x.t,x.built,x.p,x.input,x.raw,{blake:hash,decodeData,addressBytes,enforceBudget:false});assert.equal(call().mem,'800');x.t.body.get(1n).at(-1)[1]--;assert.throws(call);});
