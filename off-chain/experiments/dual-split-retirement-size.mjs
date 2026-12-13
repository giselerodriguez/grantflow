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
const emit=(k,v)=>console.log(k+' '+JSON.stringify(v));
const summary=n=>JSON.parse(readFileSync(new URL(`../../spec/experiments/allocation/runs/GF-FIX-005B-ARCH-${n}-local-summary.json`,import.meta.url),'utf8'));
function main(){
 const [path,sha,...rest]=process.argv.slice(2);assert.ok(path&&sha&&rest.length===0);
 const b=summary('B3B3'),o=summary('OPT-03');
 assert.equal(b.status,'SPLIT_LIFECYCLE_SYNTHETIC_VALIDATED_COMMITMENT_ISSUANCE_PENDING');assert.equal(b.tests.passed,164);assert.equal(b.synthetic_transactions_validated,8);assert.equal(b.deployable,false);assert.equal(b.commitment_issuance_implemented,false);assert.equal(b.candidate_blueprint_sha256,'11c705796babd67a2413dfc543531190399cc774558e3830f8672b237171c413');assert.equal(o.candidate_blueprint_sha256,b.candidate_blueprint_sha256);assert.deepEqual(b.size.scripts,o.size.scripts);
 const raw=readFileSync(path);assert.equal(sha256(raw),sha);assert.notEqual(sha,b.candidate_blueprint_sha256);const bp=JSON.parse(raw);assert.equal(bp.preamble.plutusVersion,'v3');
 function get(n,p){const vs=bp.validators.filter(v=>v.title===`${n}.${n}.${p}`);assert.equal(vs.length,1);const v=vs[0];assert.equal(scriptHash(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
 function pair(n){const v=get(n,'withdraw'),w=get(n,'publish');assert.equal(v.compiledCode,w.compiledCode);assert.equal(v.hash,w.hash);return v;}
 function apply(v,params){const code=mesh.applyParamsToScript(v.compiledCode,params),hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,scriptHash(decode(code,true)));return {hash,...scriptByteMetrics(code,decode)};}
 const manifest=genesisManifest(),agreementHash=manifest.agreementHash,seed=manifest.seed.txHash,manifestHash=lifecycleManifestHash(manifest,blake);assert.equal(manifestHash,b.identities.manifest_hash);
 const s=apply(pair('settlement_dual_financial_probe'),[]),m=apply(pair('maintenance_dual_financial_probe'),[]);
 const issuance=apply(pair('issuance_dual_split_probe'),[]),capital=apply(pair('capital_dual_split_probe'),[]);
 const names=['issuance_hash','capital_hash','settlement_hash','maintenance_hash','seed','agreement_hash','manifest_hash'];
 function splitFamily(cn,pn){
  const c=get(cn,'spend'),p=get(pn,'mint');
  assert.deepEqual(c.parameters.map(x=>x.title),names);assert.deepEqual(p.parameters.map(x=>x.title),['custody',...names]);
  const common=[issuance.hash,capital.hash,s.hash,m.hash,con(0,[seed,0n]),agreementHash,manifestHash];
  const custody=apply(c,common),policy=apply(p,[custody.hash,...common]);
  return {policy,custody,issuance,capital,settlement:s,maintenance:m};
 }
 const baseRaw=readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-005B4B3-local-summary.json',import.meta.url));
 assert.equal(sha256(baseRaw),'4155b25963ebd65fe7ee8f1d636d9b191c8cd5c812a7855b8e142625adaceb01');
 const base=JSON.parse(baseRaw);
 assert.equal(base.status,'SPLIT_CAPITAL_INDEPENDENT_OPTIMIZED_SYNTHETIC_VALIDATED_SIZE_UNBLOCKED');
 assert.equal(base.candidate_blueprint_sha256,'5a943674322761005a04cf617c67e9c14b38c700f1021d509fa430c7f56acb55');
 assert.equal(base.identities.manifest_hash,manifestHash);
 assert.equal(base.deployable,false);
 assert.notEqual(sha,base.candidate_blueprint_sha256);
 const control=splitFamily('custody_dual_capital_split_opt_probe','identity_dual_capital_split_opt_probe');
 assert.deepEqual(control,base.size.scripts);
 const scripts=splitFamily('custody_dual_retirement_probe','identity_dual_retirement_probe');
 for(const role of ['issuance','capital','settlement','maintenance']) assert.deepEqual(scripts[role],control[role]);
 for(const role of ['policy','custody']) assert.notEqual(scripts[role].hash,control[role].hash);
 assert.equal(new Set(Object.values(scripts).map(x=>x.hash)).size,6);
 const raw_margins=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,16384-v.ledger_script_bytes]));
 const projected_publication_margins=Object.fromEntries(Object.entries(raw_margins).map(([k,v])=>[k,v-267]));
 const reserve_target_margins=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,14505-v.ledger_script_bytes]));
 const delta_ledger_bytes=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,v.ledger_script_bytes-control[k].ledger_script_bytes]));
 const aggregate_ledger_bytes=Object.values(scripts).reduce((a,v)=>a+v.ledger_script_bytes,0);
 const raw_blocked=Object.values(raw_margins).some(v=>v<=0),projected_blocked=Object.values(projected_publication_margins).some(v=>v<0);
 const l13_reference_script_bytes=scripts.policy.ledger_script_bytes+scripts.custody.ledger_script_bytes;
 emit('B4B4A IDENTIDADES',{blueprint_sha256:sha,...Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,v.hash])),manifest_hash:manifestHash});
 emit('B4B4A TAMANOS',{blueprint_sha256:sha,control_blueprint_sha256:base.candidate_blueprint_sha256,control_summary_sha256:sha256(baseRaw),control,scripts,raw_margins,projected_publication_margins,reserve_target_margins,delta_ledger_bytes,aggregate_ledger_bytes,aggregate_delta_vs_b4b3:aggregate_ledger_bytes-base.size.aggregate_ledger_bytes,l13_reference_script_bytes,raw_blocked,projected_blocked,publication_verified:false,architecture_selected:false,deployable:false});
 if(raw_blocked||projected_blocked) process.exitCode=2;
}
try{main();}catch(e){emit('FAIL',{message:String(e?.message??e)});process.exitCode=1;}finally{emit('LECTURAS',{rest:{},mesh_chain_calls:0,signed:false,submitted:false,ledger_phase1:false});}
