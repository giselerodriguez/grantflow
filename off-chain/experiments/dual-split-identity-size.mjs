// ARCH-B1: applied identities (I -> C -> P) and physical sizes of actual enabled routes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {scriptByteMetrics} from './lib/modular-profile.mjs';
import {con} from '../coordination/linked-settlement-builder.mjs';
import {lifecycleManifestHash} from '../coordination/dual-lifecycle-identity.mjs';
const [path,sha,...extra]=process.argv.slice(2);
assert.ok(path&&sha&&extra.length===0);
const raw=readFileSync(path);
assert.equal(createHash('sha256').update(raw).digest('hex'),sha);
const bp=JSON.parse(raw);
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const hashScript=b=>Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),b]),{dkLen:28})).toString('hex');
function get(name,purpose){const found=bp.validators.filter(v=>v.title===`${name}.${name}.${purpose}`);assert.equal(found.length,1);const v=found[0];assert.equal(hashScript(Buffer.from(v.compiledCode,'hex')),v.hash);return v;}
function paired(name,a,b){const x=get(name,a),y=get(name,b);assert.equal(x.compiledCode,y.compiledCode);assert.equal(x.hash,y.hash);return x;}
function applied(v,params){const code=mesh.applyParamsToScript(v.compiledCode,params);const hash=mesh.resolveScriptHash(code,'V3');assert.equal(hash,hashScript(decode(code,true)));return {hash,...scriptByteMetrics(code,decode)};}
const seed={txHash:'64'.padStart(64,'0'),outputIndex:0};
const agreementHash='55'.repeat(32);
const m={version:1n,seed,agreementHash,opener:'bb'.repeat(28),agreementIssuer:'ee'.repeat(28),needIssuer:'ee'.repeat(28),agreementReviser:'ee'.repeat(28),authorizationAuthority:'ee'.repeat(28),rateAuthority:'ee'.repeat(28),earlyCloser:null};
const manifestHash=lifecycleManifestHash(m,blake);
const settlement=applied(paired('settlement_dual_owned_compact_probe','withdraw','publish'),[]);
const maintenance=applied(paired('maintenance_dual_probe','withdraw','publish'),[]);
const oldIssuance=applied(paired('issuance_dual_arch_probe','withdraw','publish'),[]);
const oldParams=[con(0,[seed.txHash,0n]),agreementHash,settlement.hash,maintenance.hash,oldIssuance.hash,manifestHash];
const old={core:applied(paired('project_dual_arch_a_probe','mint','spend'),oldParams),mint:applied(get('project_dual_arch_mint_slice','mint'),oldParams),spend:applied(get('project_dual_arch_spend_slice','spend'),oldParams),issuance:oldIssuance};
const oldExpected={core:['35d2026379a534d1360e30a0da75631ecf74dacae3bcc40bf0337d86',16364],mint:['14d35a205924a51a70351ee9561795139c298ee2928135ca7cf0e0c4',10577],spend:['8b367c417db7d9c652cded4add63860f4331d7bbf51d52eb6672fb4f',11015],issuance:['5efd1c2fd4e9824e2c5ed5735ad9263d1d84ab1a0cb52c1931697097',14148]};
for(const [k,[h,n]] of Object.entries(oldExpected)){assert.equal(old[k].hash,h,k);assert.equal(old[k].ledger_script_bytes,n,k);}
assert.equal(settlement.hash,'8cd0e0991443dbc3767f07fe6942f43e692afa65438c6a156fdf91a4');
assert.equal(maintenance.hash,'4a0319877be0c6546bac4c9a43227fdabc84ba9abcb2fa46057de380');
const issuance=applied(paired('issuance_dual_split_probe','withdraw','publish'),[]);
const cV=get('custody_dual_split_probe','spend');
assert.deepEqual(cV.parameters.map(p=>p.title),['issuance_hash','seed','agreement_hash','manifest_hash']);
const cParams=[issuance.hash,con(0,[seed.txHash,0n]),agreementHash,manifestHash];
const custody=applied(cV,cParams);
const pV=get('identity_dual_split_probe','mint');
assert.deepEqual(pV.parameters.map(p=>p.title),['custody','issuance_hash','seed','agreement_hash','manifest_hash']);
const policy=applied(pV,[custody.hash,...cParams]);
const scripts={policy,custody,issuance};
assert.equal(new Set(Object.values(scripts).map(s=>s.hash)).size,3);
assert.equal(manifestHash,'d6cb060b67eaebb1b77e3f39571c9e66ffa82b0e263a16a47448edd6531d1a6a');
// Different manifest commitments must change C and P; not a substitute for validation.
const otherC=applied(cV,[...cParams.slice(0,3),'77'.repeat(32)]);
const otherP=applied(pV,[otherC.hash,...cParams.slice(0,3),'77'.repeat(32)]);
assert.notEqual(otherC.hash,custody.hash);assert.notEqual(otherP.hash,policy.hash);
const raw_margins=Object.fromEntries(Object.entries(scripts).map(([k,s])=>[k,16384-s.ledger_script_bytes]));
const blocked=Object.values(raw_margins).some(n=>n<=0);
function referenceFee(n){assert.ok(Number.isSafeInteger(n)&&n>=0);let left=BigInt(n),num=15n,den=1n,totalNum=0n,totalDen=1n;while(left>0n){const chunk=left>25600n?25600n:left;totalNum=totalNum*den+chunk*num*totalDen;totalDen*=den;num*=6n;den*=5n;left-=chunk;}return Number(totalNum/totalDen);}
const routes={genesis:[policy,issuance],issue:[policy,custody,issuance],phase:[custody],extinguish:[policy,custody]};
const references=Object.fromEntries(Object.entries(routes).map(([k,v])=>{const n=v.reduce((a,s)=>a+s.ledger_script_bytes,0);return [k,{ledger_bytes:n,historical_reference_fee_lovelace:referenceFee(n)}];}));
console.log('ARQUITECTURA B IDENTIDAD '+JSON.stringify({blueprint_sha256:sha,manifest_hash:manifestHash,old_diagnostics:old,scripts,raw_margins,aggregate_ledger_bytes:Object.values(scripts).reduce((a,s)=>a+s.ledger_script_bytes,0),parameter_order:['issuance','custody','policy'],distinct_policy_custody:true,other_manifest:{custody:otherC.hash,policy:otherP.hash},reference_projections:references,scope:'genesis_issue_objective_close_empty_extinction_only',historical_max_tx_size:16384,raw_size_blocked:blocked,publication_verified:false,transaction_evaluated:false,settlement_ported:false,maintenance_ported:false,commitment_refund_ported:false,nonempty_retirement_implemented:false,alternative_b_implemented:false,architecture_selected:false,signed:false,submitted:false,ledger_phase1:false,deployable:false}));
console.log(blocked?'ARCH B IDENTIDAD BLOQUEO BRUTO MEDIDO':'ARCH B IDENTIDAD REQUIERE MEDIR PUBLICACION Y TRANSACCIONES');
