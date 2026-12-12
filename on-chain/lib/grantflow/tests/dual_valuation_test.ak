use grantflow/dual_arithmetic.{max_u64, max_rate, max_quanta}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, NeedAmounts, PartialAllowed, FullRequired, valid_need_identity, valid_valuation, valid_dual_need, initial_dual_need, need_amounts, revise_valuation, valid_valuation_revision, credit_dual_need, valid_dual_need_credit}

fn identity() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"11111111111111111111111111111111111111111111111111111111",
    obligation_key: #"2222222222222222222222222222222222222222222222222222222222222222",
    category: #"abcd",
    recipient: #"33333333333333333333333333333333333333333333333333333333",
    valuation_authority: #"44444444444444444444444444444444444444444444444444444444",
    mode: PartialAllowed,
  }
}

fn valuation() -> NeedValuation {
  NeedValuation { version: 1, amount: 100, evidence_hash: #"5555555555555555555555555555555555555555555555555555555555555555", valid_from: 100, valid_until: 200 }
}

fn state() -> DualNeed {
  DualNeed { identity: identity(), valuation: valuation(), paid: 30 }
}

fn next() -> NeedValuation {
  let base_valuation = valuation()
  NeedValuation { ..base_valuation, version: 2, amount: 60, evidence_hash: #"6666666666666666666666666666666666666666666666666666666666666666" }
}

fn full() -> DualNeed {
  let base_identity = identity()
  let base_state = state()
  DualNeed { ..base_state, identity: DualNeedIdentity { ..base_identity, mode: FullRequired } }
}

test initial_zero_paid() {
  let base_state = state()
  initial_dual_need(identity(), valuation()) == Some(DualNeed { ..base_state, paid: 0 })
}

test initial_rejects_version_two() {
  initial_dual_need(identity(), next()) == None
}

test identity_invalid_project_policy() {
  let base_identity = identity()
  valid_need_identity(DualNeedIdentity { ..base_identity, project_policy: #"" }) == False
}

test identity_invalid_obligation_key() {
  let base_identity = identity()
  valid_need_identity(DualNeedIdentity { ..base_identity, obligation_key: #"" }) == False
}

test identity_invalid_category() {
  let base_identity = identity()
  valid_need_identity(DualNeedIdentity { ..base_identity, category: #"" }) == False
}

test identity_invalid_recipient() {
  let base_identity = identity()
  valid_need_identity(DualNeedIdentity { ..base_identity, recipient: #"" }) == False
}

test identity_invalid_valuation_authority() {
  let base_identity = identity()
  valid_need_identity(DualNeedIdentity { ..base_identity, valuation_authority: #"" }) == False
}

test category_too_long() {
  let base_identity = identity()
  valid_need_identity(DualNeedIdentity { ..base_identity, category: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" }) == False
}

test version_zero() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, version: 0 }) == False
}

test version_overflow() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, version: max_u64 + 1 }) == False
}

test amount_negative() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, amount: -1 }) == False
}

test amount_overflow() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, amount: max_quanta + 1 }) == False
}

test hash_invalid() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, evidence_hash: #"" }) == False
}

test interval_empty() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, valid_until: 100 }) == False
}

test interval_reversed() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, valid_until: 99 }) == False
}

test time_negative() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, valid_from: -1 }) == False
}

test time_overflow() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, valid_until: max_u64 + 1 }) == False
}

test valuation_zero() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, amount: 0 }) == True
}

test valuation_max() {
  let base_valuation = valuation()
  valid_valuation(NeedValuation { ..base_valuation, amount: max_quanta, version: max_u64, valid_until: max_u64 }) == True
}

test amounts_paid_0() {
  let base_state = state()
  need_amounts(DualNeed { ..base_state, paid: 0 }) == Some(NeedAmounts { demand: 100, excess: 0 })
}

test amounts_paid_30() {
  let base_state = state()
  need_amounts(DualNeed { ..base_state, paid: 30 }) == Some(NeedAmounts { demand: 70, excess: 0 })
}

test amounts_paid_100() {
  let base_state = state()
  need_amounts(DualNeed { ..base_state, paid: 100 }) == Some(NeedAmounts { demand: 0, excess: 0 })
}

test amounts_paid_150() {
  let base_state = state()
  need_amounts(DualNeed { ..base_state, paid: 150 }) == Some(NeedAmounts { demand: 0, excess: 50 })
}

test rejects_negative_paid() {
  let base_state = state()
  valid_dual_need(DualNeed { ..base_state, paid: -1 }) == False
}

test rejects_overflow_paid() {
  let base_state = state()
  valid_dual_need(DualNeed { ..base_state, paid: max_quanta + 1 }) == False
}

test revision_amount_0() {
  let base_next = next()
  let base_state = state()
  revise_valuation(state(), 1, NeedValuation { ..base_next, amount: 0 }) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 0 } })
}

test revision_amount_20() {
  let base_next = next()
  let base_state = state()
  revise_valuation(state(), 1, NeedValuation { ..base_next, amount: 20 }) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 20 } })
}

test revision_amount_30() {
  let base_next = next()
  let base_state = state()
  revise_valuation(state(), 1, NeedValuation { ..base_next, amount: 30 }) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 30 } })
}

test revision_amount_60() {
  let base_next = next()
  let base_state = state()
  revise_valuation(state(), 1, NeedValuation { ..base_next, amount: 60 }) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 60 } })
}

test revision_amount_100() {
  let base_next = next()
  let base_state = state()
  revise_valuation(state(), 1, NeedValuation { ..base_next, amount: 100 }) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 100 } })
}

test revision_amount_200() {
  let base_next = next()
  let base_state = state()
  revise_valuation(state(), 1, NeedValuation { ..base_next, amount: 200 }) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 200 } })
}

test revision_rejects_old() {
  revise_valuation(state(), 0, next()) == None
}

test revision_rejects_same() {
  revise_valuation(state(), 1, valuation()) == None
}

test revision_rejects_skip() {
  let base_next = next()
  revise_valuation(state(), 1, NeedValuation { ..base_next, version: 3 }) == None
}

test revision_rejects_bad_window() {
  let base_next = next()
  revise_valuation(state(), 1, NeedValuation { ..base_next, valid_until: 0 }) == None
}

test revision_version_exhaustion() {
  let base_state = state()
  let base_valuation = valuation()
  revise_valuation(DualNeed { ..base_state, valuation: NeedValuation { ..base_valuation, version: max_u64 } }, max_u64, next()) == None
}

test revision_exact_successor() {
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next() }) == True
}

test revision_rejects_paid() {
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), paid: 0 }) == False
}

test revision_rejects_paid_increase() {
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), paid: 31 }) == False
}

test revision_rejects_changed_policy() {
  let base_identity = identity()
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), identity: DualNeedIdentity { ..base_identity, project_policy: #"99999999999999999999999999999999999999999999999999999999" } }) == False
}

test revision_rejects_changed_key() {
  let base_identity = identity()
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), identity: DualNeedIdentity { ..base_identity, obligation_key: #"9999999999999999999999999999999999999999999999999999999999999999" } }) == False
}

test revision_rejects_changed_category() {
  let base_identity = identity()
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), identity: DualNeedIdentity { ..base_identity, category: #"aa" } }) == False
}

test revision_rejects_changed_recipient() {
  let base_identity = identity()
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), identity: DualNeedIdentity { ..base_identity, recipient: #"99999999999999999999999999999999999999999999999999999999" } }) == False
}

test revision_rejects_changed_authority() {
  let base_identity = identity()
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), identity: DualNeedIdentity { ..base_identity, valuation_authority: #"99999999999999999999999999999999999999999999999999999999" } }) == False
}

test revision_rejects_changed_mode() {
  let base_identity = identity()
  let base_state = state()
  valid_valuation_revision(state(), 1, DualNeed { ..base_state, valuation: next(), identity: DualNeedIdentity { ..base_identity, mode: FullRequired } }) == False
}

test credit_partial() {
  let base_state = state()
  credit_dual_need(state(), 1, 7, 3, 100) == Some(DualNeed { ..base_state, paid: 51 })
}

test credit_exact() {
  let base_state = state()
  credit_dual_need(state(), 1, 7, 10, 70) == Some(DualNeed { ..base_state, paid: 100 })
}

test credit_exceeds() {
  credit_dual_need(state(), 1, 7, 11, 100) == None
}

test credit_limit() {
  credit_dual_need(state(), 1, 7, 3, 20) == None
}

test credit_zero() {
  credit_dual_need(state(), 1, 7, 0, 100) == None
}

test credit_zero_rate() {
  credit_dual_need(state(), 1, 0, 3, 100) == None
}

test credit_zero_auth() {
  credit_dual_need(state(), 1, 7, 3, 0) == None
}

test credit_stale() {
  credit_dual_need(state(), 2, 7, 3, 100) == None
}

test credit_full_exact() {
  let base_full = full()
  credit_dual_need(full(), 1, 7, 10, 70) == Some(DualNeed { ..base_full, paid: 100 })
}

test credit_full_partial() {
  credit_dual_need(full(), 1, 7, 9, 70) == None
}

test credit_full_nonrepresentable() {
  credit_dual_need(full(), 1, 6, 11, 70) == None
}

test credit_full_exceeds_auth() {
  credit_dual_need(full(), 1, 7, 10, 69) == None
}

test credit_after_reduction() {
  let base_next = next()
  let base_state = state()
  credit_dual_need(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 20 } }, 2, 1, 1, 100) == None
}

test credit_after_increase() {
  let base_next = next()
  let base_state = state()
  credit_dual_need(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 200 } }, 2, 7, 20, 170) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_next, amount: 200 }, paid: 170 })
}

test credit_aggregate_gt_u64() {
  let base_state = state()
  let base_valuation = valuation()
  credit_dual_need(DualNeed { ..base_state, valuation: NeedValuation { ..base_valuation, amount: max_quanta } }, 1, 1, max_u64 + 1, max_quanta) == Some(DualNeed { ..base_state, valuation: NeedValuation { ..base_valuation, amount: max_quanta }, paid: 30 + max_u64 + 1 })
}

test credit_prevents_product_overflow() {
  let base_state = state()
  let base_valuation = valuation()
  credit_dual_need(DualNeed { ..base_state, valuation: NeedValuation { ..base_valuation, amount: max_quanta } }, 1, max_rate, max_quanta, max_quanta) == None
}

test credit_rate_out_of_range() {
  credit_dual_need(state(), 1, max_rate + 1, 1, max_quanta) == None
}

test credit_valid_successor() {
  let base_state = state()
  valid_dual_need_credit(state(), 1, 7, 3, 100, DualNeed { ..base_state, paid: 51 }) == True
}

test credit_rejects_revision_in_same_transition() {
  let base_state = state()
  valid_dual_need_credit(state(), 1, 7, 3, 100, DualNeed { ..base_state, valuation: next(), paid: 51 }) == False
}

test credit_rejects_wrong_paid() {
  let base_state = state()
  valid_dual_need_credit(state(), 1, 7, 3, 100, DualNeed { ..base_state, paid: 50 }) == False
}
