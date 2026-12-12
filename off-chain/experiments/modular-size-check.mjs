// Sólo compilación/medición; sin provider, firmas ni envío.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as mesh from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';
import { decode } from './lib/preprod-cofunding-audit.mjs';
import { linkedContext, con } from '../coordination/linked-settlement-builder.mjs';

const path = process.argv[2];
const expected = process.argv[3];
assert.ok(path && /^[0-9a-f]{64}$/.test(expected ?? ''), 'Uso: node experiments/modular-size-check.mjs BLUEPRINT SHA256');
const blueprintBytes = readFileSync(path);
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
const specialist = get('settlement_modular_probe.settlement_modular_probe.withdraw');
const publish = get('settlement_modular_probe.settlement_modular_probe.publish');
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
console.log('PASS hash especialista: CIP-57, BLAKE2b-224 y Mesh coinciden');
const core = get('project_modular_probe.project_modular_probe.mint');
const spend = get('project_modular_probe.project_modular_probe.spend');
assert.equal(core.compiledCode, spend.compiledCode);
assert.equal(core.hash, spend.hash);
assert.deepEqual(core.parameters.map(p => p.title), ['seed', 'opener', 'agreement_hash', 'settlement_hash']);
const seed = {txHash: (100).toString(16).padStart(64, '0'), outputIndex: 0};
const opener = '11'.repeat(28), agreementHash = '55'.repeat(32);
const coreCode = mesh.applyParamsToScript(core.compiledCode, [con(0, [seed.txHash, 0n]), opener, agreementHash, specialistHash]);
const coreHash = mesh.resolveScriptHash(coreCode, 'V3');
const original = linkedContext({blueprintBytes, expectedBlueprintSha256: expected, seed, opener, agreementHash}, mesh);
const max = 16384; // Preprod epoch 331, evidencia aportada por la usuaria.
const describe = (code, hash) => ({bytes: code.length / 2, hash, remaining_raw_bytes: max - code.length / 2});
console.log(JSON.stringify({blueprint_sha256: expected, reference_max_tx_size: max,
  original: describe(original.script.code, original.policy),
  modular_core: describe(coreCode, coreHash),
  settlement_specialist: describe(specialistCode, specialistHash)}, null, 2));
console.log('Sólo tamaños brutos; no prueba publicación ni ejecución sobre ledger. SIN ENVÍO.');
