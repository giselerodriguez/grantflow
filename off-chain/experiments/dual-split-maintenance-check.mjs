// ARCH-B3B2: synthetic maintenance regression for OPT-03. Never signs or submits.
import assert from 'node:assert/strict';
import {ledgerScriptBytes} from '../coordination/dual-cbor-metrics.mjs';
import {prepareSplitMaintenanceFixture} from './lib/dual-split-maintenance-fixture.mjs';
import {prepareSplitDelegatedFixture} from './lib/dual-split-delegated-fixture.mjs';
import {STATE_KINDS} from '../coordination/dual-split-state-maintenance-probe.mjs';
import {prepareSplitMaintenanceTransaction} from '../coordination/dual-split-maintenance-transaction-probe.mjs';
import {fromCbor} from './lib/linked-cbor-audit.mjs';
import {auditAndAdmitSplitMaintenance} from '../coordination/dual-split-maintenance-admission-probe.mjs';
import {orderIntentDigest} from '../coordination/dual-sp-admission.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {minimumCoin} from './lib/modular-publication-audit.mjs';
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
const modes=['refund','topup','refund-topup',...STATE_KINDS];
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);assert.ok(path&&sha&&['size',...modes].includes(mode)&&rest.length===0);
 const base=summary('005B-ARCH-B2'),baseline=summary('004C2R'),infra=summary('005B-ARCH-B3A'),diagnostic=summary('005B-ARCH-B3B1'),opt1=summary('005B-ARCH-OPT-01'),opt2=summary('005B-ARCH-OPT-02');
 assert.equal(opt2.status,'SPLIT_SETTLEMENT_OPT2_REJECTED_PUBLICATION_AND_MEMORY');assert.equal(opt2.candidate_rejected,true);assert.equal(opt2.deployable,false);assert.equal(opt2.candidate_blueprint_sha256,'ab9b50369dd271e91c9bf78e2b7163b516d6ba45dc52946845dd8749bed7cec1');assert.equal(opt2.control_blueprint_sha256,opt1.candidate_blueprint_sha256);
 assert.equal(opt1.status,'SPLIT_SETTLEMENT_OPTIMIZATION_IMPROVED_MEMORY_BLOCKED');assert.equal(opt1.revision,'R2');assert.equal(opt1.tests.passed,148);assert.equal(opt1.distributed_6_memory_blocked,true);assert.equal(opt1.deployable,false);
 assert.equal(diagnostic.status,'SPLIT_SETTLEMENT_DIAGNOSTIC_MEMORY_BLOCKED');assert.equal(diagnostic.distributed_6_memory_blocked,true);assert.equal(diagnostic.tests.passed,72);assert.equal(diagnostic.deployable,false);assert.equal(diagnostic.candidate_blueprint_sha256,base.candidate_blueprint_sha256);
 assert.equal(infra.status,'SPLIT_INFRASTRUCTURE_AND_GENESIS_SYNTHETIC_VALIDATED');assert.equal(infra.synthetic_transactions_validated,9);assert.equal(infra.tests.passed,31);assert.equal(infra.deployable,false);assert.equal(infra.candidate_blueprint_sha256,base.candidate_blueprint_sha256);
 assert.equal(base.status,'SPLIT_FINANCIAL_PORT_FUNCTIONAL_VALIDATED_RAW_SIZE_FEASIBLE');assert.equal(base.tests.passed,132);assert.equal(base.deployable,false);assert.equal(base.publication_verified,false);assert.equal(base.raw_publication_blocked,false);
 const bytes=readFileSync(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);assert.notEqual(sha,opt2.candidate_blueprint_sha256);assert.notEqual(sha,opt1.candidate_blueprint_sha256);assert.notEqual(sha,base.candidate_blueprint_sha256);assert.equal(base.candidate_blueprint_sha256,'03be9d200e0473a6223c757b2cc4c75aa4d0d89518d8f26254ca1b01f5ef4ace');
 const bp=JSON.parse(bytes.toString('utf8'));assert.equal(bp.preamble.plutusVersion,'v3');
 function get(name,purpose){const vs=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);assert.equal(vs.length,1);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(name,a,b){const v=get(name,a),w=get(name,b);assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params,role,control=true){const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));const s={hash,script:{code,version:'V3'}};if(control)assert.deepEqual(describe(s),base.size.scripts[role]);return s;}
 phase='identity';const issuance=apply(pair('issuance_dual_split_probe','withdraw','publish'),[],'issuance'),controlS=apply(pair('settlement_dual_financial_probe','withdraw','publish'),[],'settlement'),settlement=controlS,maintenance=apply(pair('maintenance_dual_financial_probe','withdraw','publish'),[],'maintenance');
 const manifest=genesisManifest(),agreementHash=manifest.agreementHash,seed=manifest.seed.txHash,manifestHash=lifecycleManifestHash(manifest,blake);assert.equal(manifestHash,base.size.manifest_hash);
 const cv0=get('custody_dual_financial_probe','spend'),pv0=get('identity_dual_financial_probe','mint');
 const cv=get('custody_dual_opt_probe','spend'),pv=get('identity_dual_opt_probe','mint');
 assert.deepEqual(cv.parameters.map(p=>p.title),['issuance_hash','settlement_hash','maintenance_hash','seed','agreement_hash','manifest_hash']);assert.deepEqual(pv.parameters.map(p=>p.title),['custody',...cv.parameters.map(p=>p.title)]);
 const oldCommon=[issuance.hash,controlS.hash,maintenance.hash,con(0,[seed,0n]),agreementHash,manifestHash];
 const controlC=apply(cv0,oldCommon,'custody'),controlP=apply(pv0,[controlC.hash,...oldCommon],'policy');
 const opt1C=apply(cv,oldCommon,'custody',false),opt1P=apply(pv,[opt1C.hash,...oldCommon],'policy',false);
 for(const [role,s] of Object.entries({policy:opt1P,custody:opt1C,settlement:controlS,issuance,maintenance}))assert.deepEqual(describe(s),opt1.size.scripts[role]);
 const common=[issuance.hash,settlement.hash,maintenance.hash,con(0,[seed,0n]),agreementHash,manifestHash];
 const cv3=get('custody_dual_opt3_probe','spend'),pv3=get('identity_dual_opt3_probe','mint');
 assert.deepEqual(cv3.parameters.map(p=>p.title),cv.parameters.map(p=>p.title));assert.deepEqual(pv3.parameters.map(p=>p.title),pv.parameters.map(p=>p.title));
 const custody=apply(cv3,common,'custody',false),policy=apply(pv3,[custody.hash,...common],'policy',false);
 assert.equal(settlement.hash,controlS.hash);assert.notEqual(custody.hash,opt1C.hash);assert.notEqual(policy.hash,opt1P.hash);
 const scripts={policy,custody,issuance,settlement,maintenance};assert.equal(new Set(Object.values(scripts).map(s=>s.hash)).size,5);
 const identities={blueprint_sha256:sha,...Object.fromEntries(Object.entries(scripts).map(([k,s])=>[k,s.hash])),manifest_hash:manifestHash};
 const metrics=Object.fromEntries(Object.entries(scripts).map(([k,s])=>[k,describe(s)]));
 const rawMargins=Object.fromEntries(Object.entries(metrics).map(([k,s])=>[k,16384-s.ledger_script_bytes]));
 const projectedMargins=Object.fromEntries(Object.entries(rawMargins).map(([k,n])=>[k,n-267]));
 const opt3=summary('005B-ARCH-OPT-03');assert.equal(opt3.status,'SPLIT_SETTLEMENT_OPT3_SYNTHETIC_VALIDATED_RESERVE_PENDING');assert.equal(opt3.deployable,false);assert.equal(sha,opt3.candidate_blueprint_sha256);assert.deepEqual(identities,opt3.identities);assert.deepEqual(metrics,opt3.size.scripts);emit('B3B2 IDENTIDADES',identities);
 emit('OPT3 TAMANOS',{blueprint_sha256:sha,control_blueprint_sha256:opt1.candidate_blueprint_sha256,control:opt1.size.scripts,scripts:metrics,raw_margins:rawMargins,projected_publication_margins:projectedMargins,aggregate_ledger_bytes:Object.values(metrics).reduce((a,v)=>a+v.ledger_script_bytes,0),publication_verified:false,architecture_selected:false,deployable:false});
 if(mode==='size'){if(Object.values(rawMargins).some(n=>n<=0)||Object.values(projectedMargins).some(n=>n<0))process.exitCode=2;return;}
 assert.ok(Object.values(rawMargins).every(n=>n>0)&&Object.values(projectedMargins).every(n=>n>=0),'Bloqueo fisico candidato');
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id),'BLOCKFROST_PROJECT_ID preprod ausente o invalido');const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(params,baseline.parameters);assert.deepEqual(models,baseline.cost_models);const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels}),slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 phase='canonical-construction';const t0=performance.now();
 const delegated=STATE_KINDS.includes(mode),p=(delegated?prepareSplitDelegatedFixture:prepareSplitMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,chain.params);
 const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
 const normalize=u=>u?{ref:u.input,address:addressBytes(u.output.address).toString('hex'),amount:u.output.amount.map(a=>({unit:a.unit,quantity:BigInt(a.quantity)})),datum:u.output.plutusData?{type:'inline',data:fromCbor(decode(u.output.plutusData,true))}:null,referenceScript:null}:null;
 const holders=delegated?[p.holder,p.delegation.holder]:[p.holder];
 for(const [j,h] of holders.entries()){const role=j?'maintenance':'custody';const s=scripts[role];h.output.amount[0].quantity=String(minimumCoin(value=>mesh.output({address:h.output.address,value,scriptRef:s.script}),mesh.minCoin,chain.params));}
 const observation=u=>({ref:u.input,scriptHash:u.output.scriptHash,scriptRef:u.output.scriptRef,networkMagic:1,unspent:true});
 const observed={target:normalize(p.commitment),root:normalize(p.root),funding:normalize(p.funding),collateral:normalize(p.collateral),txWindow:window,custodyObservations:[observation(p.holder)],maintenanceObservations:delegated?[observation(p.delegation.holder)]:[]};
 if(mode==='receipt')observed.custodyObservations.unshift({...observed.custodyObservations[0],ref:{txHash:'52'.padStart(64,'0'),outputIndex:0},unspent:false});
 const config={policy:policy.hash,custody:custody.hash,issuanceHash:issuance.hash,agreementHash,settlementHash:settlement.hash,maintenanceHash:maintenance.hash,networkMagic:1,custodyScriptRef:mesh.resolveScriptRef(custody.script),maintenanceScriptRef:mesh.resolveScriptRef(maintenance.script)};
 const request={operation:mode.startsWith('refund')?'refund':'topup',kind:delegated?mode:'commitment',payer:p.payer,sponsor:p.effect.sponsor,increase:p.effect.increase,paymentSupplement:p.effect.paymentSupplement,maxFee:3000000n};
 const args={observed,config,request,scripts,holders,slots,params:chain.params};
 const plan=prepareSplitMaintenanceTransaction(args,mesh,blake,s=>offline.timeAt(s)),planningMs=performance.now()-t0;
 assert.deepEqual(plan.parts,p.parts);assert.deepEqual(plan.options,p.options);assert.equal(plan.intent.principal,p.effect.principal);assert.equal(plan.intent.depositOwner,p.effect.depositOwner);
 phase='build';const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=performance.now()-start,cbor=built.tx;
 const environment={networkMagic:1,protocolMajor:major,parameters:params,costModels:models},reserves={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};let evaluations=0;
 const deps={mesh,blake,timeAt:s=>offline.timeAt(s),evaluateFinal:async(hex,utxos)=>{evaluations++;const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(utxos);return new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major).evaluateTx(hex,utxos,[]);}};
 phase='canonical-admission';const input={...args,meshParams:chain.params,environment,costs,reserves,cbor,expectedIntentDigest:orderIntentDigest(plan.intent)};
 const t=performance.now(),verdict=await auditAndAdmitSplitMaintenance(input,deps),admissionMs=performance.now()-t;
 assert.equal(verdict.referenceScriptBytes,ledgerScriptBytes(custody.script.code)+(delegated?ledgerScriptBytes(maintenance.script.code):0n));assert.equal(verdict.status,'TECHNICAL_PRE_ADMITTED');assert.equal(verdict.evaluation,'LOCAL_SUCCESS');assert.equal(evaluations,1);assert.equal(verdict.bodyHash,built.txHash);assert.equal(verdict.fee,BigInt(built.fee));
 const rejected=await auditAndAdmitSplitMaintenance({...input,reserves:{...reserves,reserveMem:verdict.marginMem+1n}},deps);assert.equal(rejected.status,'TECHNICAL_REJECTED');assert.deepEqual(rejected.issues,['EX_MEM_RESERVE']);assert.equal(evaluations,1);
 emit('PASS MANTENIMIENTO SPLIT SINTETICO',{scenario:mode,...verdict,principal:plan.intent.principal,deposit_owner:plan.intent.depositOwner,increase:plan.intent.increase,payment_supplement:plan.intent.paymentSupplement,root_consumed:mode==='root',references:plan.intent.references,holder_deposits:holders.map(h=>h.output.amount[0].quantity),planning_ms:planningMs,build_ms:buildMs,admission_ms:admissionMs,reserve_rejection:rejected.issues,evaluations,synthetic:true});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});}
