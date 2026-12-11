import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseRegistryInterval } from '../lib/preprod-registry-interval.mjs';
import { vectors } from '../lib/preprod-second-need-audit.mjs';
const f = JSON.parse(readFileSync(new URL('./preprod-registry-interval.fixture.json', import.meta.url), 'utf8'));
const ns = Buffer.from('GRANTFLOW-PREPROD').toString('hex');
const key = name => vectors(ns, name).obligation.hash;
const select = (k, project = f.project, identities = [f.firstKey, f.secondKey]) => chooseRegistryInterval(project, f.policyId, identities, k, f.scriptAddress);
const some = k => ({ alternative: 0, fields: [k] });
const none = { alternative: 1, fields: [] };
test('Tercera necesidad: precede a las dos anteriores', () => {
    const k = key('EQUIPMENT-003');
    assert.equal(k, '18cffd6c5894709e355339bf06ad5f75a563afa50a45bc3a03b31e2f78b35045');
    const t = select(k);
    assert.equal(t.interval, 'sentinel');
    assert.deepEqual(t.nextPred.fields[1].fields, [none, some(k)]);
    assert.deepEqual(t.nextNode.fields[1].fields, [some(k), some(f.secondKey)]);
});
test('Inserción interior: preserva sucesor', () => {
    const k = key('EQUIPMENT-004'), t = select(k);
    assert.equal(t.interval, 'interior');
    assert.equal(t.predecessorName, vectors(ns, 'EQUIPMENT-002').registry.hash);
    assert.deepEqual(t.nextPred.fields[1].fields, [some(f.secondKey), some(k)]);
    assert.deepEqual(t.nextNode.fields[1].fields, [some(k), some(f.firstKey)]);
});
test('Inserción al final', () => {
    const k = 'ff'.repeat(32), t = select(k);
    assert.equal(t.interval, 'tail');
    assert.equal(t.predecessorName, vectors(ns, 'EQUIPMENT-001').registry.hash);
    assert.deepEqual(t.nextNode.fields[1].fields, [some(k), none]);
});
test('Rechaza obligación duplicada', () => assert.throws(() => select(f.firstKey), /duplicada/));
test('Rechaza clave inválida', () => assert.throws(() => select('00'), /inválida/));
test('Rechaza NFT duplicado', () => assert.throws(() => select(key('EQUIPMENT-003'), [...f.project, f.project[0]]), /repetido/));
test('Rechaza nodo ausente', () => assert.throws(() => select(key('EQUIPMENT-003'), f.project.filter(u => !u.amount.some(a => a.unit === f.policyId + vectors(ns, 'EQUIPMENT-002').registry.hash))), /ausente/));
test('Rechaza enlace alterado', () => {
    const project = structuredClone(f.project);
    const u = project.find(u => u.amount.some(a => a.unit === f.policyId + '5245474953545259'));
    u.inline_datum = u.inline_datum.replace(f.secondKey, f.firstKey);
    assert.throws(() => select(key('EQUIPMENT-003'), project), /Enlace/);
});
