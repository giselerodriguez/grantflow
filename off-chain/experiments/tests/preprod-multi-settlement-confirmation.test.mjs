import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { blake2b } from '@noble/hashes/blake2b';
import { decode } from '../lib/preprod-cofunding-audit.mjs';
import { mergeSignatures, verifySigned } from '../lib/preprod-cofunding-signatures.mjs';
import { auditCandidate, expectedOutputs, reconcile } from '../lib/preprod-multi-settlement-confirmation.mjs';
const f = JSON.parse(readFileSync(new URL('./preprod-multi-settlement-confirmation.fixture.json',import.meta.url),'utf8'));
const {a,previous,first,registration,reference,split}=f;
const hash=(b,n)=>Buffer.from(blake2b(b,{dkLen:n})).toString('hex');
const byRef=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
function states(){
    const d=a.definition, out=expectedOutputs(a).map(o=>({...o,tx_hash:a.txHash}));
    return {wallet:[...a.before.wallet.filter(u=>!byRef(u,d.funding)),out[6]],project:[...a.before.project.filter(u=>![d.anchor,d.second,d.need,d.predecessor].some(r=>byRef(u,r))),...out.slice(0,5)],funderWallet:structuredClone(a.before.funderWallet),recipient:[...a.before.recipient,out[5]]};
}
function signatures(){
    const candidate=structuredClone(a), d=candidate.definition;
    const keys=[0,1].map(()=>generateKeyPairSync('ed25519'));
    const pubs=keys.map(k=>k.publicKey.export({type:'spki',format:'der'}).subarray(-32));
    const ids=pubs.map(p=>hash(p,28)), prefix='0ed9010282581c';
    const old=prefix+d.opener+'581c'+d.funder;
    assert.ok(candidate.unsignedCbor.includes(old));
    candidate.unsignedCbor=candidate.unsignedCbor.replace(old,prefix+ids[0]+'581c'+ids[1]);
    [d.opener,d.funder]=ids;
    candidate.txHash=hash(decode(candidate.unsignedCbor).bodyBytes,32);
    const parts=keys.map((k,i)=>'a100d9010281825820'+pubs[i].toString('hex')+'5840'+sign(null,Buffer.from(candidate.txHash,'hex'),k.privateKey).toString('hex'));
    return {candidate,parts};
}
test('Auditor reutilizado sobre candidato real P7-D',()=>assert.deepEqual(auditCandidate(a,previous,first,registration,reference,split),a.cborAudit));
test('Conciliación simulada de once estados y dos pagos',()=>assert.ok(Object.values(reconcile(a,states())).every(Boolean)));
test('Rechaza pago alterado',()=>{const s=states();s.recipient.at(-1).amount[0].quantity='11999999';assert.equal(reconcile(a,s).paymentsLive,false);});
test('Rechaza recibo previo ausente',()=>{const s=states();s.project=s.project.filter(u=>!byRef(u,first.roles.RECEIPT));assert.equal(reconcile(a,s).elevenStatesLive,false);});
test('Rechaza compromiso consumido aún presente',()=>{const s=states();s.project.push(a.before.project.find(u=>byRef(u,a.definition.anchor)));assert.equal(reconcile(a,s).elevenStatesLive,false);});
test('Rechaza colateral de A ausente',()=>{const s=states();s.wallet=s.wallet.filter(u=>!byRef(u,a.definition.collateral));assert.equal(reconcile(a,s).referenceAndCollateralPreserved,false);});
test('Rechaza modificación de fondos de B',()=>{const s=states();s.funderWallet.pop();assert.equal(reconcile(a,s).funderUnchanged,false);});
test('Dos firmas sintéticas, cuerpo y redeemers preservados',()=>{const {candidate,parts}=signatures();assert.equal(verifySigned(mergeSignatures(candidate,...parts),candidate).bytes,2815);});
test('Rechaza segunda firma ausente o repetida',()=>{const {candidate,parts}=signatures();assert.throws(()=>mergeSignatures(candidate,parts[0],parts[0]));});
test('Rechaza modificación del redeemer firmado',()=>{const {candidate,parts}=signatures();const s=mergeSignatures(candidate,...parts);const bad=s.replace('1a0029e493','1a0029e492');assert.notEqual(bad,s);assert.throws(()=>verifySigned(bad,candidate));});
