import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditCandidate, verifySigned, expectedOutputs, reconcile, verifyIndexed } from '../lib/preprod-saturation-funding-confirmation.mjs';
const f=JSON.parse(readFileSync(new URL('./preprod-saturation-funding-confirmation.fixture.json',import.meta.url),'utf8'));
const a=f.candidate;
function states(){const s=structuredClone(a.before), outputs=expectedOutputs(a);s.wallet=s.wallet.filter(u=>u.tx_hash!==a.definition.reserve.txHash||u.output_index!==a.definition.reserve.outputIndex);s.wallet.push(...outputs.filter(u=>u.address===a.definition.address));for(const funder of a.definition.funders)s[funder.role]=outputs.filter(u=>u.address===funder.address);return s;}
function indexed(){return [{hash:a.txHash,valid_contract:true,fees:a.fee,redeemer_count:0},{inputs:[{...a.before.wallet.find(u=>u.tx_hash===a.definition.reserve.txHash&&u.output_index===a.definition.reserve.outputIndex),collateral:false,reference:false}],outputs:expectedOutputs(a).map(({tx_hash,...u})=>({...u,collateral:false}))}];}
test('Audita candidato real P9-A1-A',()=>assert.deepEqual(auditCandidate(a,f.previous),a.cborAudit));
test('Rechaza estado previo modificado',()=>{const x=structuredClone(a);x.before.wallet.pop();assert.throws(()=>auditCandidate(x,f.previous));});
test('Verifica firma histórica real P7-A',()=>assert.equal(verifySigned(f.historical.signedCbor,f.historical).bytes,359));
test('Rechaza firma alterada',()=>{const h=f.historical,s=h.signedCbor;const i=s.length-6;assert.throws(()=>verifySigned(s.slice(0,i)+(s[i]==='0'?'1':'0')+s.slice(i+1),h));});
test('Rechaza cuerpo alterado',()=>{const h=f.historical,s=h.signedCbor;assert.throws(()=>verifySigned(s.replace(h.unsignedCbor.slice(12,76),'ab'.repeat(32)),h));});
test('Concilia nueve conjuntos y trece estados',()=>assert.ok(Object.values(reconcile(a,states())).every(Boolean)));
test('Rechaza colateral C ausente',()=>{const s=states();s.C.pop();assert.equal(reconcile(a,s).funderCFunded,false);});
test('Rechaza reserva consumida aún presente',()=>{const s=states();s.wallet.push(a.before.wallet.find(u=>u.tx_hash===a.definition.reserve.txHash&&u.output_index===a.definition.reserve.outputIndex));assert.equal(reconcile(a,s).openerReconciled,false);});
test('Rechaza modificación de proyecto o pago previo',()=>{const s=states();s.project.pop();s.recipient.pop();assert.equal(reconcile(a,s).thirteenStatesLive,false);assert.equal(reconcile(a,s).recipientUnchanged,false);});
test('Comprueba entradas y salidas indexadas',()=>assert.equal(verifyIndexed(a,...indexed()),true));
test('Rechaza salida indexada duplicada',()=>{const [tx,u]=indexed();u.outputs[1]=u.outputs[0];assert.throws(()=>verifyIndexed(a,tx,u));});
