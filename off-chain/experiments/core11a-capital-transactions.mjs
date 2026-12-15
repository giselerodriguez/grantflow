// CORE-11A: only read current Preprod parameters. Offline builder/evaluator.
// All funding UTxOs and keys are fictitious. Never sign or submit.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {genesisManifest,ref} from './lib/dual-lifecycle-genesis-fixture.mjs';
import {lifecycleManifestHash} from '../coordination/dual-lifecycle-identity.mjs';
import {minimumCoin,auditPublication} from './lib/modular-publication-audit.mjs';
import {auditRegistration} from './lib/dual-delegated-registration.mjs';
import {compareModularParameters,costModelFingerprints} from './lib/modular-parameters.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
import {verifyFinalEvaluation} from '../coordination/dual-ledger-admission.mjs';
import {unsignedTransactionDigest} from '../coordination/dual-sp-admission.mjs';
import {prefixFixture,preparePrefix,auditPrefix,verifyObservedPrefix} from './lib/core11a-prefix.mjs';
const sha256=b=>createHash('sha256').update(b).digest('hex');
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(label,x)=>console.log(label+' '+JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v));
const knownBlueprint='dcf41f1931e060314dbda8dcc1b3f1de357fac73b4d9b6ff5074519fe502f084';
const expected={policy:['e11c3e5ea9620222b49305edbc80571bedc9985addf68d601dbe9af1',3659],custody:['7e32de005b28e1e8d8dda4cc0c277686d511b4e864673df5c7130697',5280],issuance:['83932756ad6613a31a7654e4f0131ec4d52080a9a1dad158b5a7ea56',14184],capital:['4bf6c21da6479b88d90c6d3ed81802c32588b4ccd462be27d803b417',12555]};
let phase='arguments',chainCalls=0;const reads={};
function applied(path,sha){
 assert.equal(sha,knownBlueprint);const raw=readFileSync(path);assert.equal(sha256(raw),sha);const bp=JSON.parse(raw);assert.equal(bp.preamble.plutusVersion,'v3');
 function get(n,p){const vs=bp.validators.filter(v=>v.title===`${n}.${n}.${p}`);assert.equal(vs.length,1);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(n){const v=get(n,'withdraw'),w=get(n,'publish');assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params){assert.equal(v.parameters?.length??0,params.length);const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));return {hash,script:{code,version:'V3'}};}
 const manifest=genesisManifest(),manifestHash=lifecycleManifestHash(manifest,blake);assert.equal(manifestHash,'d6cb060b67eaebb1b77e3f39571c9e66ffa82b0e263a16a47448edd6531d1a6a');
 const issuance=apply(pair('issuance_dual_split_probe'),[]),capital=apply(pair('core11a_capital_probe'),[]),c=get('core11a_custody_probe','spend'),p=get('core11a_policy_probe','mint');
 const names=['issuance_hash','capital_hash','seed','agreement_hash','manifest_hash'];assert.deepEqual(c.parameters.map(x=>x.title),names);assert.deepEqual(p.parameters.map(x=>x.title),['custody',...names]);
 const common=[issuance.hash,capital.hash,con(0,[manifest.seed.txHash,BigInt(manifest.seed.outputIndex)]),manifest.agreementHash,manifestHash],custody=apply(c,common),policy=apply(p,[custody.hash,...common]);
 const scripts={policy,custody,issuance,capital};const metrics=Object.fromEntries(Object.entries(scripts).map(([k,s])=>[k,{hash:s.hash,...scriptByteMetrics(s.script.code,decode)}]));
 for(const [k,m] of Object.entries(metrics))assert.deepEqual([m.hash,m.ledger_script_bytes],expected[k]);emit('11A IDENTIDADES VERIFICADAS',{blueprint_sha256:sha,manifest_hash:manifestHash,scripts:metrics});return scripts;
}
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);assert.ok(path&&sha&&['publication','registration','prefix'].includes(mode)&&!rest.length);
 phase='identity';const scripts=applied(path,sha);
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id),'BLOCKFROST_PROJECT_ID preprod ausente o invalido');const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels),costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('11A PARAMETROS',{...params,protocol_major_ver:major});emit('11A COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
 const payer='cc'.repeat(28),wallet=mesh.serializeAddressObj(mesh.pubKeyAddress(payer),0),walletBytes=Buffer.from('60'+payer,'hex');
 const ada=(input,coin)=>({input,output:{address:wallet,amount:[{unit:'lovelace',quantity:String(coin)}]}});
 const holder=(role,input)=>{const s=scripts[role],deposit=minimumCoin(value=>mesh.output({address:wallet,value,scriptRef:s.script}),mesh.minCoin,chain.params),u=ada(input,deposit);u.output.scriptHash=s.hash;u.output.scriptRef=mesh.resolveScriptRef(s.script);return u;};
 if(mode==='publication'){
  for(const [j,role] of Object.keys(scripts).entries()){
   phase='publication/'+role;const s=scripts[role],funding=ada(ref(600+j),500000000n),u=holder(role,ref(610+j)),deposit=BigInt(u.output.amount[0].quantity);
   const part=mesh.output({address:wallet,value:{lovelace:deposit},scriptRef:s.script});
   const built=await offline.build([mesh.spend.pubKey({utxo:funding}),part],{payer:{changeAddress:wallet,utxos:[funding]},topUpCollateral:false,knownUtxos:[funding]});
   const t=decode(built.tx),result=auditPublication(t,{funding:funding.input,fundingCoin:500000000n,address:walletBytes,code:s.script.code,deposit,fee:BigInt(built.fee),txHash:built.txHash},raw,blake);
   assert.ok(BigInt(built.fee)>=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(t.bytes+106));
   emit('PASS 11A PUBLICACION SINTETICA',{role,hash:s.hash,...result,signed:false,submitted:false});
  }
  console.log('PASS 11A PUBLICACION 4/4');return;
 }
 if(mode==='registration'){
  // The historical helper's allowed role names are closed; explicit one-role
  // mapping, no change of script hash or of registration certificate.
  for(const role of ['issuance','capital']){phase='registration/'+role;await auditRegistration({role:'specialist',scripts:{specialist:scripts[role]},mesh,offline,chain,raw,params,costs,major,blake,emit:(_label,data)=>emit('PASS 11A REGISTRO SINTETICO',{...data,role})});}
  console.log('PASS 11A REGISTRO 2/2');return;
 }
 phase='prefix-fixture';const baseSlot=130000000,origin=BigInt(offline.timeAt(baseSlot));assert.equal(BigInt(offline.timeAt(baseSlot+100))-origin,100000n);const f=prefixFixture(scripts,origin,blake);
 const holders=Object.fromEntries(Object.keys(scripts).map((r,j)=>[r,holder(r,ref(500+j))]));
 emit('11A TIME_MAPPING',{baseSlot,origin,logicalUnitMs:1000,commitmentUntil:f.window.validUntil,synthetic:true});
 const consumed=new Set();
 async function execute(i){
  phase='prefix/'+i.mode;const slots={invalidBefore:baseSlot+i.slotsOffset,invalidHereafter:baseSlot+i.slotsOffset+1};
  const plan=preparePrefix(i,scripts,holders,slots,mesh,chain.params),start=performance.now();
  for(const o of [...i.states,...i.funding]){const k=o.ref.txHash+'#'+o.ref.outputIndex;assert.ok(!consumed.has(k),'input repetido '+k);consumed.add(k);}
  for(const o of i.references)assert.ok(!consumed.has(o.ref.txHash+'#'+o.ref.outputIndex),'reference consumida');
  const built=await offline.build(plan.parts,plan.options),cbor=built.tx,buildMs=performance.now()-start;
  const audited=auditPrefix(cbor,i,slots,scripts,holders,params,costs,blake);assert.equal(audited.metrics.bodyHash,built.txHash);assert.equal(audited.metrics.fee,BigInt(built.fee));
  emit('11A TX MEDICION',{mode:i.mode,...audited.metrics,unsignedDigest:unsignedTransactionDigest(cbor),buildMs,pass:audited.pass});
  if(!audited.pass){const e=Error('Margen fisico o fee negativo: '+i.mode);e.budget=true;throw e;}
  const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(plan.options.knownUtxos);const ev=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major);
  const actions=await ev.evaluateTx(cbor,plan.options.knownUtxos,[]);verifyFinalEvaluation(decode(cbor),actions);assert.equal(built.tx,cbor);
  emit('PASS 11A TX SINTETICA',{mode:i.mode,bodyHash:built.txHash,actions,outputRefs:audited.produced.map(o=>o.ref),signed:false,submitted:false,ledgerPhase1:false});return audited;
 }
 const g=await execute(f.genesis()),a=await execute(f.issue('agreement',g.produced[0],g.produced[1]));
 await execute(f.issue('need',g.produced[0],g.produced[2]));
 const ci=f.create(g.produced[0],a.produced[2]),c=await execute(ci),ei=f.expand(c.produced[0],a.produced[2],c.produced[1]),e=await execute(ei);
 const result=verifyObservedPrefix(f,g.produced[0],c.produced,e.produced,ci,ei,[c.metrics.fee,e.metrics.fee]);
 emit('PASS 11A PREFIJO CBOR',{...result,transactions:5,liveCommitments:1,token:f.nft,creationRef:c.produced[1].ref,expansionRef:e.produced[0].ref,synthetic:true,deployable:false});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=e?.budget===true?2:1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false,deployable:false});}
