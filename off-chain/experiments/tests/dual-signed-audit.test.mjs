import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareMaintenanceFixture} from '../lib/dual-maintenance-fixture.mjs';
import {prepareDelegatedFixture} from '../lib/dual-delegated-maintenance-fixture.mjs';
import {STATE_KINDS} from '../../coordination/dual-state-maintenance.mjs';
import {v3LanguageView,cborSpans} from '../../coordination/dual-cbor-metrics.mjs';
import {orderIntentDigest} from '../../coordination/dual-sp-admission.mjs';
import {prepareSignedAudit,inspectSignedEnvelope} from '../../coordination/dual-signed-audit.mjs';
import {syntheticKeys,attachSyntheticWitnesses} from '../lib/dual-synthetic-witness.mjs';
import {signableMaintenance,signableSettlement} from '../lib/dual-signable-fixtures.mjs';
import {ownedCanonicalFixture} from '../lib/dual-owned-canonical-fixture.mjs';
const k=x=>x.repeat(28),policy=k('aa'),payer=k('33'),blake=b=>createHash('sha256').update(b).digest('hex'); // double; no identidad ledger
const scripts={core:{hash:policy,script:{code:'43010203',version:'V3'}},specialist:{hash:k('dd')},maintenance:{hash:k('ee'),script:{code:'420405',version:'V3'}}};
const slots={invalidBefore:100,invalidHereafter:200},window={validFrom:10000n,validUntil:20000n};
const mesh={serializeRewardAddress:k=>'f0'+k,withdrawal:{plutus:x=>({kind:'withdraw',...x})},serializePlutusScript:()=>({address:'70'+policy}),deserializeAddress:a=>({scriptHash:a.slice(2)}),serializeAddressObj:a=>a,pubKeyAddress:k=>'60'+k,serializeData:d=>d,resolveScriptRef:s=>s.code,resolveScriptHash:c=>c==='43010203'?policy:k('ee'),output:o=>o,minCoin:()=>2500000n,spend:{pubKey:x=>({kind:'fund',...x}),plutus:x=>({kind:'script',...x})},collateral:x=>({kind:'collateral',...x}),referenceInput:x=>({kind:'reference',...x}),validity:x=>({kind:'validity',...x}),guard:{pubKey:x=>({kind:'guard',...x})}};
const params={};
function setup(mode){
 const delegated=STATE_KINDS.includes(mode),p=(delegated?prepareDelegatedFixture:prepareMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,params);
 const normalize=u=>u?{ref:u.input,address:u.output.address,amount:u.output.amount.map(a=>({unit:a.unit,quantity:BigInt(a.quantity)})),datum:u.output.plutusData?{type:'inline',data:u.output.plutusData}:null,referenceScript:null}:null;
 const observation=u=>({ref:u.input,scriptHash:u.output.scriptHash,scriptRef:u.output.scriptRef,networkMagic:1,unspent:true});
 const observed={target:normalize(p.commitment),root:normalize(p.root),funding:normalize(p.funding),collateral:normalize(p.collateral),txWindow:window,coreObservations:[observation(p.holder)],maintenanceObservations:delegated?[observation(p.delegation.holder)]:[]};
 const config={policy,agreementHash:'55'.repeat(32),settlementHash:scripts.specialist.hash,maintenanceHash:scripts.maintenance.hash,networkMagic:1,coreScriptRef:'43010203',maintenanceScriptRef:'420405'};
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
// El hash se sustituye por SHA-256 (y truncado para identidad de clave) sólo
// en esta suite. Las firmas y su verificación son Ed25519 reales de Node.
const keyHash=b=>createHash('sha256').update(b).digest('hex').slice(0,56);
const refKey=r=>`${r.txHash}#${r.outputIndex}`;
const settlementModes=['distributed-6','full-4','recipients-5'];
const modes=['refund','topup','refund-topup',...STATE_KINDS,...settlementModes];
const settlementScripts={core:scripts.core,specialist:{hash:scripts.maintenance.hash,script:scripts.maintenance.script}};
const smesh={...mesh,deserializeAddress:a=>({pubKeyHash:a.slice(2)}),mint:{plutus:x=>({kind:'mint',...x})},serializeData:d=>JSON.stringify(d,(_,v)=>typeof v==='bigint'?String(v):v)};
function scenario(mode='refund'){
 const settlement=settlementModes.includes(mode),route=settlement?'settlement':'maintenance',sdk=settlement?smesh:mesh,timeAt=s=>s*100;
 let f;
 if(settlement){const {args,plan}=ownedCanonicalFixture(settlementScripts,mode,window,slots,sdk,blake,timeAt,3000000n);f=signableSettlement(args,plan,sdk,blake,keyHash,timeAt);}
 else {const x=setup(mode);const args={...x,meshParams:x.params};delete args.p;delete args.params;f=signableMaintenance(args,sdk,blake,keyHash,timeAt);}
 const {args,plan,keys}=f,i=plan.intent,fee=settlement?2000000n:900000n;
 const out=o=>{const [coin,nft]=o.amount;return new Map([[0n,hex(o.address)],[1n,nft?[coin.quantity,new Map([[hex(i.policy),new Map([[hex(nft.unit.slice(56)),nft.quantity]])]])]:coin.quantity],[2n,[1n,{tag:24n,value:enc(data(o.datum.data))}]]]);};
 const inputs=[i.funding.ref,...i.spends.map(s=>s.ref)].sort((a,b)=>a.txHash.localeCompare(b.txHash)||a.outputIndex-b.outputIndex),index=r=>inputs.findIndex(x=>refKey(x)===refKey(r));
 const budgets=new Map([...i.spends.map(s=>[[0n,BigInt(index(s.ref))],[data(s.data),[100000n,10000000n]]]),...(settlement?[[[1n,0n],[data(i.mint.data),[100000n,10000000n]]]]:[]),...(i.withdraw?[[[3n,0n],[data(i.withdraw.data),[200000n,20000000n]]]]:[])]);
 const change=i.funding.coin-fee-(settlement?i.receiptDeposit:i.increase+i.paymentSupplement),total=fee*3n/2n,address='60'+i.payer;
 const b=new Map([[0n,{tag:258n,value:inputs.map(rd)}],[1n,[...i.outputs.map(out),[hex(address),change]]],[2n,fee],[3n,BigInt(slots.invalidHereafter)],[8n,BigInt(slots.invalidBefore)],[11n,Buffer.alloc(32)],[13n,[rd(i.collateral.ref)]],[18n,[...(i.rootRef?[i.rootRef]:[]),...i.references.map(r=>r.ref)].map(rd)],[16n,[hex(address),i.collateral.coin-total]],[17n,total]]);
 if(i.requiredSigners.length)b.set(14n,{tag:258n,value:i.requiredSigners.map(hex)});if(i.withdraw)b.set(5n,new Map([[hex('f0'+(settlement?plan.expected.withdrawal.hash:i.withdraw.hash)),0n]]));if(settlement)b.set(9n,new Map([[hex(i.policy),new Map([[hex(i.receiptToken),1n]])]]));
 const w=new Map([[5n,budgets]]),actions=[...budgets].map(([[tag,index],[,[mem,steps]]])=>({tag:tag===0n?'SPEND':tag===1n?'MINT':'REWARD',index:Number(index),budget:{mem:Number(mem),steps:Number(steps)}}));
 Object.assign(args,{environment:structuredClone(environment),costs:[...costs],reserves:{...zero},expectedIntentDigest:orderIntentDigest(i)});
 b.set(11n,hex(blake(Buffer.concat([enc(budgets),v3LanguageView(costs)]))));args.cbor=enc([b,w,true,null]).toString('hex');
 let evaluations=0,observations=0;let fresh;
 const deps={mesh:sdk,blake,keyHash,timeAt,evaluateFinal:async(c,us)=>{evaluations++;assert.equal(c,args.cbor);assert.equal(us.length,plan.options.knownUtxos.length);return actions;},observeCurrent:async q=>{observations++;return fresh??{slot:150,unspentRefs:q.refs,rewardAccounts:q.registrationHashes.map(hash=>({hash,registered:true,rewardLovelace:0n})),input:structuredClone(args)};}};
 return {args,route,deps,keys:[...keys.values()],plan,calls:()=>[evaluations,observations],setFresh:f=>fresh=f};
}
const signed=x=>attachSyntheticWitnesses(x.args.cbor,x.keys,blake);
const session=x=>prepareSignedAudit(x.route,x.args,x.deps);
for(const mode of modes)test('firma sintética y reobservación '+mode,async()=>{const x=scenario(mode),s=await session(x),r=await s.auditSigned(signed(x));assert.equal(r.status,'SIGNED_TECHNICAL_AUDITED');assert.equal(r.signed,true);assert.equal(r.submitted,false);assert.equal(r.deployable,false);assert.equal(r.ledgerPhase1,false);assert.equal(r.witnessCount,x.keys.length);assert.equal(r.signedBytes,BigInt(x.args.cbor.length/2)+5n+101n*BigInt(x.keys.length));assert.equal(r.marginFee,s.preadmission.marginFee+44n);assert.deepEqual(x.calls(),[1,1]);});
function transform(s,edit){const t=cborSpans(s),w=t.children[1],a=w.children[1].children[0];return edit(t,w,a);}
const join=(...ns)=>ns.map(n=>typeof n==='string'?n:n.raw.toString('hex')).join('');
const wrap=(t,w)=>join('84',t.children[0],w,t.children[2],t.children[3]);
const wmap=(w,array)=>join('a200d90102',array,'05',w.children[3]);
for(const [name,mutate] of [
 ['firma inválida',(t,w,a)=>{const z=a.children[0].raw.toString('hex');const end=z.slice(-2);return wrap(t,wmap(w,join('81',z.slice(0,-2)+(end==='00'?'01':'00'))));}],
 ['sin vkeys',(t,w,a)=>wrap(t,wmap(w,'80'))],
 ['vkey duplicada',(t,w,a)=>wrap(t,wmap(w,join('82',a.children[0],a.children[0])))],
 ['vkeys sin tag',(t,w,a)=>wrap(t,join('a200',a,'05',w.children[3]))],
 ['vkeys indefinidas',(t,w,a)=>wrap(t,wmap(w,join('9f',a.children[0],'ff')))],
 ['cabecera array no mínima',(t,w,a)=>wrap(t,wmap(w,join('9801',a.children[0])))],
 ['clave witness no mínima',(t,w,a)=>wrap(t,join('a21800',w.children[1],'05',w.children[3]))],
 ['witness adicional datum',(t,w,a)=>wrap(t,join('a300',w.children[1],'048005',w.children[3]))],
 ['witness adicional script',(t,w,a)=>wrap(t,join('a300',w.children[1],'078005',w.children[3]))],
 ['witness bootstrap',(t,w,a)=>wrap(t,join('a300',w.children[1],'028005',w.children[3]))],
 ['duplicado semántico de clave witness',(t,w,a)=>wrap(t,join('a300',w.children[1],'1800',w.children[1],'05',w.children[3]))],
 ['orden mapa witness',(t,w,a)=>wrap(t,join('a205',w.children[3],'00',w.children[1]))],
 ['redeemers cambiados',(t,w,a)=>wrap(t,join('a200',w.children[1],'05a0'))],
 ['cuerpo cambiado',(t,w,a)=>join('84a0',w,t.children[2],t.children[3])],
 ['is_valid false',(t,w,a)=>join('84',t.children[0],w,'f4f6')],
 ['auxiliar presente',(t,w,a)=>join('84',t.children[0],w,'f5a0')],
 ['bytes extra',(t,w,a)=>join(t,'00')],
 ['vkey longitud incorrecta',(t,w,a)=>{const q=a.children[0];return wrap(t,wmap(w,join('8182581f',q.children[0].payload.subarray(0,31).toString('hex'),q.children[1])));}],
 ['firma longitud incorrecta',(t,w,a)=>{const q=a.children[0];return wrap(t,wmap(w,join('8182',q.children[0],'583f',q.children[1].payload.subarray(0,63).toString('hex'))));}]
 ])test('rechazo envelope '+name,async()=>{const x=scenario(),s=await session(x);await assert.rejects(()=>s.auditSigned(transform(signed(x),mutate)));assert.deepEqual(x.calls(),[1,0]);});
test('firma válida de una clave ajena',async()=>{const x=scenario(),s=await session(x),other=[...syntheticKeys(['otro'],keyHash).keys.values()];await assert.rejects(()=>s.auditSigned(attachSyntheticWitnesses(x.args.cbor,other,blake)),/Vkey ajena/);assert.deepEqual(x.calls(),[1,0]);});
test('duplicado con cardinalidad correcta en liquidación',async()=>{const x=scenario('full-4'),s=await session(x),ks=[...x.keys];ks[1]=ks[0];await assert.rejects(()=>s.auditSigned(attachSyntheticWitnesses(x.args.cbor,ks,blake)),/duplicada/);assert.deepEqual(x.calls(),[1,0]);});
test('firma válida sobre otro cuerpo no reutiliza sesión',async()=>{const x=scenario(),s=await session(x),t=cborSpans(x.args.cbor),other=join('84a0',t.children[1],'f5f6');await assert.rejects(()=>s.auditSigned(attachSyntheticWitnesses(other,x.keys,blake)),/Cuerpo modificado/);assert.deepEqual(x.calls(),[1,0]);});
for(const [name,edit] of [
 ['slot vencido',f=>f.slot=200],['slot futuro',f=>f.slot=99],['slot inválido',f=>f.slot=NaN],['UTxO ausente',f=>f.unspentRefs.pop()],['UTxO duplicado',f=>f.unspentRefs.push(f.unspentRefs[0])],['UTxO adicional',f=>f.unspentRefs.push('00'.repeat(32)+'#0')],['credencial ausente',f=>f.rewardAccounts=[]],['credencial extra',f=>f.rewardAccounts.push({hash:'ff'.repeat(28),registered:true,rewardLovelace:0n})],['credencial no registrada',f=>f.rewardAccounts[0].registered=false],['recompensa no cero',f=>f.rewardAccounts[0].rewardLovelace=1n],['entorno nuevo',f=>f.input.environment.parameters.epoch='332'],['vector nuevo',f=>f.input.costs[0]++],['reservas nuevas',f=>f.input.reserves.reserveMem=1n],['slots nuevos',f=>f.input.slots.invalidBefore++],['autorización nueva',f=>f.input.expectedIntentDigest='00'.repeat(32)],['estado alterado',f=>f.input.observed.target.amount[0].quantity++],['observación holder obsoleta',f=>f.input.observed.coreObservations[0].unspent=false],['colateral alterado',f=>f.input.observed.collateral.amount[0].quantity++],['datos del holder alterados',f=>f.input.holders[0].output.amount[0].quantity='200000000'],['máximo fee alterado',f=>f.input.request.maxFee++]
 ])test('rechazo contexto '+name,async()=>{const x=scenario('agreement');const original=x.deps.observeCurrent;x.deps.observeCurrent=async q=>{const f=await original(q);edit(f);return f;};const s=await session(x);await assert.rejects(()=>s.auditSigned(signed(x)));assert.deepEqual(x.calls(),[1,1]);});
test('preadmisión rechazada no genera sesión',async()=>{const x=scenario();x.args.reserves.reserveMem=17499999n;await assert.rejects(()=>session(x),/Preadmisión requerida/);assert.deepEqual(x.calls(),[0,0]);});
test('evaluación incompleta no genera sesión',async()=>{const x=scenario();x.deps.evaluateFinal=async()=>[];await assert.rejects(()=>session(x));});
test('modificar veredicto expuesto no cambia contexto privado',async()=>{const x=scenario(),s=await session(x);s.preadmission.fee=0n;s.preadmission.status='FAKE';s.witnessKeyHashes[0]='00'.repeat(28);const r=await s.auditSigned(signed(x));assert.equal(r.fee,900000n);assert.equal(r.status,'SIGNED_TECHNICAL_AUDITED');});
test('permutar testigos válidos no cambia la autoridad',async()=>{const x=scenario('full-4'),s=await session(x),r=await s.auditSigned(attachSyntheticWitnesses(x.args.cbor,[...x.keys].reverse(),blake));assert.equal(r.witnessCount,x.keys.length);});
test('64 claves: forma definida de dos bytes y firmas válidas',()=>{const keys=[...syntheticKeys(Array.from({length:64},(_,i)=>String(i)),keyHash).keys],u='84a0a105a0f5f6',s=attachSyntheticWitnesses(u,keys.map(k=>k[1]),blake),r=inspectSignedEnvelope(u,s,keys.map(k=>k[0]),blake,keyHash);assert.equal(r.witnessCount,64);assert.equal(r.signedBytes,BigInt(u.length/2)+6n+101n*64n);});
