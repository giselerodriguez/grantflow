// FIX-004C2: mantenimiento unitario y regresión del ABI V2.
// No firma, envío, wallet ni selector de producto. UTxOs y fondos ficticios.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {minimumDualFee,verifyFinalEvaluation} from '../coordination/dual-ledger-admission.mjs';
import {MAX_REFERENCE_BYTES} from '../coordination/reference-script-fee.mjs';
import {cborSpans,measureDualCbor,ledgerScriptBytes} from '../coordination/dual-cbor-metrics.mjs';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {modularScripts} from './modular-size-check.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {minimumCoin,auditPublication} from './lib/modular-publication-audit.mjs';
import {prepareMaintenanceFixture,auditMaintenance} from './lib/dual-maintenance-fixture.mjs';
import {prepareDelegatedFixture} from './lib/dual-delegated-maintenance-fixture.mjs';
import {auditDelegatedMaintenance} from './lib/dual-delegated-maintenance-audit.mjs';
import {auditRegistration} from './lib/dual-delegated-registration.mjs';
import {selectReference} from '../coordination/dual-infrastructure.mjs';
import {prepareOwnedFixture} from './lib/dual-owned-fixture.mjs';
import {auditLinked,fromCbor} from './lib/linked-cbor-audit.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const hashScript=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(label,value)=>console.log(label+' '+JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v):v));
const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
const baseline=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-003F3C5G-local-summary.json',import.meta.url),'utf8'));
const b2=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004B2-local-summary.json',import.meta.url),'utf8'));
const b2r=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004B2R-local-summary.json',import.meta.url),'utf8'));
const c1=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004C1-local-summary.json',import.meta.url),'utf8'));
const c2=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-004C2-local-summary.json',import.meta.url),'utf8'));
const stateModes=['root','agreement','need','sentinel','receipt'];
const reads={};let chainCalls=0,phase='arguments';
function candidate(bytes,sha){
 assert.equal(b2.status,'OWNED_ABI_SYNTHETIC_VALIDATED_PUBLICATION_BLOCKED');
 assert.equal(b2.publication_blocker,true);
 assert.equal(baseline.status,'COMPUTATIONAL_PROFILE_SELECTED');
 assert.equal(baseline.profile,'dual-budget-paired');
 assert.match(sha,/^[0-9a-f]{64}$/);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
 const old=modularScripts(bytes,sha,baseline.profile);
 assert.equal(old.core.hash,baseline.core,'Core C5E histórico modificado');
 assert.equal(old.specialist.hash,baseline.specialist,'Especialista C5E histórico modificado');
 const bp=JSON.parse(bytes.toString('utf8'));
 const get=(name,purpose)=>{const xs=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);assert.equal(xs.length,1,`${name}.${purpose}`);const v=xs[0];assert.equal(hashScript(Buffer.from(v.compiledCode,'hex')),v.hash);return v;};
 const paired=(name,a,b)=>{const v=get(name,a),w=get(name,b);assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;};
 const apply=(v,params)=>{const code=mesh.applyParamsToScript(v.compiledCode,params),payload=decode(code,true);assert.ok(Buffer.isBuffer(payload));const hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,hashScript(payload));return {script:{code,version:'V3'},hash};};
 const coreFor=(v,hash)=>{assert.deepEqual(v.parameters.map(x=>x.title),['seed','agreement_hash','settlement_hash']);return apply(v,[con(0,[ref(100).txHash,0n]),'55'.repeat(32),hash]);};
 const recovery=coreFor(paired('project_dual_recovery_probe','mint','spend'),old.specialist.hash);
 assert.equal(recovery.hash,'a63670923d149a99e2dea77d8638c33089bc251774c7612f32579f87','Core B1 histórico modificado');
 const applySpecialist=name=>{const v=paired(name,'withdraw','publish');assert.equal(v.parameters?.length??0,0);const spec=apply(v,[]);assert.equal(spec.hash,v.hash);assert.deepEqual(decode(spec.script.code,true),Buffer.from(v.compiledCode,'hex'));return spec;};
 const oldSpec=applySpecialist('settlement_dual_owned_probe');
 const coreBlueprint=paired('project_dual_owned_probe','mint','spend');
 const oldCore=coreFor(coreBlueprint,oldSpec.hash);
 assert.equal(oldSpec.hash,b2.candidate_specialist,'Especialista B2 modificado');
 assert.equal(oldCore.hash,b2.candidate_core,'Core B2 modificado');
 const specialist=applySpecialist('settlement_dual_owned_compact_probe');
 const oldCompactCore=coreFor(coreBlueprint,specialist.hash);
 assert.equal(b2r.status,'OWNED_ABI_COMPACT_SYNTHETIC_VALIDATED');assert.equal(oldCompactCore.hash,b2r.candidate_core);assert.equal(specialist.hash,b2r.candidate_specialist);
 const c1core=coreFor(paired('project_dual_maintenance_probe','mint','spend'),specialist.hash);
 assert.equal(c1.status,'COMMITMENT_MAINTENANCE_SYNTHETIC_VALIDATED');assert.equal(c1core.hash,c1.candidate_core);assert.equal(specialist.hash,c1.candidate_specialist);
 const c2core=coreFor(paired('project_dual_state_maintenance_probe','mint','spend'),specialist.hash);assert.equal(c2.status,'STATE_MAINTENANCE_SYNTHETIC_VALIDATED_PUBLICATION_BLOCKED');assert.equal(c2core.hash,c2.candidate_core);
 const maintenance=applySpecialist('maintenance_dual_probe');const v=paired('project_dual_delegated_probe','mint','spend');assert.deepEqual(v.parameters.map(x=>x.title),['seed','agreement_hash','settlement_hash','maintenance_hash']);const core=apply(v,[con(0,[ref(100).txHash,0n]),'55'.repeat(32),specialist.hash,maintenance.hash]);assert.notEqual(core.hash,c1core.hash);assert.notEqual(maintenance.hash,specialist.hash);
 assert.notEqual(core.hash,oldCompactCore.hash);
 return {old,recovery,previous:{core:oldCore,specialist:oldSpec},compact:{core:oldCompactCore,specialist},c1core,c2core,scripts:{blueprintSha256:sha,core,specialist,maintenance}};
}
const describe=s=>({hash:s.hash,...scriptByteMetrics(s.script.code,decode)});
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);
 assert.ok(path&&sha&&['size','publication-core','publication-specialist','publication-maintenance','registration-specialist','registration-maintenance','distributed-6','full-4','recipients-5','refund','topup','refund-topup',...stateModes].includes(mode)&&rest.length===0,'Uso: BLUEPRINT SHA256 size|publication-{core,specialist,maintenance}|registration-{specialist,maintenance}|distributed-6|full-4|recipients-5|refund|topup|refund-topup|root|agreement|need|sentinel|receipt');
 phase='identity';const {old,recovery,previous,compact,c1core,c2core,scripts}=candidate(readFileSync(path),sha);
 const before=describe(old.core),core=describe(scripts.core),specialist=describe(scripts.specialist);
 assert.deepEqual(describe(c2core),c2.size.candidate_core);
 const maintenance=describe(scripts.maintenance);const combined=core.ledger_script_bytes+specialist.ledger_script_bytes;
 assert.equal(before.ledger_script_bytes+describe(old.specialist).ledger_script_bytes,25333);
 const b2core=describe(previous.core),b2spec=describe(previous.specialist);
 assert.deepEqual(b2core,b2.size.candidate_core);assert.deepEqual(b2spec,b2.size.candidate_specialist);
 assert.deepEqual(describe(compact.core),b2r.size.candidate_core);assert.deepEqual(describe(compact.specialist),b2r.size.candidate_specialist);
 assert.deepEqual(describe(c1core),c1.size.candidate_core);assert.deepEqual(specialist,c1.size.candidate_specialist);
 emit('TAMANOS',{blueprint_sha256:sha,historical_core:before,historical_specialist:describe(old.specialist),recovery_core:describe(recovery),b2_core:b2core,b2_specialist:b2spec,b2r_core:describe(compact.core),b2r_specialist:describe(compact.specialist),c1_core:describe(c1core),c2_core:describe(c2core),candidate_core:core,candidate_specialist:specialist,candidate_maintenance:maintenance,maintenance_reference_bytes:core.ledger_script_bytes+maintenance.ledger_script_bytes,total_infrastructure_bytes:combined+maintenance.ledger_script_bytes,delta_core_bytes:core.ledger_script_bytes-describe(c1core).ledger_script_bytes,delta_core_bytes_c2:core.ledger_script_bytes-describe(c2core).ledger_script_bytes,delta_specialist_bytes:0,combined_ledger_bytes:combined,first_tier_limit:25600,first_tier_margin:25600-combined,fee_profile_supported:BigInt(combined)<=MAX_REFERENCE_BYTES&&BigInt(core.ledger_script_bytes+maintenance.ledger_script_bytes)<=MAX_REFERENCE_BYTES,publication_verified:false});
 if(mode==='size')return;
 phase='parameters';const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Credencial Preprod requerida');
 const reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);
 const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();assert.ok(chain.params&&chain.costModels);
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(params,b2.parameters,'Parámetros B2 distintos; no comparar diferencial');
 assert.deepEqual(models,b2.cost_models,'Cost models B2 distintos; no comparar diferencial');
 const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]),'Falta vector V3 posicional');
 assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt),'Cost model V3 Mesh/REST distinto');
 const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11,'Versión protocolaria fuera de perfil');
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
 if(mode.startsWith('registration-')){phase='registration';await auditRegistration({role:mode.slice(13),scripts,mesh,offline,chain,raw,params,costs,major,blake,emit});return;}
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
 // Sólo comparar presupuestos de ejecución bajo parámetros y modelos iguales.
 assert.deepEqual(params,baseline.parameters,'Parámetros históricos distintos; no comparar diferencial');
 assert.deepEqual(models,baseline.cost_models,'Cost models históricos distintos; no comparar diferencial');
 phase='settlement';const slots={invalidBefore:130000000,invalidHereafter:130000060};
 const window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 if(['refund','topup','refund-topup',...stateModes].includes(mode)){
  phase='maintenance';const p=(stateModes.includes(mode)?prepareDelegatedFixture:prepareMaintenanceFixture)(scripts,mode,window,slots,mesh,blake,chain.params);
  const expected={hash:scripts.core.hash,scriptRef:mesh.resolveScriptRef(scripts.core.script),networkMagic:1};
  const observation={ref:p.holder.input,scriptHash:p.holder.output.scriptHash,scriptRef:p.holder.output.scriptRef,networkMagic:1,unspent:true};
  assert.deepEqual(selectReference(expected,[observation]).ref,p.holder.input);
  const replacement={...observation,ref:ref(83+10)};assert.deepEqual(selectReference(expected,[{...observation,unspent:false},replacement]).ref,replacement.ref);
  // Observaciones sintéticas: sólo identidad y sustitución, no disponibilidad real.
  emit('REFERENCIA SINTETICA',{same_script_replacement:true,holder_used:p.holder.input,replacement_used_in_body:mode==='receipt',root_consumed:!p.root,real_observation:false});
  const start=performance.now(),built=await offline.build(p.parts,p.options),buildMs=Math.round(performance.now()-start);
  const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
  const result=(p.delegation?auditDelegatedMaintenance:auditMaintenance)(decode(built.tx),built,p,raw,{blake,decodeData:s=>fromCbor(decode(s,true)),addressBytes});
  phase='final-evaluation';const cbor=built.tx,metrics=measureDualCbor(cbor,BigInt(params.coins_per_utxo_size),costs,blake);assert.equal(metrics.bodyHash,built.txHash);
  for(const o of [...metrics.outputs,...(metrics.collateralReturn?[metrics.collateralReturn]:[])]){assert.ok(o.coin>=o.minCoin,'Min-ADA efectivo insuficiente');assert.ok(o.valueBytes<=Number(params.max_val_size));}
  const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(p.options.knownUtxos);
  const evaluator=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major),evalStart=performance.now();
  verifyFinalEvaluation(decode(cbor),await evaluator.evaluateTx(cbor,p.options.knownUtxos,[]));assert.equal(built.tx,cbor);
  const finalMs=Math.round(performance.now()-evalStart),signedUpper=BigInt(result.unsigned_bytes)+107n;
  assert.ok(signedUpper<=BigInt(params.max_tx_size));assert.equal(p.holder.output.scriptHash,scripts.core.hash);assert.equal(p.holder.output.scriptRef,mesh.resolveScriptRef(scripts.core.script));
  if(p.delegation){assert.equal(p.delegation.holder.output.scriptHash,scripts.maintenance.hash);assert.equal(p.delegation.holder.output.scriptRef,mesh.resolveScriptRef(scripts.maintenance.script));}
  const refBytes=ledgerScriptBytes(scripts.core.script.code)+(p.delegation?ledgerScriptBytes(scripts.maintenance.script.code):0n),fee=minimumDualFee(params,signedUpper,result.mem,result.steps,refBytes),margin=result.fee_lovelace-fee.total;
  assert.ok(margin>=0n,'Fee insuficiente para perfil canónico');
  emit('PASS MANTENIMIENTO SINTETICO',{scenario:mode,core:core.hash,...result,signed_upper_bytes:signedUpper,reference_script_bytes:refBytes,fee_breakdown:fee,fee_margin:margin,script_data_hash:metrics.scriptDataHash,principal:p.effect.principal,deposit_before:p.depositBefore,deposit_after:p.depositBefore+p.effect.increase,deposit_owner:p.effect.depositOwner,sponsor:p.effect.sponsor,topup:p.effect.increase,payment_supplement:p.effect.paymentSupplement,payment:p.effect.payment?.coin??0n,build_ms:buildMs,final_evaluation_ms:finalMs,outputs:metrics.outputs,withdrawals:p.delegation?1:0,mint:0,maintenance_hash:p.delegation?scripts.maintenance.hash:null,delta_fee_c2:String(result.fee_lovelace-BigInt(c2.maintenance[mode].fee_lovelace)),signed:false,submitted:false,ledger_phase1:false});return;
 }
 const {f,plan,owners}=prepareOwnedFixture(scripts,mode,window,slots,mesh,blake);
 const historical=baseline.scenarios.find(x=>x.scenario===mode);assert.equal(historical.result,'PASS_SYNTHETIC');
 assert.equal(f.total.toString(),historical.fixture.principal);assert.equal(f.recognized.toString(),historical.fixture.recognized);
 for(const o of plan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida inferior a min-ADA');}
 const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=Math.round(performance.now()-start);
 const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
 const result=auditLinked(decode(built.tx),built,plan,plan.input,raw,{blake,decodeData:s=>fromCbor(decode(s,true)),addressBytes,reportBudget:r=>emit('PRESUPUESTO',r)});
 // Auditar CBOR definitivo, integridad y consumo, sin nueva construcción.
 phase='final-evaluation';
 const metrics=measureDualCbor(built.tx,BigInt(params.coins_per_utxo_size),costs,blake);
 assert.equal(metrics.bodyHash,built.txHash);
 for(const o of [...metrics.outputs,...(metrics.collateralReturn?[metrics.collateralReturn]:[])]){
  assert.ok(o.coin>=o.minCoin,'Min-ADA efectivo insuficiente');assert.ok(o.valueBytes<=Number(params.max_val_size),'Valor excede max_val_size');
 }
 const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(plan.options.knownUtxos);
 const evaluator=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major);
 const finalStart=performance.now(),cbor=built.tx,actions=await evaluator.evaluateTx(cbor,plan.options.knownUtxos,[]);
 verifyFinalEvaluation(decode(cbor),actions);assert.equal(built.tx,cbor);
 const finalMs=Math.round(performance.now()-finalStart);
 const keys=[...new Set([...plan.expected.signers,f.payer])].sort();assert.equal(keys.length,plan.expected.signers.length);assert.ok(keys.every(k=>/^[0-9a-f]{56}$/.test(k)));
 const signedUpper=BigInt(result.unsigned_bytes)+6n+101n*BigInt(keys.length);
 // auditLinked ya verificó el conjunto de referencias del cuerpo. Aquí
 // acreditamos que los holders resueltos del fixture contienen ambos scripts.
 const refKey=r=>`${r.txHash}#${r.outputIndex}`;
 const holders=new Map([[refKey(plan.input.referenceScript.input),scripts.core],[refKey(plan.expected.withdrawal.ref),scripts.specialist]]);
 let referenceBytes=0n;
 for(const u of plan.options.knownUtxos){const script=holders.get(refKey(u.input));if(!script){assert.ok(!u.output.scriptRef&&!u.output.scriptHash,'Script de referencia adicional');continue;}
  assert.equal(u.output.scriptHash,script.hash);assert.equal(u.output.scriptRef,mesh.resolveScriptRef(script.script));referenceBytes+=ledgerScriptBytes(script.script.code);holders.delete(refKey(u.input));
 }
 assert.equal(holders.size,0);assert.equal(referenceBytes,BigInt(combined));
 const feeBreakdown=minimumDualFee(params,signedUpper,BigInt(result.mem),BigInt(result.steps),referenceBytes);
 const feeMargin=BigInt(result.fee_lovelace)-feeBreakdown.total;
 emit('COMISION EFECTIVA',{reference_script_bytes:combined,signed_upper_bytes:signedUpper,...feeBreakdown,actual_fee:result.fee_lovelace,margin:feeMargin,protocol_major:major});
 assert.ok(feeMargin>=0n,'Fee insuficiente para cota firmada canónica');
 const oldBudget=historical.measurement,b2Budget=b2.scenarios[mode].measurement,b2rBudget=b2r.scenarios[mode].measurement,c1Budget=c1.scenarios[mode].measurement;
 const delta=(a,b)=>String(BigInt(a)-BigInt(b));
 emit('PASS LIQUIDACION CANDIDATO SINTETICA',{scenario:mode,core:core.hash,specialist:specialist.hash,...result,build_ms:buildMs,final_evaluation_ms:finalMs,script_data_hash:metrics.scriptDataHash,delta_mem:delta(result.mem,oldBudget.mem),delta_steps:delta(result.steps,oldBudget.steps),delta_fee:delta(result.fee_lovelace,oldBudget.fee_lovelace),delta_mem_c2:delta(result.mem,c2.scenarios[mode].measurement.mem),delta_fee_c2:delta(result.fee_lovelace,c2.scenarios[mode].measurement.fee_lovelace),delta_mem_c1:delta(result.mem,c1Budget.mem),delta_steps_c1:delta(result.steps,c1Budget.steps),delta_fee_c1:delta(result.fee_lovelace,c1Budget.fee_lovelace),delta_mem_b2r:delta(result.mem,b2rBudget.mem),delta_steps_b2r:delta(result.steps,b2rBudget.steps),delta_fee_b2r:delta(result.fee_lovelace,b2rBudget.fee_lovelace),delta_mem_b2:delta(result.mem,b2Budget.mem),delta_steps_b2:delta(result.steps,b2Budget.steps),delta_fee_b2:delta(result.fee_lovelace,b2Budget.fee_lovelace),margin_mem:String(BigInt(params.max_tx_ex_mem)-BigInt(result.mem)),principal:f.total,recognized:f.recognized,technical_owners:owners.size,fee_profile_supported:true,fee_margin_lovelace:feeMargin,signed:false,submitted:false,ledger_phase1:false});
 // No generar evidencia de admisión de producto a partir de fixtures V2.

}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});console.log('NO DESPLEGAR. Mantenimiento técnico C2 candidato; no se habilita custodia.');}
