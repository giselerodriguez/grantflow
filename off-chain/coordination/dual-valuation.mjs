// FIX-003C: modelo económico puro, NO un datum ni un autorizador de pagos.
// El caller debe autenticar identidad, valoración, autorización, tasa y líneas.
import { MAX_U64, MAX_RATE, MAX_QUANTA, residualBudget, debitBudget } from './dual-arithmetic.mjs';

const bounded = (n, max) => typeof n === 'bigint' && n >= 0n && n <= max;
const positive = (n, max) => bounded(n, max) && n > 0n;
const hex = (s, min, max = min) => typeof s === 'string' && s.length >= 2 * min &&
  s.length <= 2 * max && s.length % 2 === 0 && !/[^0-9a-f]/.test(s);
const shape = (o, keys) => o !== null && typeof o === 'object' &&
  Object.getPrototypeOf(o) === Object.prototype && Reflect.ownKeys(o).length === keys.length &&
  keys.every(k => Object.hasOwn(o, k) && Object.getOwnPropertyDescriptor(o, k).get === undefined &&
    Object.getOwnPropertyDescriptor(o, k).set === undefined);
const identityKeys = ['projectPolicy', 'obligationKey', 'category', 'recipient', 'valuationAuthority', 'mode'];
const valuationKeys = ['version', 'amount', 'evidenceHash', 'validFrom', 'validUntil'];
const stateKeys = ['identity', 'valuation', 'paid'];

export function validNeedIdentity(i) {
  return shape(i, identityKeys) && hex(i.projectPolicy, 28) && hex(i.obligationKey, 32) &&
    hex(i.category, 1, 32) && hex(i.recipient, 28) && hex(i.valuationAuthority, 28) &&
    (i.mode === 'PARTIAL_ALLOWED' || i.mode === 'FULL_REQUIRED');
}

// UTC POSIX milliseconds; validates shape only, not transaction validity range.
export function validValuation(v) {
  return shape(v, valuationKeys) && positive(v.version, MAX_U64) && bounded(v.amount, MAX_QUANTA) &&
    hex(v.evidenceHash, 32) && bounded(v.validFrom, MAX_U64) && bounded(v.validUntil, MAX_U64) &&
    v.validFrom < v.validUntil;
}

export function validDualNeed(s) {
  return shape(s, stateKeys) && validNeedIdentity(s.identity) && validValuation(s.valuation) && bounded(s.paid, MAX_QUANTA);
}

const copyState = s => ({identity: {...s.identity}, valuation: {...s.valuation}, paid: s.paid});
const equalFields = (a, b, keys) => keys.every(k => a[k] === b[k]);
const sameState = (a, b) => validDualNeed(a) && validDualNeed(b) && a.paid === b.paid &&
  equalFields(a.identity, b.identity, identityKeys) && equalFields(a.valuation, b.valuation, valuationKeys);

export function initialDualNeed(identity, valuation) {
  if (!validNeedIdentity(identity) || !validValuation(valuation) || valuation.version !== 1n) return null;
  return copyState({identity, valuation, paid: 0n});
}

export function needAmounts(s) {
  if (!validDualNeed(s)) return null;
  return { demand: residualBudget(s.valuation.amount, s.paid), excess: residualBudget(s.paid, s.valuation.amount) };
}

// No change of immutable identity or of historical recognition. A revision is
// never an implicit extension of authorization. Actual consent is external.
export function reviseValuation(before, expectedVersion, next) {
  if (!validDualNeed(before) || before.valuation.version !== expectedVersion ||
      expectedVersion === MAX_U64 || !validValuation(next) || next.version !== expectedVersion + 1n) return null;
  return copyState({ ...before, valuation: next });
}

export function validValuationRevision(before, expectedVersion, after) {
  if (!validDualNeed(after)) return false;
  return sameState(reviseValuation(before, expectedVersion, after.valuation), after);
}

// Aggregate of actual lovelace lines to this ONE need at ONE authenticated k.
// Aggregate can exceed uint64; each original line must independently satisfy
// FIX-003B. `authorizedResidual` is remaining QUANTA, not the nominal limit.
// No actual authority, validity range, signatures, NFT or UTxO is checked here.
export function creditDualNeed(before, expectedVersion, k, lovelace, authorizedResidual) {
  if (!validDualNeed(before) || before.valuation.version !== expectedVersion ||
      !positive(k, MAX_RATE) || !positive(lovelace, MAX_QUANTA) || !bounded(authorizedResidual, MAX_QUANTA)) return null;
  const { demand } = needAmounts(before);
  const allowed = demand < authorizedResidual ? demand : authorizedResidual;
  // Division before multiplication prevents oversized intermediate products.
  if (lovelace > allowed / k) return null;
  const delta = k * lovelace;
  if (before.identity.mode === 'FULL_REQUIRED' && delta !== demand) return null;
  const paid = debitBudget(before.valuation.amount, before.paid, delta);
  if (paid === null) return null;
  return copyState({ ...before, paid });
}

export function validDualNeedCredit(before, expectedVersion, k, lovelace, authorizedResidual, after) {
  return sameState(creditDualNeed(before, expectedVersion, k, lovelace, authorizedResidual), after);
}
