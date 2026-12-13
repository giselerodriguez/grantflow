import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {auditAndAdmitSplitMaintenance} from '../../coordination/dual-split-maintenance-admission-probe.mjs';
import {v3LanguageView} from '../../coordination/dual-cbor-metrics.mjs';
import {prepareSplitMaintenanceIntent} from '../../coordination/dual-split-maintenance-intent-probe.mjs';
import {prepareSplitMaintenanceTransaction} from '../../coordination/dual-split-maintenance-transaction-probe.mjs';
import {prepareSplitMaintenanceFixture} from '../lib/dual-split-maintenance-fixture.mjs';
import {prepareSplitDelegatedFixture} from '../lib/dual-split-delegated-fixture.mjs';
import {STATE_KINDS} from '../../coordination/dual-split-state-maintenance-probe.mjs';
import {decodeOwnedRoot,encodeOwnedRoot} from '../../coordination/dual-owned-data.mjs';
import {orderIntentDigest} from '../../coordination/dual-sp-admission.mjs';
const k=x=>x.repeat(28),policy=k('aa'),payer=k('33'),blake=b=>createHash('sha256').update(b).digest('hex'); // double; no identidad ledger
const scripts={policy:{hash:policy},issuance:{hash:k('99')},custody:{hash:k('bb'),script:{code:'43010203',version:'V3'}},settlement:{hash:k('dd')},maintenance:{hash:k('ee'),script:{code:'420405',version:'V3'}}};
const slots={invalidBefore:100,invalidHereafter:200},window={validFrom:10000n,validUntil:20000n};
const mesh={serializeRewardAddress:k=>'f0'+k,withdrawal:{plutus:x=>({kind:'withdraw',...x})},serializePlutusScript:()=>({address:'70'+k('bb')}),deserializeAddress:a=>({scriptHash:a.slice(2)}),serializeAddressObj:a=>a,pubKeyAddress:k=>'60'+k,serializeData:d=>d,resolveScriptRef:s=>s.code,resolveScriptHash:c=>c==='43010203'?k('bb'):k('ee'),output:o=>o,minCoin:()=>2500000n,spend:{pubKey:x=>({kind:'fund',...x}),plutus:x=>({kind:'script',...x})},collateral:x=>({kind:'collateral',...x}),referenceInput:x=>({kind:'reference',...x}),validity:x=>({kind:'validity',...x}),guard:{pubKey:x=>({kind:'guard',...x})}};
const params={};
function setup(mode){
 const delegated=STATE_KINDS.includes(mode),p=(delegated?prepareSplitDelegatedFixture:prepareSplitMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,params);
 const normalize=u=>u?{ref:u.input,address:u.output.address,amount:u.output.amount.map(a=>({unit:a.unit,quantity:BigInt(a.quantity)})),datum:u.output.plutusData?{type:'inline',data:u.output.plutusData}:null,referenceScript:null}:null;
 const observation=u=>({ref:u.input,scriptHash:u.output.scriptHash,scriptRef:u.output.scriptRef,networkMagic:1,unspent:true});
 const observed={target:normalize(p.commitment),root:normalize(p.root),funding:normalize(p.funding),collateral:normalize(p.collateral),txWindow:window,custodyObservations:[observation(p.holder)],maintenanceObservations:delegated?[observation(p.delegation.holder)]:[]};
 const config={policy,custody:k('bb'),issuanceHash:scripts.issuance.hash,agreementHash:'55'.repeat(32),settlementHash:scripts.settlement.hash,maintenanceHash:scripts.maintenance.hash,networkMagic:1,custodyScriptRef:'43010203',maintenanceScriptRef:'420405'};
 const request={operation:mode.startsWith('refund')?'refund':'topup',kind:delegated?mode:'commitment',payer,sponsor:p.effect.sponsor,increase:p.effect.increase,paymentSupplement:p.effect.paymentSupplement,maxFee:1000000n};
 return {p,observed,config,request,scripts:structuredClone(scripts),holders:delegated?[p.holder,p.delegation.holder]:[p.holder],slots,params};
}
const hex=s=>Buffer.from(s,'hex');
const head=(m,x)=>{x=BigInt(x);const n=x<24n?0:x<=255n?1:x<=65535n?2:x<=0xffffffffn?4:8;if(!n)return Buffer.from([m*32+Number(x)]);const b=Buffer.alloc(n+1);b[0]=m*32+24+Math.log2(n);for(let i=n;i>0;i--){b[i]=Number(x&255n);x>>=8n;}return b;};
function enc(x){if(typeof x==='bigint')return x>=0n?head(0,x):head(1,-1n-x);if(Buffer.isBuffer(x))return Buffer.concat([head(2,x.length),x]);if(Array.isArray(x))return Buffer.concat([head(4,x.length),...x.map(enc)]);if(x instanceof Map)return Buffer.concat([head(5,x.size),...[...x].flatMap(([k,v])=>[enc(k),enc(v)])]);if(x===true)return hex('f5');if(x===null)return hex('f6');return Buffer.concat([head(6,x.tag),enc(x.value)]);}

const environment={networkMagic:1,protocolMajor:11,parameters:{epoch:'331',max_tx_size:'16384',min_fee_a:'44',min_fee_b:'155381',coins_per_utxo_size:'4310',key_deposit:'2000000',max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',max_val_size:'5000',collateral_percent:'150',max_collateral_inputs:'3',price_mem:'0.0577',price_step:'0.0000721',min_fee_ref_script_cost_per_byte:'15'},costModels:{rest:{serialization:'node:v8.serialize',entries:3,bytes:10,sha256:'01'.repeat(32)},mesh:{serialization:'node:v8.serialize',entries:3,bytes:10,sha256:'02'.repeat(32)},node:'test',v8:'test'}};
const costs=Array.from({length:350},(_,i)=>i-5),rd=r=>[hex(r.txHash),BigInt(r.outputIndex)];
const data=d=>typeof d==='bigint'||typeof d==='number'?BigInt(d):typeof d==='string'?hex(d):Array.isArray(d)?d.map(data):{tag:121n+BigInt(d.alternative),value:d.fields.map(data)};
const zero={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};
function scenario(mode){
 const x=setup(mode),i=prepareSplitMaintenanceIntent(x.observed,x.config,x.request,blake),fee=900000n;
 const out=o=>{const [coin,nft]=o.amount;return new Map([[0n,hex(o.address)],[1n,nft?[coin.quantity,new Map([[hex(i.policy),new Map([[hex(nft.unit.slice(56)),nft.quantity]])]])]:coin.quantity],[2n,[1n,{tag:24n,value:enc(data(o.datum.data))}]]]);};
 const inputRefs=[i.funding.ref,i.spends[0].ref].sort((a,b)=>a.txHash.localeCompare(b.txHash)||a.outputIndex-b.outputIndex),index=inputRefs.findIndex(r=>r.txHash===i.spends[0].ref.txHash&&r.outputIndex===i.spends[0].ref.outputIndex);
 const budgets=new Map([[[0n,BigInt(index)],[data(i.spends[0].data),[100000n,10000000n]]],...(i.withdraw?[[[3n,0n],[data(i.withdraw.data),[200000n,20000000n]]]]:[])]);
 const change=i.funding.coin-i.increase-i.paymentSupplement-fee,total=2000000n;
 const b=new Map([[0n,{tag:258n,value:inputRefs.map(rd)}],[1n,[...i.outputs.map(out),[hex(i.changeAddress),change]]],[2n,fee],[3n,BigInt(x.slots.invalidHereafter)],[8n,BigInt(x.slots.invalidBefore)],[11n,Buffer.alloc(32)],[13n,[rd(i.collateral.ref)]],[18n,[...(i.rootRef?[i.rootRef]:[]),...i.references.map(r=>r.ref)].map(rd)],[16n,[hex(i.changeAddress),i.collateral.coin-total]],[17n,total]]);
 if(i.requiredSigners.length)b.set(14n,{tag:258n,value:i.requiredSigners.map(hex)});if(i.withdraw)b.set(5n,new Map([[hex('f0'+i.withdraw.hash),0n]]));
 const w=new Map([[5n,budgets]]),actions=[{tag:'SPEND',index,budget:{mem:100000,steps:10000000}},...(i.withdraw?[{tag:'REWARD',index:0,budget:{mem:200000,steps:20000000}}]:[])];
 const args={...x,meshParams:x.params,environment:structuredClone(environment),costs:[...costs],reserves:{...zero},expectedIntentDigest:orderIntentDigest(i)};delete args.p;delete args.params;
 let calls=0;const deps={mesh,blake,timeAt:s=>s*100,evaluateFinal:async(cbor,utxos)=>{calls++;assert.equal(cbor,args.cbor);assert.equal(utxos.length,3+(i.rootRef?1:0)+i.references.length);return actions;}};
 const rebuild=()=>{b.set(11n,hex(blake(Buffer.concat([enc(budgets),v3LanguageView(costs)]))));args.cbor=enc([b,w,true,null]).toString('hex');};rebuild();return {args,deps,b,w,budgets,actions,rebuild,i,calls:()=>calls};
}
const run=x=>auditAndAdmitSplitMaintenance(x.args,x.deps);
for(const mode of [...STATE_KINDS,'refund','topup','refund-topup'])test('preadmisión '+mode,async()=>{const x=scenario(mode),r=await run(x);assert.equal(r.status,'TECHNICAL_PRE_ADMITTED');assert.equal(r.evaluation,'LOCAL_SUCCESS');assert.equal(r.fee,900000n);assert.equal(r.referenceScriptBytes,x.i.withdraw?5n:3n);assert.equal(r.deployable,false);assert.equal(x.calls(),1);});
for(const [name,edit] of [
 ['huella de intención distinta',x=>x.args.expectedIntentDigest='ff'.repeat(32)],
 ['input adicional',x=>x.b.get(0n).value.push(rd(x.i.collateral.ref))],
 ['input duplicado',x=>x.b.get(0n).value[0]=x.b.get(0n).value[1]],
 ['referencia faltante',x=>x.b.get(18n).pop()],
 ['referencia adicional',x=>x.b.get(18n).push(rd(x.i.collateral.ref))],
 ['colateral alterado',x=>x.b.set(13n,[rd(x.i.funding.ref)])],
 ['vigencia alterada',x=>x.b.set(8n,101n)],
 ['red incorrecta',x=>x.b.set(15n,1n)],
 ['mint inesperado',x=>x.b.set(9n,new Map())],
 ['certificado inesperado',x=>x.b.set(4n,[])],
 ['firmante omitido',x=>x.b.delete(14n)],
 ['firmante sustituido',x=>x.b.get(14n).value[0]=hex('44'.repeat(28))],
 ['retiro positivo',x=>x.b.get(5n).set([...x.b.get(5n).keys()][0],1n)],
 ['credencial cruzada',x=>x.b.set(5n,new Map([[hex('f0'+x.args.config.settlementHash),0n]]))],
 ['withdraw omitido',x=>x.b.delete(5n)],
 ['destino alterado',x=>x.b.get(1n)[0].set(0n,hex(x.i.changeAddress))],
 ['coin alterado',x=>x.b.get(1n)[0].get(1n)[0]++],
 ['datum alterado',x=>x.b.get(1n)[0].set(2n,[1n,{tag:24n,value:enc(data({alternative:0,fields:[]}))}])],
 ['cambio alterado',x=>x.b.get(1n).at(-1)[1]++],
 ['output extra',x=>x.b.get(1n).push([hex(x.i.changeAddress),1n])],
 ['retorno colateral alterado',x=>x.b.get(16n)[1]++],
 ['colateral insuficiente',x=>{x.b.set(17n,1n);x.b.get(16n)[1]=x.i.collateral.coin-1n;}],
 ['redeemer ausente',x=>x.budgets.delete([...x.budgets.keys()][0])],
 ['output en P',x=>x.b.get(1n)[0].set(0n,hex('70'+policy))],
 ['withdraw con C falso',x=>{const v=[...x.budgets.values()][1];v[0].value[1]=hex(policy);}],
 ['redeemer cambiado',x=>[...x.budgets.values()][0][0]=0n],
 ['índice cambiado',x=>[...x.budgets.keys()][0][1]=9n],
 ['presupuesto cero',x=>[...x.budgets.values()][0][1][0]=0n],
 ['testigo de firma',x=>x.w.set(0n,[])],
 ['testigo datum',x=>x.w.set(4n,[])],
 ])test('rechaza '+name,async()=>{const x=scenario('agreement');edit(x);x.rebuild();await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
for(const [name,edit] of [['cost vector distinto',x=>x.args.costs[0]++],['CBOR sobrante',x=>x.args.cbor+='00'],['holder inválido',x=>x.args.holders[0].output.scriptRef='ff'],['observación obsoleta',x=>x.args.observed.custodyObservations[0].unspent=false],['red distinta',x=>x.args.environment.networkMagic=0],['versión no soportada',x=>x.args.environment.protocolMajor=12]])test('rechaza '+name,async()=>{const x=scenario('root');edit(x);await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
for(const [name,edit] of [['evaluación incompleta',x=>x.actions.pop()],['evaluación duplicada',x=>x.actions.push(x.actions[0])],['evaluación excede memoria',x=>x.actions[0].budget.mem++],['propósito ajeno',x=>x.actions[0].tag='CERT'],['índice ajeno',x=>x.actions[0].index=99]])test('rechaza '+name,async()=>{const x=scenario('root');edit(x);await assert.rejects(()=>run(x));assert.equal(x.calls(),1);});
for(const [field,code] of [['reserveMem','EX_MEM_RESERVE'],['reserveBytes','SIZE_RESERVE'],['reserveSteps','EX_STEPS_RESERVE']])test('reserva '+field,async()=>{const x=scenario('root'),a=await run(x);x.args.reserves[field]=a[{reserveMem:'marginMem',reserveBytes:'marginBytes',reserveSteps:'marginSteps'}[field]]+1n;const r=await run(x);assert.equal(r.status,'TECHNICAL_REJECTED');assert.deepEqual(r.issues,[code]);assert.equal(x.calls(),1);});
test('fee supera máximo autorizado, sin alterar cuerpo',async()=>{const x=scenario('refund');x.args.request.maxFee=899999n;x.args.expectedIntentDigest=orderIntentDigest(prepareSplitMaintenanceIntent(x.args.observed,x.args.config,x.args.request,blake));const r=await run(x);assert.deepEqual(r.issues,['FEE_CAP']);assert.equal(x.calls(),0);});
test('fee inferior a mínimo, cambio y colateral conservados',async()=>{const x=scenario('refund');x.b.set(2n,1n);x.b.get(1n).at(-1)[1]=x.i.funding.coin-1n;x.rebuild();const r=await run(x);assert.deepEqual(r.issues,['FEE']);assert.equal(x.calls(),0);});
test('min ADA efectivo no satisfecho',async()=>{const x=scenario('refund');x.args.environment.parameters.coins_per_utxo_size='1000000';const r=await run(x);assert.ok(r.issues.includes('MIN_ADA'));assert.equal(x.calls(),0);});
test('no permite valores mayores al límite',async()=>{const x=scenario('refund');x.args.environment.parameters.max_val_size='1';const r=await run(x);assert.ok(r.issues.includes('VALUE_SIZE'));assert.equal(x.calls(),0);});

test('rechaza reordenar inputs y trasladar índice Spend',async()=>{const x=scenario('root');x.b.get(0n).value.reverse();[...x.budgets.keys()][0][1]=1n-[...x.budgets.keys()][0][1];x.rebuild();await assert.rejects(()=>run(x),/Orden de inputs/);assert.equal(x.calls(),0);});
test('rechaza duplicado semántico de credencial',async()=>{const x=scenario('root');const w=x.b.get(5n);w.set(Buffer.from([...w.keys()][0]),0n);x.rebuild();await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
test('rechaza duplicado de índice de redeemer',async()=>{const x=scenario('root');const rows=[...x.budgets];x.budgets.delete(rows[1][0]);x.budgets.set([...rows[0][0]],rows[0][1]);x.rebuild();await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
test('refund no acepta withdraw ajeno',async()=>{const x=scenario('refund');x.b.set(5n,new Map([[hex('f0'+x.args.config.maintenanceHash),0n]]));x.rebuild();await assert.rejects(()=>run(x));assert.equal(x.calls(),0);});
test('evaluador no puede cambiar el objeto de entrada mientras se admite',async()=>{const x=scenario('root');const old=x.args.cbor,fn=x.deps.evaluateFinal;x.deps.evaluateFinal=async(c,u)=>{const a=await fn(c,u);x.args.cbor='00';x.args.environment.parameters.max_tx_size='1';return a;};const r=await run(x);assert.equal(r.status,'TECHNICAL_PRE_ADMITTED');assert.equal(r.unsignedDigest,blake(Buffer.from(old,'hex')));assert.ok(r.marginBytes>0n);});
