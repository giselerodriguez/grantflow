// FIX-005B2A: medición de scripts aplicados, sin red, sin firma ni publicación.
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
assert.equal(settlement.hash,'8cd0e0991443dbc3767f07fe6942f43e692afa65438c6a156fdf91a4');
assert.equal(maintenance.hash,'4a0319877be0c6546bac4c9a43227fdabc84ba9abcb2fa46057de380');
const params=[con(0,[seed.txHash,0n]),agreementHash,settlement.hash,maintenance.hash];
const oldV=paired('project_dual_delegated_probe','mint','spend');
const nextV=paired('project_dual_lifecycle_probe','mint','spend');
assert.deepEqual(nextV.parameters.map(p=>p.title),['seed','agreement_hash','settlement_hash','maintenance_hash','manifest_hash']);
const old=applied(oldV,params),candidate=applied(nextV,[...params,manifestHash]);
assert.equal(old.hash,'44ecc0bcac565ba15411c50f2976b0acd8e24d991d61a63e9d1032d0');assert.equal(old.ledger_script_bytes,14470);
assert.notEqual(candidate.hash,old.hash);
const max=16384; // límite histórico C2R, no lectura actual de parámetros
const result={blueprint_sha256:sha,manifest_hash:manifestHash,old_core:old,candidate_core:candidate,settlement,maintenance,delta_core_bytes:candidate.ledger_script_bytes-old.ledger_script_bytes,historical_max_tx_size:max,raw_margin_bytes:max-candidate.ledger_script_bytes,raw_size_blocked:candidate.ledger_script_bytes>=max,publication_verified:false,genesis_transaction_evaluated:false,signed:false,submitted:false,ledger_phase1:false,deployable:false};
console.log('TAMANOS GENESIS '+JSON.stringify(result));
console.log(result.raw_size_blocked?'GENESIS BLOQUEO BRUTO MEDIDO':'GENESIS REQUIERE MEDIR PUBLICACION');
