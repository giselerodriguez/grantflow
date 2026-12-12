import test from 'node:test';
import assert from 'node:assert/strict';
import {compareModularParameters,costModelFingerprints} from '../lib/modular-parameters.mjs';
const rest={epoch:331,max_tx_size:16384,min_fee_a:44,min_fee_b:155381,coins_per_utxo_size:'4310',key_deposit:'2000000',max_tx_ex_mem:'17500000',max_tx_ex_steps:'10000000000',max_val_size:'5000',collateral_percent:150,max_collateral_inputs:3,price_mem:0.0577,price_step:0.0000721,min_fee_ref_script_cost_per_byte:15};
const mesh={epoch:331,maxTxSize:16384,minFeeA:44,minFeeB:155381,coinsPerUTxOSize:4310,keyDeposit:2000000n,maxTxExMem:'17500000',maxTxExSteps:'10000000000',maxValSize:5000,collateralPercent:150,maxCollateralInputs:3,priceMem:'0.057700',priceStep:'721e-7',minFeeRefScriptCostPerByte:15};
test('acepta 14 parámetros equivalentes sin mutar inputs',()=>{const r=compareModularParameters(mesh,rest);assert.equal(Object.keys(r).length,14);assert.equal(r.price_step,'0.0000721');assert.equal(mesh.priceMem,'0.057700');});
for(const [field,value] of Object.entries(rest))test(`rechaza discrepancia ${field}`,()=>assert.throws(()=>compareModularParameters(mesh,{...rest,[field]:String(Number(value)+1)}),/diferentes/));
for(const field of Object.keys(rest))test(`rechaza ausencia REST ${field}`,()=>{const r={...rest};delete r[field];assert.throws(()=>compareModularParameters(mesh,r),/ausente/);});
for(const field of Object.keys(mesh))test(`rechaza ausencia Mesh ${field}`,()=>{const m={...mesh};delete m[field];assert.throws(()=>compareModularParameters(m,rest),/ausente/);});
test('rechaza aliases contradictorios',()=>assert.throws(()=>compareModularParameters({...mesh,coinsPerUtxoSize:4311},rest),/diferentes/));
test('rechaza número inseguro',()=>assert.throws(()=>compareModularParameters({...mesh,maxTxExSteps:Number.MAX_SAFE_INTEGER+1},rest),/inválido/));
test('rechaza decimal no finito',()=>assert.throws(()=>compareModularParameters({...mesh,priceMem:NaN},rest),/inválido/));
test('rechaza exponente enorme',()=>assert.throws(()=>compareModularParameters({...mesh,priceMem:'1e9999'},rest),/Exponente/));

test('C5D fingerprints de cost models son reproducibles y sensibles a cambios',()=>{
 const rest={PlutusV3:{a:1,b:2}},mesh=new Map([[3,[1,2]]]);
 const a=costModelFingerprints(rest,mesh);
 assert.deepEqual(a,costModelFingerprints(rest,mesh));
 assert.equal(a.rest.entries,1);assert.equal(a.mesh.entries,1);
 assert.match(a.rest.sha256,/^[0-9a-f]{64}$/);assert.match(a.mesh.sha256,/^[0-9a-f]{64}$/);
 assert.notEqual(a.rest.sha256,costModelFingerprints({PlutusV3:{a:1,b:3}},mesh).rest.sha256);
 assert.notEqual(a.mesh.sha256,costModelFingerprints(rest,new Map([[3,[1,3]]])).mesh.sha256);
 assert.throws(()=>costModelFingerprints({},mesh),/vacio/);
 assert.throws(()=>costModelFingerprints(rest,null),/ausente/);
});
