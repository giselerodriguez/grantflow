// FIX-004D2: admisión del CBOR canónico de D1.
// Los fixtures sólo suministran observaciones y la comparación histórica.
// El auditor de producto no importa ni invoca auditores de laboratorio.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {auditAndAdmitMaintenance} from '../coordination/dual-maintenance-admission.mjs';
import {prepareMaintenanceTransaction} from '../coordination/dual-maintenance-transaction.mjs';
import {STATE_KINDS} from '../coordination/dual-state-maintenance.mjs';
import {ledgerScriptBytes} from '../coordination/dual-cbor-metrics.mjs';
import {orderIntentDigest,unsignedTransactionDigest} from '../coordination/dual-sp-admission.mjs';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {fromCbor} from './lib/linked-cbor-audit.mjs';
import {prepareMaintenanceFixture} from './lib/dual-maintenance-fixture.mjs';
import {prepareDelegatedFixture} from './lib/dual-delegated-maintenance-fixture.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(label,obj)=>console.log(label+' '+JSON.stringify(obj,(_,v)=>typeof v==='bigint'?String(v):v));
const reads={};let chainCalls=0,phase='arguments';
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);assert.ok(path&&sha&&[...STATE_KINDS,'refund','topup','refund-topup'].includes(mode)&&rest.length===0);
 const d1=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004D1-local-summary.json',import.meta.url),'utf8'));
 assert.equal(d1.status,'CANONICAL_MAINTENANCE_CONSTRUCTION_SYNTHETIC_VALIDATED');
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
 const scripts={core,specialist,maintenance};emit('IDENTIDADES',{blueprint_sha256:sha,core:core.hash,specialist:specialist.hash,maintenance:maintenance.hash});
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id));const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(params,baseline.parameters);assert.deepEqual(models,baseline.cost_models);const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels}),slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 const delegated=STATE_KINDS.includes(mode),p=(delegated?prepareDelegatedFixture:prepareMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,chain.params),old=baseline.maintenance[mode];
 const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
 const normalize=u=>u?{ref:u.input,address:addressBytes(u.output.address).toString('hex'),amount:u.output.amount.map(a=>({unit:a.unit,quantity:BigInt(a.quantity)})),datum:u.output.plutusData?{type:'inline',data:fromCbor(decode(u.output.plutusData,true))}:null,referenceScript:null}:null;
 const observation=u=>({ref:u.input,scriptHash:u.output.scriptHash,scriptRef:u.output.scriptRef,networkMagic:1,unspent:true});
 const observed={target:normalize(p.commitment),root:normalize(p.root),funding:normalize(p.funding),collateral:normalize(p.collateral),txWindow:window,coreObservations:[observation(p.holder)],maintenanceObservations:delegated?[observation(p.delegation.holder)]:[]};
 // Reobservación sintética: el holder anterior de recibo ya no está disponible.
 if(mode==='receipt')observed.coreObservations.unshift({...observed.coreObservations[0],ref:{txHash:(82).toString(16).padStart(64,'0'),outputIndex:0},unspent:false});
 const config={policy:core.hash,agreementHash,settlementHash:specialist.hash,maintenanceHash:maintenance.hash,networkMagic:1,coreScriptRef:mesh.resolveScriptRef(core.script),maintenanceScriptRef:mesh.resolveScriptRef(maintenance.script)};
 const request={operation:mode.startsWith('refund')?'refund':'topup',kind:delegated?mode:'commitment',payer:p.payer,sponsor:p.effect.sponsor,increase:p.effect.increase,paymentSupplement:p.effect.paymentSupplement,maxFee:BigInt(old.fee_lovelace)};
 phase='canonical-construction';const t0=performance.now(),plan=prepareMaintenanceTransaction({observed,config,request,scripts,holders:delegated?[p.holder,p.delegation.holder]:[p.holder],slots,params:chain.params},mesh,blake,s=>offline.timeAt(s));const planningMs=performance.now()-t0;
 assert.deepEqual(plan.parts,p.parts,'Partes no equivalentes al fixture C2R');assert.deepEqual(plan.options,p.options,'Recursos no equivalentes al fixture C2R');
 assert.equal(plan.intent.principal,p.effect.principal);assert.equal(plan.intent.depositOwner,p.effect.depositOwner);
 phase='build';const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=Math.round(performance.now()-start),cbor=built.tx;
 assert.equal(built.txHash,old.tx_hash,'Cuerpo no idéntico a C2R');assert.ok(BigInt(built.fee)<=plan.intent.maxFee,'FEE_CAP_EXCEEDED');
 phase='canonical-admission';const environment={networkMagic:1,protocolMajor:major,parameters:params,costModels:models};
 const expected=d1.maintenance[mode].measurement;assert.equal(orderIntentDigest(plan.intent),expected.intent_digest);assert.equal(unsignedTransactionDigest(cbor),expected.unsigned_digest);
 const reserves={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};let evaluations=0;
 const deps={mesh,blake,timeAt:s=>offline.timeAt(s),evaluateFinal:async(hex,utxos)=>{evaluations++;const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(utxos);return new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major).evaluateTx(hex,utxos,[]);}};
 const input={observed,config,request,scripts,holders:delegated?[p.holder,p.delegation.holder]:[p.holder],slots,meshParams:chain.params,environment,costs,reserves,cbor,expectedIntentDigest:expected.intent_digest};
 const s=performance.now(),verdict=await auditAndAdmitMaintenance(input,deps),admissionMs=performance.now()-s;
 assert.equal(verdict.status,'TECHNICAL_PRE_ADMITTED');assert.equal(verdict.bodyHash,expected.tx_hash);assert.equal(verdict.scriptDataHash,old.script_data_hash);assert.equal(verdict.fee,BigInt(old.fee_lovelace));assert.equal(verdict.mem,BigInt(old.mem));assert.equal(verdict.steps,BigInt(old.steps));assert.equal(verdict.marginFee,BigInt(old.fee_margin));assert.equal(evaluations,1);
 const rejected=await auditAndAdmitMaintenance({...input,reserves:{...reserves,reserveMem:verdict.marginMem+1n}},deps);assert.equal(rejected.status,'TECHNICAL_REJECTED');assert.deepEqual(rejected.issues,['EX_MEM_RESERVE']);assert.equal(evaluations,1);
 emit('PASS ADMISION CANONICA SINTETICA',{scenario:mode,...verdict,admission_ms:admissionMs,build_ms:buildMs,planning_ms:planningMs,reserve_rejection:rejected.issues,evaluations});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});}
