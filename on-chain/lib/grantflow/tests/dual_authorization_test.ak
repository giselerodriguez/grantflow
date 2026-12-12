// FIX-003F3A. Fixture nominal dual equivalente al caso single de F2B.
use grantflow/dual_settlement.{DualCommitment, AgreementPosition, NeedPosition, DualLine, DualContext, DualBatch}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_arithmetic.{max_u64, max_quanta}
use grantflow/dual_authorization.{NeedAuthorization, AuthorizationContext, AuthorizedNeed, AuthorizedEffects, valid_need_authorization, authorization_residual, revise_need_authorization, bound_authorization_residual, compose_authorized_effects, valid_authorized_effects}

fn fixture_time_window_0() -> TimeWindow {
  TimeWindow {
    valid_from: 20,
    valid_until: 30,
  }
}

fn fixture_time_window_1() -> TimeWindow {
  TimeWindow {
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_context_2() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_3() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 0,
    refunded: 0,
    balance: 20,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_agreement_identity_4() -> DualAgreementIdentity {
  DualAgreementIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  }
}

fn fixture_dual_agreement_terms_5() -> DualAgreementTerms {
  DualAgreementTerms {
    version: 1,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000006",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_category_budget_6() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 0,
  }
}

fn fixture_need_budget_7() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 0,
  }
}

fn fixture_need_budget_8() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    limit: 100,
    spent: 0,
  }
}

fn fixture_agreement_budget_9() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 0,
    categories: [fixture_category_budget_6()],
    needs: [fixture_need_budget_7(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_10() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_9(),
  }
}

fn fixture_agreement_position_11() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_10(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_identity_12() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    valuation_authority: #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    mode: PartialAllowed,
  }
}

fn fixture_need_valuation_13() -> NeedValuation {
  NeedValuation {
    version: 1,
    amount: 100,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000005",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_need_14() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 0,
  }
}

fn fixture_need_position_15() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_14(),
    technical_deposit: 5,
    authorized_residual: 100,
  }
}

fn fixture_dual_line_16() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 2,
    quanta: 14,
  }
}

fn fixture_dual_batch_17() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_16()],
    nominal_total: 2,
    recognized_total: 14,
  }
}

fn grant() -> NeedAuthorization {
  let n = fixture_dual_need_14()
  NeedAuthorization {
    project_policy: n.identity.project_policy,
    obligation_key: n.identity.obligation_key,
    version: 1,
    limit: 100,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000007",
    window: fixture_time_window_1(),
  }
}
fn common() -> AuthorizationContext {
  let a = grant()
  AuthorizationContext { version: a.version, evidence_hash: a.evidence_hash, window: a.window }
}
fn position() -> AuthorizedNeed {
  AuthorizedNeed { state: fixture_dual_need_14(), technical_deposit: 5, authorization: grant() }
}

test authorization_single() {
  let b = fixture_dual_batch_17()
  let n = position()
  expect Some(result) = compose_authorized_effects(b, common(), [n])
  expect [next] = result.needs
  and {
    next.state.paid == 14,
    next.authorization == n.authorization,
    next.technical_deposit == 5,
    authorization_residual(next.state, next.authorization) == Some(86),
    result.effects.recognized_total == 14,
    valid_authorized_effects(b, common(), [n], result),
  }
}
test reject_forged_residual() {
  let b = fixture_dual_batch_17()
  let p = fixture_need_position_15()
  compose_authorized_effects(DualBatch { ..b, needs: [NeedPosition { ..p, authorized_residual: 101 }] }, common(), [position()]) == None
}
test reject_changed_cap() {
  let n = position()
  let a = n.authorization
  compose_authorized_effects(fixture_dual_batch_17(), common(), [AuthorizedNeed { ..n, authorization: NeedAuthorization { ..a, limit: 101 } }]) == None
}
test reject_missing_authorization() {
  compose_authorized_effects(fixture_dual_batch_17(), common(), []) == None
}
test reject_duplicate_authorization() {
  compose_authorized_effects(fixture_dual_batch_17(), common(), [position(), position()]) == None
}
test reject_wrong_deposit() {
  let n = position()
  compose_authorized_effects(fixture_dual_batch_17(), common(), [AuthorizedNeed { ..n, technical_deposit: 6 }]) == None
}
test reject_wrong_state() {
  let n = position()
  let s = n.state
  compose_authorized_effects(fixture_dual_batch_17(), common(), [AuthorizedNeed { ..n, state: DualNeed { ..s, paid: 1 } }]) == None
}
test reject_stale_version() {
  let c = common()
  compose_authorized_effects(fixture_dual_batch_17(), AuthorizationContext { ..c, version: 2 }, [position()]) == None
}
test reject_wrong_evidence() {
  let c = common()
  compose_authorized_effects(fixture_dual_batch_17(), AuthorizationContext { ..c, evidence_hash: #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff" }, [position()]) == None
}
test reject_wrong_window() {
  let c = common()
  compose_authorized_effects(fixture_dual_batch_17(), AuthorizationContext { ..c, window: TimeWindow { valid_from: 0, valid_until: 101 } }, [position()]) == None
}
test reject_other_project() {
  let a = grant()
  authorization_residual(fixture_dual_need_14(), NeedAuthorization { ..a, project_policy: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" }) == None
}
test reject_other_need() {
  let a = grant()
  authorization_residual(fixture_dual_need_14(), NeedAuthorization { ..a, obligation_key: #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff" }) == None
}
test revision_preserves_history() {
  let n = fixture_dual_need_14()
  let paid = DualNeed { ..n, paid: 70 }
  let a = grant()
  expect Some(lower) = revise_need_authorization(paid, a, NeedAuthorization { ..a, version: 2, limit: 50 })
  expect Some(upper) = revise_need_authorization(paid, lower, NeedAuthorization { ..lower, version: 3, limit: 200 })
  authorization_residual(paid, lower) == Some(0) && authorization_residual(paid, upper) == Some(130)
}
test reject_revision_same_version() {
  let a = grant()
  revise_need_authorization(fixture_dual_need_14(), a, NeedAuthorization { ..a, limit: 200 }) == None
}
test reject_revision_skip() {
  let a = grant()
  revise_need_authorization(fixture_dual_need_14(), a, NeedAuthorization { ..a, version: 3 }) == None
}
test reject_version_reset() {
  let a = grant()
  revise_need_authorization(fixture_dual_need_14(), NeedAuthorization { ..a, version: max_u64 }, a) == None
}
test reject_invalid_limit() {
  let a = grant()
  !valid_need_authorization(NeedAuthorization { ..a, limit: -1 }) && !valid_need_authorization(NeedAuthorization { ..a, limit: max_quanta + 1 })
}
test max_history_exhausted() {
  let a = grant()
  let n = fixture_dual_need_14()
  authorization_residual(DualNeed { ..n, paid: max_quanta }, NeedAuthorization { ..a, limit: max_quanta }) == Some(0)
}
test reject_successor_cap_change() {
  let b = fixture_dual_batch_17()
  let n = position()
  expect Some(result) = compose_authorized_effects(b, common(), [n])
  expect [next] = result.needs
  let a = next.authorization
  let forged = AuthorizedNeed { ..next, authorization: NeedAuthorization { ..a, limit: 200 } }
  !valid_authorized_effects(b, common(), [n], AuthorizedEffects { ..result, needs: [forged] })
}
test previous_residual_not_reusable() {
  let a = grant()
  let n = fixture_dual_need_14()
  bound_authorization_residual(DualNeed { ..n, paid: 14 }, a, common()) == Some(86)
}
