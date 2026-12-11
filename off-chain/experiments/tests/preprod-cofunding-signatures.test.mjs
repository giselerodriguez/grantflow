import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { blake2b } from '@noble/hashes/blake2b';
import { decode } from '../lib/preprod-cofunding-audit.mjs';
import { mergeSignatures, verifySigned } from '../lib/preprod-cofunding-signatures.mjs';

const hash = (b, n) => Buffer.from(blake2b(b, { dkLen:n })).toString('hex');
const original = JSON.parse(readFileSync(new URL('../../../spec/experiments/cardano/runs/preprod-cofunding-evaluation-2026-12-11T16-13-40-095Z.json', import.meta.url), 'utf8'));
function fixture() {
    const candidate = structuredClone(original);
    const keys = [0,1].map(() => generateKeyPairSync('ed25519'));
    const pubs = keys.map(k => k.publicKey.export({type:'spki',format:'der'}).subarray(-32));
    const ids = pubs.map(p => hash(p,28));
    const d = candidate.definition;
    const prefix = '0ed9010282581c';
    const old = prefix+d.opener+'581c'+d.funder;
    assert.ok(candidate.unsignedCbor.includes(old));
    candidate.unsignedCbor = candidate.unsignedCbor.replace(old,prefix+ids[0]+'581c'+ids[1]);
    [d.opener,d.funder] = ids;
    candidate.txHash = hash(decode(candidate.unsignedCbor).bodyBytes,32);
    const partials = keys.map((k,i) => 'a100d9010281825820'+pubs[i].toString('hex')+'5840'+sign(null,Buffer.from(candidate.txHash,'hex'),k.privateKey).toString('hex'));
    return {candidate,partials};
}
test('Dos firmas válidas, cuerpo y redeemers intactos', () => {
    const {candidate,partials} = fixture();
    const signed = mergeSignatures(candidate,...partials);
    assert.equal(verifySigned(signed,candidate).bytes,1220);
});
test('Rechaza firma repetida', () => { const {candidate,partials} = fixture(); assert.throws(() => mergeSignatures(candidate,partials[0],partials[0])); });
test('Rechaza autoridad intercambiada', () => { const {candidate,partials} = fixture(); assert.throws(() => mergeSignatures(candidate,partials[1],partials[0])); });
test('Rechaza firma alterada', () => { const {candidate,partials} = fixture(); const x=partials[1]; assert.throws(() => mergeSignatures(candidate,partials[0],x.slice(0,-2)+(x.endsWith('00')?'01':'00'))); });
test('Rechaza cuerpo modificado', () => { const {candidate,partials} = fixture(); const signed=mergeSignatures(candidate,...partials); const bad=structuredClone(candidate); bad.txHash='00'.repeat(32); assert.throws(() => verifySigned(signed,bad)); });
test('Rechaza redeemer modificado', () => { const {candidate,partials} = fixture(); const signed=mergeSignatures(candidate,...partials); const bad=signed.replace('1a000239b9','1a000239b8'); assert.notEqual(bad,signed); assert.throws(() => verifySigned(bad,candidate)); });
