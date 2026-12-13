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
 function family(i,cn,pn){const c=get(cn,'spend'),p=get(pn,'mint');assert.deepEqual(c.parameters.map(x=>x.title),['issuance_hash','settlement_hash','maintenance_hash','seed','agreement_hash','manifest_hash']);assert.deepEqual(p.parameters.map(x=>x.title),['custody',...c.parameters.map(x=>x.title)]);const common=[i.hash,s.hash,m.hash,con(0,[seed,0n]),agreementHash,manifestHash];const custody=apply(c,common),policy=apply(p,[custody.hash,...common]);return {policy,custody,issuance:i,settlement:s,maintenance:m};}
 const baselineRaw=readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-005B4A-local-summary.json',import.meta.url));
 assert.equal(sha256(baselineRaw),'17caf02c06f0c3f12bd6d47ac1fd82ba649e20b3b38e8515ce0da44420634b3e');
 const baseline=JSON.parse(baselineRaw);assert.equal(baseline.status,'SPLIT_CAPITAL_FUNCTIONAL_VALIDATED_PUBLICATION_BLOCKED');assert.equal(baseline.candidate_blueprint_sha256,'3c327db0977c1831c0619272a23f1796af42d676dc028c2194e012416611ec56');
 const previous=family(apply(pair('issuance_dual_split_probe'),[]),'custody_dual_opt3_probe','identity_dual_opt3_probe');assert.deepEqual(previous,o.size.scripts);
 const i=apply(pair('issuance_dual_capital_probe'),[]);
 const control=family(i,'custody_dual_capital_probe','identity_dual_capital_probe');assert.deepEqual(control,baseline.size.scripts);
 const optRaw=readFileSync(new URL('../../spec/experiments/allocation/runs/GF-FIX-005B4B1-local-summary.json',import.meta.url));
 assert.equal(sha256(optRaw),'8ddbf6e31996abff2518cf8ac32f97fa3d8284c11858eec571d8a2fb6350e534');
 const opt=JSON.parse(optRaw);assert.equal(opt.status,'SPLIT_CAPITAL_COMPOSITION_OPTIMIZED_PUBLICATION_BLOCKED');
 const optimized=family(i,'custody_dual_capital_opt_probe','identity_dual_capital_opt_probe');assert.deepEqual(optimized,opt.size.scripts);assert.deepEqual(opt.size.control,control);
 const issuance=previous.issuance,capital=apply(pair('capital_dual_split_probe'),[]);
 const cn=get('custody_dual_capital_split_probe','spend'),pn=get('identity_dual_capital_split_probe','mint');
 const names=['issuance_hash','capital_hash','settlement_hash','maintenance_hash','seed','agreement_hash','manifest_hash'];
 assert.deepEqual(cn.parameters.map(x=>x.title),names);assert.deepEqual(pn.parameters.map(x=>x.title),['custody',...names]);
 const common=[issuance.hash,capital.hash,s.hash,m.hash,con(0,[seed,0n]),agreementHash,manifestHash];
 const custody=apply(cn,common),policy=apply(pn,[custody.hash,...common]);
 const scripts={policy,custody,issuance,capital,settlement:s,maintenance:m};
 assert.equal(new Set(Object.values(scripts).map(x=>x.hash)).size,6);
 for(const role of ['policy','custody'])assert.notEqual(scripts[role].hash,control[role].hash);
 for(const role of ['settlement','maintenance'])assert.deepEqual(scripts[role],control[role]);
 assert.equal(manifestHash,baseline.identities.manifest_hash);assert.equal(manifestHash,opt.identities.manifest_hash);
 const raw_margins=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,16384-v.ledger_script_bytes]));
 const projected_publication_margins=Object.fromEntries(Object.entries(raw_margins).map(([k,v])=>[k,v-267]));
 const reserve_target_margins=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,14505-v.ledger_script_bytes]));
 const delta_ledger_bytes=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,v.ledger_script_bytes-(control[k]?.ledger_script_bytes??0)]));
 const marginal_vs_opt03=Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,v.ledger_script_bytes-(previous[k]?.ledger_script_bytes??0)]));
 const aggregate_ledger_bytes=Object.values(scripts).reduce((a,v)=>a+v.ledger_script_bytes,0);
 const raw_blocked=Object.values(raw_margins).some(v=>v<=0),projected_blocked=Object.values(projected_publication_margins).some(v=>v<0);
 const l04_reference_script_bytes=['policy','custody','capital'].reduce((a,k)=>a+scripts[k].ledger_script_bytes,0);
 const l04_control_reference_script_bytes=['policy','custody','issuance'].reduce((a,k)=>a+control[k].ledger_script_bytes,0);
 emit('B4B2 IDENTIDADES',{blueprint_sha256:sha,...Object.fromEntries(Object.entries(scripts).map(([k,v])=>[k,v.hash])),manifest_hash:manifestHash});
 emit('B4B2 TAMANOS',{blueprint_sha256:sha,control_blueprint_sha256:baseline.candidate_blueprint_sha256,optimized_control_blueprint_sha256:opt.candidate_blueprint_sha256,control,optimized_control:optimized,scripts,raw_margins,projected_publication_margins,reserve_target_margins,delta_ledger_bytes,marginal_vs_opt03,aggregate_ledger_bytes,aggregate_delta_vs_b4a:aggregate_ledger_bytes-Object.values(control).reduce((a,v)=>a+v.ledger_script_bytes,0),l04_reference_script_bytes,l04_control_reference_script_bytes,raw_blocked,projected_blocked,publication_verified:false,architecture_selected:false,deployable:false});
 if(raw_blocked||projected_blocked)process.exitCode=2;
}
try{main();}catch(e){emit('FAIL',{message:String(e?.message??e)});process.exitCode=1;}finally{emit('LECTURAS',{rest:{},mesh_chain_calls:0,signed:false,submitted:false,ledger_phase1:false});}
