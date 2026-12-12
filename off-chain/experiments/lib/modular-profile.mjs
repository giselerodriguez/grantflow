// Selección experimental explícita; no modifica el perfil por defecto.
import assert from 'node:assert/strict';
const profiles = Object.freeze({
  nominal: Object.freeze({core: 'project_modular_probe', specialist: 'settlement_modular_probe', dual: false}),
  dual: Object.freeze({core: 'project_dual_probe', specialist: 'settlement_dual_probe', dual: true}),
  'dual-budget-fused': Object.freeze({core: 'project_dual_fused_probe', specialist: 'settlement_dual_fused_probe', dual: true}),
  'dual-budget-resolved': Object.freeze({core: 'project_dual_resolved_probe', specialist: 'settlement_dual_resolved_probe', dual: true}),
  'dual-budget-paired': Object.freeze({core: 'project_dual_paired_probe', specialist: 'settlement_dual_paired_probe', dual: true}),
  'dual-budget-payment-runs': Object.freeze({core: 'project_dual_runs_probe', specialist: 'settlement_dual_paired_probe', dual: true}),
  'dual-budget-grouped': Object.freeze({core: 'project_dual_grouped_probe', specialist: 'settlement_dual_grouped_probe', dual: true}),
  'dual-budget-once': Object.freeze({core: 'project_dual_once_probe', specialist: 'settlement_dual_once_probe', dual: true}),
  'dual-lean': Object.freeze({core: 'project_dual_lean_probe', specialist: 'settlement_dual_lean_probe', dual: true}),
  'dual-payment': Object.freeze({core: 'project_dual_payment_probe', specialist: 'settlement_dual_payment_probe', dual: true}),
  'dual-context': Object.freeze({core: 'project_dual_context_probe', specialist: 'settlement_dual_context_probe', dual: true}),
  'dual-split': Object.freeze({core: 'project_dual_split_probe', specialist: 'settlement_dual_split_probe', dual: true}),
});
export function modularProfile(profile) {
  assert.ok(Object.hasOwn(profiles, profile), 'Perfil modular desconocido');
  return profiles[profile];
}
export function modularProfileFromArgs(rest) {
  assert.ok(rest.length === 0 || (rest.length === 1 && ['--dual', '--dual-split', '--dual-context', '--dual-payment', '--dual-lean', '--dual-budget-once', '--dual-budget-grouped', '--dual-budget-fused', '--dual-budget-resolved', '--dual-budget-paired', '--dual-budget-payment-runs'].includes(rest[0])), 'Perfil: [--dual|--dual-split|--dual-context|--dual-payment|--dual-lean|--dual-budget-once|--dual-budget-grouped|--dual-budget-fused|--dual-budget-resolved|--dual-budget-paired|--dual-budget-payment-runs]');
  return rest.length === 0 ? 'nominal' : rest[0].slice(2);
}
// Ledger payload = bytes usados para el hash con prefijo de versión.
// Transporte = envoltorio CBOR externo de Mesh. No es el tamaño de una tx.
export function scriptByteMetrics(code, decode) {
  assert.match(code, /^(?:[0-9a-f]{2})+$/i);
  const payload = decode(code, true);
  assert.ok(Buffer.isBuffer(payload) && payload.length > 0, 'Payload de script inválido');
  const transport = code.length / 2;
  assert.ok(transport > payload.length, 'Falta envoltorio de transporte');
  return {ledger_script_bytes: payload.length, transport_bytes: transport,
    transport_overhead_bytes: transport - payload.length};
}

// El laboratorio vertical sólo admite perfiles con ABI dual C3D compatible.
export function dualVerticalProfileFromArgs(rest) {
  assert.ok(rest.length === 0 || (rest.length === 1 && ['--dual-lean', '--dual-budget-once', '--dual-budget-grouped', '--dual-budget-fused', '--dual-budget-resolved', '--dual-budget-paired', '--dual-budget-payment-runs'].includes(rest[0])), 'Perfil vertical: [--dual-lean|--dual-budget-once|--dual-budget-grouped|--dual-budget-fused|--dual-budget-resolved|--dual-budget-paired|--dual-budget-payment-runs]');
  return rest.length === 0 ? 'dual-lean' : rest[0].slice(2);
}
