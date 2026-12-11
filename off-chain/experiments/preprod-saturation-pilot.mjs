import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {BlockfrostProvider,TxBuilder,referenceInput,spend,mint,guard,collateral,output,deserializeAddress,resolveScriptHash} from '@meshsdk/core';
import {baselineName,baselineSha} from './lib/preprod-saturation-plan.mjs';
import {sameSnapshot} from './lib/preprod-saturation-need-plan.mjs';
import {defineCase,audit} from './lib/preprod-saturation-settlement.mjs';
import {check} from './lib/preprod-cofunding-audit.mjs';
// P9-C piloto: sólo C1-N1-L1; nunca firmar ni enviar.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),runs=resolve(root,'spec/experiments/cardano/runs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v instanceof Map?Object.fromEntries(v):v,2)+'\n';
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const clean=e=>String(e?.message??'error').replaceAll(key||'\u0000','[redacted]');
const expectedPlanSha='6fc8e2d755f0f678b5c1a7abae89e2ab1c6bdaf4b7183f0f2e2a390f5b9c87d5';
const args=process.argv.slice(2);check(args.length===5&&args[0]==='--evaluate-pilot'&&args[1]==='--plan'&&args[3]==='--plan-sha'&&/^preprod-saturation-plan-[0-9TZ-]+\.json$/.test(args[2])&&args[4]===expectedPlanSha,'Uso: --evaluate-pilot --plan archivo --plan-sha SHA fijado');
const load=(n,h)=>{const bytes=readFileSync(resolve(runs,n));check(sha(bytes)===h,'Evidencia distinta: '+n);return JSON.parse(bytes);};
const file=resolve(runs,`preprod-saturation-pilot-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const r={experiment:'GF-PREPROD-P9-C-PILOT',status:'preparing',network:'preprod',networkMagic:1,planName:args[2],planSha:expectedPlanSha,baselineName,baselineSha,signed:false,submitted:false,startedAt:new Date().toISOString(),reads:{},serializationCalls:[],evaluatorCalls:[]};
const save=()=>{writeFileSync(file+'.tmp',json(r),{mode:0o600});renameSync(file+'.tmp',file);};
const has=(u,x)=>u.tx_hash===x.txHash&&u.output_index===x.outputIndex;
const sameBlocks=(a,b)=>Object.keys(a).every(k=>{const byRef=new Map(b[k].map(u=>[u.tx_hash+'#'+u.output_index,u.block]));return a[k].every(u=>typeof u.block==='string'&&byRef.get(u.tx_hash+'#'+u.output_index)===u.block);});
async function get(path,optional=false){const label=path.split('/')[0];r.reads[label]=(r.reads[label]||0)+1;const res=await fetch('https://cardano-preprod.blockfrost.io/api/v0/'+path,{headers:{project_id:key},redirect:'error',signal:AbortSignal.timeout(15000)});if(optional&&res.status===404)return null;check(res.ok,`GET ${label}: HTTP ${res.status}`);return res.json();}
async function live(a){const us=[];for(let page=1;page<=10;page++){const b=await get(`addresses/${a}/utxos?count=100&page=${page}`,page===1);if(b===null)break;check(Array.isArray(b)&&b.every(u=>u.address===a),'Respuesta UTxO incompatible');us.push(...b);if(b.length<100)break;check(page<10,'Paginación excedida');}check(new Set(us.map(u=>u.tx_hash+'#'+u.output_index)).size===us.length,'UTxO duplicado');return us;}
let snapshot;
try{
 check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
 const p=load(args[2],expectedPlanSha),b=load(baselineName,baselineSha);
 const p2=load('preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json','57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca');
 const p3=load('preprod-reference-publication-2026-12-11T14-45-25-768Z.json','0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040');
 r.blueprintSha256=sha(readFileSync(resolve(root,'blueprint/plutus.json')));check(r.blueprintSha256==='81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4','Blueprint distinto');
 const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta');
 const params=await get('epochs/latest/parameters');check(Object.entries(p3.parameters).every(([k,v])=>String(params[k])===String(v))&&json(params.cost_models)===json(p2.parameters.cost_models)&&json(params.cost_models_raw)===json(p2.parameters.cost_models_raw),'Parámetros distintos');r.parameters=params;r.costModelsSha256=sha(json(params.cost_models));
 const d=defineCase(b,p,'C1-N1-L1');r.definition=d;check(deserializeAddress(d.address).pubKeyHash===b.definition.opener&&deserializeAddress(d.scriptAddress).scriptHash===d.policyId&&deserializeAddress(d.paymentAddress).pubKeyHash===b.definition.recipient&&resolveScriptHash(p2.appliedScriptCbor,'V3')===d.policyId,'Identidad distinta');
 snapshot=async()=>{const s={};for(const [k,us] of Object.entries(b.after)){const a=us[0]?.address;check(a?.startsWith('addr_test1')&&us.every(u=>u.address===a),'Dirección de base incompatible');s[k]=await live(a);}return s;};
 r.before=await snapshot();check(sameSnapshot(r.before,b.after)&&sameBlocks(r.before,b.after),'Estado distinto de 10-B');
 const find=(set,x)=>{const a=r.before[set].filter(u=>has(u,x));check(a.length===1,'UTxO ausente');const u=a[0];return {input:x,output:{address:u.address,amount:u.amount,...(u.inline_datum?{plutusData:u.inline_datum}:{})}};};
 const source={reference:d.reference},fund=find('wallet',d.funding);
 const parts=[referenceInput({utxo:find('project',d.root)}),spend.pubKey({utxo:fund}),collateral({utxo:find('wallet',d.collateral)}),spend.plutus({utxo:find('project',d.anchor),script:source,redeemer:{data:d.batch}}),...d.participants.filter(x=>!has({tx_hash:d.anchor.txHash,output_index:d.anchor.outputIndex},x)).map(x=>spend.plutus({utxo:find('project',x),script:source,redeemer:{data:d.follow}})),...d.signers.map(keyHash=>guard.pubKey({keyHash})),mint.plutus({script:source,policyId:d.policyId,redeemer:{data:d.follow},assets:{[d.receiptName]:1n}}),...d.states.map(s=>output({address:d.scriptAddress,value:{lovelace:s.value,[d.policyId+s.name]:1n},datum:{type:'inline',data:s.datum}})),...d.payments.map(s=>output({address:d.paymentAddress,value:{lovelace:s.value},datum:{type:'inline',data:s.datum}}))];
 const provider=new BlockfrostProvider(key);
 if(typeof provider.submitTx==='function')Object.defineProperty(provider,'submitTx',{value:()=>{throw new Error('Envío prohibido en piloto');}});
 const builder=new TxBuilder({network:'preprod',provider});
 const ser=builder.serialize,ev=builder.evaluate;check(typeof ser==='function'&&typeof ev==='function','Instrumentación no disponible');
 Object.defineProperty(builder,'serialize',{value:function(...a){const t=performance.now(),v=ser.apply(this,a);if(typeof v==='string'&&/^(?:[0-9a-f]{2})+$/i.test(v))r.serializationCalls.push({index:r.serializationCalls.length,bytes:v.length/2,sha256:sha(Buffer.from(v,'hex')),elapsedMs:+(performance.now()-t).toFixed(3),cbor:v});return v;}});
 Object.defineProperty(builder,'evaluate',{value:async function(...a){const t=performance.now(),e={candidateCbors:[...new Set(a.flatMap(x=>typeof x==='string'?[x]:x&&typeof x==='object'?['tx','cbor','txHex','unsignedCbor'].map(k=>x[k]):[]).filter(v=>typeof v==='string'&&v.length>=100&&/^(?:[0-9a-f]{2})+$/i.test(v)))]};r.evaluatorCalls.push(e);try{const v=await ev.apply(this,a);e.status='returned';e.result=JSON.parse(json(v));return v;}catch(err){e.status='error';e.error=clean(err);throw err;}finally{e.elapsedMs=+(performance.now()-t).toFixed(3);save();}}});
 r.status='building';save();console.log('P9-C: C1-N1-L1 (sólo evaluación)');const t=performance.now();try{const built=await builder.build(parts,{payer:{changeAddress:d.address,utxos:[fund]},topUpCollateral:false});Object.assign(r,{txHash:built.txHash,unsignedCbor:built.tx,unsignedCborSha256:sha(Buffer.from(built.tx,'hex')),fee:String(built.fee),builderExUnits:built.exUnits??null});}finally{r.buildMs=+(performance.now()-t).toFixed(3);save();}
 r.cborAudit=audit(r.unsignedCbor,d,params,BigInt(r.fee),r.txHash);
 check(r.evaluatorCalls.length===2&&json(r.evaluatorCalls[1].candidateCbors)===json([r.unsignedCbor])&&r.evaluatorCalls.every(e=>e.status==='returned'&&Object.keys(e.result).length===d.redeemersExpected&&Object.entries(r.cborAudit.budgets).every(([k,v])=>String(e.result[k]?.mem)===v.mem&&String(e.result[k]?.steps)===v.steps)),'Evaluaciones divergentes');
 r.after=await snapshot();r.stateUnchanged=sameSnapshot(r.before,r.after)&&sameBlocks(r.before,r.after);check(r.stateUnchanged,'Estado modificado');r.status='built_pending_independent_audit';
}catch(e){r.error={stage:r.status,message:clean(e),code:typeof e?.code==='string'?clean({message:e.code}):null};r.status='error';process.exitCode=1;if(r.before&&snapshot&&!r.after){try{r.after=await snapshot();r.stateUnchanged=sameSnapshot(r.before,r.after)&&sameBlocks(r.before,r.after);}catch(e){r.snapshotError=clean(e);}}}
finally{r.finishedAt=new Date().toISOString();save();console.log(json({experiment:r.experiment,status:r.status,case:r.definition?.name,txHash:r.txHash,fee:r.fee,cborAudit:r.cborAudit,stateUnchanged:r.stateUnchanged,signed:false,submitted:false,evaluatorCalls:r.evaluatorCalls.map(e=>({status:e.status,elapsedMs:e.elapsedMs})),error:r.error,evidence:file}));}
