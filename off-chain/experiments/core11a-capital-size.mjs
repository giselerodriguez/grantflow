// Diagnostic only: no provider, no transaction creation, no submission.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {genesisManifest} from './lib/dual-lifecycle-genesis-fixture.mjs';
import {lifecycleManifestHash} from '../coordination/dual-lifecycle-identity.mjs';
const sha256=b=>createHash('sha256').update(b).digest('hex');
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const scriptHash=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
const emit=(name,obj)=>console.log(name+' '+JSON.stringify(obj));
function main(){
 const [path,sha,...rest]=process.argv.slice(2);assert.ok(path&&sha&&rest.length===0);
 const raw=readFileSync(path);assert.equal(sha256(raw),sha);const bp=JSON.parse(raw);assert.equal(bp.preamble.plutusVersion,'v3');
 function get(n,p){const vs=bp.validators.filter(v=>v.title===`${n}.${n}.${p}`);assert.equal(vs.length,1,`missing ${n}.${p}`);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(n){const v=get(n,'withdraw'),w=get(n,'publish');assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params){assert.equal(v.parameters?.length??0,params.length);const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));return {hash,...scriptByteMetrics(code,decode)};}
 const manifest=genesisManifest(),manifestHash=lifecycleManifestHash(manifest,blake);
 const issuance=apply(pair('issuance_dual_split_probe'),[]),capital=apply(pair('core11a_capital_probe'),[]);
 const c=get('core11a_custody_probe','spend'),p=get('core11a_policy_probe','mint');
 const names=['issuance_hash','capital_hash','seed','agreement_hash','manifest_hash'];assert.deepEqual(c.parameters.map(x=>x.title),names);assert.deepEqual(p.parameters.map(x=>x.title),['custody',...names]);
 const common=[issuance.hash,capital.hash,con(0,[manifest.seed.txHash,BigInt(manifest.seed.outputIndex)]),manifest.agreementHash,manifestHash];
 const custody=apply(c,common),policy=apply(p,[custody.hash,...common]);
 const scripts={policy,custody,issuance,capital};assert.equal(new Set(Object.values(scripts).map(x=>x.hash)).size,4);
 const raw_margins=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,16384-v.ledger_script_bytes]));
 const projected_publication_margins=Object.fromEntries(Object.entries(raw_margins).map(([k,v])=>[k,v-267]));
 const diagnostic_reserve_margins=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,14505-v.ledger_script_bytes]));
 const raw_blocked=Object.values(raw_margins).some(v=>v<=0),projected_blocked=Object.values(projected_publication_margins).some(v=>v<0);
 emit('11A IDENTIDADES',{blueprint_sha256:sha,manifest_hash:manifestHash,...Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,v.hash]))});
 emit('11A TAMANOS',{scripts,raw_margins,projected_publication_margins,diagnostic_reserve_margins,raw_blocked,projected_blocked,reference_script_bytes:{genesis:policy.ledger_script_bytes+issuance.ledger_script_bytes,issue:policy.ledger_script_bytes+custody.ledger_script_bytes+issuance.ledger_script_bytes,create:policy.ledger_script_bytes+custody.ledger_script_bytes+capital.ledger_script_bytes,expand:custody.ledger_script_bytes+capital.ledger_script_bytes},historical_max_tx_size:16384,historical_projection_overhead:267,publication_verified:false,architecture_selected:false,deployable:false});
 if(raw_blocked||projected_blocked)process.exitCode=2;
}
try{main();}catch(e){emit('FAIL',{message:String(e?.message??e)});process.exitCode=1;}finally{emit('LECTURAS',{rest:{},mesh_chain_calls:0,signed:false,submitted:false,ledger_phase1:false});}
