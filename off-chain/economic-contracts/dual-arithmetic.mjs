// Aritmética común de cantidades enteras. No autentica tasas ni autoriza pagos.
// Los importes deben llegar como bigint; nunca se convierten Number o strings.
export const MAX_U64 = (1n << 64n) - 1n;
export const MAX_RATE = MAX_U64 * MAX_U64;
export const MAX_QUANTA = (1n << 256n) - 1n;

const bounded = (value, max) => typeof value === 'bigint' && value >= 0n && value <= max;
const positive = (value, max) => bounded(value, max) && value > 0n;

function gcd(a, b) {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

// Q = cuantos por unidad menor. p/q = unidades menores por unidad mínima del activo de liquidación.
// No normalizar una razón no canónica ni aproximar una tasa no representable.
export function deriveRate(Q, p, q) {
  if (!positive(Q, MAX_U64) || !positive(p, MAX_U64) || !positive(q, MAX_U64)) return null;
  if (Q % q !== 0n || gcd(p, q) !== 1n) return null;
  return p * (Q / q);
}

// k DEBE proceder de deriveRate sobre una autorización autenticada en el caller.
// Se verifica aquí su dominio aritmético, no la procedencia de la cotización.
// Cero es válido para aritmética, no es una línea financiera autorizada.
export function recognize(k, settlementUnits) {
  if (!positive(k, MAX_RATE) || !bounded(settlementUnits, MAX_U64)) return null;
  return k * settlementUnits;
}

// Proyección de un ámbito compartido: no limitar artificialmente a uint64.
// AE puede manejar capacidades agregadas de hasta 256 bits.
export function budgetCapacity(k, quanta) {
  if (!positive(k, MAX_RATE) || !bounded(quanta, MAX_QUANTA)) return null;
  return quanta / k;
}

export function budgetRemainder(k, quanta) {
  if (!positive(k, MAX_RATE) || !bounded(quanta, MAX_QUANTA)) return null;
  return quanta % k;
}

// El consumo histórico puede superar un límite revisado. No se borra.
export function residualBudget(limit, spent) {
  if (!bounded(limit, MAX_QUANTA) || !bounded(spent, MAX_QUANTA)) return null;
  return limit > spent ? limit - spent : 0n;
}

// Acumulación histórica acotada; no implica autorización ni compara unidades.
export function addQuanta(before, delta) {
  if (!bounded(before, MAX_QUANTA) || !bounded(delta, MAX_QUANTA)) return null;
  if (delta > MAX_QUANTA - before) return null;
  return before + delta;
}

// Delta positivo dentro del límite vigente. No resucita presupuesto agotado.
export function debitBudget(limit, spent, delta) {
  const residual = residualBudget(limit, spent);
  if (residual === null || !positive(delta, MAX_QUANTA) || delta > residual) return null;
  return addQuanta(spent, delta);
}

// Demanda económica íntegra vs autorización residual de la necesidad.
// Resultado es cantidad agregada (no una única transferencia). No prueba
// elegibilidad, disponibilidad de capital, atomicidad ni vigencia.
export function fullRequiredSettlementUnits(k, demand, authorized) {
  if (!positive(k, MAX_RATE) || !bounded(demand, MAX_QUANTA) || !bounded(authorized, MAX_QUANTA)) return null;
  if (demand > authorized || demand % k !== 0n) return null;
  return demand / k;
}
