// ARCH-B3A: synthetic publication, registration, and genesis; never signs or submits.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {cborSpans,ledgerScriptBytes} from '../coordination/dual-cbor-metrics.mjs';
import {imap,arr,natural} from '../coordination/dual-cbor-semantics.mjs';
import {verifyFinalEvaluation} from '../coordination/dual-ledger-admission.mjs';
import {unsignedTransactionDigest} from '../coordination/dual-sp-admission.mjs';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {minimumCoin,auditPublication} from './lib/modular-publication-audit.mjs';
import {auditRegistration} from './lib/dual-delegated-registration.mjs';
import {genesisManifest,ref} from './lib/dual-lifecycle-genesis-fixture.mjs';
import {prepareSplitGenesis} from './lib/dual-split-genesis-fixture.mjs';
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
const roles=['settlement','policy','custody','issuance','maintenance'];
const regRoles=['settlement','issuance','maintenance'];
async function main(){
 const [path,sha,mode,...rest]=process.argv.slice(2);assert.ok(path&&sha&&[...roles.map(r=>'publication-'+r),...regRoles.map(r=>'registration-'+r),'genesis'].includes(mode)&&rest.length===0);
 const base=summary('005B-ARCH-B2'),baseline=summary('004C2R');
 assert.equal(base.status,'SPLIT_FINANCIAL_PORT_FUNCTIONAL_VALIDATED_RAW_SIZE_FEASIBLE');assert.equal(base.tests.passed,132);assert.equal(base.deployable,false);assert.equal(base.publication_verified,false);assert.equal(base.raw_publication_blocked,false);
 const bytes=readFileSync(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);assert.equal(sha,base.candidate_blueprint_sha256);assert.equal(sha,'03be9d200e0473a6223c757b2cc4c75aa4d0d89518d8f26254ca1b01f5ef4ace');
 const bp=JSON.parse(bytes.toString('utf8'));assert.equal(bp.preamble.plutusVersion,'v3');
 function get(name,purpose){const vs=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);assert.equal(vs.length,1);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(name,a,b){const v=get(name,a),w=get(name,b);assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params,role){const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));const s={hash,script:{code,version:'V3'}};assert.deepEqual(describe(s),base.size.scripts[role]);return s;}
 phase='identity';const issuance=apply(pair('issuance_dual_split_probe','withdraw','publish'),[],'issuance'),settlement=apply(pair('settlement_dual_financial_probe','withdraw','publish'),[],'settlement'),maintenance=apply(pair('maintenance_dual_financial_probe','withdraw','publish'),[],'maintenance');
 const manifest=genesisManifest(),agreementHash=manifest.agreementHash,seed=manifest.seed.txHash,manifestHash=lifecycleManifestHash(manifest,blake);assert.equal(manifestHash,base.size.manifest_hash);
 const cv=get('custody_dual_financial_probe','spend'),pv=get('identity_dual_financial_probe','mint');
 assert.deepEqual(cv.parameters.map(p=>p.title),['issuance_hash','settlement_hash','maintenance_hash','seed','agreement_hash','manifest_hash']);assert.deepEqual(pv.parameters.map(p=>p.title),['custody',...cv.parameters.map(p=>p.title)]);
 const common=[issuance.hash,settlement.hash,maintenance.hash,con(0,[seed,0n]),agreementHash,manifestHash],custody=apply(cv,common,'custody'),policy=apply(pv,[custody.hash,...common],'policy');
 const scripts={policy,custody,issuance,settlement,maintenance};assert.equal(new Set(Object.values(scripts).map(s=>s.hash)).size,5);
 emit('IDENTIDADES SPLIT',{blueprint_sha256:sha,...Object.fromEntries(Object.entries(scripts).map(([k,s])=>[k,s.hash])),manifest_hash:manifestHash});
 phase='parameters';const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id),'BLOCKFROST_PROJECT_ID preprod ausente o invalido');const reader=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});
 assert.equal(Number((await reader.get('genesis')).network_magic),1);const raw=await reader.get('epochs/latest/parameters');chainCalls++;
 const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(id)}).chain();
 const params=compareModularParameters(chain.params,raw),models=costModelFingerprints(raw.cost_models,chain.costModels);
 assert.deepEqual(params,baseline.parameters);assert.deepEqual(models,baseline.cost_models);const costs=raw.cost_models_raw?.PlutusV3;
 assert.ok(Array.isArray(costs)&&Array.isArray(chain.costModels[2]));assert.deepEqual(chain.costModels[2].map(BigInt),costs.map(BigInt));const major=Number(raw.protocol_major_ver);assert.ok(Number.isSafeInteger(major)&&major>=9&&major<=11);
 emit('PARAMETROS',params);emit('COST_MODELS',models);
 const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels}),slots={invalidBefore:130000000,invalidHereafter:130000060},window={validFrom:BigInt(offline.timeAt(slots.invalidBefore)),validUntil:BigInt(offline.timeAt(slots.invalidHereafter))};
 if(mode.startsWith('registration-')){phase='registration';const role=mode.slice('registration-'.length);await auditRegistration({role:'specialist',scripts:{specialist:scripts[role]},mesh,offline,chain,raw,params,costs,major,blake,emit:(label,result)=>emit(label,{...result,role})});return;}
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
  const outputs=arr(imap(top.children[0]).get(1n)).map(o=>{const value=o.major===5?imap(o).get(1n):arr(o)[1],coin=natural(value),minCoin=BigInt(o.raw.length+160)*BigInt(params.coins_per_utxo_size);assert.ok(coin>=minCoin&&value.raw.length<=Number(params.max_val_size),'Salida publicacion fuera del presupuesto');return {coin,minCoin,valueBytes:value.raw.length};});
  emit('PASS PUBLICACION SPLIT SINTETICA',{role,...metrics,...result,outputs,canonical_signed_bytes:String(signedProfile),minimum_fee_vkey_profile:String(min),signed:false,submitted:false,ledger_phase1:false});return;
 }
 phase='genesis';const t=performance.now(),plan=prepareSplitGenesis(scripts,window,slots,mesh,blake,chain.params),planningMs=performance.now()-t;
 assert.equal(plan.intent.manifestHash,manifestHash);assert.equal(plan.intent.custody,custody.hash);assert.equal(plan.intent.policy,policy.hash);
 const start=performance.now(),built=await offline.build(plan.parts,plan.options),buildMs=performance.now()-start,cbor=built.tx;
 const refBytes=ledgerScriptBytes(policy.script.code)+ledgerScriptBytes(issuance.script.code);assert.equal(refBytes,BigInt(base.size.reference_projections.genesis.ledger_bytes));
 const a=performance.now(),result=auditGenesis(cbor,plan.intent,params,costs,blake,refBytes);assert.equal(result.bodyHash,built.txHash);assert.equal(result.fee,BigInt(built.fee));
 const fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(plan.options.knownUtxos);const ev=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,chain.costModels,major);verifyFinalEvaluation(decode(cbor),await ev.evaluateTx(cbor,plan.options.knownUtxos,[]));assert.equal(built.tx,cbor);
 emit('PASS GENESIS SPLIT SINTETICO',{...result,unsignedDigest:unsignedTransactionDigest(cbor),policy:policy.hash,custody:custody.hash,issuance:issuance.hash,manifest_hash:manifestHash,seed:manifest.seed,minted_tokens:plan.intent.tokens,required_signers:plan.intent.signers,live_commitments:0,holder_deposits:plan.options.knownUtxos.slice(2).map(u=>u.output.amount[0].quantity),planning_ms:planningMs,build_ms:buildMs,audit_evaluation_ms:performance.now()-a,evaluations:1,synthetic:true,signed:false,submitted:false,ledgerPhase1:false,deployable:false});
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('LECTURAS',{rest:reads,mesh_chain_calls:chainCalls,signed:false,submitted:false,ledger_phase1:false});}
