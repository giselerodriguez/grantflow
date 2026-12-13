// ARCH-B3B1: synthetic financial settlement regression. Never signs or submits.
import assert from 'node:assert/strict';
import {ledgerScriptBytes} from '../coordination/dual-cbor-metrics.mjs';
import {splitCanonicalFixture} from './lib/dual-split-canonical-fixture.mjs';
import {auditAndAdmitSplitSettlement} from '../coordination/dual-split-settlement-audit-probe.mjs';
import {orderIntentDigest} from '../coordination/dual-sp-admission.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {genesisManifest} from './lib/dual-lifecycle-genesis-fixture.mjs';
import {lifecycleManifestHash} from '../coordination/dual-lifecycle-identity.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(label,obj)=>console.log(label+' '+JSON.stringify(obj,(_,v)=>typeof v==='bigint'?String(v):v));
const summary=n=>JSON.parse(readFileSync(new URL(`../../spec/experiments/allocation/runs/GF-FIX-${n}-local-summary.json`,import.meta.url),'utf8'));
const reads={};let chainCalls=0,phase='arguments';
const describe=s=>({hash:s.hash,...scriptByteMetrics(s.script.code,decode)});
const modes=['distributed-6','full-4','recipients-5'];
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);assert.ok(path&&sha&&modes.includes(mode)&&rest.length===0);
 const base=summary('005B-ARCH-B2'),baseline=summary('004C2R'),infra=summary('005B-ARCH-B3A');
 assert.equal(infra.status,'SPLIT_INFRASTRUCTURE_AND_GENESIS_SYNTHETIC_VALIDATED');assert.equal(infra.synthetic_transactions_validated,9);assert.equal(infra.tests.passed,31);assert.equal(infra.deployable,false);assert.equal(infra.candidate_blueprint_sha256,base.candidate_blueprint_sha256);
 assert.equal(base.status,'SPLIT_FINANCIAL_PORT_FUNCTIONAL_VALIDATED_RAW_SIZE_FEASIBLE');assert.equal(base.tests.passed,132);assert.equal(base.deployable,false);assert.equal(base.publication_verified,false);assert.equal(base.raw_publication_blocked,false);
 const bytes=readFileSync(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);assert.equal(sha,base.candidate_blueprint_sha256);assert.equal(sha,'03be9d200e0473a6223c757b2cc4c75aa4d0d89518d8f26254ca1b01f5ef4ace');
 const bp=JSON.parse(bytes.toString('utf8'));assert.equal(bp.preamble.plutusVersion,'v3');
 function get(name,purpose){const vs=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);assert.equal(vs.length,1);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(name,a,b){const v=get(name,a),w=get(name,b);assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params,role){const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));const s={hash,script:{code,version:'V3'}};assert.deepEqual(describe(s),base.size.scripts[role]);return s;}
 phase='identity';const issuance=apply(pair('issuance_dual_split_probe','withdraw','publish'),[],'issuance'),settlement=apply(pair('settlement_dual_financial_probe','withdraw','publish'),[],'settlement'),maintenance=apply(pair('maintenance_dual_financial_probe','withdraw','publish'),[],'maintenance');
 const manifest=genesisManifest(),agreementHash=manifest.agreementHash,seed=manifest.seed.txHash,manifestHash=lifecycleManifestHash(manifest,blake);assert.equal(manifestHash,base.size.manifest_hash);
 const cv=get('custody_dual_financial_probe','spend'),pv=get('identity_dual_financial_probe','mint');
 assert.deepEqual(cv.parameters.map(p=>p.title),['issuance_hash','settlement_hash','maintenance_hash','seed','agreement_hash','manifest_hash']);assert.deepEqual(pv.parameters.map(p=>p.title),['custody',...cv.parameters.map(p=>p.title)]);
 const common=[issuance.hash,settlement.hash,maintenance.hash,con(0,[seed,0n]),agreementHash,manifestHash],custody=apply(cv,common,'custody'),policy=apply(pv,[custody.hash,...common],'policy');
 const scripts={policy,custody,issuance,settlement,maintenance};assert.equal(new Set(Object.values(scripts).map(s=>s.hash)).size,5);
 const identities={blueprint_sha256:sha,...Object.fromEntries(Object.entries(scripts).map(([k,s])=>[k,s.hash])),manifest_hash:manifestHash};assert.deepEqual(identities,infra.identities);emit('IDENTIDADES SPLIT',identities);
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id),'BLOCKFROST_PROJECT_ID preprod ausente o invalido');const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(params,baseline.parameters);assert.deepEqual(models,baseline.cost_models);const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels}),slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 phase='canonical-construction';const t0=performance.now();
 const holderCoins=Object.fromEntries(['policy','custody','settlement'].map(r=>{const h=infra.results.publications[r];assert.equal(h.hash,scripts[r].hash);return [h.hash,h.deposit_lovelace];}));
 const {f,args,plan:finalPlan,owners}=splitCanonicalFixture({policy,custody,settlement},mode,window,slots,mesh,blake,s=>offline.timeAt(s),10000000n,holderCoins),planningMs=performance.now()-t0;
 for(const o of finalPlan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida inferior a min-ADA');}
 const old=baseline.scenarios[mode].measurement;assert.equal(finalPlan.intent.nominalTotal,BigInt(old.principal));assert.equal(finalPlan.intent.recognizedTotal,BigInt(old.recognized));assert.equal(owners.size,old.technical_owners);
 const refs=ledgerScriptBytes(policy.script.code)+ledgerScriptBytes(custody.script.code)+ledgerScriptBytes(settlement.script.code);assert.equal(refs,45658n);assert.equal(refs,BigInt(base.size.reference_projections.settlement.ledger_bytes));
 emit('PLAN LIQUIDACION SPLIT',{scenario:mode,principal:f.total,recognized:f.recognized,technical_owners:owners.size,spends:finalPlan.intent.spends.length,references:finalPlan.intent.references,root_ref:finalPlan.intent.rootRef,reference_bytes:refs,signers:finalPlan.witnessKeyHashes.length,synthetic:true});
 phase='build';const start=performance.now(),built=await offline.build(finalPlan.parts,finalPlan.options),buildMs=performance.now()-start,cbor=built.tx;
 const environment={networkMagic:1,protocolMajor:major,parameters:params,costModels:models},reserves={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};let evaluations=0;
 const deps={mesh,blake,timeAt:s=>offline.timeAt(s),evaluateFinal:async(hex,utxos)=>{evaluations++;const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(utxos);return new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major).evaluateTx(hex,utxos,[]);}};
 phase='canonical-admission';const input={...args,environment,costs,reserves,cbor,expectedIntentDigest:orderIntentDigest(finalPlan.intent)};
 const t=performance.now(),verdict=await auditAndAdmitSplitSettlement(input,deps),admissionMs=performance.now()-t;
 assert.equal(verdict.referenceScriptBytes,refs);assert.equal(verdict.bodyHash,built.txHash);assert.equal(verdict.fee,BigInt(built.fee));
 if(verdict.status==='TECHNICAL_REJECTED'){emit('LIQUIDACION SPLIT RECHAZADA',{scenario:mode,...verdict,evaluations,synthetic:true});process.exitCode=2;return;}
 assert.equal(verdict.status,'TECHNICAL_PRE_ADMITTED');assert.equal(verdict.evaluation,'LOCAL_SUCCESS');assert.equal(evaluations,1);
 const rejected=await auditAndAdmitSplitSettlement({...input,reserves:{...reserves,reserveMem:verdict.marginMem+1n}},deps);assert.equal(rejected.status,'TECHNICAL_REJECTED');assert.deepEqual(rejected.issues.map(x=>x.code),['EX_MEM_RESERVE']);assert.equal(evaluations,1);
 emit('PASS LIQUIDACION SPLIT SINTETICA',{scenario:mode,...verdict,principal:finalPlan.intent.nominalTotal,recognized:finalPlan.intent.recognizedTotal,technical_owners:owners.size,maintenance_referenced:false,issuance_referenced:false,planning_ms:planningMs,build_ms:buildMs,admission_ms:admissionMs,reserve_rejection:rejected.issues.map(x=>x.code),evaluations,synthetic:true});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});}
