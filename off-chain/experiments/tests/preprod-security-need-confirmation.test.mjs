import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditCandidate, reconcile, sameSet } from '../lib/preprod-security-need-confirmation.mjs';
import { verifySigned, expectedOutputs } from '../lib/preprod-second-need-confirmation.mjs';
const {candidate:a,previous,publication,opening,first,historical,signedHistorical} = JSON.parse(readFileSync(new URL('./preprod-security-need-confirmation.fixture.json',import.meta.url)));
const audit = x => auditCandidate(x,previous,publication,opening,first);
function simulated() {
    const d = a.definition;
    const keep = (us,r) => us.filter(u => u.tx_hash !== r.txHash || u.output_index !== r.outputIndex);
    const outs = expectedOutputs(a).map(o => ({...o,tx_hash:a.txHash}));
    return structuredClone({wallet:[...keep(a.before.wallet,d.funding),outs[3]],project:[...keep(a.before.project,d.predecessor),...outs.slice(0,3)],funderWallet:a.before.funderWallet,recipient:a.before.recipient});
}
test('Audita candidato real P8-A y continuidad P7-E',()=>assert.deepEqual(audit(a),a.cborAudit));
test('Rechaza aprobación modificada',()=>{const x=structuredClone(a);x.definition.approved='7000000';assert.throws(()=>audit(x));});
test('Rechaza sucesor incorrecto',()=>{const x=structuredClone(a);x.definition.nextNode.fields[1].fields[1].fields[0]=x.definition.firstKey;assert.throws(()=>audit(x));});
test('Rechaza estado inicial modificado',()=>{const x=structuredClone(a);x.before.wallet[0].amount[0].quantity='1';assert.throws(()=>audit(x));});
test('Verifica firma real histórica P7-C-B',()=>assert.equal(verifySigned(signedHistorical,historical).bytes,1496));
test('Concilia trece estados y cuatro conjuntos',()=>assert.ok(Object.values(reconcile(a,simulated())).every(Boolean)));
test('Rechaza referencia repetida en conjunto',()=>{const s=simulated();s.project[0]=s.project[1];assert.equal(reconcile(a,s).thirteenStatesLive,false);});
test('Rechaza centinela anterior todavía presente',()=>{const s=simulated();s.project.push(a.before.project.find(u=>u.tx_hash===a.definition.predecessor.txHash&&u.output_index===a.definition.predecessor.outputIndex));assert.equal(reconcile(a,s).thirteenStatesLive,false);});
test('Rechaza pérdida de colateral',()=>{const s=simulated();s.wallet=s.wallet.filter(u=>u.tx_hash!==a.definition.collateral.txHash);assert.equal(reconcile(a,s).referenceAndCollateralPreserved,false);});
test('Rechaza cambio en fondos B o pagos previos',()=>{const s=simulated();s.funderWallet[0].amount[0].quantity='1';s.recipient[0].amount[0].quantity='1';const r=reconcile(a,s);assert.equal(r.funderUnchanged,false);assert.equal(r.recipientUnchanged,false);});
test('Comparación indexada independiente del orden',()=>assert.ok(sameSet(a.before.project,[...a.before.project].reverse())));
