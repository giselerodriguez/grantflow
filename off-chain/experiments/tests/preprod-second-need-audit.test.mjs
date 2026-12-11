import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vectors, chooseInterval, registryInsertion, audit } from '../lib/preprod-second-need-audit.mjs';
const fixture = JSON.parse(readFileSync(new URL('./preprod-second-need-audit.fixture.json', import.meta.url), 'utf8'));
const first = fixture.definition.obligationKey;
const second = '670219392709076eac7b3d6954f12841ae45c3ce5e4c21d1185d61b7f5fa5ea8';
function definition() {
    const d = structuredClone(fixture.definition);
    // Los enteros monetarios del JSON se recuperan como BigInt antes de comparar datums.
    for (const k of ['nextPred', 'nextNode'])
        d[k].fields[2] = BigInt(d[k].fields[2]);
    for (const i of [3, 7])
        d.nextNeed.fields[i] = BigInt(d.nextNeed.fields[i]);
    for (const i of [3, 6, 7])
        d.mintRedeemer.fields[0].fields[i] = BigInt(d.mintRedeemer.fields[0].fields[i]);
    return d;
}
const verify = (d = definition()) => audit(fixture.unsignedCbor, d, fixture.parameters, BigInt(fixture.fee), fixture.txHash);
test('Tres identidades históricas de P5-A', () => assert.deepEqual(vectors(fixture.definition.namespace, fixture.definition.name), fixture.definition.vectors));
test('Segunda obligación e inserción entre centinela y primera', () => {
    assert.equal(vectors(fixture.definition.namespace, 'EQUIPMENT-002').obligation.hash, second);
    assert.equal(chooseInterval(first, second), 'sentinel');
});
test('Inserción al final', () => assert.equal(chooseInterval(first, 'ff'.repeat(32)), 'tail'));
test('Rechaza clave repetida', () => assert.throws(() => chooseInterval(first, first), /duplicada/));
test('Rechaza clave inválida', () => assert.throws(() => chooseInterval(first, '01'), /inválida/));
test('Audita el CBOR histórico de P5-A', () => assert.equal(verify().estimatedSignedBytes, 1461));
test('Rechaza token del predecesor incorrecto', () => {
    const d = definition();
    d.predecessorName = d.nodeName;
    assert.throws(() => verify(d), /Token inesperado/);
});
test('Rechaza sucesor modificado', () => {
    const d = definition();
    d.nextPred.fields[1].fields[1].fields[0] = second;
    assert.throws(() => verify(d), /Datum distinto/);
});

test('Inserción intermedia conserva el sucesor anterior', () => {
    const { policyId, nodeName } = fixture.definition;
    const t = registryInsertion(policyId, first, nodeName, second);
    assert.equal(t.predecessorName, '5245474953545259');
    assert.deepEqual(t.nextPred.fields[1].fields, [
        { alternative: 1, fields: [] }, { alternative: 0, fields: [second] },
    ]);
    assert.deepEqual(t.nextNode.fields[1].fields, [
        { alternative: 0, fields: [second] }, { alternative: 0, fields: [first] },
    ]);
});
test('Inserción final conserva la identidad del predecesor', () => {
    const { policyId, nodeName } = fixture.definition;
    const last = 'ff'.repeat(32);
    const t = registryInsertion(policyId, first, nodeName, last);
    assert.equal(t.predecessorName, nodeName);
    assert.deepEqual(t.nextPred.fields[1].fields, [
        { alternative: 0, fields: [first] }, { alternative: 0, fields: [last] },
    ]);
    assert.deepEqual(t.nextNode.fields[1].fields, [
        { alternative: 0, fields: [last] }, { alternative: 1, fields: [] },
    ]);
});
