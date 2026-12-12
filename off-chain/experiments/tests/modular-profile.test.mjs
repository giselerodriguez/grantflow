import test from 'node:test';
import assert from 'node:assert/strict';
import {modularProfile, modularProfileFromArgs, dualVerticalProfileFromArgs, scriptByteMetrics} from '../lib/modular-profile.mjs';
test('nominal sigue siendo el valor por defecto',()=>assert.equal(modularProfileFromArgs([]),'nominal'));
test('dual histórico conserva identidad de sondas',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual'])),{core:'project_dual_probe',specialist:'settlement_dual_probe',dual:true}));
test('candidato separado se selecciona explícitamente',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-split'])),{core:'project_dual_split_probe',specialist:'settlement_dual_split_probe',dual:true}));
test('nominal conserva selección de validadores',()=>assert.deepEqual(modularProfile('nominal'),{core:'project_modular_probe',specialist:'settlement_modular_probe',dual:false}));
test('no admite perfil desconocido ni propiedad heredada',()=>{for(const p of ['other','__proto__','constructor'])assert.throws(()=>modularProfile(p));});
test('no admite opciones ambiguas',()=>{for(const a of [['--dual','--dual-split'],['--unknown'],['dual']])assert.throws(()=>modularProfileFromArgs(a));});
test('distingue payload y transporte CBOR',()=>{const code='43aabbcc';assert.deepEqual(scriptByteMetrics(code,(x,dataOnly)=>{assert.equal(x,code);assert.equal(dataOnly,true);return Buffer.from('aabbcc','hex');}),{ledger_script_bytes:3,transport_bytes:4,transport_overhead_bytes:1});});
test('rechaza transporte no hexadecimal',()=>assert.throws(()=>scriptByteMetrics('gg',()=>Buffer.from('aa','hex'))));
test('rechaza payload vacío o no binario',()=>{for(const p of [Buffer.alloc(0),'aa'])assert.throws(()=>scriptByteMetrics('41aa',()=>p));});
test('rechaza transporte sin envoltorio',()=>assert.throws(()=>scriptByteMetrics('aa',()=>Buffer.from('aa','hex'))));

test('contexto separado selecciona sus propias sondas',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-context'])),{core:'project_dual_context_probe',specialist:'settlement_dual_context_probe',dual:true}));
test('no mezcla perfiles candidatos',()=>assert.throws(()=>modularProfileFromArgs(['--dual-split','--dual-context'])));

test('pagos separados seleccionan sus propias sondas',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-payment'])),{core:'project_dual_payment_probe',specialist:'settlement_dual_payment_probe',dual:true}));
test('no mezcla pagos con contexto',()=>assert.throws(()=>modularProfileFromArgs(['--dual-context','--dual-payment'])));

test('estados ligeros seleccionan sondas independientes',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-lean'])),{core:'project_dual_lean_probe',specialist:'settlement_dual_lean_probe',dual:true}));
test('no mezcla candidato ligero con pagos',()=>assert.throws(()=>modularProfileFromArgs(['--dual-payment','--dual-lean'])));

test('C5A selecciona sondas independientes',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-budget-once'])),{core:'project_dual_once_probe',specialist:'settlement_dual_once_probe',dual:true}));
test('vertical conserva C3D por defecto y permite C5A explícito',()=>{assert.equal(dualVerticalProfileFromArgs([]),'dual-lean');assert.equal(dualVerticalProfileFromArgs(['--dual-lean']),'dual-lean');assert.equal(dualVerticalProfileFromArgs(['--dual-budget-once']),'dual-budget-once');});
test('vertical rechaza perfiles ajenos o ambiguos',()=>{for(const x of [['--dual'],['--dual-context'],['--unknown'],['--dual-lean','--dual-budget-once'],['dual-budget-once']])assert.throws(()=>dualVerticalProfileFromArgs(x));});

test('C5B selecciona sondas independientes',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-budget-grouped'])),{core:'project_dual_grouped_probe',specialist:'settlement_dual_grouped_probe',dual:true}));
test('vertical admite C5B sin cambiar controles',()=>{assert.equal(dualVerticalProfileFromArgs([]),'dual-lean');assert.equal(dualVerticalProfileFromArgs(['--dual-budget-once']),'dual-budget-once');assert.equal(dualVerticalProfileFromArgs(['--dual-budget-grouped']),'dual-budget-grouped');});
test('C5B no admite mezclar perfiles',()=>{for(const f of [modularProfileFromArgs,dualVerticalProfileFromArgs])assert.throws(()=>f(['--dual-budget-once','--dual-budget-grouped']));});

// C5C: perfil explícito y compatible con los laboratorios anteriores.
test('C5C selecciona sondas independientes',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-budget-fused'])),{core:'project_dual_fused_probe',specialist:'settlement_dual_fused_probe',dual:true}));
test('vertical admite C5C y conserva C5A/C5B y los defaults',()=>{assert.equal(modularProfileFromArgs([]),'nominal');assert.equal(dualVerticalProfileFromArgs([]),'dual-lean');for(const p of ['dual-budget-once','dual-budget-grouped','dual-budget-fused'])assert.equal(dualVerticalProfileFromArgs(['--'+p]),p);});
test('C5C rechaza perfiles mezclados y opciones sin prefijo',()=>{for(const f of [modularProfileFromArgs,dualVerticalProfileFromArgs])for(const a of [['--dual-budget-once','--dual-budget-fused'],['--dual-budget-fused','--dual-budget-grouped'],['dual-budget-fused']])assert.throws(()=>f(a));});

// C5D: selección explícita, ABI compatible, sin cambiar defaults.
test('C5D selecciona sondas independientes',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-budget-resolved'])),{core:'project_dual_resolved_probe',specialist:'settlement_dual_resolved_probe',dual:true}));
test('vertical admite C5D y preserva C5C',()=>{assert.equal(dualVerticalProfileFromArgs(['--dual-budget-resolved']),'dual-budget-resolved');assert.equal(dualVerticalProfileFromArgs(['--dual-budget-fused']),'dual-budget-fused');assert.equal(dualVerticalProfileFromArgs([]),'dual-lean');});
test('C5D rechaza perfiles mezclados y opciones sin prefijo',()=>{for(const f of [modularProfileFromArgs,dualVerticalProfileFromArgs])for(const a of [['--dual-budget-fused','--dual-budget-resolved'],['dual-budget-resolved']])assert.throws(()=>f(a));});

// C5E: selección explícita, ABI compatible, sin cambiar defaults.
test('C5E selecciona sondas independientes',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-budget-paired'])),{core:'project_dual_paired_probe',specialist:'settlement_dual_paired_probe',dual:true}));
test('vertical admite C5E y preserva C5D',()=>{assert.equal(dualVerticalProfileFromArgs(['--dual-budget-paired']),'dual-budget-paired');assert.equal(dualVerticalProfileFromArgs(['--dual-budget-resolved']),'dual-budget-resolved');assert.equal(dualVerticalProfileFromArgs([]),'dual-lean');});
test('C5E rechaza perfiles mezclados y opciones sin prefijo',()=>{for(const f of [modularProfileFromArgs,dualVerticalProfileFromArgs])for(const a of [['--dual-budget-resolved','--dual-budget-paired'],['dual-budget-paired']])assert.throws(()=>f(a));});

// C5F: Core independiente, especialista C5E compartido deliberadamente.
test('C5F selecciona Core alternativo y especialista C5E',()=>assert.deepEqual(modularProfile(modularProfileFromArgs(['--dual-budget-payment-runs'])),{core:'project_dual_runs_probe',specialist:'settlement_dual_paired_probe',dual:true}));
test('C5F vertical explícito preserva C5E y defaults',()=>{assert.equal(dualVerticalProfileFromArgs(['--dual-budget-payment-runs']),'dual-budget-payment-runs');assert.equal(dualVerticalProfileFromArgs(['--dual-budget-paired']),'dual-budget-paired');assert.equal(dualVerticalProfileFromArgs([]),'dual-lean');});
test('C5F rechaza mezcla de perfiles',()=>{for(const f of [modularProfileFromArgs,dualVerticalProfileFromArgs])for(const a of [['--dual-budget-paired','--dual-budget-payment-runs'],['dual-budget-payment-runs']])assert.throws(()=>f(a));});
