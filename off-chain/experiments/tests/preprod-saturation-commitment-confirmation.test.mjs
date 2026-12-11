import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditCandidate, expectedOutputs, reconcile, verifyIndexed } from '../lib/preprod-saturation-commitment-confirmation.mjs';
import { verifySigned } from '../lib/preprod-cofunding-signatures.mjs';
const f=JSON.parse(readFileSync(new URL('./preprod-saturation-commitment-confirmation.fixture.json',import.meta.url)));
const a=f.candidate,d=a.definition;
const audit=(candidate=a)=>auditCandidate(candidate,f.funding,f.publication,f.opening);
const ref=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
function after(){const s=structuredClone(a.before),o=expectedOutputs(a);s.C=s.C.filter(u=>!ref(u,d.funding)).concat(o[2]);s.project=s.project.filter(u=>!ref(u,d.root)).concat(o.slice(0,2));return s;}
function indexed(){return {hash:a.txHash,inputs:[{...a.before.project.find(u=>ref(u,d.root)),collateral:false,reference:false},{...a.before.C.find(u=>ref(u,d.funding)),collateral:false,reference:false},{...a.before.C.find(u=>ref(u,d.collateral)),collateral:true,reference:false},{...a.before.wallet.find(u=>ref(u,d.reference)),collateral:false,reference:true}],outputs:expectedOutputs(a).map(u=>({...u,collateral:false}))};}
const tx={hash:a.txHash,valid_contract:true,fees:a.fee,redeemer_count:2};
test('Audita candidato real C y continuidad P9-A1-B',()=>assert.equal(audit().change,'54573993'));
test('Rechaza contador modificado',()=>{const c=structuredClone(a);c.definition.nextRoot.fields[3]=4;assert.throws(()=>audit(c));});
test('Rechaza estado inicial modificado',()=>{const c=structuredClone(a);c.before.C[0].amount[0].quantity='99999999';assert.throws(()=>audit(c));});
test('Dos firmas reales históricas de B',()=>assert.equal(verifySigned(f.historical.signedCbor,f.historical).bytes,1220));
test('Rechaza firma histórica alterada',()=>{const h=f.historical,s=Buffer.from(h.signedCbor,'hex');s[1+Buffer.from(h.cborAudit.bodyHex,'hex').length+45]^=1;assert.throws(()=>verifySigned(s.toString('hex'),h));});
test('Concilia nueve conjuntos y catorce estados',()=>assert.ok(Object.values(reconcile(a,after())).every(Boolean)));
test('Rechaza raíz consumida aún presente',()=>{const s=after();s.project.push(a.before.project.find(u=>ref(u,d.root)));assert.equal(reconcile(a,s).fourteenStatesLive,false);});
test('Rechaza colateral C ausente',()=>{const s=after();s.C=s.C.filter(u=>!ref(u,d.collateral));assert.equal(reconcile(a,s).funderCReconciled,false);});
test('Rechaza cambio en fondos D o pagos previos',()=>{const s=after();s.D.pop();s.recipient.pop();const r=reconcile(a,s);assert.equal(r.funderDUnchanged,false);assert.equal(r.recipientUnchanged,false);});
test('Verifica entradas y salidas indexadas simuladas',()=>assert.equal(verifyIndexed(a,tx,indexed()),true));
test('Rechaza referencia o salida indexada alterada',()=>{const x=indexed();x.inputs[3].reference=false;assert.throws(()=>verifyIndexed(a,tx,x));const y=indexed();y.outputs[1].amount[0].quantity='44000000';assert.throws(()=>verifyIndexed(a,tx,y));});
