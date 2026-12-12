// Laboratorio estrictamente sin firma, sin envío y sin wallets. Inputs inventados.
import assert from 'node:assert/strict';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {readFileSync} from 'node:fs';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {modularScripts} from './modular-size-check.mjs';
import {modularProfileFromArgs, scriptByteMetrics} from './lib/modular-profile.mjs';
import {minimumCoin,auditPublication,auditRegistration} from './lib/modular-publication-audit.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const hashBody=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
const payerHash='33'.repeat(28);
const fundingCoin=500_000_000n,collateralCoin=20_000_000n;
const address=mesh.serializeAddressObj(mesh.pubKeyAddress(payerHash),0);
const addressBytes=Buffer.from('60'+payerHash,'hex');
const utxo=(n,coin)=>({input:ref(n),output:{address,amount:[{unit:'lovelace',quantity:String(coin)}]}});
const payer=funding=>({payer:{changeAddress:address,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding]});
const emit=(label,value)=>console.log(label+' '+JSON.stringify(value));
async function main(){
 const [path,expected,...rest]=process.argv.slice(2);assert.ok(path&&expected,'Uso: node experiments/modular-publication-check.mjs BLUEPRINT SHA256 [--dual|--dual-split|--dual-context|--dual-payment|--dual-lean|--dual-budget-once|--dual-budget-grouped|--dual-budget-fused|--dual-budget-resolved|--dual-budget-paired|--dual-budget-payment-runs]');
 const profile=modularProfileFromArgs(rest);
 const {core,specialist}=modularScripts(readFileSync(path),expected,profile);
 const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Credencial preprod ya configurada requerida');
 const reads={};const reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);
 const raw=await reader.get('epochs/latest/parameters');
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();
 assert.ok(chain.params&&chain.costModels);
 const p=chain.params;
 const verified=compareModularParameters(p,raw);
 for(const [name,item] of [['core',core],['specialist',specialist]]) {
  emit("TAMANO BRUTO "+name,{script_hash:item.hash,script_bytes:item.script.code.length/2,...scriptByteMetrics(item.script.code,decode),max_tx_size:Number(raw.max_tx_size)});
 }
 for(const [name,item] of [['core',core],['specialist',specialist]]) {
  assert.ok(item.script.code.length/2 < Number(raw.max_tx_size), `Script bruto no publicable: ${name}`);
 }
 const offline=new mesh.TxBuilder({network:'preprod',params:p,costModels:chain.costModels});
 emit('PARAMETROS',verified);
 emit('COST_MODELS',costModelFingerprints(raw.cost_models,chain.costModels));
 console.log('Sólo lecturas de parámetros Preprod. Inputs ficticios. SIN FIRMA NI ENVÍO.');
 const minPlain=minimumCoin(value=>mesh.output({address,value}),mesh.minCoin,p);
 const results=[];
 for(const [i,[name,item]] of [['core',core],['specialist',specialist]].entries()){
  const funding=utxo(401+i,fundingCoin);
  const part=value=>mesh.output({address,value,scriptRef:item.script});
  const deposit=minimumCoin(part,mesh.minCoin,p);assert.ok(deposit>minPlain);
  const built=await offline.build([mesh.spend.pubKey({utxo:funding}),part({lovelace:deposit})],payer(funding));
  const result=auditPublication(decode(built.tx),{funding:funding.input,fundingCoin,address:addressBytes,code:item.script.code,deposit,fee:BigInt(built.fee),txHash:built.txHash},raw,hashBody);
  results.push(result);emit('PASS PUBLICACION '+name,{script_hash:item.hash,script_bytes:item.script.code.length/2,...scriptByteMetrics(item.script.code,decode),...result,extra_over_plain_lovelace:String(deposit-minPlain),occupancy_percent:(100*result.estimated_signed_upper_bytes/Number(raw.max_tx_size)).toFixed(2)});
  if(result.estimated_signed_upper_bytes*100>=Number(raw.max_tx_size)*90)console.warn('RIESGO ARQUITECTONICO '+name+': ocupación >=90%');
 }
 // Registro Conway tipo 7 con script inline: independiente de la publicación.
 // Sin asumir que el especialista realmente está registrado o que su saldo es cero.
 const funding=utxo(403,fundingCoin),collateral=utxo(404,collateralCoin),deposit=BigInt(raw.key_deposit);
 const rewardAddress=mesh.serializeRewardAddress(specialist.hash,true,0);
 const cert=mesh.certificate.stakeRegistration({stake:rewardAddress,deposit,witness:{plutus:specialist.script,redeemer:{data:mesh.mConStr0([])}}});
 const built=await offline.build([mesh.spend.pubKey({utxo:funding}),mesh.collateral({utxo:collateral}),cert],{...payer(funding),knownUtxos:[funding,collateral]});
 const registration=auditRegistration(decode(built.tx),{funding:funding.input,fundingCoin,address:addressBytes,hash:specialist.hash,deposit,fee:BigInt(built.fee),txHash:built.txHash,collateral:collateral.input,collateralCoin},raw,hashBody,decode(specialist.script.code,true));
 emit('PASS REGISTRO SINTETICO',{reward_address:rewardAddress,...registration});
 emit('TOTAL',{blueprint_sha256:expected,profile,reference_deposits_lovelace:String(results.reduce((n,r)=>n+BigInt(r.deposit_lovelace),0n)),stake_deposit_lovelace:String(deposit),fees_lovelace:String(results.reduce((n,r)=>n+BigInt(r.fee_lovelace),BigInt(registration.fee_lovelace))),rest_reads:reads,mesh_chain_calls:1,signed:false,submitted:false});
 console.log('No demuestra existencia de UTxO, registro efectivo ni inclusión en ledger. NO DESPLEGAR.');
}
try{await main();}catch(e){console.error(redactProjectId(String(e?.stack??e),readPreprodProjectId()));process.exitCode=1;}
