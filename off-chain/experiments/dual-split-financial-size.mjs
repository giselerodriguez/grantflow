// ARCH-B2: size measurement of the five applied financial programs.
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
const issuance=applied(paired('issuance_dual_split_probe','withdraw','publish'),[]);
const oldC=applied(get('custody_dual_split_probe','spend'),[issuance.hash,con(0,[seed.txHash,0n]),agreementHash,manifestHash]);
const oldP=applied(get('identity_dual_split_probe','mint'),[oldC.hash,issuance.hash,con(0,[seed.txHash,0n]),agreementHash,manifestHash]);
const baseline={policy:oldP,custody:oldC,issuance};
const expected={policy:['d0b848bec1b62df40793f704df238a2111ce0d22a77e2899db1923f1',7932],custody:['8285383d97f8293ed5e4f71882e528d031df718686c25f8d5413d85e',8248],issuance:['83932756ad6613a31a7654e4f0131ec4d52080a9a1dad158b5a7ea56',14184]};
for(const [k,[h,n]] of Object.entries(expected)){assert.equal(baseline[k].hash,h,k);assert.equal(baseline[k].ledger_script_bytes,n,k);}
assert.equal(manifestHash,'d6cb060b67eaebb1b77e3f39571c9e66ffa82b0e263a16a47448edd6531d1a6a');
const settlement=applied(paired('settlement_dual_financial_probe','withdraw','publish'),[]);
const maintenance=applied(paired('maintenance_dual_financial_probe','withdraw','publish'),[]);
const cV=get('custody_dual_financial_probe','spend');
const pV=get('identity_dual_financial_probe','mint');
assert.deepEqual(cV.parameters.map(p=>p.title),['issuance_hash','settlement_hash','maintenance_hash','seed','agreement_hash','manifest_hash']);
assert.deepEqual(pV.parameters.map(p=>p.title),['custody',...cV.parameters.map(p=>p.title)]);
const common=[issuance.hash,settlement.hash,maintenance.hash,con(0,[seed.txHash,0n]),agreementHash,manifestHash];
const custody=applied(cV,common);
const policy=applied(pV,[custody.hash,...common]);
const scripts={policy,custody,issuance,settlement,maintenance};
assert.equal(new Set(Object.values(scripts).map(s=>s.hash)).size,5);
function referenceFee(n){assert.ok(Number.isSafeInteger(n)&&n>=0);let left=BigInt(n),num=15n,den=1n,totalNum=0n,totalDen=1n;while(left>0n){const chunk=left>25600n?25600n:left;totalNum=totalNum*den+chunk*num*totalDen;totalDen*=den;num*=6n;den*=5n;left-=chunk;}return Number(totalNum/totalDen);}
const routes={genesis:[policy,issuance],issue:[policy,custody,issuance],phase:[custody],extinguish:[policy,custody],refund:[custody],commitment_topup:[custody],state_topup:[custody,maintenance],settlement:[policy,custody,settlement]};
const reference_projections=Object.fromEntries(Object.entries(routes).map(([k,v])=>{const n=v.reduce((a,s)=>a+s.ledger_script_bytes,0);return [k,{ledger_bytes:n,historical_reference_fee_lovelace:referenceFee(n)}];}));
const raw_margins=Object.fromEntries(Object.entries(scripts).map(([k,s])=>[k,16384-s.ledger_script_bytes]));
const projected_publication_margins=Object.fromEntries(Object.entries(raw_margins).map(([k,n])=>[k,n-267]));
const raw_size_blocked=Object.values(raw_margins).some(n=>n<=0);
console.log('ARQUITECTURA B FINANCIERA '+JSON.stringify({blueprint_sha256:sha,manifest_hash:manifestHash,baseline_b1:baseline,scripts,raw_margins,projected_publication_margins,aggregate_ledger_bytes:Object.values(scripts).reduce((a,s)=>a+s.ledger_script_bytes,0),parameter_order:['issuance','settlement','maintenance','custody','policy'],reference_projections,scope:'b1_plus_historical_financial_routes_and_registry_topup',raw_size_blocked,publication_verified:false,transaction_evaluated:false,commitment_issuance_implemented:false,nonempty_retirement_implemented:false,architecture_selected:false,signed:false,submitted:false,ledger_phase1:false,deployable:false}));
console.log(raw_size_blocked?'ARCH B FINANCIERA BLOQUEO BRUTO MEDIDO':'ARCH B FINANCIERA REQUIERE MEDIR PUBLICACION Y TRANSACCIONES');
