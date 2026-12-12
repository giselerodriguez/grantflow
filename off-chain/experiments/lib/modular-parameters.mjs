import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {serialize} from 'node:v8';

// Comparar parámetros escalares, sin completar ausencias con defaults.
// Los precios decimales se comparan por representación exacta normalizada.
const fields = [
 ['epoch','epoch'], ['max_tx_size','maxTxSize'], ['min_fee_a','minFeeA'],
 ['min_fee_b','minFeeB'], ['coins_per_utxo_size','coinsPerUtxoSize','coinsPerUTxOSize'],
 ['key_deposit','keyDeposit'], ['max_tx_ex_mem','maxTxExMem'],
 ['max_tx_ex_steps','maxTxExSteps'], ['max_val_size','maxValSize'],
 ['collateral_percent','collateralPercent'], ['max_collateral_inputs','maxCollateralInputs'],
 ['price_mem','priceMem'], ['price_step','priceStep'],
 ['min_fee_ref_script_cost_per_byte','minFeeRefScriptCostPerByte','minFeeRefScriptCoinsPerByte','minFeeRefscriptCostPerByte'],
];
const decimalFields = new Set(['price_mem','price_step','min_fee_ref_script_cost_per_byte']);
function canonical(value, decimal, field) {
 assert.ok(['string','number','bigint'].includes(typeof value), `Parámetro ausente/inválido: ${field}`);
 if(typeof value==='number') assert.ok(Number.isFinite(value) && (decimal || Number.isSafeInteger(value)), `Número inválido: ${field}`);
 const text=String(value);
 assert.ok(text.length<=128, `Parámetro demasiado largo: ${field}`);
 if(!decimal){assert.match(text,/^\d+$/,field);return BigInt(text).toString();}
 const m=/^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text);
 assert.ok(m,`Decimal inválido: ${field}`);
 const exponent=Number(m[3]??0)-(m[2]?.length??0);
 assert.ok(Number.isSafeInteger(exponent)&&Math.abs(exponent)<=128,`Exponente inválido: ${field}`);
 let n=BigInt(m[1]+(m[2]??'')), e=exponent;
 if(n===0n)return '0';
 while(n%10n===0n){n/=10n;e++;}
 return `${n}e${e}`;
}
export function compareModularParameters(mesh, rest){
 assert.ok(mesh&&rest,'Faltan parámetros');
 const result={};
 for(const [field,...aliases] of fields){
  const decimal=decimalFields.has(field), want=canonical(rest[field],decimal,field);
  const available=[...new Set(aliases)].filter(k=>mesh[k]!==undefined);
  assert.ok(available.length,`Parámetro Mesh ausente: ${field} (${aliases.join('/')})`);
  for(const key of available) assert.equal(canonical(mesh[key],decimal,field),want,`Parámetros Mesh/REST diferentes: ${field}`);
  result[field]=String(rest[field]);
 }
 return result;
}

// Huellas de representación; no equivalencia semántica entre REST y Mesh.
export function costModelFingerprints(rest, mesh) {
 function fingerprint(value) {
  assert.ok(value && typeof value === 'object', 'Cost model ausente');
  const entries=value instanceof Map ? value.size : Object.keys(value).length;
  assert.ok(entries>0,'Cost model vacio');
  const bytes=serialize(value);
  return {serialization:'node:v8.serialize',entries,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 }
 return {rest:fingerprint(rest),mesh:fingerprint(mesh),node:process.version,v8:process.versions.v8};
}
