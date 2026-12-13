import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {splitCanonicalFixture} from '../lib/dual-split-canonical-fixture.mjs';
import {dualIdentityPreimage,prepareSplitSettlementTransaction} from '../../coordination/dual-split-transaction-probe.mjs';
import {dualPreimage} from '../lib/dual-vertical-fixture.mjs';
const blake=b=>createHash('sha256').update(b).digest('hex'); // doble sólo para suite offline
const core='aa'.repeat(28),specialist='bb'.repeat(28),custody='cc'.repeat(28),scripts={policy:{hash:core,script:{code:'43010203',version:'V3'}},custody:{hash:custody,script:{code:'4106',version:'V3'}},settlement:{hash:specialist,script:{code:'420405',version:'V3'}}};
const part=kind=>args=>({kind,args});
const mesh={resolveScriptHash:c=>c==='43010203'?core:c==='4106'?custody:specialist,resolveScriptRef:s=>s.code,serializeData:dualPreimage,serializePlutusScript:s=>({address:'70'+custody}),pubKeyAddress:k=>k,serializeAddressObj:k=>'60'+k,deserializeAddress:a=>({pubKeyHash:a.slice(2)}),serializeRewardAddress:k=>'f0'+k,spend:{pubKey:part('key'),plutus:part('spend')},collateral:part('collateral'),referenceInput:part('reference'),validity:part('validity'),output:part('output'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')}};
const slots={invalidBefore:130000000,invalidHereafter:130000060},timeAt=n=>1785683200000+(n-slots.invalidBefore)*1000;
const txWindow={validFrom:BigInt(timeAt(slots.invalidBefore)),validUntil:BigInt(timeAt(slots.invalidHereafter))};
// Mock serialización de datums: puede incluir constructors ajenos a las preimágenes;
// basta un registro determinista de los argumentos, no se presenta como CBOR.
mesh.serializeData=d=>JSON.stringify(d,(_,v)=>typeof v==='bigint'?String(v):v);
const setup=(s='single')=>splitCanonicalFixture(structuredClone(scripts),s,txWindow,slots,mesh,blake,timeAt,3000000n);
const modes=['distributed-6','full-4','recipients-5'];
for(const mode of modes)test('partes P/C '+mode,()=>{const {plan,args}=setup(mode);assert.equal(plan.intent.profile,'dual-split-order/probe-v1');assert.equal(plan.intent.custody,custody);assert.equal(plan.intent.references.length,3);assert.ok(plan.parts.filter(p=>p.kind==='spend').every(p=>p.args.script.reference.txHash===args.custodyReference.input.txHash));assert.equal(plan.parts.find(p=>p.kind==='mint').args.script.reference.txHash,args.policyReference.input.txHash);assert.equal(plan.intent.mint.data.alternative,3);assert.ok(plan.intent.spends.every(s=>[6,7].includes(s.data.alternative)&&s.data.fields[0]===core));assert.equal(plan.intent.withdraw.data.fields[1],custody);});
import {auditAndAdmitSplitSettlement} from '../../coordination/dual-split-settlement-audit-probe.mjs';
import {v3LanguageView} from '../../coordination/dual-cbor-metrics.mjs';
import {orderIntentDigest} from '../../coordination/dual-sp-admission.mjs';
const hex=s=>Buffer.from(s,'hex');
const head=(m,x)=>{x=BigInt(x);const n=x<24n?0:x<=255n?1:x<=65535n?2:x<=0xffffffffn?4:8;if(!n)return Buffer.from([m*32+Number(x)]);const b=Buffer.alloc(n+1);b[0]=m*32+24+Math.log2(n);for(let i=n;i>0;i--){b[i]=Number(x&255n);x>>=8n;}return b;};
function enc(x){if(typeof x==='bigint')return x>=0n?head(0,x):head(1,-1n-x);if(Buffer.isBuffer(x))return Buffer.concat([head(2,x.length),x]);if(Array.isArray(x))return Buffer.concat([head(4,x.length),...x.map(enc)]);if(x instanceof Map)return Buffer.concat([head(5,x.size),...[...x].flatMap(([k,v])=>[enc(k),enc(v)])]);if(x===true)return hex('f5');if(x===null)return hex('f6');return Buffer.concat([head(6,x.tag),enc(x.value)]);}

const environment={networkMagic:1,protocolMajor:11,parameters:{epoch:'331',max_tx_size:'16384',min_fee_a:'44',min_fee_b:'155381',coins_per_utxo_size:'4310',key_deposit:'2000000',max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',max_val_size:'5000',collateral_percent:'150',max_collateral_inputs:'3',price_mem:'0.0577',price_step:'0.0000721',min_fee_ref_script_cost_per_byte:'15'},costModels:{rest:{serialization:'node:v8.serialize',entries:3,bytes:10,sha256:'01'.repeat(32)},mesh:{serialization:'node:v8.serialize',entries:3,bytes:10,sha256:'02'.repeat(32)},node:'test',v8:'test'}};
const costs=Array.from({length:350},(_,i)=>i-5),rd=r=>[hex(r.txHash),BigInt(r.outputIndex)];
const data=d=>typeof d==='bigint'||typeof d==='number'?BigInt(d):typeof d==='string'?hex(d):Array.isArray(d)?d.map(data):{tag:d.alternative<7?121n+BigInt(d.alternative):1280n+BigInt(d.alternative-7),value:d.fields.map(data)};
const zero={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};
function scenario(mode='distributed-6'){
 const {args,plan}=setup(mode),i=plan.intent,fee=2000000n;
 const out=o=>{const [coin,nft]=o.amount;return new Map([[0n,hex(o.address)],[1n,nft?[coin.quantity,new Map([[hex(i.policy),new Map([[hex(nft.unit.slice(56)),nft.quantity]])]])]:coin.quantity],[2n,[1n,{tag:24n,value:enc(data(o.datum.data))}]]]);};
 const inputRefs=[i.funding.ref,...i.spends.map(s=>s.ref)].sort((a,b)=>a.txHash.localeCompare(b.txHash)||a.outputIndex-b.outputIndex);
 const index=r=>inputRefs.findIndex(x=>x.txHash===r.txHash&&x.outputIndex===r.outputIndex);
 const budgets=new Map([...i.spends.map(s=>[[0n,BigInt(index(s.ref))],[data(s.data),[100000n,10000000n]]]),[[1n,0n],[data(i.mint.data),[100000n,10000000n]]],[[3n,0n],[data(i.withdraw.data),[100000n,10000000n]]]]);
 const change=i.funding.coin-i.receiptDeposit-fee,total=3000000n;
 const b=new Map([[0n,{tag:258n,value:inputRefs.map(rd)}],[1n,[...i.outputs.map(out),[hex('60'+i.payer),change]]],[2n,fee],[3n,BigInt(slots.invalidHereafter)],[8n,BigInt(slots.invalidBefore)],[9n,new Map([[hex(i.policy),new Map([[hex(i.receiptToken),1n]])]])],[11n,Buffer.alloc(32)],[13n,[rd(i.collateral.ref)]],[14n,{tag:258n,value:i.requiredSigners.map(hex)}],[18n,[i.rootRef,...i.references.map(r=>r.ref)].map(rd)],[16n,[hex('60'+i.payer),i.collateral.coin-total]],[17n,total],[5n,new Map([[hex('f0'+specialist),0n]])]]);
 const w=new Map([[5n,budgets]]),actions=[...budgets.keys()].map(([tag,index])=>({tag:tag===0n?'SPEND':tag===1n?'MINT':'REWARD',index:Number(index),budget:{mem:100000,steps:10000000}}));
 Object.assign(args,{environment:structuredClone(environment),costs:[...costs],reserves:{...zero},expectedIntentDigest:orderIntentDigest(i)});
 let calls=0;const deps={mesh,blake,timeAt,evaluateFinal:async(cbor,utxos)=>{calls++;assert.equal(cbor,args.cbor);assert.equal(utxos.length,plan.options.knownUtxos.length);return actions;}};
 const rebuild=()=>{b.set(11n,hex(blake(Buffer.concat([enc(budgets),v3LanguageView(costs)]))));args.cbor=enc([b,w,true,null]).toString('hex');};rebuild();return {args,deps,b,w,budgets,actions,rebuild,i,calls:()=>calls};
}
const run=x=>auditAndAdmitSplitSettlement(x.args,x.deps);
for(const mode of modes)test('preadmisión '+mode,async()=>{const x=scenario(mode),r=await run(x);assert.equal(r.status,'TECHNICAL_PRE_ADMITTED');assert.equal(r.evaluation,'LOCAL_SUCCESS');assert.equal(r.referenceScriptBytes,6n);assert.equal(r.fee,2000000n);assert.equal(r.deployable,false);assert.equal(x.calls(),1);});
for(const [name,edit] of [
 ['titular financiero cambiado',x=>x.args.observed.financial[0].datum.data.fields[1]='99'.repeat(28)],
 ['titular raíz cambiado',x=>x.args.observed.root.datum.data.fields[1]='99'.repeat(28)],
 ['estado en P',x=>x.args.observed.financial[0].address='70'+core],
 ['raiz en P',x=>x.args.observed.root.address='70'+core],
 ['predecesor en P',x=>x.args.receipt.predecessor.address='70'+core],
 ['C igual a P',x=>x.args.config.custody=core],
 ['holder C adulterado',x=>x.args.custodyReference.output.scriptRef='00'],
 ['wrapper ausente',x=>x.args.observed.financial[0].datum.data=x.args.observed.financial[0].datum.data.fields[0]],
 ['Maintenance ajeno',x=>x.args.scripts.maintenance=structuredClone(x.args.scripts.settlement)],
 ['propuesta obsoleta',x=>x.args.proposal.contextHash='00'.repeat(32)],
 ['holder adulterado',x=>x.args.policyReference.output.scriptRef='00'],
 ['cap cambiado sin autorización',x=>x.args.maxFee++],
 ['input adicional',x=>x.b.get(0n).value.push(rd(x.i.collateral.ref))],
 ['input duplicado',x=>x.b.get(0n).value[0]=x.b.get(0n).value[1]],
 ['orden inputs',x=>x.b.get(0n).value.reverse()],
 ['referencia faltante',x=>x.b.get(18n).pop()],
 ['referencia adicional',x=>x.b.get(18n).push(rd(x.i.collateral.ref))],
 ['colateral ajeno',x=>x.b.set(13n,[rd(x.i.funding.ref)])],
 ['vigencia alterada',x=>x.b.set(8n,101n)],
 ['red incorrecta',x=>x.b.set(15n,1n)],
 ['mint omitido',x=>x.b.delete(9n)],
 ['mint token ajeno',x=>x.b.set(9n,new Map([[hex(x.i.policy),new Map([[hex('ab'.repeat(32)),1n]])]]))],
 ['mint cantidad distinta',x=>x.b.set(9n,new Map([[hex(x.i.policy),new Map([[hex(x.i.receiptToken),2n]])]]))],
 ['certificado inesperado',x=>x.b.set(4n,[])],
 ['firmante omitido',x=>x.b.get(14n).value.pop()],
 ['firmante duplicado',x=>x.b.get(14n).value.push(x.b.get(14n).value[0])],
 ['retiro positivo',x=>x.b.set(5n,new Map([[hex('f0'+specialist),1n]]))],
 ['credencial cruzada',x=>x.b.set(5n,new Map([[hex('f0'+core),0n]]))],
 ['withdraw omitido',x=>x.b.delete(5n)],
 ['output en P',x=>x.b.get(1n)[0].set(0n,hex('70'+core))],
 ['mint ABI anterior',x=>{const r=[...x.budgets].find(([k])=>k[0]===1n);r[1][0]=data({alternative:0,fields:x.i.mint.data.fields});}],
 ['withdraw C falso',x=>{const r=[...x.budgets].find(([k])=>k[0]===3n);const d=structuredClone(x.i.withdraw.data);d.fields[1]=core;r[1][0]=data(d);}],
 ['destino alterado',x=>x.b.get(1n)[0].set(0n,hex('60'+x.i.payer))],
 ['coin alterado',x=>x.b.get(1n)[0].get(1n)[0]++],
 ['datum alterado',x=>x.b.get(1n)[0].set(2n,[1n,{tag:24n,value:enc(data({alternative:0,fields:[]}))}])],
 ['cambio alterado',x=>x.b.get(1n).at(-1)[1]++],
 ['output extra',x=>x.b.get(1n).push([hex('60'+x.i.payer),1n])],
 ['retorno colateral alterado',x=>x.b.get(16n)[1]++],
 ['redeemer ausente',x=>x.budgets.delete([...x.budgets.keys()][0])],
 ['redeemer cambiado',x=>[...x.budgets.values()][0][0]=0n],
 ['índice cambiado',x=>[...x.budgets.keys()][0][1]=99n],
 ['presupuesto cero',x=>[...x.budgets.values()][0][1][0]=0n],
 ['testigo de firma',x=>x.w.set(0n,[])],
 ['testigo datum',x=>x.w.set(4n,[])],
 ['duplicado semántico mint',x=>{const m=x.b.get(9n);m.set(Buffer.from([...m.keys()][0]),[...m.values()][0]);}],
 ['duplicado semántico redeemer',x=>{const r=[...x.budgets];x.budgets.delete(r[1][0]);x.budgets.set([...r[0][0]],r[0][1]);}]
 ])test('rechaza '+name,async()=>{const x=scenario();edit(x);x.rebuild();await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
for(const [name,edit] of [['cost vector distinto',x=>x.args.costs[0]++],['CBOR sobrante',x=>x.args.cbor+='00'],['red distinta',x=>x.args.environment.networkMagic=0],['versión no soportada',x=>x.args.environment.protocolMajor=12]])test('rechaza '+name,async()=>{const x=scenario();edit(x);await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
for(const [name,edit] of [['evaluación incompleta',x=>x.actions.pop()],['evaluación duplicada',x=>x.actions.push(x.actions[0])],['evaluación excede memoria',x=>x.actions[0].budget.mem++],['propósito ajeno',x=>x.actions[0].tag='CERT'],['índice ajeno',x=>x.actions[0].index=99]])test('rechaza '+name,async()=>{const x=scenario();edit(x);await assert.rejects(()=>run(x));assert.equal(x.calls(),1);});
for(const [field,code,margin] of [['reserveMem','EX_MEM_RESERVE','marginMem'],['reserveBytes','TX_SIZE_RESERVE','marginBytes'],['reserveSteps','EX_STEPS_RESERVE','marginSteps']])test('reserva '+field,async()=>{const x=scenario(),a=await run(x);x.args.reserves[field]=a[margin]+1n;const r=await run(x);assert.equal(r.status,'TECHNICAL_REJECTED');assert.deepEqual(r.issues.map(i=>i.code),[code]);assert.equal(x.calls(),1);});
test('fee supera máximo autorizado',async()=>{const x=scenario();x.args.maxFee=1999999n;x.args.expectedIntentDigest=orderIntentDigest(prepareSplitSettlementTransaction(x.args,mesh,blake,timeAt).intent);const r=await run(x);assert.deepEqual(r.issues.map(i=>i.code),['FEE_CAP']);assert.equal(x.calls(),0);});
test('evaluador no puede modificar contexto privado',async()=>{const x=scenario(),old=x.args.cbor,fn=x.deps.evaluateFinal;x.deps.evaluateFinal=async(c,u)=>{const a=await fn(c,u);x.args.cbor='00';x.args.environment.parameters.max_tx_size='1';return a;};const r=await run(x);assert.equal(r.status,'TECHNICAL_PRE_ADMITTED');assert.equal(r.unsignedDigest,blake(Buffer.from(old,'hex')));});
test('orden de observaciones no altera intención V2',()=>{const {args,plan}=setup('full-4');args.observed.financial.reverse();const p=prepareSplitSettlementTransaction(args,mesh,blake,timeAt);assert.equal(orderIntentDigest(p.intent),orderIntentDigest(plan.intent));});
test('propietario alterado únicamente en sucesor',async()=>{const x=scenario();const d=structuredClone(x.i.outputs[0].datum.data);d.fields[1]='99'.repeat(28);x.b.get(1n)[0].set(2n,[1n,{tag:24n,value:enc(data(d))}]);x.rebuild();await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
test('fee insuficiente aunque conserva cambio',async()=>{const x=scenario();x.b.set(2n,1n);x.b.get(1n).at(-1)[1]=x.i.funding.coin-x.i.receiptDeposit-1n;x.rebuild();const r=await run(x);assert.ok(r.issues.some(i=>i.code==='FEE'));assert.equal(r.evaluation,'NOT_RUN');assert.equal(x.calls(),0);});
test('min ADA insuficiente',async()=>{const x=scenario();x.args.environment.parameters.coins_per_utxo_size='1000000';const r=await run(x);assert.ok(r.issues.some(i=>i.code==='MIN_ADA'));assert.equal(x.calls(),0);});
test('valor supera tamaño máximo',async()=>{const x=scenario();x.args.environment.parameters.max_val_size='1';const r=await run(x);assert.ok(r.issues.some(i=>i.code==='VALUE_SIZE'));assert.equal(x.calls(),0);});
test('colateral insuficiente aunque conserva retorno',async()=>{const x=scenario();x.b.set(17n,1n);x.b.get(16n)[1]=x.i.collateral.coin-1n;x.rebuild();const r=await run(x);assert.ok(r.issues.some(i=>i.code==='COLLATERAL'));assert.equal(x.calls(),0);});
