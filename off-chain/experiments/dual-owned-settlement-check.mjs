// FIX-004D3: liquidación canónica V2.
// Los fixtures sólo suministran observaciones y la comparación histórica.
// El auditor de producto no importa ni invoca auditores de laboratorio.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {auditAndAdmitOwnedSettlement} from '../coordination/dual-owned-settlement-admission.mjs';
import {ownedCanonicalFixture} from './lib/dual-owned-canonical-fixture.mjs';
import {ledgerScriptBytes} from '../coordination/dual-cbor-metrics.mjs';
import {orderIntentDigest} from '../coordination/dual-sp-admission.mjs';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(label,obj)=>console.log(label+' '+JSON.stringify(obj,(_,v)=>typeof v==='bigint'?String(v):v));
const reads={};let chainCalls=0,phase='arguments';
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);assert.ok(path&&sha&&['distributed-6','full-4','recipients-5'].includes(mode)&&rest.length===0);
 const d2=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004D2-local-summary.json',import.meta.url),'utf8'));
 assert.equal(d2.status,'CANONICAL_MAINTENANCE_ADMISSION_SYNTHETIC_VALIDATED');
 const baseline=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004C2R-local-summary.json',import.meta.url),'utf8'));
 assert.equal(baseline.status,'DELEGATED_MAINTENANCE_SYNTHETIC_VALIDATED');assert.equal(baseline.candidate_promoted,false);
 const bytes=readFileSync(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);assert.equal(sha,baseline.candidate_blueprint_sha256,'Blueprint distinto de C2R');
 const bp=JSON.parse(bytes.toString('utf8'));
 function get(name,purpose){const vs=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);assert.equal(vs.length,1);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(name,a,b){const v=get(name,a),w=get(name,b);assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params,role){const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));assert.equal(hash,baseline[`candidate_${role}`]);assert.equal(ledgerScriptBytes(code),BigInt(baseline.size[`candidate_${role}`].ledger_script_bytes));return {hash,script:{code,version:'V3'}};}
 phase='identity';const specialist=apply(pair('settlement_dual_owned_compact_probe','withdraw','publish'),[],'specialist'),maintenance=apply(pair('maintenance_dual_probe','withdraw','publish'),[],'maintenance');
 const cv=pair('project_dual_delegated_probe','mint','spend');assert.deepEqual(cv.parameters.map(p=>p.title),['seed','agreement_hash','settlement_hash','maintenance_hash']);
 const agreementHash='55'.repeat(32),seed=(100).toString(16).padStart(64,'0'),core=apply(cv,[con(0,[seed,0n]),agreementHash,specialist.hash,maintenance.hash],'core');
 const scripts={core,specialist};assert.equal(d2.candidate_blueprint_sha256,sha);emit('IDENTIDADES',{blueprint_sha256:sha,core:core.hash,specialist:specialist.hash,maintenance:maintenance.hash});
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id));const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(params,baseline.parameters);assert.deepEqual(models,baseline.cost_models);const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels}),slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 const old=baseline.scenarios[mode].measurement;
 phase='canonical-construction';const t0=performance.now(),{f,args,plan,historical,owners}=ownedCanonicalFixture(scripts,mode,window,slots,mesh,blake,s=>offline.timeAt(s),BigInt(old.fee_lovelace)),planningMs=performance.now()-t0;
 const group=xs=>xs.map(x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v)).sort();assert.deepEqual(group(plan.parts),group(historical.parts));assert.deepEqual(group(plan.options.knownUtxos),group(historical.options.knownUtxos));
 for(const o of plan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida inferior a min-ADA');}
 assert.equal(plan.intent.nominalTotal,BigInt(old.principal));assert.equal(plan.intent.recognizedTotal,BigInt(old.recognized));assert.equal(owners.size,old.technical_owners);
 phase='build';const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=Math.round(performance.now()-start),cbor=built.tx;
 assert.equal(built.txHash,old.tx_hash,'Cuerpo distinto de C2R');
 phase='canonical-admission';const environment={networkMagic:1,protocolMajor:major,parameters:params,costModels:models},reserves={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};let evaluations=0;
 const deps={mesh,blake,timeAt:s=>offline.timeAt(s),evaluateFinal:async(hex,utxos)=>{evaluations++;const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(utxos);return new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major).evaluateTx(hex,utxos,[]);}};
 const input={...args,environment,costs,reserves,cbor,expectedIntentDigest:orderIntentDigest(plan.intent)};
 const t=performance.now(),verdict=await auditAndAdmitOwnedSettlement(input,deps),admissionMs=performance.now()-t;
 assert.equal(verdict.status,'TECHNICAL_PRE_ADMITTED');assert.equal(verdict.evaluation,'LOCAL_SUCCESS');assert.equal(verdict.bodyHash,old.tx_hash);assert.equal(verdict.scriptDataHash,old.script_data_hash);assert.equal(verdict.fee,BigInt(old.fee_lovelace));assert.equal(verdict.mem,BigInt(old.mem));assert.equal(verdict.steps,BigInt(old.steps));assert.equal(verdict.marginFee,136n);assert.equal(verdict.referenceScriptBytes,30005n);assert.equal(Number(verdict.unsignedBytes),old.unsigned_bytes);assert.deepEqual(verdict.budgets.map(b=>({id:b.id,mem:String(b.mem),steps:String(b.steps)})),old.budgets);assert.equal(evaluations,1);
 const rejected=await auditAndAdmitOwnedSettlement({...input,reserves:{...reserves,reserveMem:verdict.marginMem+1n}},deps);assert.equal(rejected.status,'TECHNICAL_REJECTED');assert.deepEqual(rejected.issues.map(x=>x.code),['EX_MEM_RESERVE']);assert.equal(evaluations,1);
 emit('PASS LIQUIDACION V2 CANONICA SINTETICA',{scenario:mode,...verdict,principal:plan.intent.nominalTotal,recognized:plan.intent.recognizedTotal,technical_owners:owners.size,parts_equal:true,body_equal:true,maintenance_referenced:false,admission_ms:admissionMs,build_ms:buildMs,planning_ms:planningMs,reserve_rejection:rejected.issues.map(x=>x.code),evaluations});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});}
