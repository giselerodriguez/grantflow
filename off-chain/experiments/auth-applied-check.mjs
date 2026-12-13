// GF-AUTH-TX: applied Plutus V3 execution, unsigned and strictly local.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import * as mesh from '@meshsdk/core';
import {OfflineEvaluatorScalus} from '@meshsdk/core-cst';
import {blake2b} from '@noble/hashes/blake2b';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {con as meshCon} from '../coordination/linked-settlement-builder.mjs';
import {verifyFinalEvaluation} from '../coordination/dual-ledger-admission.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
import {serializePlan,makeTrace,foreignGenesis,attacks,data} from './auth-applied-fixture.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),fileSha=p=>sha(readFileSync(p)),blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(k,v)=>console.log(k+' '+JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x));
const root=resolve(import.meta.dirname,'../..'),runs=resolve(root,'spec/experiments/allocation/runs'),docs=resolve(root,'spec/experiments/cardano');
const json=p=>JSON.parse(readFileSync(p,'utf8')),git=(...a)=>execFileSync('git',a,{cwd:root}),text=(...a)=>git(...a).toString().trim();
const manifestPath=resolve(docs,'GF-AUTH-TX-manifest.json');
let phase='integrity',reads={},evaluated=0,accepted=0,rejected=0,inconclusive=0;
function checkBase(){
 const m=json(manifestPath),sPath=resolve(runs,'GF-AUTH-local-summary.json'),s=json(sPath),head=text('rev-parse','HEAD');
 assert.equal(text('rev-parse','HEAD^'),'94f25f22678b34653ce73bf21010a3782ec013cc');assert.equal(text('log','-1','--format=%s'),'exp(architecture): acreditar autenticacion sintetica sin descriptor GF-AUTH');
 assert.equal(s.status,'AUTH_NO_DESCRIPTOR_SYNTHETIC_VALIDATED_APPLIED_EXECUTION_PENDING');assert.equal(s.tests.passed,65);assert.equal(s.tests.diagnostic,6);assert.equal(s.tests.adversarial,47);assert.equal(s.inductive_provenance_proven,false);assert.equal(s.actual_script_execution_validated,false);
 assert.equal(fileSha(resolve(docs,'GF-AUTH-manifest.json')),m.auth_manifest_sha256);assert.equal(fileSha(resolve(docs,'GF-AUTH-manifest-r1.json')),m.auth_revision_sha256);assert.equal(s.manifest_sha256,m.auth_manifest_sha256);assert.equal(s.revision_manifest_sha256,m.auth_revision_sha256);
 const r=json(resolve(docs,'GF-AUTH-manifest-r1.json'));assert.deepEqual(s.sources,r.new_files);assert.equal(Object.keys(s.sources).length,8);assert.equal(Object.keys(s.logs).length,4);
 const expected=new Set([...Object.keys(s.sources),'spec/experiments/cardano/GF-AUTH-manifest.json','spec/experiments/cardano/GF-AUTH-manifest-r1.json','spec/experiments/allocation/runs/GF-AUTH-local-summary.json','spec/experiments/.gitattributes',...Object.values(s.logs).map(x=>x.path)]);assert.equal(expected.size,16);assert.deepEqual(new Set(text('diff-tree','--no-commit-id','--name-only','-r','HEAD').split('\n')),expected);
 for(const p of expected)assert.ok(git('show',`HEAD:${p}`).equals(readFileSync(resolve(root,p))),p);
 for(const group of [m.base_files_sha256,m.new_files,s.sources])for(const [p,h] of Object.entries(group))assert.equal(fileSha(resolve(root,p)),h,p);
 for(const x of Object.values(s.logs))assert.equal(fileSha(resolve(root,x.path)),x.sha256,x.path);
 assert.equal(text('diff','--name-only'),'');assert.equal(text('diff','--cached','--name-only'),'');
 emit('AUTH-TX BASE',{commit:head,summary_sha256:fileSha(sPath),manifest_sha256:fileSha(manifestPath),historical_tests_reexecuted:false});return s;
}
function applied(path,s){const raw=readFileSync(path);assert.equal(sha(raw),s.candidate_blueprint_sha256);const bp=JSON.parse(raw);assert.equal(bp.preamble.plutusVersion,'v3');
 function get(name,purpose,params){const v=bp.validators.filter(x=>x.title===`${name}.${name}.${purpose}`);assert.equal(v.length,1);assert.equal(scriptHash(Buffer.from(v[0].compiledCode,'hex')),v[0].hash);assert.deepEqual((v[0].parameters??[]).map(p=>p.title),params);return v[0];}
 function apply(v,params,role){const code=mesh.applyParamsToScript(v.compiledCode,params),payload=decode(code,true);assert.ok(Buffer.isBuffer(payload));const hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(payload));assert.deepEqual({hash,...scriptByteMetrics(code,decode)},s.identities[role]);return {hash,code,payload:payload.toString('hex')};}
 const root=apply(get('root_auth_probe','spend',[]),[],'root'),capital=apply(get('capital_auth_probe','spend',[]),[],'capital'),foreign=apply(get('foreign_auth_probe','mint',[]),[],'foreign'),p=get('identity_auth_probe','mint',['root_hash','capital_hash','seed']);
 const p1=apply(p,[root.hash,capital.hash,meshCon(0,['01'.repeat(32),0n])],'p1'),p2=apply(p,[root.hash,capital.hash,meshCon(0,['01'.repeat(32),1n])],'p2');assert.equal(new Set([root,capital,foreign,p1,p2].map(x=>x.hash)).size,5);return {root,capital,foreign,p1,p2};}
const historical=()=>json(resolve(runs,'GF-FIX-005B-ARCH-B3B3-local-summary.json')).parameters;
function checkEnvironment(env){assert.equal(env.source,'preprod-public-epoch-parameters');assert.ok(Number.isSafeInteger(env.major)&&env.major>=9&&env.major<=11);assert.equal(env.costModels.length,3);for(const c of env.costModels)assert.ok(Array.isArray(c)&&c.length>0&&c.every(Number.isSafeInteger));const old=historical();for(const k of Object.keys(old))if(k!=='epoch')assert.equal(String(env.parameters[k]),String(old[k]),`historical parameter drift ${k}`);}
async function environment(){const id=readPreprodProjectId();assert.ok(isPreprodProjectId(id),'BLOCKFROST_PROJECT_ID preprod ausente');const r=createPreprodReader({base:PREPROD_API_BASE,projectId:id,getReads:()=>reads});assert.equal(Number((await r.get('genesis')).network_magic),1);const raw=await r.get('epochs/latest/parameters');const parameters=Object.fromEntries(Object.keys(historical()).map(k=>{assert.ok(raw[k]!==undefined,k);return [k,String(raw[k])];}));const env={source:'preprod-public-epoch-parameters',parameters,major:Number(raw.protocol_major_ver),costModels:['PlutusV1','PlutusV2','PlutusV3'].map(k=>raw.cost_models_raw[k])};checkEnvironment(env);return env;}
function utxo(s,scripts){const h=s.address.slice(2);let address;if(s.address.startsWith('70')){const script=Object.values(scripts).find(x=>x.hash===h);assert.ok(script);const a=mesh.serializePlutusScript({code:script.code,version:'V3'},0);address=typeof a==='string'?a:a.address;assert.equal(mesh.deserializeAddress(address).scriptHash,h);}else{address=mesh.serializeAddressObj(mesh.pubKeyAddress(h),0);assert.equal(mesh.deserializeAddress(address).pubKeyHash,h);}return {input:s.ref,output:{address,amount:[{unit:'lovelace',quantity:String(s.coin)},...(s.token?[{unit:s.token,quantity:'1'}]:[])],...(s.datum?{plutusData:data(s.datum).toString('hex')}:{})}};}
// Never equate an arbitrary exception with a successful adversarial test.
function scriptFailure(e){for(let x=e,j=0;x&&j<5;x=x.cause,j++){if(x.name==='PlutusScriptEvaluationError'||x.constructor?.name==='PlutusScriptEvaluationError'){return !/budget|internal|decode|unresolved|not found/i.test(String(x.message));}}return false;}
async function evalOne(name,result,env,want,scripts){phase=name;const known=result.known.map(x=>utxo(x,scripts)),fetcher=new mesh.OfflineFetcher();fetcher.addUTxOs(known);const ev=new OfflineEvaluatorScalus(fetcher,'preprod',undefined,env.costModels,env.major);const start=performance.now();let actions,error;
 evaluated++;try{actions=await ev.evaluateTx(result.cbor,known,[]);}catch(e){error=e;}
 const common={case:name,body_hash:result.txHash,cbor_sha256:sha(Buffer.from(result.cbor,'hex')),unsigned_bytes:result.cbor.length/2,signed_upper_bytes:result.signedUpper,inline_script_bytes:result.inlineBytes,reference_script_bytes:0,reference_inputs:result.known.length-result.purposes.filter(x=>x.tag===0).length-2,fee_lovelace:result.fee,declared_fee_upper_bound:result.minFeeDeclaredUpper,signers:result.signers,purposes:result.purposes.map(p=>({tag:p.tag,index:p.index,script_hash:p.script.hash})),evaluation_ms:performance.now()-start};
 if(error){const confirmed=scriptFailure(error);const failure={name:error.name??null,type:error.constructor?.name??null,message:redactProjectId(String(error.message??error),readPreprodProjectId())};if(want==='reject'&&confirmed){rejected++;emit('AUTH-TX CASO',{...common,expected:want,result:'REJECT_SCRIPT',failure});return;}if(want==='reject'){inconclusive++;emit('AUTH-TX CASO',{...common,expected:want,result:'INCONCLUSIVE',failure});return;}emit('AUTH-TX CASO',{...common,expected:want,result:'ERROR',failure});throw new Error(`positive execution failed: ${name}`);}
 assert.ok(Array.isArray(actions));verifyFinalEvaluation(decode(result.cbor),actions);const mem=actions.reduce((a,x)=>a+BigInt(x.budget.mem),0n),cpu=actions.reduce((a,x)=>a+BigInt(x.budget.steps),0n);assert.ok(mem<=BigInt(env.parameters.max_tx_ex_mem)&&cpu<=BigInt(env.parameters.max_tx_ex_steps));
 emit('AUTH-TX CASO',{...common,expected:want,result:'ACCEPT',actions,mem,cpu});assert.equal(want,'accept',`unexpected acceptance: ${name}`);accepted++;
}
function acceptedTrace(path,envHash,trace){const lines=readFileSync(path,'utf8').split(/\r?\n/);assert.equal(lines.filter(l=>l==='EXIT_CODE=0').length,1);const get=label=>lines.filter(l=>l.startsWith(label+' ')).map(l=>JSON.parse(l.slice(label.length+1)));const e=get('AUTH-TX ENTORNO');assert.equal(e.length,1);assert.equal(e[0].sha256,envHash);const rows=get('AUTH-TX CASO');assert.equal(rows.length,trace.plans.length);for(let i=0;i<rows.length;i++){const x=trace.plans[i],y=rows[i];assert.equal(y.case,x.name);assert.equal(y.result,'ACCEPT');assert.equal(y.body_hash,x.result.txHash);assert.equal(y.cbor_sha256,sha(Buffer.from(x.result.cbor,'hex')));}return fileSha(path);}
async function main(){const [mode,path,...args]=process.argv.slice(2);assert.ok(['parameters','p1','p2','isolation'].includes(mode));const base=checkBase();const scripts=applied(path,base);emit('AUTH-TX IDENTIDADES',Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,v.hash])));
 if(mode==='parameters'){assert.equal(args.length,0);phase='parameters';emit('AUTH-TX PARAMETROS',await environment());return;}
 assert.equal(args.length,mode==='isolation'?3:1);const envPath=args[0],env=json(envPath);checkEnvironment(env);const envHash=fileSha(envPath);emit('AUTH-TX ENTORNO',{sha256:envHash,epoch:env.parameters.epoch,major:env.major,cost_models_sha256:sha(JSON.stringify(env.costModels))});
 const h={root:scripts.root.hash,capital:scripts.capital.hash},ser=p=>serializePlan(p,Object.values(scripts),env,blake);
 if(mode==='p1'||mode==='p2'){const i=mode==='p1'?0:1,t=makeTrace(scripts[mode].hash,h,i,i+1,ser);for(const x of t.plans)await evalOne(x.name,x.result,env,'accept',scripts);assert.equal(accepted,6);return;}
 const a=makeTrace(scripts.p1.hash,h,0,1,ser),b=makeTrace(scripts.p2.hash,h,1,2,ser);emit('AUTH-TX CONTROLES',{p1:acceptedTrace(args[1],envHash,a),p2:acceptedTrace(args[2],envHash,b),historical_positive_transactions_reexecuted:false});
 const fr=ser(foreignGenesis(scripts.foreign.hash,h,'root')),fc=ser(foreignGenesis(scripts.foreign.hash,h,'capital'));await evalOne('foreign-own-root',fr,env,'accept',scripts);await evalOne('foreign-own-capital',fc,env,'accept',scripts);
 for(const [name,plan] of attacks(a,b,fr.outputs[0],fc.outputs[0],h))await evalOne(name,ser(plan),env,'reject',scripts);
 assert.equal(accepted,2);assert.equal(rejected+inconclusive,9);if(inconclusive)process.exitCode=3;
}
try{await main();}catch(e){emit('FAIL',{phase,message:redactProjectId(String(e?.message??e),readPreprodProjectId())});process.exitCode=1;}finally{emit('AUTH-TX ALCANCE',{evaluated,accepted,rejected,inconclusive,ledger_phase1:false,inductive_provenance_proven:false,descriptor_replicated:false,architecture_selected:false,deployable:false});emit('LECTURAS',{rest:reads,mesh_chain_calls:0,signed:false,submitted:false,ledger_phase1:false});}
