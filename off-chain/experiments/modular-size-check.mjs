// Sólo compilación/medición; sin provider, firmas ni envío.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as mesh from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';
import { decode } from './lib/preprod-cofunding-audit.mjs';
import { linkedContext, con } from '../coordination/linked-settlement-builder.mjs';
import {modularProfile, modularProfileFromArgs, scriptByteMetrics} from './lib/modular-profile.mjs';

export function modularScripts(blueprintBytes, expected, profile = "nominal") {
const {dual, core: coreName, specialist: specialistName} = modularProfile(profile);
assert.match(expected ?? '', /^[0-9a-f]{64}$/);
assert.equal(createHash('sha256').update(blueprintBytes).digest('hex'), expected);
const blueprint = JSON.parse(blueprintBytes.toString('utf8'));
assert.equal(blueprint.preamble.plutusVersion, 'v3');
const get = title => {
  const found = blueprint.validators.filter(v => v.title === title);
  assert.equal(found.length, 1, title);
  const v = found[0];
  assert.match(v.compiledCode, /^(?:[0-9a-f]{2})+$/);
  assert.match(v.hash, /^[0-9a-f]{56}$/);
  return v;
};
const specialist = get(`${specialistName}.${specialistName}.withdraw`);
const publish = get(`${specialistName}.${specialistName}.publish`);
assert.equal(specialist.compiledCode, publish.compiledCode);
assert.equal(specialist.hash, publish.hash);
assert.equal(specialist.parameters?.length ?? 0, 0);
// CIP-57 contains the ledger script bytes, encoded once as CBOR.
// Mesh's script API expects its transport envelope, even for zero parameters.
const ledgerBytes = Buffer.from(specialist.compiledCode, 'hex');
const independentHash = Buffer.from(blake2b(
  Buffer.concat([Buffer.from([3]), ledgerBytes]), { dkLen: 28 }
)).toString('hex');
assert.equal(independentHash, specialist.hash, 'Hash especialista CIP-57/BLAKE2b-224');
const specialistCode = mesh.applyParamsToScript(specialist.compiledCode, []);
const payload = decode(specialistCode, true);
assert.ok(Buffer.isBuffer(payload), 'Se esperaba envoltorio CBOR de Mesh');
assert.deepEqual(payload, ledgerBytes, 'La normalización sin parámetros cambió el script');
const specialistHash = mesh.resolveScriptHash(specialistCode, 'V3');
assert.equal(specialistHash, independentHash, 'Hash especialista CIP-57/Mesh');
const core = get(`${coreName}.${coreName}.mint`);
const spend = get(`${coreName}.${coreName}.spend`);
assert.equal(core.compiledCode, spend.compiledCode);
assert.equal(core.hash, spend.hash);
assert.deepEqual(core.parameters.map(p => p.title), dual ? ['seed', 'agreement_hash', 'settlement_hash'] : ['seed', 'opener', 'agreement_hash', 'settlement_hash']);
const seed = {txHash: (100).toString(16).padStart(64, '0'), outputIndex: 0};
const opener = '11'.repeat(28), agreementHash = '55'.repeat(32);
const params = dual ? [con(0, [seed.txHash, 0n]), agreementHash, specialistHash] : [con(0, [seed.txHash, 0n]), opener, agreementHash, specialistHash];
const coreCode = mesh.applyParamsToScript(core.compiledCode, params);
const coreHash = mesh.resolveScriptHash(coreCode, 'V3');
const corePayload = decode(coreCode, true);
assert.ok(Buffer.isBuffer(corePayload), 'Envoltorio CBOR Core');
assert.equal(coreHash, Buffer.from(blake2b(Buffer.concat([Buffer.from([3]),corePayload]), {dkLen:28})).toString('hex'), 'Hash Core independiente');
const original = dual ? null : linkedContext({blueprintBytes, expectedBlueprintSha256: expected, seed, opener, agreementHash}, mesh);
return {blueprintSha256: expected, ...(original ? {original: {script: original.script, hash: original.policy}} : {}),
  core: {script: {code: coreCode, version: 'V3'}, hash: coreHash},
  specialist: {script: {code: specialistCode, version: 'V3'}, hash: specialistHash}};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
const [path, expected, ...rest] = process.argv.slice(2);
assert.ok(path && expected, 'Uso: node experiments/modular-size-check.mjs BLUEPRINT SHA256 [--dual|--dual-split|--dual-context|--dual-payment|--dual-lean|--dual-budget-once|--dual-budget-grouped|--dual-budget-fused|--dual-budget-resolved|--dual-budget-paired|--dual-budget-payment-runs]');
const profile = modularProfileFromArgs(rest);
const {original, core, specialist} = modularScripts(readFileSync(path), expected, profile);
console.log('PASS hash especialista: CIP-57, BLAKE2b-224 y Mesh coinciden');
const max = 16384;
const describe = ({script, hash}) => ({bytes: script.code.length / 2, ...scriptByteMetrics(script.code, decode), hash, remaining_raw_bytes: max - script.code.length / 2});
console.log(JSON.stringify({blueprint_sha256: expected, profile, reference_max_tx_size: max,
  ...(original ? {original: describe(original)} : {}), modular_core: describe(core), settlement_specialist: describe(specialist)}, null, 2));
console.log('Sólo tamaños brutos; no prueba publicación ni ejecución sobre ledger. SIN ENVÍO.');
}
