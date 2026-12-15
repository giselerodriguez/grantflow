import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nominalVector} from '../conformance/nominal-vector.mjs';
import {canonicalObservation,verifyCheckpoint,verifyNominalInvariants,runNominalVector} from '../conformance/check.mjs';
import {createReferenceAdapter} from '../conformance/reference-adapter.mjs';
const last=()=>nominalVector().steps.at(-1).expected;
test('09A Reference: 16 checkpoints económicos independientes, históricos y cierre',async()=>{
  const results=await runNominalVector(nominalVector(),createReferenceAdapter());assert.equal(results.length,16);assert.deepEqual(results.at(-1).totals,{capital:'1200000000',disbursed:'1000000000',returned:'200000000',remaining:'0'});
  console.log('PASS 09A 16 checkpoints; C=12M D=10M R=2M S=0');
});
test('09A igualdad de totales no oculta destinatario, autoridad ni vigencia alterados',()=>{
  for(const mutate of [s=>s.needs[0].recipientId='wrong',s=>s.needs[0].authorizationAuthorityId='wrong',s=>s.agreements[0].validUntil='101',s=>s.agreements[0].categories[0].limit='999999999']){const e=last(),a=structuredClone(e);mutate(a);assert.throws(()=>verifyCheckpoint(e,a));}
});
test('09A el verificador independiente rechaza conservación y consumos adulterados',()=>{
  for(const mutate of [s=>s.commitments[0].remaining='1',s=>s.needs[0].paid='0',s=>s.agreements[0].spent='0',s=>s.agreements[0].categories[0].spent='0',s=>s.agreements[0].needs[0].spent='0',s=>s.lifecycle.find(x=>x.commitmentId==='B1').payments[0].recipientId='uni',s=>s.contributions.pop()]){const a=last();mutate(a);assert.throws(()=>verifyNominalInvariants(a));}
});
test('09A históricos y orden de transiciones no se ocultan por normalización',()=>{for(const mutate of [s=>s.revisions.pop(),s=>s.revisions.reverse(),s=>s.settlements.reverse(),s=>s.lifecycle.pop(),s=>s.revisions[0].before.valuation.amount='1',s=>s.settlements[0].consents[0].evidenceId='other',s=>s.revisions[2].consents[0].grantId='wrong']){const e=last(),a=structuredClone(e);mutate(a);assert.throws(()=>verifyCheckpoint(e,a));}});
test('09A orden físico de colecciones identificadas no exige igualdad',()=>{const e=last(),a=structuredClone(e);a.agreements.reverse();a.commitments.reverse();a.needs.reverse();a.settlements[0].lines.reverse();a.settlements[0].payments.reverse();assert(verifyCheckpoint(e,a));});
test('09A cantidades canónicas y duplicados: falla cerrado',()=>{for(const x of ['01','1e2','-1','1.0',1,1n,null,String(1n<<256n)])assert.throws(()=>canonicalObservation({amount:x}));const a=last();a.commitments.push(a.commitments[0]);assert.throws(()=>canonicalObservation(a));});
test('09A no se acepta etiqueta efectiva, perfil desconocido ni omisión de actores',async()=>{for(const patch of [{mode:'Effective'},{profile:'unknown'},{apply:()=>({status:'Applied',effectiveAuthorization:true,externalEffect:false,actors:[]})},{apply:()=>({status:'Applied',effectiveAuthorization:false,externalEffect:false,actors:['impostor']})}])await assert.rejects(runNominalVector(nominalVector(),{...createReferenceAdapter(),...patch}));});
test('09A fixture reproducible e independiente de mutación de entradas',()=>{const a=nominalVector(),b=nominalVector();assert.deepEqual(a,b);a.steps[0].operation.genesis.agreements[0].spent='999';assert.deepEqual(nominalVector(),b);assert.equal(a.steps[0].expected.agreements[0].spent,'0');});
