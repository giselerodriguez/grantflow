// Consumo offline de los logs C2R; no hace consultas ni crea transacciones.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {compareInfrastructure} from './lib/dual-infrastructure-cost.mjs';
const runs=new URL('../../spec/experiments/allocation/runs/',import.meta.url);
const baseline=name=>JSON.parse(readFileSync(new URL(`GF-FIX-004${name}-local-summary.json`,runs),'utf8'));
const c1=baseline('C1'),c2=baseline('C2');
assert.equal(c2.status,'STATE_MAINTENANCE_SYNTHETIC_VALIDATED_PUBLICATION_BLOCKED');
const files=readdirSync(runs);let common;
const load=(mode,label)=>{
 const names=files.filter(n=>new RegExp(`^GF-FIX-004C2R-${mode}-\\d{8}T\\d{6}Z\\.txt$`).test(n));assert.equal(names.length,1,mode);
 const lines=readFileSync(new URL(names[0],runs),'utf8').split(/\r?\n/);assert.ok(!lines.some(l=>/^(FAIL |PUBLICACION RECHAZADA|PUBLICACION FUERA)/.test(l)),mode);
 const record=tag=>{const rows=lines.filter(l=>l.startsWith(tag+' '));assert.equal(rows.length,1,`${mode}:${tag}`);return JSON.parse(rows[0].slice(tag.length+1));};
 const size=record('TAMANOS');if(common)assert.deepEqual(size,common);else common=size;
 assert.deepEqual(record('PARAMETROS'),c2.parameters);assert.deepEqual(record('COST_MODELS'),c2.cost_models);
 const m=record(label);for(const flag of ['signed','submitted','ledger_phase1'])assert.equal(m[flag],false);return m;
};
const publications={},registrations={},operations={};
for(const role of ['core','specialist','maintenance']){const p=load('publication-'+role,'PASS PUBLICACION CANDIDATO SINTETICA');assert.equal(p.role,role);assert.equal(p.hash,common['candidate_'+role].hash);publications[role]=p;}
for(const role of ['specialist','maintenance']){const p=load('registration-'+role,'PASS REGISTRO POR REFERENCIA SINTETICO');assert.equal(p.role,role);assert.equal(p.hash,publications[role].hash);assert.equal(String(p.reference_deposit),String(publications[role].deposit_lovelace));registrations[role]=p;}
for(const name of ['root','agreement','need','sentinel','receipt','refund','topup','refund-topup','distributed-6','full-4','recipients-5']){const m=load(name,name.includes('-6')||name==='full-4'||name==='recipients-5'?'PASS LIQUIDACION CANDIDATO SINTETICA':'PASS MANTENIMIENTO SINTETICO');assert.equal(m.scenario,name);assert.equal(m.core,common.candidate_core.hash);operations[name]=m;}
console.log('COMPARACION INFRAESTRUCTURA '+JSON.stringify(compareInfrastructure({publications,registrations,c1,c2,operations}),(_,v)=>typeof v==='bigint'?String(v):v));
