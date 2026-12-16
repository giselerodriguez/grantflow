// Puerta física de CORE-11B. Sin wallet, firma, publicación ni envío.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {minimumCoin,auditPublication} from './lib/modular-publication-audit.mjs';
import {auditRegistration} from './lib/dual-delegated-registration.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
const sha256=b=>createHash('sha256').update(b).digest('hex');
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v);
const emit=(label,x)=>console.log(label+' '+json(x));
const save=(dir,name,x)=>writeFileSync(resolve(dir,name),json(x)+'\n',{flag:'wx'});
const ref=n=>({txHash:n.toString(16).padStart(64,'0'),outputIndex:0});
const reads={};let phase='arguments',chainCalls=0;
// Solo dimensión física: estos parámetros tienen la forma y longitud reales,
// pero NO acreditan la definición económica ni son una instancia utilizable.
const seed=ref(11001),manifest='55'.repeat(32);
function applied(path,sha){
 const raw=readFileSync(path);assert.equal(sha256(raw),sha);const bp=JSON.parse(raw);assert.equal(bp.preamble.plutusVersion,'v3');
 function get(n,p){const vs=bp.validators.filter(v=>v.title===`${n}.${n}.${p}`);assert.equal(vs.length,1,`Falta ${n}.${p}`);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(n){const v=get(n,'withdraw'),w=get(n,'publish');assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,names,params){assert.deepEqual((v.parameters??[]).map(x=>x.title),names);assert.equal(names.length,params.length);const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));return {hash,script:{code,version:'V3'}};}
 const c=get('core11b_custody_candidate','spend');
 const capital_custody=apply(c,['capital_role'],[con(1,[])]),financial_custody=apply(c,['capital_role'],[con(0,[])]);
 const issuance=apply(pair('core11b_issuance_candidate'),[],[]),capital=apply(pair('core11b_capital_candidate'),[],[]),settlement=apply(pair('core11b_settlement_candidate'),[],[]);
 const pins=[capital_custody.hash,financial_custody.hash,issuance.hash,capital.hash,settlement.hash];
 const policy=apply(get('core11b_policy_candidate','mint'),['pins','seed','manifest'],[con(0,pins),con(0,[seed.txHash,BigInt(seed.outputIndex)]),manifest]);
 const scripts={policy,capital_custody,financial_custody,issuance,capital,settlement};assert.equal(new Set(Object.values(scripts).map(s=>s.hash)).size,6);
 return scripts;
}
async function main(){
 const [mode,path,sha,dir,...extra]=process.argv.slice(2);assert.ok(['size','publication','registration'].includes(mode)&&path&&/^[a-f0-9]{64}$/.test(sha)&&dir&&!extra.length);
 phase='application';const scripts=applied(path,sha),metrics=Object.fromEntries(Object.entries(scripts).map(([r,s])=>[r,{hash:s.hash,...scriptByteMetrics(s.script.code,decode)}]));
 emit('11B IDENTIDADES DIMENSIONALES',{blueprint_sha256:sha,seed,manifest_placeholder:manifest,scripts:metrics,definition_bound:false});
 if(mode==='size'){save(dir,'applied-scripts.json',{blueprint_sha256:sha,seed,manifest_placeholder:manifest,scripts,metrics,definition_bound:false});emit('PASS 11B SIZE',{roles:6,historical_max_tx_size:16384,raw_over_historical:Object.keys(metrics).filter(r=>metrics[r].ledger_script_bytes>=16384),publication_verified:false});return;}
 const saved=JSON.parse(readFileSync(resolve(dir,'applied-scripts.json'),'utf8'));assert.deepEqual(saved.scripts,scripts);assert.equal(saved.blueprint_sha256,sha);
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id),'BLOCKFROST_PROJECT_ID preprod ausente o invalido');const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels),costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('11B PARAMETROS',{...params,protocol_major_ver:major});emit('11B COST_MODELS',models);save(dir,`${mode}-parameters.json`,{raw,params,models});
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
 const max=Number(params.max_tx_size);assert.ok(Number.isSafeInteger(max)&&max>0);
 if(mode==='registration'){
  const prior=JSON.parse(readFileSync(resolve(dir,'publication-results.json'),'utf8'));assert.equal(prior.blueprint_sha256,sha);assert.equal(prior.results.length,6);assert.ok(prior.results.every(r=>r.status==='PASS_SYNTHETIC'));assert.equal(prior.epoch,params.epoch,'Epoch distinto: renovar evidencia de publicación');
  for(const role of ['issuance','capital','settlement']){phase='registration/'+role;await auditRegistration({role:'specialist',scripts:{specialist:scripts[role]},mesh,offline,chain,raw,params,costs,major,blake,emit:(_label,data)=>emit('PASS 11B REGISTRO SINTETICO',{...data,role})});}
  console.log('PASS 11B REGISTRO 3/3; no acreditacion ledger');return;
 }
 const payer='cc'.repeat(28),wallet=mesh.serializeAddressObj(mesh.pubKeyAddress(payer),0),walletBytes=Buffer.from('60'+payer,'hex');
 const results=[];
 for(const [j,role] of Object.keys(scripts).entries()){
  phase='publication/'+role;const s=scripts[role],m=metrics[role];
  // Una transacción que contiene literalmente el script necesita más bytes que éste.
  if(m.ledger_script_bytes>=max){const r={role,status:'BLOCKED_RAW_SIZE',...m,limit:max,excess:m.ledger_script_bytes-max};results.push(r);emit('BLOCK 11B PUBLICACION',r);continue;}
  try{
   const fundingCoin=500000000n,funding={input:ref(12000+j),output:{address:wallet,amount:[{unit:'lovelace',quantity:String(fundingCoin)}]}};
   const deposit=minimumCoin(value=>mesh.output({address:wallet,value,scriptRef:s.script}),mesh.minCoin,chain.params);
   const part=mesh.output({address:wallet,value:{lovelace:deposit},scriptRef:s.script});
   const built=await offline.build([mesh.spend.pubKey({utxo:funding}),part],{payer:{changeAddress:wallet,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding]});
   const t=decode(built.tx);writeFileSync(resolve(dir,`publication-${role}.cbor.hex`),built.tx+'\n',{flag:'wx'});
   emit('11B CBOR PUBLICACION',{role,unsigned_bytes:t.bytes,estimated_signed_upper_bytes:t.bytes+126,limit:max,deposit_lovelace:deposit,tx_hash:built.txHash,cbor_sha256:sha256(Buffer.from(built.tx,'hex'))});
   if(t.bytes>max){const r={role,status:'BLOCKED_UNSIGNED_SIZE',unsigned_bytes:t.bytes,limit:max,...m};results.push(r);emit('BLOCK 11B PUBLICACION',r);continue;}
   if(t.bytes+126>max){const r={role,status:'SIGNED_MARGIN_NOT_ACCREDITED',unsigned_bytes:t.bytes,estimated_signed_upper_bytes:t.bytes+126,limit:max,...m};results.push(r);emit('LIMIT 11B PUBLICACION',r);continue;}
   const a=auditPublication(t,{funding:funding.input,fundingCoin,address:walletBytes,code:s.script.code,deposit,fee:BigInt(built.fee),txHash:built.txHash},raw,blake);
   assert.ok(BigInt(built.fee)>=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(t.bytes+106));
   const r={role,status:'PASS_SYNTHETIC',...m,...a};results.push(r);emit('PASS 11B PUBLICACION SINTETICA',r);
  }catch(e){const r={role,status:'BUILD_OR_AUDIT_ERROR',message:redactProjectId(String(e?.message??e),id),...m};results.push(r);emit('FAIL 11B PUBLICACION',r);}
 }
 save(dir,'publication-results.json',{blueprint_sha256:sha,epoch:params.epoch,results,signed:false,submitted:false,ledger_phase1:false});
 const pass=results.filter(r=>r.status==='PASS_SYNTHETIC').length;emit('11B PUERTA PUBLICACION',{pass,total:6,results:results.map(({role,status})=>({role,status})),definition_bound:false,deployable:false});
 if(results.some(r=>r.status==='BUILD_OR_AUDIT_ERROR'||r.status==='SIGNED_MARGIN_NOT_ACCREDITED'))process.exitCode=1;
 else if(pass!==6)process.exitCode=2;
}
try{await main();}catch(e){emit('FAIL 11B PHYSICAL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false,deployable:false});}
