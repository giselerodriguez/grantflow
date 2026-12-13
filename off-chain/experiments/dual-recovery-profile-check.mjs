// FIX-004B1: laboratorio aislado de tamaño, publicación y regresión de liquidación.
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
import {canonicalFixture} from './lib/dual-ledger-transaction-fixture.mjs';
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
 const get=purpose=>{const xs=bp.validators.filter(v=>v.title===`project_dual_recovery_probe.project_dual_recovery_probe.${purpose}`);assert.equal(xs.length,1);return xs[0];};
 const v=get('mint'),s=get('spend');assert.equal(v.compiledCode,s.compiledCode);assert.equal(v.hash,s.hash);
 assert.deepEqual(v.parameters.map(x=>x.title),['seed','agreement_hash','settlement_hash']);
 assert.equal(hashScript(Buffer.from(v.compiledCode,'hex')),v.hash);
 const code=mesh.applyParamsToScript(v.compiledCode,[con(0,[ref(100).txHash,0n]),'55'.repeat(32),old.specialist.hash]);
 const payload=decode(code,true);assert.ok(Buffer.isBuffer(payload));
 const hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,hashScript(payload));assert.notEqual(hash,old.core.hash);
 return {old,scripts:{blueprintSha256:sha,core:{script:{code,version:'V3'},hash},specialist:old.specialist}};
}
const describe=s=>({hash:s.hash,...scriptByteMetrics(s.script.code,decode)});
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);
 assert.ok(path&&sha&&['size','publication','distributed-6'].includes(mode)&&rest.length===0,'Uso: BLUEPRINT SHA256 size|publication|distributed-6');
 phase='identity';const {old,scripts}=candidate(readFileSync(path),sha);
 const before=describe(old.core),core=describe(scripts.core),specialist=describe(scripts.specialist);
 const combined=core.ledger_script_bytes+specialist.ledger_script_bytes;
 assert.equal(before.ledger_script_bytes+specialist.ledger_script_bytes,25333);
 emit('TAMANOS',{blueprint_sha256:sha,historical_core:before,candidate_core:core,specialist,delta_core_bytes:core.ledger_script_bytes-before.ledger_script_bytes,combined_ledger_bytes:combined,first_tier_limit:25600,first_tier_margin:25600-combined,fee_profile_supported:combined<=25600,publication_verified:false});
 if(mode==='size')return;
 phase='parameters';const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Credencial Preprod requerida');
 const reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);
 const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();assert.ok(chain.params&&chain.costModels);
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
 if(mode==='publication'){
  phase='publication';const payerHash='33'.repeat(28),address=mesh.serializeAddressObj(mesh.pubKeyAddress(payerHash),0),fundingCoin=500000000n;
  const funding={input:ref(401),output:{address,amount:[{unit:'lovelace',quantity:String(fundingCoin)}]}};
  const part=value=>mesh.output({address,value,scriptRef:scripts.core.script});
  const deposit=minimumCoin(part,mesh.minCoin,chain.params);
  const built=await offline.build([mesh.spend.pubKey({utxo:funding}),part({lovelace:deposit})],{payer:{changeAddress:address,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding]});
  const result=auditPublication(decode(built.tx),{funding:funding.input,fundingCoin,address:Buffer.from('60'+payerHash,'hex'),code:scripts.core.script.code,deposit,fee:BigInt(built.fee),txHash:built.txHash},raw,blake);
  emit('PASS PUBLICACION CANDIDATO SINTETICA',{...core,...result,signed:false,submitted:false,ledger_phase1:false});return;
 }
 // Sólo comparar presupuestos de ejecución bajo parámetros y modelos iguales.
 assert.deepEqual(params,baseline.parameters,'Parámetros históricos distintos; no comparar diferencial');
 assert.deepEqual(models,baseline.cost_models,'Cost models históricos distintos; no comparar diferencial');
 phase='settlement';const slots={invalidBefore:130000000,invalidHereafter:130000060};
 const window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 const {f,plan}=canonicalFixture(scripts,mode,window,slots,mesh,blake,n=>offline.timeAt(n));
 const historical=baseline.scenarios.find(x=>x.scenario===mode);assert.equal(historical.result,'PASS_SYNTHETIC');
 assert.equal(f.total.toString(),historical.fixture.principal);assert.equal(f.recognized.toString(),historical.fixture.recognized);
 for(const o of plan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida inferior a min-ADA');}
 const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=Math.round(performance.now()-start);
 const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
 const result=auditLinked(decode(built.tx),built,plan,plan.input,raw,{blake,decodeData:s=>fromCbor(decode(s,true)),addressBytes,reportBudget:r=>emit('PRESUPUESTO',r)});
 const oldBudget=historical.measurement;
 emit('PASS LIQUIDACION CANDIDATO SINTETICA',{scenario:mode,core:core.hash,specialist:specialist.hash,...result,build_ms:buildMs,delta_mem:String(BigInt(result.mem)-BigInt(oldBudget.mem)),delta_steps:String(BigInt(result.steps)-BigInt(oldBudget.steps)),delta_fee:String(BigInt(result.fee_lovelace)-BigInt(oldBudget.fee_lovelace)),principal:f.total,recognized:f.recognized,fee_profile_supported:combined<=25600,signed:false,submitted:false,ledger_phase1:false});
 // No usar el gate F4C cuando está fuera del primer escalón: no simular evidencia.
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});console.log('NO DESPLEGAR. Perfil candidato aislado; no se promueve C5E ni se habilita custodia.');}
