// Comparación nominal sintética: no consulta UTxOs, no firma y no envía.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {modularScripts} from './modular-size-check.mjs';
import {linkedFixture,ref,ada} from './lib/linked-settlement-fixture.mjs';
import {prepareLinkedSettlement,con} from '../coordination/linked-settlement-builder.mjs';
import {probeContext,prepareModularProbe} from './lib/modular-settlement-plan.mjs';
import {fromCbor,normal,auditLinked} from './lib/linked-cbor-audit.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const decodeData=s=>fromCbor(decode(s,true));
const codec={blake,decodeData};
const encodeData=d=>mesh.serializeData(d,'Mesh');
const addressBytes=a=>{const d=mesh.deserializeAddress(a);return Buffer.from(d.scriptHash?'70'+d.scriptHash:'60'+d.pubKeyHash,'hex');};
const emit=(label,x)=>console.log(label+' '+JSON.stringify(x));
async function main(){
 const [path,sha,...rest]=process.argv.slice(2);assert.ok(path&&sha&&!rest.length,'Uso: node experiments/modular-settlement-check.mjs BLUEPRINT SHA256');
 const bp=readFileSync(path),scripts=modularScripts(bp,sha);
 for(const [cbor,index] of [['d87980',0],['d87f80',6],['d9050080',7],['d9050380',10],['d9057880',127],['d86682188080',128]])assert.deepEqual(decodeData(cbor),con(index));
 const old=linkedFixture(bp,mesh,codec,encodeData);
 const modular=linkedFixture(bp,mesh,codec,encodeData,(i,m)=>probeContext(i,m,scripts));
 modular.input.specialistReference={input:ref(11),output:{address:modular.input.changeAddress,amount:[{unit:'lovelace',quantity:'100000000'}],scriptHash:scripts.specialist.hash,scriptRef:mesh.resolveScriptRef(scripts.specialist.script)}};
 const a=prepareLinkedSettlement(old.input,mesh,codec),b=prepareModularProbe(modular.input,mesh,codec,scripts);
 for(const [fixture,plan] of [[old,a],[modular,b]]){
  assert.equal(fixture.input.solution.total,130n*ada);assert.equal(plan.expected.spends.length,6);assert.equal(plan.expected.outputs.length,9);
  for(const d of [...plan.expected.spends.map(x=>x.data),...plan.expected.outputs.map(x=>x.data),plan.expected.mintRedeemer,...(plan.expected.withdrawal?[plan.expected.withdrawal.data]:[])])assert.deepEqual(decodeData(encodeData(d)),normal(d));
 }
 // Mismo escenario, distinta identidad: los datums y el hash del recibo
 // dependen de la política; no deben ser idénticos byte a byte.
 assert.deepEqual(a.expected.spends,b.expected.spends);assert.deepEqual(a.expected.signers,b.expected.signers);
 assert.deepEqual(a.expected.outputs.map(o=>o.value.lovelace),b.expected.outputs.map(o=>o.value.lovelace));
 assert.equal(a.expected.orderId,b.expected.orderId);assert.notEqual(a.expected.contentHash,b.expected.contentHash);
 assert.notEqual(a.policyId,b.policyId);
 emit('PASS COMPOSICION',{blueprint_sha256:sha,principal_lovelace:'130000000',original:a.policyId,core:b.policyId,specialist:scripts.specialist.hash});
 const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Credencial Preprod configurada requerida');
 const reads={},reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);
 const raw=await reader.get('epochs/latest/parameters');
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();assert.ok(chain.params&&chain.costModels);
 const p=chain.params;
 for(const [actual,want] of [[p.maxTxSize,raw.max_tx_size],[p.minFeeA,raw.min_fee_a],[p.minFeeB,raw.min_fee_b],[p.coinsPerUtxoSize??p.coinsPerUTxOSize,raw.coins_per_utxo_size]])assert.equal(String(actual),String(want),'Parámetros Mesh/REST diferentes');
 emit('PARAMETROS',Object.fromEntries(['epoch','max_tx_size','max_tx_ex_mem','max_tx_ex_steps','min_fee_ref_script_cost_per_byte','collateral_percent'].map(k=>[k,raw[k]])));
 console.log('Evaluación local, referencias y credencial ficticias. SIN FIRMA NI ENVÍO.');
 const results={};
 for(const [name,fixture,plan] of [['original',old,a],['modular',modular,b]]){
  const offline=new mesh.TxBuilder({network:'preprod',params:p,costModels:chain.costModels});
  for(const o of plan.expected.outputs){
   const min=BigInt(mesh.minCoin(mesh.output({address:o.address,value:o.value,datum:{type:'inline',data:o.data}}),p));
   assert.ok(o.value.lovelace>=min,'Salida explícita inferior al mínimo ADA');
  }
  const started=performance.now();const built=await offline.build(plan.parts,plan.options);const elapsed=performance.now()-started;
  const result=auditLinked(decode(built.tx),built,plan,fixture.input,raw,{blake,decodeData,addressBytes});
  results[name]=result;emit('PASS '+name,{...result,build_ms:Math.round(elapsed)});
 }
 const fields=['unsigned_bytes','estimated_signed_bytes','fee_lovelace','mem','steps'];
 emit('COMPARACION',Object.fromEntries(fields.map(k=>[k,{original:results.original[k],modular:results.modular[k],delta:String(BigInt(results.modular[k])-BigInt(results.original[k])),delta_percent:((Number(results.modular[k])/Number(results.original[k])-1)*100).toFixed(2)}])));
 emit('LECTURAS',{rest:reads,mesh_chain_calls:1,signed:false,submitted:false});
 console.log('No demuestra registro, saldo de rewards, procedencia, inclusión ni validación de fase 1 en ledger. NO DESPLEGAR.');
}
try{await main();}catch(e){console.error(redactProjectId(String(e?.stack??e),readPreprodProjectId()));process.exitCode=1;}
