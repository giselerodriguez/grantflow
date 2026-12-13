// FIX-005B2B: publicaciones, registro, genesis y regresiones sintéticas.
// Sin firma ni envío. Reutiliza los auditores canónicos D2/D3.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {cborSpans,ledgerScriptBytes} from '../coordination/dual-cbor-metrics.mjs';
import {verifyFinalEvaluation} from '../coordination/dual-ledger-admission.mjs';
import {auditAndAdmitMaintenance} from '../coordination/dual-maintenance-admission.mjs';
import {prepareMaintenanceTransaction} from '../coordination/dual-maintenance-transaction.mjs';
import {STATE_KINDS} from '../coordination/dual-state-maintenance.mjs';
import {auditAndAdmitOwnedSettlement} from '../coordination/dual-owned-settlement-admission.mjs';
import {orderIntentDigest,unsignedTransactionDigest} from '../coordination/dual-sp-admission.mjs';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {fromCbor} from './lib/linked-cbor-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {minimumCoin,auditPublication} from './lib/modular-publication-audit.mjs';
import {auditRegistration} from './lib/dual-delegated-registration.mjs';
import {prepareMaintenanceFixture} from './lib/dual-maintenance-fixture.mjs';
import {prepareDelegatedFixture} from './lib/dual-delegated-maintenance-fixture.mjs';
import {ownedCanonicalFixture} from './lib/dual-owned-canonical-fixture.mjs';
import {prepareGenesis,genesisManifest,ref} from './lib/dual-lifecycle-genesis-fixture.mjs';
import {auditGenesis} from './lib/dual-lifecycle-genesis-audit.mjs';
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
const settlementModes=['distributed-6','full-4','recipients-5'];
const maintenanceModes=['refund','topup','refund-topup',...STATE_KINDS];
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);assert.ok(path&&sha&&['publication-core','publication-maintenance','registration-maintenance','genesis',...settlementModes,...maintenanceModes].includes(mode)&&rest.length===0);
 const base=summary('005B2R'),baseline=summary('004C2R'),d2=summary('004D2'),d3=summary('004D3');
 assert.equal(base.status,'DELEGATED_GENESIS_FUNCTIONAL_VALIDATED_RAW_SIZE_FEASIBLE');assert.equal(base.tests.passed,68);assert.equal(base.deployable,false);assert.equal(base.publication_verified,false);
 assert.equal(d2.status,'CANONICAL_MAINTENANCE_ADMISSION_SYNTHETIC_VALIDATED');assert.equal(d3.status,'CANONICAL_OWNED_SETTLEMENT_ADMISSION_SYNTHETIC_VALIDATED');
 const bytes=readFileSync(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);assert.equal(sha,base.candidate_blueprint_sha256);
 const bp=JSON.parse(bytes.toString('utf8'));
 function get(name,purpose){const vs=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);assert.equal(vs.length,1);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(name,a,b){const v=get(name,a),w=get(name,b);assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params,role){const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));const s={hash,script:{code,version:'V3'}};assert.deepEqual(describe(s),base.size.scripts[role]);return s;}
 phase='identity';const specialist=apply(pair('settlement_dual_owned_compact_probe','withdraw','publish'),[],'settlement'),maintenance=apply(pair('maintenance_dual_lifecycle_probe','withdraw','publish'),[],'lifecycle');
 const cv=pair('project_dual_lifecycle_forward_probe','mint','spend');assert.deepEqual(cv.parameters.map(p=>p.title),['seed','agreement_hash','settlement_hash','maintenance_hash','manifest_hash']);
 const manifest=genesisManifest(),agreementHash=manifest.agreementHash,seed=manifest.seed.txHash,manifestHash=lifecycleManifestHash(manifest,blake);assert.equal(manifestHash,base.size.manifest_hash);
 const core=apply(cv,[con(0,[seed,0n]),agreementHash,specialist.hash,maintenance.hash,manifestHash],'core');
 const scripts={core,specialist,maintenance};assert.equal(specialist.hash,baseline.candidate_specialist);
 emit('IDENTIDADES',{blueprint_sha256:sha,core:core.hash,specialist:specialist.hash,maintenance:maintenance.hash,manifest_hash:manifestHash});
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id));const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(params,baseline.parameters);assert.deepEqual(models,baseline.cost_models);const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels}),slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 if(mode==='registration-maintenance'){phase='registration';await auditRegistration({role:'maintenance',scripts,mesh,offline,chain,raw,params,costs,major,blake,emit});return;}
 if(mode.startsWith('publication-')){
  const role=mode.slice('publication-'.length),script=scripts[role],metrics=describe(script);
  if(metrics.ledger_script_bytes>=Number(raw.max_tx_size)){emit('PUBLICACION FUERA DE LIMITE BRUTO',{role,...metrics,max_tx_size:Number(raw.max_tx_size),built:false,signed:false,submitted:false,ledger_phase1:false});process.exitCode=2;return;}
  phase='publication';const payerHash='33'.repeat(28),address=mesh.serializeAddressObj(mesh.pubKeyAddress(payerHash),0),fundingCoin=500000000n;
  const funding={input:ref(401),output:{address,amount:[{unit:'lovelace',quantity:String(fundingCoin)}]}};
  const part=value=>mesh.output({address,value,scriptRef:script.script});
  const deposit=minimumCoin(part,mesh.minCoin,chain.params);
  let built;
  try{built=await offline.build([mesh.spend.pubKey({utxo:funding}),part({lovelace:deposit})],{payer:{changeAddress:address,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding]});}
  catch(e){const match=/^the transaction takes (\d+) bytes, more than the (\d+) allowed$/.exec(String(e?.message??e));if(!match||Number(match[2])!==Number(raw.max_tx_size)||Number(match[1])<=Number(match[2]))throw e;emit('PUBLICACION RECHAZADA',{role,reason:'SDK_TX_SIZE_LIMIT',sdk_reported_bytes:Number(match[1]),max_tx_size:Number(match[2]),signed:false,submitted:false,ledger_phase1:false});process.exitCode=2;return;}
  const decoded=decode(built.tx);
  if(decoded.bytes+126>Number(raw.max_tx_size)){emit('PUBLICACION FUERA DE COTA',{role,...metrics,unsigned_bytes:decoded.bytes,estimated_signed_upper_bytes:decoded.bytes+126,max_tx_size:Number(raw.max_tx_size),built:true,signed:false,submitted:false,ledger_phase1:false});process.exitCode=2;return;}
  const result=auditPublication(decoded,{funding:funding.input,fundingCoin,address:Buffer.from('60'+payerHash,'hex'),code:script.script.code,deposit,fee:BigInt(built.fee),txHash:built.txHash},raw,blake);
  // 1 vkey canónico: clave mapa 1 + tag 258 3 + array 1 + testigo 101.
  // Se exige mapa witness vacío definido; se mantiene además cota histórica +126.
  const top=cborSpans(built.tx);assert.equal(top.raw[0],0x84);assert.equal(top.children[1].raw.toString('hex'),'a0');
  const signedProfile=BigInt(decoded.bytes)+106n,min=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*signedProfile;
  assert.ok(BigInt(built.fee)>=min,'Fee publicación insuficiente para testigo canónico');
  emit('PASS PUBLICACION CANDIDATO SINTETICA',{role,...metrics,...result,canonical_signed_bytes:String(signedProfile),minimum_fee_vkey_profile:String(min),signed:false,submitted:false,ledger_phase1:false});return;
 }
 if(mode==='genesis'){
  phase='genesis';const t=performance.now(),plan=prepareGenesis(scripts,window,slots,mesh,blake,chain.params),planningMs=performance.now()-t;
  assert.equal(plan.intent.manifestHash,manifestHash);const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=performance.now()-start,cbor=built.tx;
  const refBytes=ledgerScriptBytes(core.script.code)+ledgerScriptBytes(maintenance.script.code);assert.equal(refBytes,BigInt(base.size.genesis_reference_bytes));
  const a=performance.now(),result=auditGenesis(cbor,plan.intent,params,costs,blake,refBytes);assert.equal(result.bodyHash,built.txHash);assert.equal(result.fee,BigInt(built.fee));
  const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(plan.options.knownUtxos);const ev=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major);verifyFinalEvaluation(decode(cbor),await ev.evaluateTx(cbor,plan.options.knownUtxos,[]));assert.equal(built.tx,cbor);
  emit('PASS GENESIS DELEGADO SINTETICO',{...result,unsignedDigest:unsignedTransactionDigest(cbor),manifest_hash:manifestHash,seed:manifest.seed,minted_tokens:plan.intent.tokens,required_signers:plan.intent.signers,live_commitments:0,holder_deposits:plan.options.knownUtxos.slice(2).map(u=>u.output.amount[0].quantity),planning_ms:planningMs,build_ms:buildMs,audit_evaluation_ms:performance.now()-a,evaluations:1,synthetic:true,signed:false,submitted:false,ledgerPhase1:false,deployable:false});return;
 }
 const environment={networkMagic:1,protocolMajor:major,parameters:params,costModels:models},reserves={reserveBytes:0n,reserveMem:0n,reserveSteps:0n};let evaluations=0;
 const deps={mesh,blake,timeAt:s=>offline.timeAt(s),evaluateFinal:async(hex,utxos)=>{evaluations++;const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(utxos);return new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major).evaluateTx(hex,utxos,[]);}};
 const delta=(v,old)=>BigInt(v)-BigInt(old);
 if(maintenanceModes.includes(mode)){
 const delegated=STATE_KINDS.includes(mode),p=(delegated?prepareDelegatedFixture:prepareMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,chain.params),old=baseline.maintenance[mode];
 const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
 const normalize=u=>u?{ref:u.input,address:addressBytes(u.output.address).toString('hex'),amount:u.output.amount.map(a=>({unit:a.unit,quantity:BigInt(a.quantity)})),datum:u.output.plutusData?{type:'inline',data:fromCbor(decode(u.output.plutusData,true))}:null,referenceScript:null}:null;
 const observation=u=>({ref:u.input,scriptHash:u.output.scriptHash,scriptRef:u.output.scriptRef,networkMagic:1,unspent:true});
 const observed={target:normalize(p.commitment),root:normalize(p.root),funding:normalize(p.funding),collateral:normalize(p.collateral),txWindow:window,coreObservations:[observation(p.holder)],maintenanceObservations:delegated?[observation(p.delegation.holder)]:[]};
 // Reobservación sintética: el holder anterior de recibo ya no está disponible.
 if(mode==='receipt')observed.coreObservations.unshift({...observed.coreObservations[0],ref:{txHash:(82).toString(16).padStart(64,'0'),outputIndex:0},unspent:false});
 const config={policy:core.hash,agreementHash,settlementHash:specialist.hash,maintenanceHash:maintenance.hash,networkMagic:1,coreScriptRef:mesh.resolveScriptRef(core.script),maintenanceScriptRef:mesh.resolveScriptRef(maintenance.script)};
 const request={operation:mode.startsWith('refund')?'refund':'topup',kind:delegated?mode:'commitment',payer:p.payer,sponsor:p.effect.sponsor,increase:p.effect.increase,paymentSupplement:p.effect.paymentSupplement,maxFee:10000000n};
 phase='canonical-construction';const t0=performance.now(),plan=prepareMaintenanceTransaction({observed,config,request,scripts,holders:delegated?[p.holder,p.delegation.holder]:[p.holder],slots,params:chain.params},mesh,blake,s=>offline.timeAt(s));const planningMs=performance.now()-t0;
 assert.deepEqual(plan.parts,p.parts,'Partes no equivalentes al fixture C2R');assert.deepEqual(plan.options,p.options,'Recursos no equivalentes al fixture C2R');
 assert.equal(plan.intent.principal,p.effect.principal);assert.equal(plan.intent.depositOwner,p.effect.depositOwner);
 phase='build';const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=performance.now()-start,cbor=built.tx;
 phase='canonical-admission';const input={observed,config,request,scripts,holders:delegated?[p.holder,p.delegation.holder]:[p.holder],slots,meshParams:chain.params,environment,costs,reserves,cbor,expectedIntentDigest:orderIntentDigest(plan.intent)};
 const s=performance.now(),verdict=await auditAndAdmitMaintenance(input,deps),admissionMs=performance.now()-s;
 assert.equal(verdict.status,'TECHNICAL_PRE_ADMITTED');assert.equal(verdict.evaluation,'LOCAL_SUCCESS');assert.equal(verdict.bodyHash,built.txHash);assert.equal(evaluations,1);
 const previous=d2.maintenance[mode].measurement;assert.equal(verdict.referenceScriptBytes,BigInt(delegated?base.size.genesis_reference_bytes:base.size.scripts.core.ledger_script_bytes));
 assert.equal(String(p.effect.principal),String(old.principal));assert.equal(String(p.effect.increase),String(old.topup));assert.equal(String(p.effect.paymentSupplement),String(old.payment_supplement));
 assert.equal(String(p.effect.depositOwner),String(old.deposit_owner));
 const rejected=await auditAndAdmitMaintenance({...input,reserves:{...reserves,reserveMem:verdict.marginMem+1n}},deps);assert.equal(rejected.status,'TECHNICAL_REJECTED');assert.deepEqual(rejected.issues,['EX_MEM_RESERVE']);assert.equal(evaluations,1);
 emit('PASS REGRESION MANTENIMIENTO B2B',{scenario:mode,...verdict,principal:p.effect.principal,topup:p.effect.increase,paymentSupplement:p.effect.paymentSupplement,depositOwner:p.effect.depositOwner,delta_fee:delta(verdict.fee,previous.fee),delta_mem:delta(verdict.mem,previous.mem),delta_steps:delta(verdict.steps,previous.steps),delegated,planning_ms:planningMs,build_ms:buildMs,admission_ms:admissionMs,reserve_rejection:rejected.issues,evaluations,synthetic:true});return;
 }
 const old=baseline.scenarios[mode].measurement;
 phase='canonical-construction';const t0=performance.now(),{f,args,plan,historical,owners}=ownedCanonicalFixture({core,specialist},mode,window,slots,mesh,blake,s=>offline.timeAt(s),10000000n),planningMs=performance.now()-t0;
 const group=xs=>xs.map(x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v)).sort();assert.deepEqual(group(plan.parts),group(historical.parts));assert.deepEqual(group(plan.options.knownUtxos),group(historical.options.knownUtxos));
 for(const o of plan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida inferior a min-ADA');}
 assert.equal(plan.intent.nominalTotal,BigInt(old.principal));assert.equal(plan.intent.recognizedTotal,BigInt(old.recognized));assert.equal(owners.size,old.technical_owners);
 phase='build';const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=performance.now()-start,cbor=built.tx;
 phase='canonical-admission';const input={...args,environment,costs,reserves,cbor,expectedIntentDigest:orderIntentDigest(plan.intent)};
 const t=performance.now(),verdict=await auditAndAdmitOwnedSettlement(input,deps),admissionMs=performance.now()-t;
 assert.equal(verdict.status,'TECHNICAL_PRE_ADMITTED');assert.equal(verdict.evaluation,'LOCAL_SUCCESS');assert.equal(verdict.bodyHash,built.txHash);assert.equal(verdict.referenceScriptBytes,30642n);assert.equal(evaluations,1);
 const rejected=await auditAndAdmitOwnedSettlement({...input,reserves:{...reserves,reserveMem:verdict.marginMem+1n}},deps);assert.equal(rejected.status,'TECHNICAL_REJECTED');assert.deepEqual(rejected.issues.map(x=>x.code),['EX_MEM_RESERVE']);assert.equal(evaluations,1);
 const previous=d3.scenarios[mode].measurement;
 emit('PASS REGRESION LIQUIDACION B2B',{scenario:mode,...verdict,principal:plan.intent.nominalTotal,recognized:plan.intent.recognizedTotal,technical_owners:owners.size,delta_fee:delta(verdict.fee,previous.fee),delta_mem:delta(verdict.mem,previous.mem),delta_steps:delta(verdict.steps,previous.steps),maintenance_referenced:false,planning_ms:planningMs,build_ms:buildMs,admission_ms:admissionMs,reserve_rejection:rejected.issues.map(x=>x.code),evaluations,synthetic:true});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});}
