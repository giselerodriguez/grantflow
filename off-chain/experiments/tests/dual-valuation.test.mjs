import test from 'node:test';
import assert from 'node:assert/strict';
import * as v from '../../coordination/dual-valuation.mjs';
import {MAX_U64, MAX_QUANTA, MAX_RATE} from '../../coordination/dual-arithmetic.mjs';
const identity = {projectPolicy:'11'.repeat(28), obligationKey:'22'.repeat(32), category:'abcd', recipient:'33'.repeat(28), valuationAuthority:'44'.repeat(28), mode:'PARTIAL_ALLOWED'};
const valuation = {version:1n, amount:100n, evidenceHash:'55'.repeat(32), validFrom:100n, validUntil:200n};
const state = {identity, valuation, paid:30n};
const next = {...valuation, version:2n, amount:60n, evidenceHash:'66'.repeat(32)};
const full = {...state, identity:{...identity, mode:'FULL_REQUIRED'}};

test('initial_zero_paid', () => { assert.deepEqual(v.initialDualNeed(identity, valuation), {...state,paid:0n}); });

test('initial_rejects_version_two', () => { assert.deepEqual(v.initialDualNeed(identity, next), null); });

test('identity_invalid_project_policy', () => { assert.deepEqual(v.validNeedIdentity({...identity,projectPolicy:''}), false); });

test('identity_invalid_obligation_key', () => { assert.deepEqual(v.validNeedIdentity({...identity,obligationKey:''}), false); });

test('identity_invalid_category', () => { assert.deepEqual(v.validNeedIdentity({...identity,category:''}), false); });

test('identity_invalid_recipient', () => { assert.deepEqual(v.validNeedIdentity({...identity,recipient:''}), false); });

test('identity_invalid_valuation_authority', () => { assert.deepEqual(v.validNeedIdentity({...identity,valuationAuthority:''}), false); });

test('category_too_long', () => { assert.deepEqual(v.validNeedIdentity({...identity,category:'aa'.repeat(33)}), false); });

test('version_zero', () => { assert.deepEqual(v.validValuation({...valuation,version:0n}), false); });

test('version_overflow', () => { assert.deepEqual(v.validValuation({...valuation,version:MAX_U64+1n}), false); });

test('amount_negative', () => { assert.deepEqual(v.validValuation({...valuation,amount:-1n}), false); });

test('amount_overflow', () => { assert.deepEqual(v.validValuation({...valuation,amount:MAX_QUANTA+1n}), false); });

test('hash_invalid', () => { assert.deepEqual(v.validValuation({...valuation,evidenceHash:''}), false); });

test('interval_empty', () => { assert.deepEqual(v.validValuation({...valuation,validUntil:100n}), false); });

test('interval_reversed', () => { assert.deepEqual(v.validValuation({...valuation,validUntil:99n}), false); });

test('time_negative', () => { assert.deepEqual(v.validValuation({...valuation,validFrom:-1n}), false); });

test('time_overflow', () => { assert.deepEqual(v.validValuation({...valuation,validUntil:MAX_U64+1n}), false); });

test('valuation_zero', () => { assert.deepEqual(v.validValuation({...valuation,amount:0n}), true); });

test('valuation_max', () => { assert.deepEqual(v.validValuation({...valuation,amount:MAX_QUANTA,version:MAX_U64,validUntil:MAX_U64}), true); });

test('amounts_paid_0', () => { assert.deepEqual(v.needAmounts({...state,paid:0n}), {demand:100n,excess:0n}); });

test('amounts_paid_30', () => { assert.deepEqual(v.needAmounts({...state,paid:30n}), {demand:70n,excess:0n}); });

test('amounts_paid_100', () => { assert.deepEqual(v.needAmounts({...state,paid:100n}), {demand:0n,excess:0n}); });

test('amounts_paid_150', () => { assert.deepEqual(v.needAmounts({...state,paid:150n}), {demand:0n,excess:50n}); });

test('rejects_negative_paid', () => { assert.deepEqual(v.validDualNeed({...state,paid:-1n}), false); });

test('rejects_overflow_paid', () => { assert.deepEqual(v.validDualNeed({...state,paid:MAX_QUANTA+1n}), false); });

test('revision_amount_0', () => { assert.deepEqual(v.reviseValuation(state,1n,{...next,amount:0n}), {...state,valuation:{...next,amount:0n}}); });

test('revision_amount_20', () => { assert.deepEqual(v.reviseValuation(state,1n,{...next,amount:20n}), {...state,valuation:{...next,amount:20n}}); });

test('revision_amount_30', () => { assert.deepEqual(v.reviseValuation(state,1n,{...next,amount:30n}), {...state,valuation:{...next,amount:30n}}); });

test('revision_amount_60', () => { assert.deepEqual(v.reviseValuation(state,1n,{...next,amount:60n}), {...state,valuation:{...next,amount:60n}}); });

test('revision_amount_100', () => { assert.deepEqual(v.reviseValuation(state,1n,{...next,amount:100n}), {...state,valuation:{...next,amount:100n}}); });

test('revision_amount_200', () => { assert.deepEqual(v.reviseValuation(state,1n,{...next,amount:200n}), {...state,valuation:{...next,amount:200n}}); });

test('revision_rejects_old', () => { assert.deepEqual(v.reviseValuation(state,0n, next), null); });

test('revision_rejects_same', () => { assert.deepEqual(v.reviseValuation(state,1n, valuation), null); });

test('revision_rejects_skip', () => { assert.deepEqual(v.reviseValuation(state,1n, {...next,version:3n}), null); });

test('revision_rejects_bad_window', () => { assert.deepEqual(v.reviseValuation(state,1n, {...next,validUntil:0n}), null); });

test('revision_version_exhaustion', () => { assert.deepEqual(v.reviseValuation({...state,valuation:{...valuation,version:MAX_U64}},MAX_U64,next), null); });

test('revision_exact_successor', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next}), true); });

test('revision_rejects_paid', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,paid:0n}), false); });

test('revision_rejects_paid_increase', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,paid:31n}), false); });

test('revision_rejects_changed_policy', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,identity:{...identity,projectPolicy:'99'.repeat(28)}}), false); });

test('revision_rejects_changed_key', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,identity:{...identity,obligationKey:'99'.repeat(32)}}), false); });

test('revision_rejects_changed_category', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,identity:{...identity,category:'aa'}}), false); });

test('revision_rejects_changed_recipient', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,identity:{...identity,recipient:'99'.repeat(28)}}), false); });

test('revision_rejects_changed_authority', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,identity:{...identity,valuationAuthority:'99'.repeat(28)}}), false); });

test('revision_rejects_changed_mode', () => { assert.deepEqual(v.validValuationRevision(state,1n,{...state,valuation:next,identity:{...identity,mode:'FULL_REQUIRED'}}), false); });

test('credit_partial', () => { assert.deepEqual(v.creditDualNeed(state,1n,7n,3n,100n), {...state,paid:51n}); });

test('credit_exact', () => { assert.deepEqual(v.creditDualNeed(state,1n,7n,10n,70n), {...state,paid:100n}); });

test('credit_exceeds', () => { assert.deepEqual(v.creditDualNeed(state,1n,7n,11n,100n), null); });

test('credit_limit', () => { assert.deepEqual(v.creditDualNeed(state,1n,7n,3n,20n), null); });

test('credit_zero', () => { assert.deepEqual(v.creditDualNeed(state,1n,7n,0n,100n), null); });

test('credit_zero_rate', () => { assert.deepEqual(v.creditDualNeed(state,1n,0n,3n,100n), null); });

test('credit_zero_auth', () => { assert.deepEqual(v.creditDualNeed(state,1n,7n,3n,0n), null); });

test('credit_stale', () => { assert.deepEqual(v.creditDualNeed(state,2n,7n,3n,100n), null); });

test('credit_full_exact', () => { assert.deepEqual(v.creditDualNeed(full,1n,7n,10n,70n), {...full,paid:100n}); });

test('credit_full_partial', () => { assert.deepEqual(v.creditDualNeed(full,1n,7n,9n,70n), null); });

test('credit_full_nonrepresentable', () => { assert.deepEqual(v.creditDualNeed(full,1n,6n,11n,70n), null); });

test('credit_full_exceeds_auth', () => { assert.deepEqual(v.creditDualNeed(full,1n,7n,10n,69n), null); });

test('credit_after_reduction', () => { assert.deepEqual(v.creditDualNeed({...state,valuation:{...next,amount:20n}},2n,1n,1n,100n), null); });

test('credit_after_increase', () => { assert.deepEqual(v.creditDualNeed({...state,valuation:{...next,amount:200n}},2n,7n,20n,170n), {...state,valuation:{...next,amount:200n},paid:170n}); });

test('credit_aggregate_gt_u64', () => { assert.deepEqual(v.creditDualNeed({...state,valuation:{...valuation,amount:MAX_QUANTA}},1n,1n,MAX_U64+1n,MAX_QUANTA), {...state,valuation:{...valuation,amount:MAX_QUANTA},paid:30n+MAX_U64+1n}); });

test('credit_prevents_product_overflow', () => { assert.deepEqual(v.creditDualNeed({...state,valuation:{...valuation,amount:MAX_QUANTA}},1n,MAX_RATE,MAX_QUANTA,MAX_QUANTA), null); });

test('credit_rate_out_of_range', () => { assert.deepEqual(v.creditDualNeed(state,1n,MAX_RATE+1n,1n,MAX_QUANTA), null); });

test('credit_valid_successor', () => { assert.deepEqual(v.validDualNeedCredit(state,1n,7n,3n,100n,{...state,paid:51n}), true); });

test('credit_rejects_revision_in_same_transition', () => { assert.deepEqual(v.validDualNeedCredit(state,1n,7n,3n,100n,{...state,valuation:next,paid:51n}), false); });

test('credit_rejects_wrong_paid', () => { assert.deepEqual(v.validDualNeedCredit(state,1n,7n,3n,100n,{...state,paid:50n}), false); });

test('strict JS shapes and domains', () => {
  for (const bad of [null, [], {}, {...state,extra:0}, {...state,paid:30}, {...state,paid:'30'}, {...state,identity:{...identity,mode:'UNKNOWN'}}, {...state,identity:{...identity,recipient:'a'.repeat(55)+'\n'}}]) assert.equal(v.validDualNeed(bad), false);
  const getter = {...state}; Object.defineProperty(getter,'paid',{get(){throw new Error('getter executed')}});
  assert.equal(v.validDualNeed(getter),false);
  assert.equal(v.validValuationRevision(state,1n,null),false);
  assert.equal(v.validDualNeedCredit(state,1n,7n,3n,100n,null),false);
});
test('transitions do not mutate or alias inputs', () => {
  const before = structuredClone(state); const replacement = structuredClone(next);
  const after = v.reviseValuation(before,1n,replacement);
  after.identity.category='aa'; after.valuation.amount=0n;
  assert.deepEqual(before,state); assert.deepEqual(replacement,next);
  const paid = v.creditDualNeed(before,1n,7n,3n,100n);
  paid.valuation.amount=1n; assert.deepEqual(before,state);
});
test('historical recognition survives rate and valuation changes', () => {
  let s = v.initialDualNeed(identity,{...valuation,amount:1000n});
  s = v.creditDualNeed(s,1n,7n,10n,1000n);
  s = v.reviseValuation(s,1n,{...next,amount:50n});
  assert.deepEqual(v.needAmounts(s),{demand:0n,excess:20n});
  assert.equal(v.creditDualNeed(s,2n,1n,1n,1000n),null);
  s = v.reviseValuation(s,2n,{...next,version:3n,amount:200n});
  assert.equal(v.creditDualNeed(s,2n,9n,10n,1000n),null);
  s = v.creditDualNeed(s,3n,9n,10n,130n);
  assert.equal(s.paid,160n); assert.deepEqual(v.needAmounts(s),{demand:40n,excess:0n});
});
test('exhaustive independent credit oracle', () => {
  let count=0;
  for(const mode of ['PARTIAL_ALLOWED','FULL_REQUIRED']) for(let amount=0;amount<=8;amount++) for(let paid=0;paid<=8;paid++) for(let k=1;k<=5;k++) for(let l=0;l<=8;l++) for(let auth=0;auth<=8;auth++) {
    const s={identity:{...identity,mode},valuation:{...valuation,amount:BigInt(amount)},paid:BigInt(paid)};
    const d=k*l;
    const ok=d>0 && paid+d<=amount && d<=auth && (mode!=='FULL_REQUIRED'||paid+d===amount);
    const after=v.creditDualNeed(s,1n,BigInt(k),BigInt(l),BigInt(auth));
    assert.equal(after===null,!ok); if(ok) assert.equal(after.paid,BigInt(paid+d)); count++;
  }
  assert.equal(count,65610);
});
