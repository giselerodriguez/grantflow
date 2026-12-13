// GF-FIX-004D4: firma criptográfica de fixtures ficticios. Nunca enviar.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {prepareSignedAudit} from '../coordination/dual-signed-audit.mjs';
import {cborSpans} from '../coordination/dual-cbor-metrics.mjs';
import {ownedCanonicalFixture} from './lib/dual-owned-canonical-fixture.mjs';
import {signableMaintenance,signableSettlement} from './lib/dual-signable-fixtures.mjs';
import {attachSyntheticWitnesses} from './lib/dual-synthetic-witness.mjs';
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
const keyHash=b=>Buffer.from(blake2b(b,{dkLen:28})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(label,obj)=>console.log(label+' '+JSON.stringify(obj,(_,v)=>typeof v==='bigint'?String(v):v));
const reads={};let chainCalls=0,phase='arguments';
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);const settlements=['distributed-6','full-4','recipients-5'];assert.ok(path&&sha&&[...STATE_KINDS,'refund','topup','refund-topup',...settlements].includes(mode)&&rest.length===0);
 const settlement=settlements.includes(mode),route=settlement?'settlement':'maintenance';
 // Vectores calculados independientemente con hashlib.blake2b de Python.
 const vector=Buffer.from(Array.from({length:32},(_,i)=>i));assert.equal(keyHash(vector),'491112dd01155c07dab485f71b572e0cae759e2cd38b1c0e97554297');assert.equal(blake(vector),'cb2f5160fc1f7e05a55ef49d340b48da2e5a78099d53393351cd579dd42503d6');
 const d2=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004D2-local-summary.json',import.meta.url),'utf8'));
 const d3=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004D3-local-summary.json',import.meta.url),'utf8'));
 assert.equal(d2.status,'CANONICAL_MAINTENANCE_ADMISSION_SYNTHETIC_VALIDATED');assert.equal(d3.status,'CANONICAL_OWNED_SETTLEMENT_ADMISSION_SYNTHETIC_VALIDATED');
 const baseline=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004C2R-local-summary.json',import.meta.url),'utf8'));
 assert.equal(baseline.status,'DELEGATED_MAINTENANCE_SYNTHETIC_VALIDATED');assert.equal(baseline.candidate_promoted,false);
 const bytes=readFileSync(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);assert.equal(sha,baseline.candidate_blueprint_sha256,'Blueprint distinto de C2R');assert.equal(sha,d2.candidate_blueprint_sha256);assert.equal(sha,d3.candidate_blueprint_sha256);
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
 phase='signable-fixture';const t0=performance.now(),timeAt=s=>offline.timeAt(s);let f,old;
 if(settlement){
  old=baseline.scenarios[mode].measurement;
  const historical=ownedCanonicalFixture({core,specialist},mode,window,slots,mesh,blake,timeAt,BigInt(old.fee_lovelace)+100000n);
  f=signableSettlement(historical.args,historical.plan,mesh,blake,keyHash,timeAt);
 }else{
  old=baseline.maintenance[mode];const delegated=STATE_KINDS.includes(mode),p=(delegated?prepareDelegatedFixture:prepareMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,chain.params);
  const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
  const normalize=u=>u?{ref:u.input,address:addressBytes(u.output.address).toString('hex'),amount:u.output.amount.map(a=>({unit:a.unit,quantity:BigInt(a.quantity)})),datum:u.output.plutusData?{type:'inline',data:fromCbor(decode(u.output.plutusData,true))}:null,referenceScript:null}:null;
  const observation=u=>({ref:u.input,scriptHash:u.output.scriptHash,scriptRef:u.output.scriptRef,networkMagic:1,unspent:true});
  const observed={target:normalize(p.commitment),root:normalize(p.root),funding:normalize(p.funding),collateral:normalize(p.collateral),txWindow:window,coreObservations:[observation(p.holder)],maintenanceObservations:delegated?[observation(p.delegation.holder)]:[]};
  if(mode==='receipt')observed.coreObservations.unshift({...observed.coreObservations[0],ref:{txHash:(82).toString(16).padStart(64,'0'),outputIndex:0},unspent:false});
  const config={policy:core.hash,agreementHash,settlementHash:specialist.hash,maintenanceHash:maintenance.hash,networkMagic:1,coreScriptRef:mesh.resolveScriptRef(core.script),maintenanceScriptRef:mesh.resolveScriptRef(maintenance.script)};
  const request={operation:mode.startsWith('refund')?'refund':'topup',kind:delegated?mode:'commitment',payer:p.payer,sponsor:p.effect.sponsor,increase:p.effect.increase,paymentSupplement:p.effect.paymentSupplement,maxFee:BigInt(old.fee_lovelace)+100000n};
  f=signableMaintenance({observed,config,request,scripts,holders:delegated?[p.holder,p.delegation.holder]:[p.holder],slots,meshParams:chain.params},mesh,blake,keyHash,timeAt);
  assert.equal(f.plan.intent.principal,BigInt(old.principal));assert.equal(f.plan.intent.increase,BigInt(old.topup));assert.equal(f.plan.intent.paymentSupplement,BigInt(old.payment_supplement));assert.equal(f.plan.intent.depositOwner,old.deposit_owner);
 }
 const {args,plan,keys}=f,planningMs=performance.now()-t0;
 assert.deepEqual([...keys.keys()].sort(),plan.witnessKeyHashes);
 phase='build';const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=Math.round(performance.now()-start),cbor=built.tx;
 assert.notEqual(built.txHash,old.tx_hash,'El fixture firmado debe tener identidades nuevas');
 const environment={networkMagic:1,protocolMajor:major,parameters:params,costModels:models},reserves={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};
 const input={...args,environment,costs,reserves,cbor,expectedIntentDigest:orderIntentDigest(plan.intent)};
 let evaluations=0,reobservations=0;const deps={mesh,blake,keyHash,timeAt,evaluateFinal:async(hex,utxos)=>{evaluations++;const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(utxos);return new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major).evaluateTx(hex,utxos,[]);},observeCurrent:async q=>{
  // Exclusivamente doble de reobservación: NINGUNA prueba de inclusión, slot
  // actual, disponibilidad de UTxO ni registro efectivo de credencial.
  reobservations++;return {input:structuredClone(input),slot:slots.invalidBefore,unspentRefs:q.refs,rewardAccounts:q.registrationHashes.map(hash=>({hash,registered:true,rewardLovelace:0n}))};
 }};
 phase='preadmission';const preStart=performance.now(),session=await prepareSignedAudit(route,input,deps),preadmissionMs=performance.now()-preStart;
 assert.equal(session.preadmission.bodyHash,built.txHash);assert.deepEqual(session.witnessKeyHashes,[...keys.keys()].sort());assert.equal(evaluations,1);
 phase='synthetic-signature';const signStart=performance.now(),signed=attachSyntheticWitnesses(cbor,session.witnessKeyHashes.map(k=>keys.get(k)),blake),signMs=performance.now()-signStart;
 phase='signed-audit';const auditStart=performance.now(),v=await session.auditSigned(signed),auditMs=performance.now()-auditStart;
 assert.equal(v.status,'SIGNED_TECHNICAL_AUDITED');assert.equal(v.bodyHash,session.preadmission.bodyHash);assert.equal(v.unsignedDigest,unsignedTransactionDigest(cbor));assert.equal(v.signedBytes,BigInt(signed.length/2));assert.equal(v.fee,session.preadmission.fee);assert.equal(v.mem,session.preadmission.mem);assert.equal(v.steps,session.preadmission.steps);assert.equal(v.witnessCount,keys.size);assert.equal(v.signedUpperBytes,session.preadmission.signedUpperBytes);assert.equal(v.signedBytes,BigInt(cbor.length/2)+5n+101n*BigInt(keys.size));assert.equal(v.marginFee,session.preadmission.marginFee+44n);assert.equal(reobservations,1);assert.equal(evaluations,1);
 // Una firma corrompida conserva el cuerpo y la geometría; debe fallar
 // criptográficamente antes de reobservar y sin nueva evaluación.
 const span=cborSpans(signed).children[1].children[1].children[0].children[0].children[1];const damaged=Buffer.from(signed,'hex');damaged[span.end-1]^=1;
 await assert.rejects(()=>session.auditSigned(damaged.toString('hex')),/Firma Ed25519 inválida/);assert.equal(reobservations,1);assert.equal(evaluations,1);
 emit('PASS AUDITORIA FIRMA SINTETICA',{scenario:mode,route,...v,unsignedBytes:session.preadmission.unsignedBytes,preMarginFee:session.preadmission.marginFee,preMinimumFee:session.preadmission.feeBreakdown.total,preSignedUpperBytes:session.preadmission.signedUpperBytes,preBodyHash:session.preadmission.bodyHash,principal:settlement?plan.intent.nominalTotal:plan.intent.principal,recognized:settlement?plan.intent.recognizedTotal:null,topup:settlement?null:plan.intent.increase,paymentSupplement:settlement?null:plan.intent.paymentSupplement,signatures_verified:true,body_unchanged:true,redeemers_unchanged:true,new_synthetic_identities:true,hash_vectors_verified:2,synthetic_reobservation:true,invalid_signature_rejected:true,evaluations,reobservations,planning_ms:planningMs,build_ms:buildMs,preadmission_ms:preadmissionMs,sign_ms:signMs,signed_audit_ms:auditMs});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,real_wallet_used:false,wallet_signatures:false,submitted:false,ledger_phase1:false});}
