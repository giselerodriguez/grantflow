// Sólo evaluación local Mesh con UTxO ficticios. NO firma, envío ni wallet.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {dualVerticalProfileFromArgs} from './lib/modular-profile.mjs';
import {modularScripts} from './modular-size-check.mjs';
import {dualFixture,prepareDualVertical,scenarioDimensions} from './lib/dual-vertical-fixture.mjs';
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
 assert.ok(path&&sha,'Uso: node experiments/dual-vertical-check.mjs BLUEPRINT SHA256 ESCENARIO [--dual-lean|--dual-budget-once|--dual-budget-grouped|--dual-budget-fused|--dual-budget-resolved|--dual-budget-paired|--dual-budget-payment-runs]');
 const profile=dualVerticalProfileFromArgs(rest);
 const dims=scenarioDimensions(scenario);
 if(!existsSync(path))throw Error('Blueprint ausente: ejecutar just build-on-chain');
 const bp=readFileSync(path),scripts=modularScripts(bp,sha,profile);
 assert.equal(createHash('sha256').update(bp).digest('hex'),sha);
 phase='parameters';const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Credencial Preprod requerida');
 const reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);
 const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();assert.ok(chain.params&&chain.costModels);
 emit('PARAMETROS',compareModularParameters(chain.params,raw));
 emit('COST_MODELS',costModelFingerprints(raw.cost_models,chain.costModels));
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
 // Ventana histórica reproducible, no se pretende ejecutar en el tip actual.
 const slots={invalidBefore:130000000,invalidHereafter:130000060};
 const txWindow={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 assert.equal(txWindow.validUntil-txWindow.validFrom,60000n,'Conversión slot/POSIX inesperada');
 phase='fixture';emit('SHAPE',{scenario,...dims});const f=dualFixture(scripts.core.hash,scenario,txWindow,blake),plan=prepareDualVertical(f,mesh,scripts,encodeData,slots);
 for(const d of [...f.before.map(x=>x.data),f.root.data,...plan.expected.spends.map(x=>x.data),...plan.expected.outputs.map(x=>x.data),plan.expected.mintRedeemer,plan.expected.withdrawal.data])assert.deepEqual(decodeData(encodeData(d)),normal(d),'Roundtrip Data Mesh');
 for(const o of plan.expected.outputs){const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),chain.params));assert.ok(o.value.lovelace>=min,'Salida explícita inferior al mínimo ADA');}
 emit('FIXTURE',{scenario,profile,blueprint_sha256:sha,core:scripts.core.hash,specialist:scripts.specialist.hash,slots,txWindow,principal:f.total,recognized:f.recognized,content_hash:f.content,financial_inputs:f.financialRefs.length,spends:plan.expected.spends.length,mint:1,withdraw:1,outputs:plan.expected.outputs.length,signers:f.signers.length});
 phase='build/evaluate';const start=performance.now();const built=await offline.build(plan.parts,plan.options);const elapsed=performance.now()-start;
 phase='audit';const tx=decode(built.tx);
 const result=auditLinked(tx,built,plan,plan.input,raw,{blake,decodeData,addressBytes,reportBudget:r=>{
  const byPurpose=r.budgets.map(b=>{const [purpose,index]=b.id.split(':').map(Number);if(purpose!==0)return {...b,role:purpose===1?'mint':'withdraw'};const [hash,i]=tx.body.get(0n)[index];const ref=`${hash.toString('hex')}#${i}`;return {...b,role:ref===`${f.anchor.txHash}#${f.anchor.outputIndex}`?'spend-anchor':'spend-follower',ref};});
  emit('PRESUPUESTO',{...r,budgets:byPurpose});
 }});
 emit('PASS LIQUIDACION SINTETICA',{scenario,profile,...result,build_ms:Math.round(elapsed),margin_bytes:Number(raw.max_tx_size)-result.estimated_signed_bytes,margin_mem:String(BigInt(raw.max_tx_ex_mem)-BigInt(result.mem)),margin_steps:String(BigInt(raw.max_tx_ex_steps)-BigInt(result.steps))});
}
try{await main();}catch(e){emit('FAIL',{phase,code:e?.code??null,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});console.log('UTxO, credencial y fondos ficticios. NO DESPLEGAR.');}
