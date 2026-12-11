import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit, vector } from '../lib/preprod-cofunding-audit.mjs';

// Fixture estructural sintético, NO evaluado por Plutus ni apto para envío.
const f = JSON.parse(readFileSync(new URL('./preprod-cofunding-audit.fixture.json', import.meta.url), 'utf8'));
const verify = (definition = f.definition) => audit(f.tx, definition, f.params, BigInt(f.fee), f.hash);
test('Identidad y estructura de dos autoridades', () => {
  assert.equal(vector(f.definition.root).hash, f.definition.commitmentId);
  assert.equal(verify().estimatedSignedBytes, f.tx.length / 2 + 207);
});
for (const [name, change] of [
  ['Autoridades iguales', { funder: f.definition.opener }],
  ['Opener incorrecto', { opener: '00'.repeat(28) }],
  ['Referencia incorrecta', { reference: { ...f.definition.reference, outputIndex: 1 } }],
  ['NFT incorrecto', { commitmentId: '00'.repeat(32) }],
]) {
  test(name, () => assert.throws(() => verify({ ...f.definition, ...change })));
}
