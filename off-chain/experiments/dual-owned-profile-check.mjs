// FIX-004B2: laboratorio aislado de tamaño, publicación y liquidación ABI v2.
// No firma, envío, wallet ni selector de producto. UTxOs y fondos ficticios.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {modularScripts} from './modular-size-check.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {minimumCoin,auditPublication} from './lib/modular-publication-audit.mjs';
import {prepareOwnedFixture} from './lib/dual-owned-fixture.mjs';
import {auditLinked,fromCbor} from './lib/linked-cbor-audit.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const hashScript=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(label,value)=>console.log(label+' '+JSON.stringify(value,(_,v)=>typeof v==='bigint'?String(v):v));
const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
const baseline=JSON.parse(readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-003F3C5G-local-summary.json',import.meta.url),'utf8'));
const reads={};let chainCalls=0,phase='arguments';
function candidate(bytes,sha){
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
 const v=paired('settlement_dual_owned_probe','withdraw','publish');assert.equal(v.parameters?.length??0,0);
 const specialist=apply(v,[]);assert.equal(specialist.hash,v.hash);assert.deepEqual(decode(specialist.script.code,true),Buffer.from(v.compiledCode,'hex'));
 const core=coreFor(paired('project_dual_owned_probe','mint','spend'),specialist.hash);
 assert.notEqual(core.hash,recovery.hash);assert.notEqual(specialist.hash,old.specialist.hash);
 return {old,recovery,scripts:{blueprintSha256:sha,core,specialist}};
}
const describe=s=>({hash:s.hash,...scriptByteMetrics(s.script.code,decode)});
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);
 assert.ok(path&&sha&&['size','publication-core','publication-specialist','distributed-6','full-4','recipients-5'].includes(mode)&&rest.length===0,'Uso: BLUEPRINT SHA256 size|publication-core|publication-specialist|distributed-6|full-4|recipients-5');
 phase='identity';const {old,recovery,scripts}=candidate(readFileSync(path),sha);
 const before=describe(old.core),core=describe(scripts.core),specialist=describe(scripts.specialist);
 const combined=core.ledger_script_bytes+specialist.ledger_script_bytes;
 assert.equal(before.ledger_script_bytes+describe(old.specialist).ledger_script_bytes,25333);
 emit('TAMANOS',{blueprint_sha256:sha,historical_core:before,historical_specialist:describe(old.specialist),recovery_core:describe(recovery),candidate_core:core,candidate_specialist:specialist,delta_core_bytes:core.ledger_script_bytes-describe(recovery).ledger_script_bytes,delta_specialist_bytes:specialist.ledger_script_bytes-describe(old.specialist).ledger_script_bytes,combined_ledger_bytes:combined,first_tier_limit:25600,first_tier_margin:25600-combined,fee_profile_supported:combined<=25600,publication_verified:false});
 if(mode==='size')return;
 phase='parameters';const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Credencial Preprod requerida');
 const reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);
 const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();assert.ok(chain.params&&chain.costModels);
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
 if(mode.startsWith('publication-')){
  const role=mode.slice('publication-'.length),script=scripts[role],metrics=describe(script);
  if(metrics.ledger_script_bytes>=Number(raw.max_tx_size)){emit('PUBLICACION FUERA DE LIMITE BRUTO',{role,...metrics,max_tx_size:Number(raw.max_tx_size),built:false,signed:false,submitted:false,ledger_phase1:false});return;}
  phase='publication';const payerHash='33'.repeat(28),address=mesh.serializeAddressObj(mesh.pubKeyAddress(payerHash),0),fundingCoin=500000000n;
  const funding={input:ref(401),output:{address,amount:[{unit:'lovelace',quantity:String(fundingCoin)}]}};
  const part=value=>mesh.output({address,value,scriptRef:script.script});
  const deposit=minimumCoin(part,mesh.minCoin,chain.params);
  const built=await offline.build([mesh.spend.pubKey({utxo:funding}),part({lovelace:deposit})],{payer:{changeAddress:address,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding]});
  const decoded=decode(built.tx);
  if(decoded.bytes+126>Number(raw.max_tx_size)){emit('PUBLICACION FUERA DE COTA',{role,...metrics,unsigned_bytes:decoded.bytes,estimated_signed_upper_bytes:decoded.bytes+126,max_tx_size:Number(raw.max_tx_size),built:true,signed:false,submitted:false,ledger_phase1:false});return;}
  const result=auditPublication(decoded,{funding:funding.input,fundingCoin,address:Buffer.from('60'+payerHash,'hex'),code:script.script.code,deposit,fee:BigInt(built.fee),txHash:built.txHash},raw,blake);
  emit('PASS PUBLICACION CANDIDATO SINTETICA',{role,...metrics,...result,signed:false,submitted:false,ledger_phase1:false});return;
 }
 // Sólo comparar presupuestos de ejecución bajo parámetros y modelos iguales.
 assert.deepEqual(params,baseline.parameters,'Parámetros históricos distintos; no comparar diferencial');
 assert.deepEqual(models,baseline.cost_models,'Cost models históricos distintos; no comparar diferencial');
 phase='settlement';const slots={invalidBefore:130000000,invalidHereafter:130000060};
 const window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 const {f,plan,owners}=prepareOwnedFixture(scripts,mode,window,slots,mesh,blake);
 const historical=baseline.scenarios.find(x=>x.scenario===mode);assert.equal(historical.result,'PASS_SYNTHETIC');
 assert.equal(f.total.toString(),historical.fixture.principal);assert.equal(f.recognized.toString(),historical.fixture.recognized);
 for(const o of plan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida inferior a min-ADA');}
 const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=Math.round(performance.now()-start);
 const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
 const result=auditLinked(decode(built.tx),built,plan,plan.input,raw,{blake,decodeData:s=>fromCbor(decode(s,true)),addressBytes,reportBudget:r=>emit('PRESUPUESTO',r)});
 const oldBudget=historical.measurement;
 emit('PASS LIQUIDACION CANDIDATO SINTETICA',{scenario:mode,core:core.hash,specialist:specialist.hash,...result,build_ms:buildMs,delta_mem:String(BigInt(result.mem)-BigInt(oldBudget.mem)),delta_steps:String(BigInt(result.steps)-BigInt(oldBudget.steps)),delta_fee:String(BigInt(result.fee_lovelace)-BigInt(oldBudget.fee_lovelace)),principal:f.total,recognized:f.recognized,technical_owners:owners.size,fee_profile_supported:combined<=25600,signed:false,submitted:false,ledger_phase1:false});
 // No usar el gate F4C cuando está fuera del primer escalón: no simular evidencia.
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});console.log('NO DESPLEGAR. ABI v2 candidato aislado; no se promueve B1/C5E ni se habilita custodia.');}
