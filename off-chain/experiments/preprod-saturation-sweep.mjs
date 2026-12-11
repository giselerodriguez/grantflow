import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {BlockfrostProvider,TxBuilder,referenceInput,spend,mint,guard,collateral,output,deserializeAddress,resolveScriptHash} from '@meshsdk/core';
import {baselineName,baselineSha} from './lib/preprod-saturation-plan.mjs';
import {defineCase} from './lib/preprod-saturation-settlement.mjs';
import {sha,json,planSha,pilotSha,sameState,verifyPilot,auditBuilt,auditGuard} from './lib/preprod-saturation-sweep-audit.mjs';
import {check} from './lib/preprod-cofunding-audit.mjs';
// P9-C: 37 alternativas independientes, en orden fijado. No se instancian wallets ni se firman/envían transacciones.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),runs=resolve(root,'spec/experiments/cardano/runs');
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const clean=e=>String(e?.message??'error').replaceAll(key||'\u0000','[redacted]');
const args=process.argv.slice(2);
check(args.length===9&&args[0]==='--evaluate-sweep'&&args[1]==='--plan'&&args[3]==='--plan-sha'&&args[5]==='--pilot'&&args[7]==='--pilot-sha'&&/^preprod-saturation-plan-[0-9TZ-]+\.json$/.test(args[2])&&args[4]===planSha&&args[6]==='preprod-saturation-pilot-2026-12-11T21-05-19-616Z.json'&&args[8]===pilotSha,'Uso: --evaluate-sweep --plan archivo --plan-sha SHA fijado --pilot archivo --pilot-sha SHA fijado');
const load=(n,h)=>{const bytes=readFileSync(resolve(runs,n));check(sha(bytes)===h,'Evidencia distinta: '+n);return JSON.parse(bytes);};
const file=resolve(runs,`preprod-saturation-sweep-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const r={experiment:'GF-PREPROD-P9-C-SWEEP',status:'preparing',network:'preprod',networkMagic:1,planName:args[2],planSha,pilotName:args[6],pilotSha,baselineName,baselineSha,signed:false,submitted:false,startedAt:new Date().toISOString(),reads:{},restResponseBytes:0,cases:[]};
const save=()=>{writeFileSync(file+'.tmp',json(r),{mode:0o600});renameSync(file+'.tmp',file);};
const has=(u,x)=>u.tx_hash===x.txHash&&u.output_index===x.outputIndex;
const fail=e=>({message:clean(e),code:typeof e?.code==='string'?clean({message:e.code}):null});
async function get(path,optional=false){const label=path.split('/')[0];r.reads[label]=(r.reads[label]||0)+1;const res=await fetch('https://cardano-preprod.blockfrost.io/api/v0/'+path,{headers:{project_id:key},redirect:'error',signal:AbortSignal.timeout(15000)});if(optional&&res.status===404)return null;check(res.ok,`GET ${label}: HTTP ${res.status}`);const body=await res.text();r.restResponseBytes+=Buffer.byteLength(body);return JSON.parse(body);}
async function live(a){const us=[];for(let page=1;page<=10;page++){const b=await get(`addresses/${a}/utxos?count=100&page=${page}`,page===1);if(b===null)break;check(Array.isArray(b)&&b.every(u=>u.address===a),'Respuesta UTxO incompatible');us.push(...b);if(b.length<100)break;check(page<10,'Paginación excedida');}check(new Set(us.map(u=>u.tx_hash+'#'+u.output_index)).size===us.length,'UTxO duplicado');return us;}
let snapshot,baseline;
async function evaluate(t,d,params,before){
 const find=(set,x)=>{const a=before[set].filter(u=>has(u,x));check(a.length===1,'UTxO ausente');const u=a[0];return {input:x,output:{address:u.address,amount:u.amount,...(u.inline_datum?{plutusData:u.inline_datum}:{})}};};
 const source={reference:d.reference},fund=find('wallet',d.funding);
 const parts=[referenceInput({utxo:find('project',d.root)}),spend.pubKey({utxo:fund}),collateral({utxo:find('wallet',d.collateral)}),spend.plutus({utxo:find('project',d.anchor),script:source,redeemer:{data:d.batch}}),...d.participants.filter(x=>x.txHash!==d.anchor.txHash||x.outputIndex!==d.anchor.outputIndex).map(x=>spend.plutus({utxo:find('project',x),script:source,redeemer:{data:d.follow}})),...d.signers.map(keyHash=>guard.pubKey({keyHash})),mint.plutus({script:source,policyId:d.policyId,redeemer:{data:d.follow},assets:{[d.receiptName]:1n}}),...d.states.map(s=>output({address:d.scriptAddress,value:{lovelace:s.value,[d.policyId+s.name]:1n},datum:{type:'inline',data:s.datum}})),...d.payments.map(s=>output({address:d.paymentAddress,value:{lovelace:s.value},datum:{type:'inline',data:s.datum}}))];
 const provider=new BlockfrostProvider(key);
 if(typeof provider.submitTx==='function')Object.defineProperty(provider,'submitTx',{value:()=>{throw new Error('Envío prohibido en P9-C');}});
 const builder=new TxBuilder({network:'preprod',provider});
 const ser=builder.serialize,ev=builder.evaluate;check(typeof ser==='function'&&typeof ev==='function','Instrumentación no disponible');
 Object.defineProperty(builder,'serialize',{value:function(...a){const start=performance.now(),v=ser.apply(this,a);if(typeof v==='string'&&/^(?:[0-9a-f]{2})+$/i.test(v))t.serializationCalls.push({index:t.serializationCalls.length,bytes:v.length/2,sha256:sha(Buffer.from(v,'hex')),elapsedMs:+(performance.now()-start).toFixed(3),cbor:v});return v;}});
 Object.defineProperty(builder,'evaluate',{value:async function(...a){const start=performance.now(),e={candidateCbors:[...new Set(a.flatMap(x=>typeof x==='string'?[x]:x&&typeof x==='object'?['tx','cbor','txHex','unsignedCbor'].map(k=>x[k]):[]).filter(v=>typeof v==='string'&&v.length>=100&&/^(?:[0-9a-f]{2})+$/i.test(v)))]};t.evaluatorCalls.push(e);try{const v=await ev.apply(this,a);e.status='returned';e.result=JSON.parse(json(v));return v;}catch(err){e.status='error';e.error=fail(err);throw err;}finally{e.elapsedMs=+(performance.now()-start).toFixed(3);}}});
 t.status='building';console.log('P9-C: '+t.name+' (sólo evaluación)');const start=performance.now();let buildError;
 try{const built=await builder.build(parts,{payer:{changeAddress:d.address,utxos:[fund]},topUpCollateral:false});Object.assign(t,{txHash:built.txHash,unsignedCbor:built.tx,unsignedCborSha256:sha(Buffer.from(built.tx,'hex')),fee:String(built.fee),builderExUnits:built.exUnits??null});}
 catch(e){buildError=e;t.error=fail(e);if(e?.code==='EXUNITS_EXCEEDED')t.error.details={mem:String(e.details?.mem),steps:String(e.details?.steps)};}
 finally{t.buildMs=+(performance.now()-start).toFixed(3);}
 if(buildError){const g=auditGuard(t,d,params,buildError);Object.assign(t,g);}else{t.cborAudit=auditBuilt(t,d,params);t.status='built_after_evaluation';}
}
try{
 check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
 const plan=load(args[2],planSha),b=load(baselineName,baselineSha),pilot=load(args[6],pilotSha);baseline=b.after;
 verifyPilot(pilot,b,plan);check(pilot.planName===args[2]&&pilot.baselineName===baselineName&&pilot.baselineSha===baselineSha,'Antecedentes del piloto distintos');
 const p2=load('preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json','57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca');
 const p3=load('preprod-reference-publication-2026-12-11T14-45-25-768Z.json','0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040');
 r.blueprintSha256=sha(readFileSync(resolve(root,'blueprint/plutus.json')));check(r.blueprintSha256===pilot.blueprintSha256&&r.blueprintSha256==='81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4','Blueprint distinto');
 const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta');
 const params=await get('epochs/latest/parameters');check(json(params)===json(pilot.parameters)&&Object.entries(p3.parameters).every(([k,v])=>String(params[k])===String(v))&&json(params.cost_models)===json(p2.parameters.cost_models)&&json(params.cost_models_raw)===json(p2.parameters.cost_models_raw),'Parámetros distintos');r.parameters=params;r.costModelsSha256=sha(json(params.cost_models));
 check(plan.cases.length===37,'Cantidad de casos distinta');r.planned=plan.cases.map(c=>c.name);
 const d0=defineCase(b,plan,plan.cases[0].name);check(deserializeAddress(d0.address).pubKeyHash===b.definition.opener&&deserializeAddress(d0.scriptAddress).scriptHash===d0.policyId&&deserializeAddress(d0.paymentAddress).pubKeyHash===b.definition.recipient&&resolveScriptHash(p2.appliedScriptCbor,'V3')===d0.policyId,'Identidad distinta');
 snapshot=async()=>{const s={};for(const [k,us] of Object.entries(b.after)){const a=us[0]?.address;check(a?.startsWith('addr_test1')&&us.every(u=>u.address===a),'Dirección de base incompatible');s[k]=await live(a);}return s;};
 r.before=await snapshot();check(sameState(r.before,baseline),'Estado distinto de 10-B');let before=r.before;
 r.status='evaluating';save();
 for(const [i,c] of plan.cases.entries()){
  const start=performance.now(),readsBefore={...r.reads},bytesBefore=r.restResponseBytes;
  const t={index:i,name:c.name,c:c.c,n:c.n,l:c.l,mode:c.mode,group:c.group,status:'preparing',signed:false,submitted:false,serializationCalls:[],evaluatorCalls:[]};r.cases.push(t);
  try{const d=defineCase(b,plan,c.name);t.definition=d;await evaluate(t,d,params,before);if(i===0){check(t.status==='built_after_evaluation'&&t.unsignedCbor===pilot.unsignedCbor&&json(t.cborAudit)===json(pilot.cborAudit),'Piloto no reproducido');r.pilotReproduced=true;}}
  catch(e){t.auditError=fail(e);t.status='unattributed_error';throw e;}
  finally{try{t.after=await snapshot();t.stateUnchanged=sameState(before,t.after)&&sameState(t.after,baseline);check(t.stateUnchanged,'Estado modificado');before=t.after;}finally{t.elapsedMs=+(performance.now()-start).toFixed(3);t.reads=Object.fromEntries(Object.entries(r.reads).map(([k,v])=>[k,v-(readsBefore[k]||0)]));t.restResponseBytes=r.restResponseBytes-bytesBefore;save();}}
 }
 r.after=before;r.stateUnchanged=sameState(r.before,r.after);r.parametersAfter=await get('epochs/latest/parameters');check(json(r.parametersAfter)===json(params),'Parámetros cambiaron durante campaña');check(r.stateUnchanged&&r.cases.length===37&&r.cases.every(c=>c.stateUnchanged&&['built_after_evaluation','build_guard_exunits_exceeded'].includes(c.status)),'Campaña incompleta');r.status='evaluated_pending_independent_audit';
}catch(e){r.error=fail(e);r.status='error';process.exitCode=1;if(snapshot&&r.before){try{r.after=await snapshot();r.stateUnchanged=sameState(r.before,r.after)&&sameState(r.after,baseline);}catch(e){r.snapshotError=fail(e);}}}
finally{r.finishedAt=new Date().toISOString();save();console.log(json({experiment:r.experiment,status:r.status,planned:r.planned?.length,completed:r.cases.filter(c=>['built_after_evaluation','build_guard_exunits_exceeded'].includes(c.status)&&c.stateUnchanged).length,pilotReproduced:r.pilotReproduced,stateUnchanged:r.stateUnchanged,signed:false,submitted:false,reads:r.reads,restResponseBytes:r.restResponseBytes,cases:r.cases.map(c=>({name:c.name,status:c.status,exUnits:c.cborAudit?.exUnits??c.candidateAudit?.exUnits,estimatedSignedBytes:c.cborAudit?.estimatedSignedBytes??c.candidateAudit?.estimatedSignedBytes,fee:c.fee,limits:c.trace?.limits,buildMs:c.buildMs,evaluatorCalls:c.evaluatorCalls.map(e=>({status:e.status,elapsedMs:e.elapsedMs})),error:c.auditError??c.error})),error:r.error,evidence:file}));}
