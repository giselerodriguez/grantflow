// FIX-003E. Modelo temporal puro; NO autentica estados, cotizaciones ni facultades.
import { MAX_U64 } from './dual-arithmetic.mjs';

const shape = (o, keys) => o !== null && typeof o === 'object' &&
  Object.getPrototypeOf(o) === Object.prototype && Reflect.ownKeys(o).length === keys.length &&
  keys.every(k => { const d = Object.getOwnPropertyDescriptor(o, k); return d !== undefined && d.enumerable && 'value' in d; });
const instant = n => typeof n === 'bigint' && n >= 0n && n <= MAX_U64;
const window = (validFrom, validUntil) => ({validFrom, validUntil});
const scopeKeys = ['project', 'commitment', 'agreement', 'valuation', 'authorization', 'rate', 'authority', 'rules'];

// POSIX UTC ms; [validFrom, validUntil), sin vacíos ni infinitos.
export function validWindow(w) {
  return shape(w, ['validFrom', 'validUntil']) && instant(w.validFrom) &&
    instant(w.validUntil) && w.validFrom < w.validUntil;
}

export function intersectWindows(a, b) {
  if (!validWindow(a) || !validWindow(b)) return null;
  const w = window(a.validFrom > b.validFrom ? a.validFrom : b.validFrom,
    a.validUntil < b.validUntil ? a.validUntil : b.validUntil);
  return validWindow(w) ? w : null;
}

export function withinWindow(tx, allowed) {
  return validWindow(tx) && validWindow(allowed) && tx.validFrom >= allowed.validFrom && tx.validUntil <= allowed.validUntil;
}

// Adaptador de referencia para representación explícita de extremos POSIX.
// No decodifica CBOR ni convierte slots; no acepta un instante del backend.
// Plutus V3: inferior inclusivo, superior exclusivo. Rechazo conservador del resto.
export function ledgerWindow(range) {
  if (!shape(range, ['lowerBound', 'upperBound'])) return null;
  const {lowerBound: l, upperBound: u} = range;
  const finite = b => shape(b, ['kind', 'value', 'inclusive']) && b.kind === 'finite' && instant(b.value);
  if (!finite(l) || !finite(u) || l.inclusive !== true || u.inclusive !== false) return null;
  const w = window(l.value, u.value);
  return validWindow(w) ? w : null;
}

// Para UNA línea/contexto: authority y rules son las intersecciones de TODAS
// las autoridades y reglas aplicables, obtenidas por el futuro autenticador.
// Nunca reemplazar una ventana ausente por una supuesta vigencia ilimitada.
export function settlementWindow(scopes) {
  if (!shape(scopes, scopeKeys)) return null;
  let w = scopes.project;
  if (!validWindow(w)) return null;
  for (const key of scopeKeys.slice(1)) {
    w = intersectWindows(w, scopes[key]);
    if (w === null) return null;
  }
  return w;
}

export function settlementTimeAllowed(tx, scopes) {
  return withinWindow(tx, settlementWindow(scopes));
}

export function ledgerSettlementTimeAllowed(range, scopes) {
  return settlementTimeAllowed(ledgerWindow(range), scopes);
}

// Sólo condición TEMPORAL de recuperación. No comprueba autenticidad, saldo,
// destinatario, fase, quema ni permisos. No consulta ventanas de liquidación.
export function expiryTimeReached(tx, ownWindow) {
  return validWindow(tx) && validWindow(ownWindow) && tx.validFrom >= ownWindow.validUntil;
}

export function ledgerExpiryTimeReached(range, ownWindow) {
  return expiryTimeReached(ledgerWindow(range), ownWindow);
}
