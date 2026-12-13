// Experimental blueprint consumer; no providers, publication, signing or evaluation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
const sha256=b=>createHash('sha256').update(b).digest('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(k,v)=>console.log(k+' '+JSON.stringify(v));
function main(){
 const [path,sha,...rest]=process.argv.slice(2); assert.ok(path&&sha&&rest.length===0,'Uso: auth-probe-identities.mjs blueprint sha256');
 const raw=readFileSync(path); assert.equal(sha256(raw),sha);
 const bp=JSON.parse(raw);assert.equal(bp.preamble.plutusVersion,'v3');
 function get(name,purpose,params){
  const matches=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);
  assert.equal(matches.length,1,name);const v=matches[0];
  assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);
  assert.deepEqual((v.parameters??[]).map(x=>x.title),params);
  return v;
 }
 function apply(v,params){
  const code=mesh.applyParamsToScript(v.compiledCode,params);
  const hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));
  return {hash,...scriptByteMetrics(code,decode)};
 }
 const root=apply(get('root_auth_probe','spend',[]),[]);
 const capital=apply(get('capital_auth_probe','spend',[]),[]);
 const foreign=apply(get('foreign_auth_probe','mint',[]),[]);
 const p=get('identity_auth_probe','mint',['root_hash','capital_hash','seed']);
 const seedTx='01'.repeat(32);
 const p1=apply(p,[root.hash,capital.hash,con(0,[seedTx,0n])]);
 const p2=apply(p,[root.hash,capital.hash,con(0,[seedTx,1n])]);
 assert.equal(new Set([root,capital,foreign,p1,p2].map(x=>x.hash)).size,5);
 emit('AUTH IDENTIDADES',{blueprint_sha256:sha,root,capital,p1,p2,foreign,shared_custodies:true,seed_tx:seedTx,seed_indices:[0,1],custody_parameter_count:0,descriptor_replicated:false});
 emit('AUTH ALCANCE',{applied_hashes_verified:true,actual_script_execution:false,transactions_constructed:0,transactions_evaluated:0,ledger_phase1:false,architecture_selected:false,deployable:false});
}
try{main();}catch(e){emit('FAIL',{message:String(e?.message??e)});process.exitCode=1;}finally{emit('LECTURAS',{rest:{},mesh_chain_calls:0,signed:false,submitted:false,ledger_phase1:false});}
