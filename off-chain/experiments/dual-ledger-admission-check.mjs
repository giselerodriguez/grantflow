// F4D2: integración sintética de F4C, evaluación del CBOR final. NO firma ni envío.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {auditAndAdmitDual} from '../coordination/dual-ledger-admission.mjs';
import {blake2b} from '@noble/hashes/blake2b';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {modularScripts} from './modular-size-check.mjs';
import {scenarioDimensions} from './lib/dual-vertical-fixture.mjs';
import {canonicalFixture} from './lib/dual-ledger-transaction-fixture.mjs';
import {fromCbor,normal,auditLinked} from './lib/linked-cbor-audit.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const decodeData=s=>fromCbor(decode(s,true)), encodeData=d=>mesh.serializeData(d,'Mesh');
const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
const emit=(label,x)=>console.log(label+' '+JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v));
const reads={};let chainCalls=0,phase='arguments';
async function main(){
 const [path,sha,scenario,...rest]=process.argv.slice(2);
 assert.ok(['distributed-6','full-4','recipients-5'].includes(scenario),'Escenario fuera de campaña F4D2');
 assert.equal(rest.length,0,'No se admiten perfiles alternativos');
 const baseline=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-003F3C5G-local-summary.json',import.meta.url),'utf8'));
 assert.equal(baseline.status,'COMPUTATIONAL_PROFILE_SELECTED');
 assert.equal(baseline.profile,'dual-budget-paired');
 assert.equal(sha,baseline.blueprint_sha256);
 assert.ok(path&&sha&&scenario,'Uso: node experiments/dual-ledger-admission-check.mjs BLUEPRINT SHA256 ESCENARIO');
 const profile=baseline.profile;
 const dims=scenarioDimensions(scenario);
 if(!existsSync(path))throw Error('Blueprint ausente: ejecutar just build-on-chain');
 const bp=readFileSync(path),scripts=modularScripts(bp,sha,profile);
 assert.equal(createHash('sha256').update(bp).digest('hex'),sha);
 assert.equal(scripts.core.hash,baseline.core);assert.equal(scripts.specialist.hash,baseline.specialist);
 phase='parameters';const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Credencial Preprod requerida');
 const reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);
 const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();assert.ok(chain.params&&chain.costModels);
 const parameters=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(parameters,baseline.parameters);assert.deepEqual(models,baseline.cost_models);
 emit('PARAMETROS',parameters);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
 // Ventana histórica reproducible, no se pretende ejecutar en el tip actual.
 const slots={invalidBefore:130000000,invalidHereafter:130000060};
 const txWindow={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 assert.equal(txWindow.validUntil-txWindow.validFrom,60000n,'Conversión slot/POSIX inesperada');
 phase='fixture';emit('SHAPE',{scenario,...dims});const {f,plan}=canonicalFixture(scripts,scenario,txWindow,slots,mesh,blake,n=>offline.timeAt(n));
 emit('PASS INTENCION CANONICA',{content_hash:plan.intent.contentHash,context_hash:plan.intent.contextHash,receipt_token:plan.intent.receiptToken,witness_keys:plan.witnessKeyHashes.length});
 for(const d of [...f.before.map(x=>x.data),f.root.data,...plan.expected.spends.map(x=>x.data),...plan.expected.outputs.map(x=>x.data),plan.expected.mintRedeemer,plan.expected.withdrawal.data])assert.deepEqual(decodeData(encodeData(d)),normal(d),'Roundtrip Data Mesh');
 for(const o of plan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida explícita inferior al mínimo ADA');}
 emit('FIXTURE',{scenario,profile,blueprint_sha256:sha,core:scripts.core.hash,specialist:scripts.specialist.hash,slots,txWindow,principal:f.total,recognized:f.recognized,content_hash:f.content,financial_inputs:f.financialRefs.length,spends:plan.expected.spends.length,mint:1,withdraw:1,outputs:plan.expected.outputs.length,signers:f.signers.length});
 phase='build/evaluate';const start=performance.now();const built=await offline.build(plan.parts,plan.options);const elapsed=performance.now()-start;
 phase='cost-model';
 const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]),'Falta vector V3 posicional');
 assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt),'Cost model V3 Mesh/REST distinto');
 const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11,'Versión protocolaria fuera de perfil');
 assert.equal(typeof mesh.OfflineFetcher,'function','OfflineFetcher no disponible');
 const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(plan.options.knownUtxos);
 const evaluator=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major);
 const environment={networkMagic:1,parameters,costModels:models,protocolMajor:major};
 const policy={reserveBytes:0n,reserveMem:0n,reserveSteps:0n}; // política de laboratorio, NO producto
 phase='final-evaluation/admission';const auditStart=performance.now();let finalMs;
 const r=await auditAndAdmitDual({plan,built,environment,policy,costs,scripts},{decode,blake,auditLinked,decodeData,addressBytes,evaluateFinal:async(cbor,utxos)=>{
  const t=performance.now();const actions=await evaluator.evaluateTx(cbor,utxos,[]);finalMs=Math.round(performance.now()-t);return actions;
 }});
 const old=baseline.scenarios.find(x=>x.scenario===scenario);assert.equal(old.result,'PASS_SYNTHETIC');
 for(const k of ['tx_hash','mem','steps','fee_lovelace','unsigned_bytes'])assert.equal(String(r.checked[k]),String(old.measurement[k]),`Diferencia C5G: ${k}`);
 assert.equal(r.evidence.referenceScriptBytes,25333n);
 emit('EVIDENCIA EFECTIVA',{...r.evidence,script_data_hash:r.scriptDataHash,fee_breakdown:r.feeBreakdown,protocol_major:major,final_evaluation:r.finalEvaluation});
 emit('DICTAMEN SP',r.verdict);
 assert.equal(r.verdict.status,'TECHNICAL_PRE_ADMITTED','No satisface presupuesto técnico; conservar dictamen');
 const reserve={...policy,reserveMem:r.verdict.marginMem+1n};
 const {admitDualSettlement}=await import('../coordination/dual-sp-admission.mjs');
 const rejected=admitDualSettlement(plan.intent,built.tx,r.evidence,environment,reserve);
 assert.equal(rejected.status,'TECHNICAL_REJECTED');assert.deepEqual(rejected.issues.map(x=>x.code),['EX_MEM_RESERVE']);
 assert.equal(rejected.unsignedDigest,r.verdict.unsignedDigest);assert.equal(rejected.intentDigest,r.verdict.intentDigest);
 emit('PASS RESERVA RECHAZADA',{reserve,issues:rejected.issues,unsigned_digest:rejected.unsignedDigest,intent_digest:rejected.intentDigest});
 emit('PASS ADMISION CANONICA SINTETICA',{scenario,profile,build_ms:Math.round(elapsed),final_evaluation_ms:finalMs,audit_and_evaluation_ms:Math.round(performance.now()-auditStart),tx_hash:built.txHash,signed:false,submitted:false,ledger_phase1:false});
}
try{await main();}catch(e){emit('FAIL',{phase,code:e?.code??null,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});console.log('UTxO, credencial y fondos ficticios. NO DESPLEGAR.');}
