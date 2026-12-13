import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cborSpans,v3LanguageView,measureDualCbor,ledgerScriptBytes} from '../../coordination/dual-cbor-metrics.mjs';
import {auditAndAdmitDual,minimumDualFee,verifyFinalEvaluation} from '../../coordination/dual-ledger-admission.mjs';
import {admitDualSettlement} from '../../coordination/dual-sp-admission.mjs';
import {auditLinked,fromCbor} from '../lib/linked-cbor-audit.mjs';
// Encoder independiente de pruebas; SHA-256 como doble explícito de BLAKE2b.
const hash=b=>createHash('sha256').update(b).digest('hex');
const hex=s=>Buffer.from(s,'hex');
const head=(m,x)=>{x=BigInt(x);const n=x<24n?0:x<=255n?1:x<=65535n?2:x<=0xffffffffn?4:8;if(!n)return Buffer.from([m*32+Number(x)]);const b=Buffer.alloc(n+1);b[0]=m*32+24+Math.log2(n);for(let i=n;i>0;i--){b[i]=Number(x&255n);x>>=8n;}return b;};
function enc(x){if(typeof x==='bigint')return x>=0n?head(0,x):head(1,-1n-x);if(Buffer.isBuffer(x))return Buffer.concat([head(2,x.length),x]);if(Array.isArray(x))return Buffer.concat([head(4,x.length),...x.map(enc)]);if(x instanceof Map)return Buffer.concat([head(5,x.size),...[...x].flatMap(([k,v])=>[enc(k),enc(v)])]);if(x===true)return hex('f5');if(x===null)return hex('f6');return Buffer.concat([head(6,x.tag),enc(x.value)]);}
function dec(n){if(n.major===0)return n.arg;if(n.major===1)return -1n-n.arg;if(n.major===2)return n.payload;if(n.major===4)return n.children.map(dec);if(n.major===5){const m=new Map();for(let i=0;i<n.children.length;i+=2)m.set(dec(n.children[i]),dec(n.children[i+1]));return m;}if(n.major===6)return {tag:n.arg,value:dec(n.children[0])};if(n.major===7)return n.arg===21n?true:null;throw Error('fuera de prueba');}
function decode(s){const t=cborSpans(s),[body,witness]=t.children;return {body:dec(body),witness:dec(witness),bodyBytes:body.raw,bytes:t.raw.length};}
const r=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0}),rd=r=>[hex(r.txHash),BigInt(r.outputIndex)];
const pk='33'.repeat(28),policyId='aa'.repeat(28),specialist='bb'.repeat(28),token='cc'.repeat(32),addr='60'+pk,scriptAddr='70'+policyId;
const data={alternative:0,fields:[]},cd={tag:121n,value:[]};
const costs=Array.from({length:350},(_,i)=>i===0?-25:i);
const cm={serialization:'node:v8.serialize',entries:3,bytes:10,sha256:'01'.repeat(32)};
const environment={networkMagic:1,protocolMajor:11,parameters:{epoch:'331',max_tx_size:'16384',min_fee_a:'44',min_fee_b:'155381',coins_per_utxo_size:'4310',key_deposit:'2000000',max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',max_val_size:'5000',collateral_percent:'150',max_collateral_inputs:'3',price_mem:'0.0577',price_step:'0.0000721',min_fee_ref_script_cost_per_byte:'15'},costModels:{rest:cm,mesh:cm,node:'test',v8:'test'}};
const zero={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};
function setup(){
 const u=(n,quantity,address=addr)=>({input:r(n),output:{address,amount:[{unit:'lovelace',quantity:String(quantity)}]}});
 const funding=u(1,100000000n),state=u(2,5000000n,scriptAddr),root=u(3,5000000n,scriptAddr),coreRef=u(4,50000000n),specRef=u(5,70000000n),collateral=u(6,10000000n);
 const scripts={core:{hash:policyId,script:{version:'V3',code:enc(Buffer.alloc(9402)).toString('hex')}},specialist:{hash:specialist,script:{version:'V3',code:enc(Buffer.alloc(15931)).toString('hex')}}};
 coreRef.output.scriptHash=policyId;coreRef.output.scriptRef='a';specRef.output.scriptHash=specialist;specRef.output.scriptRef='b';
 const spends=[{ref:state.input,data}],value={lovelace:5000000n,[policyId+token]:1n},outputs=[{address:scriptAddr,value,data}],mint={[token]:1n};
 const intent={profile:'dual-ledger-order/v1',rootRef:root.input,spends,requiredSigners:[pk],outputs:[{amount:[{unit:'lovelace',quantity:5000000n},{unit:policyId+token,quantity:1n}]}]};
 const plan={intent,policyId,input:{funding,root,referenceScript:coreRef,collateral,changeAddress:addr,receiptDeposit:5000000n},expected:{spends,outputs,signers:[pk],mint,mintRedeemer:data,withdrawal:{hash:specialist,ref:specRef.input,data}},options:{knownUtxos:[funding,state,root,coreRef,specRef,collateral]},witnessKeyHashes:[pk]};
 const redeemers=new Map([[[0n,1n],[cd,[100000n,10000000n]]],[[1n,0n],[cd,[200000n,20000000n]]],[[3n,0n],[cd,[300000n,30000000n]]]]);
 const w=new Map([[5n,redeemers]]),fee=2000000n,total=3000000n;
 const out=new Map([[0n,hex(scriptAddr)],[1n,[5000000n,new Map([[hex(policyId),new Map([[hex(token),1n]])]])]],[2n,[1n,{tag:24n,value:enc(cd)}]]]);
 const b=new Map([[0n,[rd(funding.input),rd(state.input)]],[1n,[out,[hex(addr),93000000n]]],[2n,fee],[5n,new Map([[hex('f0'+specialist),0n]])],[9n,new Map([[hex(policyId),new Map([[hex(token),1n]])]])],[11n,hex(hash(Buffer.concat([enc(redeemers),v3LanguageView(costs)])))],[13n,[rd(collateral.input)]],[14n,[hex(pk)]],[16n,[hex(addr),7000000n]],[17n,total],[18n,[root,coreRef,specRef].map(x=>rd(x.input))]]);
 const built={fee,txHash:hash(enc(b)),tx:enc([b,w,true,null]).toString('hex')};
 const actions=[{tag:'SPEND',index:1,budget:{mem:100000,steps:10000000}},{tag:'MINT',index:0,budget:{mem:200000,steps:20000000}},{tag:'REWARD',index:0,budget:{mem:300000,steps:30000000}}];
 const args={plan,built,environment:structuredClone(environment),policy:{...zero},costs:[...costs],scripts};
 const deps={decode,blake:hash,auditLinked,decodeData:s=>fromCbor(dec(cborSpans(s))),addressBytes:hex,evaluateFinal:async(cbor,utxos)=>{assert.equal(cbor,built.tx);assert.equal(utxos,plan.options.knownUtxos);return actions;}};
 const rebuild=()=>{built.fee=b.get(2n);built.txHash=hash(enc(b));built.tx=enc([b,w,true,null]).toString('hex');};
 return {args,deps,b,w,actions,rebuild};
}
const run=x=>auditAndAdmitDual(x.args,x.deps);
test('vista V3 codifica enteros negativos y array definido',()=>{const v=v3LanguageView(costs);assert.equal(v.subarray(0,8).toString('hex'),'a10299015e381801');assert.equal(cborSpans(v.toString('hex')).children[1].children.length,350);});
test('CBOR final: métricas de todas las salidas, cambio, retorno y hash',()=>{const x=setup(),m=measureDualCbor(x.args.built.tx,4310n,costs,hash);assert.equal(m.bodyHash,x.args.built.txHash);assert.deepEqual(m.outputs.map(o=>o.coin),[5000000n,93000000n]);assert.equal(m.outputs[1].valueBytes,5);assert.equal(m.outputs[1].minCoin,BigInt(enc(x.b.get(1n)[1]).length+160)*4310n);assert.equal(m.collateralReturn.coin,7000000n);assert.equal(m.outputs[0].minCoin,BigInt(enc(x.b.get(1n)[0]).length+160)*4310n);});
test('referencias: payload, no envoltorio',()=>{const x=setup();assert.equal(ledgerScriptBytes(x.args.scripts.core.script.code)+ledgerScriptBytes(x.args.scripts.specialist.script.code),25333n);});
for(const [scenario,b,n,m,s,fee,minimum] of [['distributed-6',11515n,3n,16697723n,7242186021n,2541359n,2541253n],['full-4',9338n,6n,14403659n,6618457668n,2281564n,2281458n],['recipients-5',10842n,3n,15383910n,6646784831n,2393011n,2392905n]])test(`comisión histórica ${scenario}, sólo cálculo`,()=>{const f=minimumDualFee(environment.parameters,b+6n+101n*n,m,s,25333n);assert.equal(f.total,minimum);assert.equal(fee-f.total,106n);});
test('segundo escalón y rechazo fuera del perfil de referencias',()=>{assert.equal(minimumDualFee(environment.parameters,100n,1n,1n,25601n).reference,384018n);assert.throws(()=>minimumDualFee(environment.parameters,100n,1n,1n,204801n));});
test('integración sintética CBOR + auditor semántico + gate, sin mutación',async()=>{const x=setup(),before=x.args.built.tx,r=await run(x);assert.equal(r.verdict.status,'TECHNICAL_PRE_ADMITTED');assert.equal(r.verdict.signedUpperBytes,BigInt(before.length/2)+107n);assert.equal(r.verdict.mem,600000n);assert.equal(r.evidence.referenceScriptBytes,25333n);assert.equal(x.args.built.tx,before);assert.equal(r.verdict.deployable,false);const verdict=admitDualSettlement(x.args.plan.intent,before,r.evidence,x.args.environment,{...zero,reserveMem:r.verdict.marginMem+1n});assert.deepEqual(verdict.issues.map(i=>i.code),['EX_MEM_RESERVE']);});
for(const [label,edit] of [['cost model cambiado',x=>x.args.costs[0]++],['script data hash adulterado',x=>{x.b.set(11n,Buffer.alloc(32));x.rebuild();}],['fee cambia sin conservación',x=>{x.b.set(2n,3000000n);x.rebuild();}],['firma inesperada',x=>{x.w.set(0n,[]);x.rebuild();}],['datums witness inesperados',x=>{x.w.set(4n,[]);x.rebuild();}],['evaluación incompleta',x=>x.actions.pop()],['evaluación duplicada',x=>x.actions.push(x.actions[0])],['presupuesto insuficiente',x=>x.actions[0].budget.mem++],['propósito inesperado',x=>x.actions[0].tag='CERT'],['índice inesperado',x=>x.actions[0].index=0],['cost model no entero',x=>x.args.costs[0]=0.1],['CBOR sobrante',x=>x.args.built.tx+='00']])test(`rechaza ${label}`,async()=>{const x=setup();edit(x);await assert.rejects(()=>run(x));});
test('parser acota profundidad',()=>assert.throws(()=>cborSpans('81'.repeat(66)+'00')));
test('parser rechaza truncamiento',()=>assert.throws(()=>cborSpans('5820ff')));
test('parser conserva redeemer indefinido sin reserializar',()=>{const n=cborSpans('a182000082d8799f01ff820102');assert.equal(n.raw.toString('hex'),'a182000082d8799f01ff820102');});
test('gate informa rechazo de comisión sin reparar transacción',async()=>{const x=setup();x.b.set(2n,500000n);x.b.get(1n)[1][1]=94500000n;x.b.set(17n,750000n);x.b.get(16n)[1]=9250000n;x.rebuild();const r=await run(x);assert.equal(r.verdict.status,'TECHNICAL_REJECTED');assert.deepEqual(r.verdict.issues.map(i=>i.code),['FEE']);});
test('evaluación final acepta presupuesto superior al consumo, no menor',()=>{const x=setup();x.actions[0].budget.mem--;verifyFinalEvaluation(decode(x.args.built.tx),x.actions);x.actions[0].budget.mem+=2;assert.throws(()=>verifyFinalEvaluation(decode(x.args.built.tx),x.actions));});

test('entorno canónico exige versión protocolaria explícita',async()=>{const x=setup();delete x.args.environment.protocolMajor;await assert.rejects(()=>run(x),/versión protocolaria/);});

test('integración de evidencia con dos scripts en segundo escalón',async()=>{const x=setup();x.args.scripts.core.script.code=enc(Buffer.alloc(12713)).toString('hex');x.args.scripts.specialist.script.code=enc(Buffer.alloc(16182)).toString('hex');const r=await run(x);assert.equal(r.evidence.referenceScriptBytes,28895n);assert.equal(r.feeBreakdown.reference,443310n);assert.equal(r.verdict.minimumFee,r.verdict.feeFloor);assert.equal(r.verdict.status,'TECHNICAL_PRE_ADMITTED');});
test('gate canónico rechaza mínimo declarado como si referencias fueran de primer escalón',async()=>{const x=setup();x.args.scripts.core.script.code=enc(Buffer.alloc(12713)).toString('hex');x.args.scripts.specialist.script.code=enc(Buffer.alloc(16182)).toString('hex');const r=await run(x);const e={...r.evidence,minimumFee:r.evidence.minimumFee-1n};assert.throws(()=>admitDualSettlement(x.args.plan.intent,x.args.built.tx,e,x.args.environment,x.args.policy),/inferior a cota independiente/);});

// Vectores B2 medidos antes de esta corrección; se comprueba el cálculo,
// no se declara nueva construcción ni admisión histórica en ledger.
for(const [name,unsigned,n,mem,steps,actual,minimum] of [
 ['distributed-6',12063n,3n,17216877n,7423802015n,2671865n,2671729n],
 ['full-4',9950n,6n,14977297n,6822534319n,2419650n,2419514n],
 ['recipients-5',11326n,3n,15857204n,6809969840n,2516727n,2516591n]
])test(`comisión histórica B2 ${name}, sólo cálculo`,()=>{const f=minimumDualFee(environment.parameters,unsigned+6n+101n*n,mem,steps,28895n);assert.equal(f.reference,443310n);assert.equal(f.total,minimum);assert.equal(actual-f.total,136n);});
