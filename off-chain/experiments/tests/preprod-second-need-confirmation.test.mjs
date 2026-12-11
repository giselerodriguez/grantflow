import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifySigned, expectedOutputs, reconcile } from '../lib/preprod-second-need-confirmation.mjs';
import { audit } from '../lib/preprod-second-need-audit.mjs';
const {candidate:a,historical,signedHistorical} = JSON.parse(readFileSync(new URL('./preprod-second-need-confirmation.fixture.json',import.meta.url)));
const flip = (hex,offset) => {const b=Buffer.from(hex,'hex');b[offset]^=1;return b.toString('hex');};
const offset = 1+historical.cborAudit.bodyHex.length/2;
function simulated() {
    const d=a.definition;
    const keep=(us,r)=>us.filter(u=>u.tx_hash!==r.txHash||u.output_index!==r.outputIndex);
    const outs=expectedOutputs(a).map(o=>({...o,tx_hash:a.txHash}));
    return {wallet:[...keep(a.before.wallet,d.funding),outs[3]],project:[...keep(a.before.project,d.predecessor),...outs.slice(0,3)],funderWallet:structuredClone(a.before.funderWallet),recipient:structuredClone(a.before.recipient)};
}
test('Firma histórica real, cuerpo y redeemers intactos',()=>assert.equal(verifySigned(signedHistorical,historical).bytes,1461));
test('Rechaza firma alterada',()=>assert.throws(()=>verifySigned(flip(signedHistorical,offset+50),historical)));
test('Rechaza cuerpo alterado',()=>assert.throws(()=>verifySigned(flip(signedHistorical,25),historical)));
test('Rechaza redeemer alterado',()=>assert.throws(()=>verifySigned(flip(signedHistorical,Buffer.from(signedHistorical,'hex').length-8),historical)));
test('Auditor reutilizado acepta candidato real P7-C-A',()=>{
    const d=structuredClone(a.definition);
    for(const [obj,indices] of [[d.nextPred,[2]],[d.nextNode,[2]],[d.nextNeed,[3,4,7]],[d.mintRedeemer.fields[0],[3,6,7]]]) for(const i of indices)obj.fields[i]=BigInt(obj.fields[i]);
    assert.deepEqual(audit(a.unsignedCbor,d,a.parameters,BigInt(a.fee),a.txHash),a.cborAudit);
});
test('Conciliación simulada de diez estados y cuatro conjuntos',()=>assert.ok(Object.values(reconcile(a,simulated())).every(Boolean)));
test('Rechaza estado previo consumido todavía presente',()=>{const s=simulated();s.project.push(a.before.project[0]);assert.equal(reconcile(a,s).tenStatesLive,false);});
test('Rechaza modificación de fondos de B',()=>{const s=simulated();s.funderWallet[0].amount[0].quantity='1';assert.equal(reconcile(a,s).funderUnchanged,false);});
test('Rechaza modificación del pago anterior',()=>{const s=simulated();s.recipient[0].amount[0].quantity='1';assert.equal(reconcile(a,s).recipientUnchanged,false);});
