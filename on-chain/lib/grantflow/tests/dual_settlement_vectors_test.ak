// Generado por off-chain/experiments/dual-settlement-vectors.mjs. No editar a mano.
// Resultados de referencia JS; ejecución Aiken independiente requerida.
use grantflow/dual_settlement.{DualCommitment, AgreementPosition, NeedPosition, DualLine, DualContext, DualBatch, NominalPayment, DualEffects, DualStateEffects, compose_dual_effects, compose_dual_state_effects, compose_dual_state_effects_once, compose_dual_state_effects_grouped, compose_dual_state_effects_fused, compose_dual_state_effects_resolved, valid_dual_effects}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, FullRequired, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget}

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

fn fixture_dual_commitment_18() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 2,
    refunded: 0,
    balance: 18,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_19() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 14,
  }
}

fn fixture_need_budget_20() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 14,
  }
}

fn fixture_agreement_budget_21() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 14,
    categories: [fixture_category_budget_19()],
    needs: [fixture_need_budget_20(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_22() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_21(),
  }
}

fn fixture_agreement_position_23() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_22(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_24() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 14,
  }
}

fn fixture_need_position_25() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_24(),
    technical_deposit: 5,
    authorized_residual: 86,
  }
}

fn fixture_nominal_payment_26() -> NominalPayment {
  NominalPayment {
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 2,
  }
}

fn fixture_dual_effects_27() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_18()],
    agreements: [fixture_agreement_position_23()],
    needs: [fixture_need_position_25()],
    payments: [fixture_nominal_payment_26()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    k: 7,
    nominal_total: 2,
    recognized_total: 14,
  }
}

fn fixture_dual_commitment_28() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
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

fn fixture_dual_need_identity_29() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    valuation_authority: #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    mode: PartialAllowed,
  }
}

fn fixture_dual_need_30() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_29(),
    valuation: fixture_need_valuation_13(),
    paid: 0,
  }
}

fn fixture_need_position_31() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_30(),
    technical_deposit: 5,
    authorized_residual: 100,
  }
}

fn fixture_dual_line_32() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 4,
    quanta: 28,
  }
}

fn fixture_dual_line_33() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 6,
    quanta: 42,
  }
}

fn fixture_dual_batch_34() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_28()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15(), fixture_need_position_31()],
    selected_full: [],
    lines: [fixture_dual_line_32(), fixture_dual_line_33()],
    nominal_total: 10,
    recognized_total: 70,
  }
}

fn fixture_dual_commitment_35() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 4,
    refunded: 0,
    balance: 16,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_36() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 6,
    refunded: 0,
    balance: 14,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_37() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 70,
  }
}

fn fixture_need_budget_38() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 28,
  }
}

fn fixture_need_budget_39() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    limit: 100,
    spent: 42,
  }
}

fn fixture_agreement_budget_40() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 70,
    categories: [fixture_category_budget_37()],
    needs: [fixture_need_budget_38(), fixture_need_budget_39()],
  }
}

fn fixture_dual_agreement_41() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_40(),
  }
}

fn fixture_agreement_position_42() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_41(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_43() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 28,
  }
}

fn fixture_need_position_44() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_43(),
    technical_deposit: 5,
    authorized_residual: 72,
  }
}

fn fixture_dual_need_45() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_29(),
    valuation: fixture_need_valuation_13(),
    paid: 42,
  }
}

fn fixture_need_position_46() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_45(),
    technical_deposit: 5,
    authorized_residual: 58,
  }
}

fn fixture_nominal_payment_47() -> NominalPayment {
  NominalPayment {
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 10,
  }
}

fn fixture_dual_effects_48() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_35(), fixture_dual_commitment_36()],
    agreements: [fixture_agreement_position_42()],
    needs: [fixture_need_position_44(), fixture_need_position_46()],
    payments: [fixture_nominal_payment_47()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    k: 7,
    nominal_total: 10,
    recognized_total: 70,
  }
}

fn fixture_dual_commitment_49() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    funder: #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc",
    contributed: 20,
    disbursed: 0,
    refunded: 0,
    balance: 20,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_agreement_identity_50() -> DualAgreementIdentity {
  DualAgreementIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    funder: #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc",
  }
}

fn fixture_dual_agreement_51() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_50(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_9(),
  }
}

fn fixture_agreement_position_52() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_51(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_identity_53() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    valuation_authority: #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    mode: FullRequired,
  }
}

fn fixture_need_valuation_54() -> NeedValuation {
  NeedValuation {
    version: 1,
    amount: 70,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000005",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_need_55() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_53(),
    valuation: fixture_need_valuation_54(),
    paid: 0,
  }
}

fn fixture_need_position_56() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_55(),
    technical_deposit: 5,
    authorized_residual: 70,
  }
}

fn fixture_dual_line_57() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 6,
    quanta: 42,
  }
}

fn fixture_dual_batch_58() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_49()],
    agreements: [fixture_agreement_position_11(), fixture_agreement_position_52()],
    needs: [fixture_need_position_56()],
    selected_full: [#"000000000000000000000000000000000000000000000000000000000000001e"],
    lines: [fixture_dual_line_32(), fixture_dual_line_57()],
    nominal_total: 10,
    recognized_total: 70,
  }
}

fn fixture_dual_commitment_59() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    funder: #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc",
    contributed: 20,
    disbursed: 6,
    refunded: 0,
    balance: 14,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_60() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 28,
  }
}

fn fixture_agreement_budget_61() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 28,
    categories: [fixture_category_budget_60()],
    needs: [fixture_need_budget_38(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_62() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_61(),
  }
}

fn fixture_agreement_position_63() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_62(),
    technical_deposit: 5,
  }
}

fn fixture_category_budget_64() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 42,
  }
}

fn fixture_need_budget_65() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 42,
  }
}

fn fixture_agreement_budget_66() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 42,
    categories: [fixture_category_budget_64()],
    needs: [fixture_need_budget_65(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_67() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_50(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_66(),
  }
}

fn fixture_agreement_position_68() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_67(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_69() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_53(),
    valuation: fixture_need_valuation_54(),
    paid: 70,
  }
}

fn fixture_need_position_70() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_69(),
    technical_deposit: 5,
    authorized_residual: 0,
  }
}

fn fixture_dual_effects_71() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_35(), fixture_dual_commitment_59()],
    agreements: [fixture_agreement_position_63(), fixture_agreement_position_68()],
    needs: [fixture_need_position_70()],
    payments: [fixture_nominal_payment_47()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc"],
    k: 7,
    nominal_total: 10,
    recognized_total: 70,
  }
}

fn fixture_dual_need_identity_72() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    recipient: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd",
    valuation_authority: #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    mode: PartialAllowed,
  }
}

fn fixture_dual_need_73() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_72(),
    valuation: fixture_need_valuation_13(),
    paid: 0,
  }
}

fn fixture_need_position_74() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_73(),
    technical_deposit: 5,
    authorized_residual: 100,
  }
}

fn fixture_dual_line_75() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    valuation_version: 1,
    recipient: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd",
    lovelace: 2,
    quanta: 14,
  }
}

fn fixture_dual_line_76() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 3,
    quanta: 21,
  }
}

fn fixture_dual_batch_77() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_49()],
    agreements: [fixture_agreement_position_11(), fixture_agreement_position_52()],
    needs: [fixture_need_position_15(), fixture_need_position_74()],
    selected_full: [],
    lines: [fixture_dual_line_75(), fixture_dual_line_76()],
    nominal_total: 5,
    recognized_total: 35,
  }
}

fn fixture_dual_commitment_78() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    funder: #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc",
    contributed: 20,
    disbursed: 3,
    refunded: 0,
    balance: 17,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_need_budget_79() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    limit: 100,
    spent: 14,
  }
}

fn fixture_agreement_budget_80() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 14,
    categories: [fixture_category_budget_19()],
    needs: [fixture_need_budget_7(), fixture_need_budget_79()],
  }
}

fn fixture_dual_agreement_81() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_80(),
  }
}

fn fixture_agreement_position_82() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_81(),
    technical_deposit: 5,
  }
}

fn fixture_category_budget_83() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 21,
  }
}

fn fixture_need_budget_84() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 21,
  }
}

fn fixture_agreement_budget_85() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 21,
    categories: [fixture_category_budget_83()],
    needs: [fixture_need_budget_84(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_86() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_50(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_85(),
  }
}

fn fixture_agreement_position_87() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_86(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_88() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 21,
  }
}

fn fixture_need_position_89() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_88(),
    technical_deposit: 5,
    authorized_residual: 79,
  }
}

fn fixture_dual_need_90() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_72(),
    valuation: fixture_need_valuation_13(),
    paid: 14,
  }
}

fn fixture_need_position_91() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_90(),
    technical_deposit: 5,
    authorized_residual: 86,
  }
}

fn fixture_nominal_payment_92() -> NominalPayment {
  NominalPayment {
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 3,
  }
}

fn fixture_nominal_payment_93() -> NominalPayment {
  NominalPayment {
    recipient: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd",
    lovelace: 2,
  }
}

fn fixture_dual_effects_94() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_18(), fixture_dual_commitment_78()],
    agreements: [fixture_agreement_position_82(), fixture_agreement_position_87()],
    needs: [fixture_need_position_89(), fixture_need_position_91()],
    payments: [fixture_nominal_payment_92(), fixture_nominal_payment_93()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc"],
    k: 7,
    nominal_total: 5,
    recognized_total: 35,
  }
}

fn fixture_dual_context_95() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 9,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_96() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 5,
    refunded: 0,
    balance: 15,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_97() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 30,
  }
}

fn fixture_need_budget_98() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 30,
  }
}

fn fixture_agreement_budget_99() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 30,
    categories: [fixture_category_budget_97()],
    needs: [fixture_need_budget_98(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_100() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_99(),
  }
}

fn fixture_agreement_position_101() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_100(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_102() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 30,
  }
}

fn fixture_need_position_103() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_102(),
    technical_deposit: 5,
    authorized_residual: 70,
  }
}

fn fixture_dual_line_104() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 3,
    quanta: 27,
  }
}

fn fixture_dual_batch_105() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_95(),
    commitments: [fixture_dual_commitment_96()],
    agreements: [fixture_agreement_position_101()],
    needs: [fixture_need_position_103()],
    selected_full: [],
    lines: [fixture_dual_line_104()],
    nominal_total: 3,
    recognized_total: 27,
  }
}

fn fixture_dual_commitment_106() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 8,
    refunded: 0,
    balance: 12,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_107() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 57,
  }
}

fn fixture_need_budget_108() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 57,
  }
}

fn fixture_agreement_budget_109() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 57,
    categories: [fixture_category_budget_107()],
    needs: [fixture_need_budget_108(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_110() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_109(),
  }
}

fn fixture_agreement_position_111() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_110(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_112() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 57,
  }
}

fn fixture_need_position_113() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_112(),
    technical_deposit: 5,
    authorized_residual: 43,
  }
}

fn fixture_dual_effects_114() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_106()],
    agreements: [fixture_agreement_position_111()],
    needs: [fixture_need_position_113()],
    payments: [fixture_nominal_payment_92()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    k: 9,
    nominal_total: 3,
    recognized_total: 27,
  }
}

fn fixture_dual_context_115() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 10,
    tx_window: fixture_time_window_1(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_line_116() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_batch_117() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_115(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_commitment_118() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 1,
    refunded: 0,
    balance: 19,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_119() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 7,
  }
}

fn fixture_need_budget_120() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 7,
  }
}

fn fixture_agreement_budget_121() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 7,
    categories: [fixture_category_budget_119()],
    needs: [fixture_need_budget_120(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_122() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_121(),
  }
}

fn fixture_agreement_position_123() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_122(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_124() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 7,
  }
}

fn fixture_need_position_125() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_124(),
    technical_deposit: 5,
    authorized_residual: 93,
  }
}

fn fixture_nominal_payment_126() -> NominalPayment {
  NominalPayment {
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
  }
}

fn fixture_dual_effects_127() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_118()],
    agreements: [fixture_agreement_position_123()],
    needs: [fixture_need_position_125()],
    payments: [fixture_nominal_payment_126()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    k: 7,
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_agreement_budget_128() -> AgreementBudget {
  AgreementBudget {
    total_limit: 70,
    spent: 0,
    categories: [fixture_category_budget_6()],
    needs: [fixture_need_budget_7(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_129() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_128(),
  }
}

fn fixture_agreement_position_130() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_129(),
    technical_deposit: 5,
  }
}

fn fixture_dual_batch_131() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_28()],
    agreements: [fixture_agreement_position_130()],
    needs: [fixture_need_position_15(), fixture_need_position_31()],
    selected_full: [],
    lines: [fixture_dual_line_32(), fixture_dual_line_33()],
    nominal_total: 10,
    recognized_total: 70,
  }
}

fn fixture_agreement_budget_132() -> AgreementBudget {
  AgreementBudget {
    total_limit: 70,
    spent: 70,
    categories: [fixture_category_budget_37()],
    needs: [fixture_need_budget_38(), fixture_need_budget_39()],
  }
}

fn fixture_dual_agreement_133() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_132(),
  }
}

fn fixture_agreement_position_134() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_133(),
    technical_deposit: 5,
  }
}

fn fixture_dual_effects_135() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_35(), fixture_dual_commitment_36()],
    agreements: [fixture_agreement_position_134()],
    needs: [fixture_need_position_44(), fixture_need_position_46()],
    payments: [fixture_nominal_payment_47()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    k: 7,
    nominal_total: 10,
    recognized_total: 70,
  }
}

fn fixture_dual_context_136() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 18446744073709551615,
    p: 18446744073709551615,
    q: 1,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_137() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 18446744073709551615,
    disbursed: 0,
    refunded: 0,
    balance: 18446744073709551615,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_138() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 0,
  }
}

fn fixture_need_budget_139() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 0,
  }
}

fn fixture_need_budget_140() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 0,
  }
}

fn fixture_agreement_budget_141() -> AgreementBudget {
  AgreementBudget {
    total_limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 0,
    categories: [fixture_category_budget_138()],
    needs: [fixture_need_budget_139(), fixture_need_budget_140()],
  }
}

fn fixture_dual_agreement_142() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_141(),
  }
}

fn fixture_agreement_position_143() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_142(),
    technical_deposit: 5,
  }
}

fn fixture_need_valuation_144() -> NeedValuation {
  NeedValuation {
    version: 1,
    amount: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000005",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_need_145() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_144(),
    paid: 0,
  }
}

fn fixture_need_position_146() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_145(),
    technical_deposit: 5,
    authorized_residual: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
  }
}

fn fixture_dual_line_147() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 18446744073709551615,
    quanta: 6277101735386680762814942322444851025767571854389858533375,
  }
}

fn fixture_dual_batch_148() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_136(),
    commitments: [fixture_dual_commitment_137()],
    agreements: [fixture_agreement_position_143()],
    needs: [fixture_need_position_146()],
    selected_full: [],
    lines: [fixture_dual_line_147()],
    nominal_total: 18446744073709551615,
    recognized_total: 6277101735386680762814942322444851025767571854389858533375,
  }
}

fn fixture_dual_commitment_149() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 18446744073709551615,
    disbursed: 18446744073709551615,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_150() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 6277101735386680762814942322444851025767571854389858533375,
  }
}

fn fixture_need_budget_151() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 6277101735386680762814942322444851025767571854389858533375,
  }
}

fn fixture_agreement_budget_152() -> AgreementBudget {
  AgreementBudget {
    total_limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 6277101735386680762814942322444851025767571854389858533375,
    categories: [fixture_category_budget_150()],
    needs: [fixture_need_budget_151(), fixture_need_budget_140()],
  }
}

fn fixture_dual_agreement_153() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_152(),
  }
}

fn fixture_agreement_position_154() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_153(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_155() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_144(),
    paid: 6277101735386680762814942322444851025767571854389858533375,
  }
}

fn fixture_need_position_156() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_155(),
    technical_deposit: 5,
    authorized_residual: 115792089237316195417293883273301227090455042343195713013690012153523271106560,
  }
}

fn fixture_nominal_payment_157() -> NominalPayment {
  NominalPayment {
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 18446744073709551615,
  }
}

fn fixture_dual_effects_158() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_149()],
    agreements: [fixture_agreement_position_154()],
    needs: [fixture_need_position_156()],
    payments: [fixture_nominal_payment_157()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    k: 340282366920938463426481119284349108225,
    nominal_total: 18446744073709551615,
    recognized_total: 6277101735386680762814942322444851025767571854389858533375,
  }
}

fn fixture_dual_context_159() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 1,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_160() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    funder: #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc",
    contributed: 18446744073709551615,
    disbursed: 0,
    refunded: 0,
    balance: 18446744073709551615,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_agreement_161() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_50(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_141(),
  }
}

fn fixture_agreement_position_162() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_161(),
    technical_deposit: 5,
  }
}

fn fixture_need_valuation_163() -> NeedValuation {
  NeedValuation {
    version: 1,
    amount: 36893488147419103230,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000005",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_need_164() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_53(),
    valuation: fixture_need_valuation_163(),
    paid: 0,
  }
}

fn fixture_need_position_165() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_164(),
    technical_deposit: 5,
    authorized_residual: 36893488147419103230,
  }
}

fn fixture_dual_line_166() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 18446744073709551615,
    quanta: 18446744073709551615,
  }
}

fn fixture_dual_line_167() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 18446744073709551615,
    quanta: 18446744073709551615,
  }
}

fn fixture_dual_batch_168() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_159(),
    commitments: [fixture_dual_commitment_137(), fixture_dual_commitment_160()],
    agreements: [fixture_agreement_position_143(), fixture_agreement_position_162()],
    needs: [fixture_need_position_165()],
    selected_full: [#"000000000000000000000000000000000000000000000000000000000000001e"],
    lines: [fixture_dual_line_166(), fixture_dual_line_167()],
    nominal_total: 36893488147419103230,
    recognized_total: 36893488147419103230,
  }
}

fn fixture_dual_commitment_169() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    funder: #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc",
    contributed: 18446744073709551615,
    disbursed: 18446744073709551615,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_170() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 18446744073709551615,
  }
}

fn fixture_need_budget_171() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 18446744073709551615,
  }
}

fn fixture_agreement_budget_172() -> AgreementBudget {
  AgreementBudget {
    total_limit: 115792089237316195423570985008687907853269984665640564039457584007913129639935,
    spent: 18446744073709551615,
    categories: [fixture_category_budget_170()],
    needs: [fixture_need_budget_171(), fixture_need_budget_140()],
  }
}

fn fixture_dual_agreement_173() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_172(),
  }
}

fn fixture_agreement_position_174() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_173(),
    technical_deposit: 5,
  }
}

fn fixture_dual_agreement_175() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_50(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_172(),
  }
}

fn fixture_agreement_position_176() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_175(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_177() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_53(),
    valuation: fixture_need_valuation_163(),
    paid: 36893488147419103230,
  }
}

fn fixture_need_position_178() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_177(),
    technical_deposit: 5,
    authorized_residual: 0,
  }
}

fn fixture_nominal_payment_179() -> NominalPayment {
  NominalPayment {
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 36893488147419103230,
  }
}

fn fixture_dual_effects_180() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_149(), fixture_dual_commitment_169()],
    agreements: [fixture_agreement_position_174(), fixture_agreement_position_176()],
    needs: [fixture_need_position_178()],
    payments: [fixture_nominal_payment_179()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc"],
    k: 1,
    nominal_total: 36893488147419103230,
    recognized_total: 36893488147419103230,
  }
}

fn fixture_dual_commitment_181() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000064",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_182() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000065",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_183() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000066",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_184() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000067",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_185() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000068",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_186() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000069",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_187() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006a",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_188() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006b",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_189() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006c",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_190() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006d",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_191() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006e",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_192() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006f",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_193() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000070",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_194() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000071",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_195() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000072",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_196() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000073",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_197() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 200,
    spent: 0,
  }
}

fn fixture_need_budget_198() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 200,
    spent: 0,
  }
}

fn fixture_need_budget_199() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    limit: 200,
    spent: 0,
  }
}

fn fixture_agreement_budget_200() -> AgreementBudget {
  AgreementBudget {
    total_limit: 200,
    spent: 0,
    categories: [fixture_category_budget_197()],
    needs: [fixture_need_budget_198(), fixture_need_budget_199()],
  }
}

fn fixture_dual_agreement_201() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_200(),
  }
}

fn fixture_agreement_position_202() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_201(),
    technical_deposit: 5,
  }
}

fn fixture_need_valuation_203() -> NeedValuation {
  NeedValuation {
    version: 1,
    amount: 200,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000005",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_need_204() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_203(),
    paid: 0,
  }
}

fn fixture_need_position_205() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_204(),
    technical_deposit: 5,
    authorized_residual: 200,
  }
}

fn fixture_dual_line_206() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000064",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_207() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000065",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_208() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000066",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_209() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000067",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_210() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000068",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_211() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000069",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_212() -> DualLine {
  DualLine {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006a",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_213() -> DualLine {
  DualLine {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006b",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_214() -> DualLine {
  DualLine {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006c",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_215() -> DualLine {
  DualLine {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006d",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_216() -> DualLine {
  DualLine {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006e",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_217() -> DualLine {
  DualLine {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006f",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_218() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000070",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_219() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000071",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_220() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000072",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_line_221() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000073",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_batch_222() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_181(), fixture_dual_commitment_182(), fixture_dual_commitment_183(), fixture_dual_commitment_184(), fixture_dual_commitment_185(), fixture_dual_commitment_186(), fixture_dual_commitment_187(), fixture_dual_commitment_188(), fixture_dual_commitment_189(), fixture_dual_commitment_190(), fixture_dual_commitment_191(), fixture_dual_commitment_192(), fixture_dual_commitment_193(), fixture_dual_commitment_194(), fixture_dual_commitment_195(), fixture_dual_commitment_196()],
    agreements: [fixture_agreement_position_202()],
    needs: [fixture_need_position_205()],
    selected_full: [],
    lines: [fixture_dual_line_206(), fixture_dual_line_207(), fixture_dual_line_208(), fixture_dual_line_209(), fixture_dual_line_210(), fixture_dual_line_211(), fixture_dual_line_212(), fixture_dual_line_213(), fixture_dual_line_214(), fixture_dual_line_215(), fixture_dual_line_216(), fixture_dual_line_217(), fixture_dual_line_218(), fixture_dual_line_219(), fixture_dual_line_220(), fixture_dual_line_221()],
    nominal_total: 16,
    recognized_total: 112,
  }
}

fn fixture_dual_commitment_223() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000064",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_224() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000065",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_225() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000066",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_226() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000067",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_227() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000068",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_228() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000069",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_229() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006a",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_230() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006b",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_231() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006c",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_232() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006d",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_233() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006e",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_234() -> DualCommitment {
  DualCommitment {
    commitment_id: #"000000000000000000000000000000000000000000000000000000000000006f",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_235() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000070",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_236() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000071",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_237() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000072",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_238() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000073",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 1,
    refunded: 0,
    balance: 0,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_category_budget_239() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 200,
    spent: 112,
  }
}

fn fixture_need_budget_240() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 200,
    spent: 112,
  }
}

fn fixture_agreement_budget_241() -> AgreementBudget {
  AgreementBudget {
    total_limit: 200,
    spent: 112,
    categories: [fixture_category_budget_239()],
    needs: [fixture_need_budget_240(), fixture_need_budget_199()],
  }
}

fn fixture_dual_agreement_242() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_241(),
  }
}

fn fixture_agreement_position_243() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_242(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_244() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_203(),
    paid: 112,
  }
}

fn fixture_need_position_245() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_244(),
    technical_deposit: 5,
    authorized_residual: 88,
  }
}

fn fixture_nominal_payment_246() -> NominalPayment {
  NominalPayment {
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 16,
  }
}

fn fixture_dual_effects_247() -> DualEffects {
  DualEffects {
    commitments: [fixture_dual_commitment_223(), fixture_dual_commitment_224(), fixture_dual_commitment_225(), fixture_dual_commitment_226(), fixture_dual_commitment_227(), fixture_dual_commitment_228(), fixture_dual_commitment_229(), fixture_dual_commitment_230(), fixture_dual_commitment_231(), fixture_dual_commitment_232(), fixture_dual_commitment_233(), fixture_dual_commitment_234(), fixture_dual_commitment_235(), fixture_dual_commitment_236(), fixture_dual_commitment_237(), fixture_dual_commitment_238()],
    agreements: [fixture_agreement_position_243()],
    needs: [fixture_need_position_245()],
    payments: [fixture_nominal_payment_246()],
    required_funders: [#"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    k: 7,
    nominal_total: 16,
    recognized_total: 112,
  }
}

fn fixture_dual_commitment_248() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000074",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 1,
    disbursed: 0,
    refunded: 0,
    balance: 1,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_line_249() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000074",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_batch_250() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_181(), fixture_dual_commitment_182(), fixture_dual_commitment_183(), fixture_dual_commitment_184(), fixture_dual_commitment_185(), fixture_dual_commitment_186(), fixture_dual_commitment_187(), fixture_dual_commitment_188(), fixture_dual_commitment_189(), fixture_dual_commitment_190(), fixture_dual_commitment_191(), fixture_dual_commitment_192(), fixture_dual_commitment_193(), fixture_dual_commitment_194(), fixture_dual_commitment_195(), fixture_dual_commitment_196(), fixture_dual_commitment_248()],
    agreements: [fixture_agreement_position_202()],
    needs: [fixture_need_position_205()],
    selected_full: [],
    lines: [fixture_dual_line_206(), fixture_dual_line_207(), fixture_dual_line_208(), fixture_dual_line_209(), fixture_dual_line_210(), fixture_dual_line_211(), fixture_dual_line_212(), fixture_dual_line_213(), fixture_dual_line_214(), fixture_dual_line_215(), fixture_dual_line_216(), fixture_dual_line_217(), fixture_dual_line_218(), fixture_dual_line_219(), fixture_dual_line_220(), fixture_dual_line_221(), fixture_dual_line_249()],
    nominal_total: 17,
    recognized_total: 119,
  }
}

fn fixture_dual_line_251() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000b",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 5,
    quanta: 35,
  }
}

fn fixture_dual_batch_252() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_49()],
    agreements: [fixture_agreement_position_11(), fixture_agreement_position_52()],
    needs: [fixture_need_position_56()],
    selected_full: [#"000000000000000000000000000000000000000000000000000000000000001e"],
    lines: [fixture_dual_line_32(), fixture_dual_line_251()],
    nominal_total: 9,
    recognized_total: 63,
  }
}

fn fixture_dual_batch_253() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_49()],
    agreements: [fixture_agreement_position_11(), fixture_agreement_position_52()],
    needs: [fixture_need_position_56()],
    selected_full: [],
    lines: [fixture_dual_line_32(), fixture_dual_line_57()],
    nominal_total: 10,
    recognized_total: 70,
  }
}

fn fixture_dual_line_254() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 2,
    quanta: 14,
  }
}

fn fixture_dual_batch_255() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_31()],
    selected_full: [#"000000000000000000000000000000000000000000000000000000000000001e"],
    lines: [fixture_dual_line_254()],
    nominal_total: 2,
    recognized_total: 14,
  }
}

fn fixture_dual_need_256() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_54(),
    paid: 0,
  }
}

fn fixture_need_position_257() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_256(),
    technical_deposit: 5,
    authorized_residual: 70,
  }
}

fn fixture_dual_line_258() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 6,
    quanta: 42,
  }
}

fn fixture_dual_batch_259() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_49()],
    agreements: [fixture_agreement_position_11(), fixture_agreement_position_52()],
    needs: [fixture_need_position_257()],
    selected_full: [],
    lines: [fixture_dual_line_258(), fixture_dual_line_57()],
    nominal_total: 12,
    recognized_total: 84,
  }
}

fn fixture_need_position_260() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_14(),
    technical_deposit: 5,
    authorized_residual: 70,
  }
}

fn fixture_dual_batch_261() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_49()],
    agreements: [fixture_agreement_position_11(), fixture_agreement_position_52()],
    needs: [fixture_need_position_260()],
    selected_full: [],
    lines: [fixture_dual_line_258(), fixture_dual_line_57()],
    nominal_total: 12,
    recognized_total: 84,
  }
}

fn fixture_dual_line_262() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 10,
    quanta: 70,
  }
}

fn fixture_dual_line_263() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 10,
    quanta: 70,
  }
}

fn fixture_dual_batch_264() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_28()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15(), fixture_need_position_31()],
    selected_full: [],
    lines: [fixture_dual_line_262(), fixture_dual_line_263()],
    nominal_total: 20,
    recognized_total: 140,
  }
}

fn fixture_agreement_budget_265() -> AgreementBudget {
  AgreementBudget {
    total_limit: 200,
    spent: 0,
    categories: [fixture_category_budget_6()],
    needs: [fixture_need_budget_7(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_266() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_265(),
  }
}

fn fixture_agreement_position_267() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_266(),
    technical_deposit: 5,
  }
}

fn fixture_dual_batch_268() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_28()],
    agreements: [fixture_agreement_position_267()],
    needs: [fixture_need_position_15(), fixture_need_position_31()],
    selected_full: [],
    lines: [fixture_dual_line_262(), fixture_dual_line_263()],
    nominal_total: 20,
    recognized_total: 140,
  }
}

fn fixture_need_budget_269() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 70,
    spent: 0,
  }
}

fn fixture_agreement_budget_270() -> AgreementBudget {
  AgreementBudget {
    total_limit: 200,
    spent: 0,
    categories: [fixture_category_budget_197()],
    needs: [fixture_need_budget_269(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_271() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_270(),
  }
}

fn fixture_agreement_position_272() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_271(),
    technical_deposit: 5,
  }
}

fn fixture_dual_line_273() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 6,
    quanta: 42,
  }
}

fn fixture_dual_batch_274() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_28()],
    agreements: [fixture_agreement_position_272()],
    needs: [fixture_need_position_205()],
    selected_full: [],
    lines: [fixture_dual_line_258(), fixture_dual_line_273()],
    nominal_total: 12,
    recognized_total: 84,
  }
}

fn fixture_dual_commitment_275() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 5,
    disbursed: 0,
    refunded: 0,
    balance: 5,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_line_276() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 3,
    quanta: 21,
  }
}

fn fixture_dual_line_277() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 3,
    quanta: 21,
  }
}

fn fixture_dual_batch_278() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_275()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15(), fixture_need_position_31()],
    selected_full: [],
    lines: [fixture_dual_line_276(), fixture_dual_line_277()],
    nominal_total: 6,
    recognized_total: 42,
  }
}

fn fixture_dual_commitment_279() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 21,
    disbursed: 0,
    refunded: 0,
    balance: 20,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_batch_280() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_279()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_commitment_281() -> DualCommitment {
  DualCommitment {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbcbc",
    contributed: 20,
    disbursed: 0,
    refunded: 0,
    balance: 20,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_batch_282() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_281()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_need_identity_283() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    valuation_authority: #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    mode: PartialAllowed,
  }
}

fn fixture_dual_need_284() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_283(),
    valuation: fixture_need_valuation_13(),
    paid: 0,
  }
}

fn fixture_need_position_285() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_284(),
    technical_deposit: 5,
    authorized_residual: 100,
  }
}

fn fixture_dual_batch_286() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_285()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_line_287() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_batch_288() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_287()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_line_289() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 2,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_batch_290() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_289()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_line_291() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 2,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_batch_292() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_291()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_line_293() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 8,
  }
}

fn fixture_dual_batch_294() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_293()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_batch_295() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 2,
    recognized_total: 7,
  }
}

fn fixture_dual_batch_296() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116(), fixture_dual_line_116()],
    nominal_total: 2,
    recognized_total: 14,
  }
}

fn fixture_dual_line_297() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 7,
  }
}

fn fixture_dual_batch_298() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3(), fixture_dual_commitment_28()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15(), fixture_need_position_31()],
    selected_full: [],
    lines: [fixture_dual_line_297(), fixture_dual_line_116()],
    nominal_total: 2,
    recognized_total: 14,
  }
}

fn fixture_dual_line_299() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 0,
    quanta: 0,
  }
}

fn fixture_dual_batch_300() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_299()],
    nominal_total: 0,
    recognized_total: 0,
  }
}

fn fixture_dual_line_301() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: -1,
    quanta: -7,
  }
}

fn fixture_dual_batch_302() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_301()],
    nominal_total: -1,
    recognized_total: -7,
  }
}

fn fixture_dual_line_303() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 18446744073709551616,
    quanta: 129127208515966861312,
  }
}

fn fixture_dual_batch_304() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_303()],
    nominal_total: 18446744073709551616,
    recognized_total: 129127208515966861312,
  }
}

fn fixture_time_window_305() -> TimeWindow {
  TimeWindow {
    valid_from: 0,
    valid_until: 29,
  }
}

fn fixture_dual_commitment_306() -> DualCommitment {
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
    window: fixture_time_window_305(),
  }
}

fn fixture_dual_batch_307() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_306()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_agreement_terms_308() -> DualAgreementTerms {
  DualAgreementTerms {
    version: 1,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000006",
    valid_from: 0,
    valid_until: 29,
  }
}

fn fixture_dual_agreement_309() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_308(),
    budget: fixture_agreement_budget_9(),
  }
}

fn fixture_agreement_position_310() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_309(),
    technical_deposit: 5,
  }
}

fn fixture_dual_batch_311() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_310()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_need_valuation_312() -> NeedValuation {
  NeedValuation {
    version: 1,
    amount: 100,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000005",
    valid_from: 0,
    valid_until: 29,
  }
}

fn fixture_dual_need_313() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_312(),
    paid: 0,
  }
}

fn fixture_need_position_314() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_313(),
    technical_deposit: 5,
    authorized_residual: 100,
  }
}

fn fixture_dual_batch_315() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_314()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_context_316() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_305(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_batch_317() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_316(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_context_318() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_305(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_batch_319() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_318(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_context_320() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_305(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_batch_321() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_320(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_context_322() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_305(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_batch_323() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_322(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_context_324() -> DualContext {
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
    rules_window: fixture_time_window_305(),
  }
}

fn fixture_dual_batch_325() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_324(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_context_326() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 14,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_line_327() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 14,
  }
}

fn fixture_dual_batch_328() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_326(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_327()],
    nominal_total: 1,
    recognized_total: 14,
  }
}

fn fixture_dual_context_329() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 3,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_line_330() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 21,
  }
}

fn fixture_dual_batch_331() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_329(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_330()],
    nominal_total: 1,
    recognized_total: 21,
  }
}

fn fixture_dual_need_332() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 29,
  }
}

fn fixture_need_position_333() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_332(),
    technical_deposit: 5,
    authorized_residual: 70,
  }
}

fn fixture_dual_line_334() -> DualLine {
  DualLine {
    commitment_id: #"0000000000000000000000000000000000000000000000000000000000000014",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 1,
    quanta: 9,
  }
}

fn fixture_dual_batch_335() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_95(),
    commitments: [fixture_dual_commitment_96()],
    agreements: [fixture_agreement_position_101()],
    needs: [fixture_need_position_333()],
    selected_full: [],
    lines: [fixture_dual_line_334()],
    nominal_total: 1,
    recognized_total: 9,
  }
}

fn fixture_dual_need_identity_336() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"02",
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    valuation_authority: #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    mode: PartialAllowed,
  }
}

fn fixture_dual_need_337() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_336(),
    valuation: fixture_need_valuation_13(),
    paid: 0,
  }
}

fn fixture_need_position_338() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_337(),
    technical_deposit: 5,
    authorized_residual: 100,
  }
}

fn fixture_dual_batch_339() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_338()],
    selected_full: [],
    lines: [fixture_dual_line_116()],
    nominal_total: 1,
    recognized_total: 7,
  }
}

fn fixture_dual_batch_340() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [],
    agreements: [],
    needs: [],
    selected_full: [],
    lines: [],
    nominal_total: 0,
    recognized_total: 0,
  }
}

fn single_batch() -> DualBatch { fixture_dual_batch_17() }
fn single_effects() -> DualEffects { fixture_dual_effects_27() }

test vector_single() {
  let batch = single_batch()
  compose_dual_effects(batch) == Some(single_effects())
}

test vector_shared_agreement() {
  let batch = fixture_dual_batch_34()
  compose_dual_effects(batch) == Some(fixture_dual_effects_48())
}

test vector_full_cooperative() {
  let batch = fixture_dual_batch_58()
  compose_dual_effects(batch) == Some(fixture_dual_effects_71())
}

test vector_distinct_recipients() {
  let batch = fixture_dual_batch_77()
  compose_dual_effects(batch) == Some(fixture_dual_effects_94())
}

test vector_historical_rate() {
  let batch = fixture_dual_batch_105()
  compose_dual_effects(batch) == Some(fixture_dual_effects_114())
}

test vector_exact_time_boundaries() {
  let batch = fixture_dual_batch_117()
  compose_dual_effects(batch) == Some(fixture_dual_effects_127())
}

test vector_exact_agreement_limit() {
  let batch = fixture_dual_batch_131()
  compose_dual_effects(batch) == Some(fixture_dual_effects_135())
}

test vector_maximum_line() {
  let batch = fixture_dual_batch_148()
  compose_dual_effects(batch) == Some(fixture_dual_effects_158())
}

test vector_aggregate_above_u64() {
  let batch = fixture_dual_batch_168()
  compose_dual_effects(batch) == Some(fixture_dual_effects_180())
}

test vector_sixteen_lines() {
  let batch = fixture_dual_batch_222()
  compose_dual_effects(batch) == Some(fixture_dual_effects_247())
}

test vector_seventeen_lines() {
  let batch = fixture_dual_batch_250()
  compose_dual_effects(batch) == None
}

test vector_full_partial() {
  let batch = fixture_dual_batch_252()
  compose_dual_effects(batch) == None
}

test vector_full_not_selected() {
  let batch = fixture_dual_batch_253()
  compose_dual_effects(batch) == None
}

test vector_full_omitted() {
  let batch = fixture_dual_batch_255()
  compose_dual_effects(batch) == None
}

test vector_global_demand() {
  let batch = fixture_dual_batch_259()
  compose_dual_effects(batch) == None
}

test vector_global_authorization() {
  let batch = fixture_dual_batch_261()
  compose_dual_effects(batch) == None
}

test vector_shared_total() {
  let batch = fixture_dual_batch_264()
  compose_dual_effects(batch) == None
}

test vector_shared_category() {
  let batch = fixture_dual_batch_268()
  compose_dual_effects(batch) == None
}

test vector_shared_relation() {
  let batch = fixture_dual_batch_274()
  compose_dual_effects(batch) == None
}

test vector_shared_balance() {
  let batch = fixture_dual_batch_278()
  compose_dual_effects(batch) == None
}

test vector_invalid_conservation() {
  let batch = fixture_dual_batch_280()
  compose_dual_effects(batch) == None
}

test vector_wrong_funder() {
  let batch = fixture_dual_batch_282()
  compose_dual_effects(batch) == None
}

test vector_wrong_project() {
  let batch = fixture_dual_batch_286()
  compose_dual_effects(batch) == None
}

test vector_wrong_recipient() {
  let batch = fixture_dual_batch_288()
  compose_dual_effects(batch) == None
}

test vector_wrong_agreement_version() {
  let batch = fixture_dual_batch_290()
  compose_dual_effects(batch) == None
}

test vector_wrong_valuation_version() {
  let batch = fixture_dual_batch_292()
  compose_dual_effects(batch) == None
}

test vector_wrong_quanta() {
  let batch = fixture_dual_batch_294()
  compose_dual_effects(batch) == None
}

test vector_wrong_total() {
  let batch = fixture_dual_batch_295()
  compose_dual_effects(batch) == None
}

test vector_duplicate_line() {
  let batch = fixture_dual_batch_296()
  compose_dual_effects(batch) == None
}

test vector_noncanonical_lines() {
  let batch = fixture_dual_batch_298()
  compose_dual_effects(batch) == None
}

test vector_zero_line() {
  let batch = fixture_dual_batch_300()
  compose_dual_effects(batch) == None
}

test vector_negative_line() {
  let batch = fixture_dual_batch_302()
  compose_dual_effects(batch) == None
}

test vector_oversize_line() {
  let batch = fixture_dual_batch_304()
  compose_dual_effects(batch) == None
}

test vector_expired_commitment() {
  let batch = fixture_dual_batch_307()
  compose_dual_effects(batch) == None
}

test vector_expired_agreement() {
  let batch = fixture_dual_batch_311()
  compose_dual_effects(batch) == None
}

test vector_expired_valuation() {
  let batch = fixture_dual_batch_315()
  compose_dual_effects(batch) == None
}

test vector_expired_authorization() {
  let batch = fixture_dual_batch_317()
  compose_dual_effects(batch) == None
}

test vector_expired_rate() {
  let batch = fixture_dual_batch_319()
  compose_dual_effects(batch) == None
}

test vector_expired_project() {
  let batch = fixture_dual_batch_321()
  compose_dual_effects(batch) == None
}

test vector_expired_authority() {
  let batch = fixture_dual_batch_323()
  compose_dual_effects(batch) == None
}

test vector_expired_rules() {
  let batch = fixture_dual_batch_325()
  compose_dual_effects(batch) == None
}

test vector_nonreduced_rate() {
  let batch = fixture_dual_batch_328()
  compose_dual_effects(batch) == None
}

test vector_nonrepresentable_rate() {
  let batch = fixture_dual_batch_331()
  compose_dual_effects(batch) == None
}

test vector_inconsistent_history() {
  let batch = fixture_dual_batch_335()
  compose_dual_effects(batch) == None
}

test vector_inconsistent_category() {
  let batch = fixture_dual_batch_339()
  compose_dual_effects(batch) == None
}

test vector_empty_order() {
  let batch = fixture_dual_batch_340()
  compose_dual_effects(batch) == None
}

// Pruebas propias del contrato de estados tocados, no del snapshot F1.
test rejects_duplicate_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  compose_dual_effects(DualBatch { ..b, commitments: [c, c] }) == None
}
test rejects_duplicate_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  compose_dual_effects(DualBatch { ..b, agreements: [a, a] }) == None
}
test rejects_duplicate_need() {
  let b = single_batch()
  expect [n] = b.needs
  compose_dual_effects(DualBatch { ..b, needs: [n, n] }) == None
}
test rejects_unused_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  let extra = DualCommitment { ..c, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000064" }
  compose_dual_effects(DualBatch { ..b, commitments: [c, extra] }) == None
}
test rejects_unused_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  let s = a.state
  let i = s.identity
  let extra = AgreementPosition { ..a, state: DualAgreement { ..s, identity: DualAgreementIdentity { ..i, agreement_id: #"0000000000000000000000000000000000000000000000000000000000000064" } } }
  compose_dual_effects(DualBatch { ..b, agreements: [a, extra] }) == None
}
test rejects_unused_need() {
  let b = single_batch()
  expect [n] = b.needs
  let s = n.state
  let i = s.identity
  let extra = NeedPosition { ..n, state: DualNeed { ..s, identity: DualNeedIdentity { ..i, obligation_key: #"0000000000000000000000000000000000000000000000000000000000000064" } } }
  compose_dual_effects(DualBatch { ..b, needs: [n, extra] }) == None
}
test rejects_missing_commitment() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, commitments: [] }) == None
}
test rejects_missing_agreement() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, agreements: [] }) == None
}
test rejects_missing_need() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, needs: [] }) == None
}
test rejects_selected_partial() {
  let b = single_batch()
  compose_dual_effects(DualBatch { ..b, selected_full: [#"000000000000000000000000000000000000000000000000000000000000001e"] }) == None
}
test exact_effects() { valid_dual_effects(single_batch(), single_effects()) }
test rejects_effects_payment() {
  let e = single_effects()
  expect [p] = e.payments
  !valid_dual_effects(single_batch(), DualEffects { ..e, payments: [NominalPayment { ..p, lovelace: p.lovelace + 1 }] })
}
test rejects_effects_residual() {
  let e = single_effects()
  expect [n] = e.needs
  !valid_dual_effects(single_batch(), DualEffects { ..e, needs: [NeedPosition { ..n, authorized_residual: n.authorized_residual + 1 }] })
}
test rejects_effects_technical_deposit() {
  let e = single_effects()
  expect [c] = e.commitments
  !valid_dual_effects(single_batch(), DualEffects { ..e, commitments: [DualCommitment { ..c, technical_deposit: c.technical_deposit - 1 }] })
}
test rejects_effects_signers() {
  let e = single_effects()
  !valid_dual_effects(single_batch(), DualEffects { ..e, required_funders: [] })
}

test lean_vector_single() {
  let batch = single_batch()
  let e = single_effects()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_shared_agreement() {
  let batch = fixture_dual_batch_34()
  let e = fixture_dual_effects_48()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_full_cooperative() {
  let batch = fixture_dual_batch_58()
  let e = fixture_dual_effects_71()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_distinct_recipients() {
  let batch = fixture_dual_batch_77()
  let e = fixture_dual_effects_94()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_historical_rate() {
  let batch = fixture_dual_batch_105()
  let e = fixture_dual_effects_114()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_exact_time_boundaries() {
  let batch = fixture_dual_batch_117()
  let e = fixture_dual_effects_127()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_exact_agreement_limit() {
  let batch = fixture_dual_batch_131()
  let e = fixture_dual_effects_135()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_maximum_line() {
  let batch = fixture_dual_batch_148()
  let e = fixture_dual_effects_158()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_aggregate_above_u64() {
  let batch = fixture_dual_batch_168()
  let e = fixture_dual_effects_180()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_sixteen_lines() {
  let batch = fixture_dual_batch_222()
  let e = fixture_dual_effects_247()
  compose_dual_state_effects(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test lean_vector_seventeen_lines() {
  let batch = fixture_dual_batch_250()
  compose_dual_state_effects(batch) == None
}

test lean_vector_full_partial() {
  let batch = fixture_dual_batch_252()
  compose_dual_state_effects(batch) == None
}

test lean_vector_full_not_selected() {
  let batch = fixture_dual_batch_253()
  compose_dual_state_effects(batch) == None
}

test lean_vector_full_omitted() {
  let batch = fixture_dual_batch_255()
  compose_dual_state_effects(batch) == None
}

test lean_vector_global_demand() {
  let batch = fixture_dual_batch_259()
  compose_dual_state_effects(batch) == None
}

test lean_vector_global_authorization() {
  let batch = fixture_dual_batch_261()
  compose_dual_state_effects(batch) == None
}

test lean_vector_shared_total() {
  let batch = fixture_dual_batch_264()
  compose_dual_state_effects(batch) == None
}

test lean_vector_shared_category() {
  let batch = fixture_dual_batch_268()
  compose_dual_state_effects(batch) == None
}

test lean_vector_shared_relation() {
  let batch = fixture_dual_batch_274()
  compose_dual_state_effects(batch) == None
}

test lean_vector_shared_balance() {
  let batch = fixture_dual_batch_278()
  compose_dual_state_effects(batch) == None
}

test lean_vector_invalid_conservation() {
  let batch = fixture_dual_batch_280()
  compose_dual_state_effects(batch) == None
}

test lean_vector_wrong_funder() {
  let batch = fixture_dual_batch_282()
  compose_dual_state_effects(batch) == None
}

test lean_vector_wrong_project() {
  let batch = fixture_dual_batch_286()
  compose_dual_state_effects(batch) == None
}

test lean_vector_wrong_recipient() {
  let batch = fixture_dual_batch_288()
  compose_dual_state_effects(batch) == None
}

test lean_vector_wrong_agreement_version() {
  let batch = fixture_dual_batch_290()
  compose_dual_state_effects(batch) == None
}

test lean_vector_wrong_valuation_version() {
  let batch = fixture_dual_batch_292()
  compose_dual_state_effects(batch) == None
}

test lean_vector_wrong_quanta() {
  let batch = fixture_dual_batch_294()
  compose_dual_state_effects(batch) == None
}

test lean_vector_wrong_total() {
  let batch = fixture_dual_batch_295()
  compose_dual_state_effects(batch) == None
}

test lean_vector_duplicate_line() {
  let batch = fixture_dual_batch_296()
  compose_dual_state_effects(batch) == None
}

test lean_vector_noncanonical_lines() {
  let batch = fixture_dual_batch_298()
  compose_dual_state_effects(batch) == None
}

test lean_vector_zero_line() {
  let batch = fixture_dual_batch_300()
  compose_dual_state_effects(batch) == None
}

test lean_vector_negative_line() {
  let batch = fixture_dual_batch_302()
  compose_dual_state_effects(batch) == None
}

test lean_vector_oversize_line() {
  let batch = fixture_dual_batch_304()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_commitment() {
  let batch = fixture_dual_batch_307()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_agreement() {
  let batch = fixture_dual_batch_311()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_valuation() {
  let batch = fixture_dual_batch_315()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_authorization() {
  let batch = fixture_dual_batch_317()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_rate() {
  let batch = fixture_dual_batch_319()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_project() {
  let batch = fixture_dual_batch_321()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_authority() {
  let batch = fixture_dual_batch_323()
  compose_dual_state_effects(batch) == None
}

test lean_vector_expired_rules() {
  let batch = fixture_dual_batch_325()
  compose_dual_state_effects(batch) == None
}

test lean_vector_nonreduced_rate() {
  let batch = fixture_dual_batch_328()
  compose_dual_state_effects(batch) == None
}

test lean_vector_nonrepresentable_rate() {
  let batch = fixture_dual_batch_331()
  compose_dual_state_effects(batch) == None
}

test lean_vector_inconsistent_history() {
  let batch = fixture_dual_batch_335()
  compose_dual_state_effects(batch) == None
}

test lean_vector_inconsistent_category() {
  let batch = fixture_dual_batch_339()
  compose_dual_state_effects(batch) == None
}

test lean_vector_empty_order() {
  let batch = fixture_dual_batch_340()
  compose_dual_state_effects(batch) == None
}

test once_vector_single() {
  let batch = single_batch()
  let e = single_effects()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_shared_agreement() {
  let batch = fixture_dual_batch_34()
  let e = fixture_dual_effects_48()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_full_cooperative() {
  let batch = fixture_dual_batch_58()
  let e = fixture_dual_effects_71()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_distinct_recipients() {
  let batch = fixture_dual_batch_77()
  let e = fixture_dual_effects_94()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_historical_rate() {
  let batch = fixture_dual_batch_105()
  let e = fixture_dual_effects_114()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_exact_time_boundaries() {
  let batch = fixture_dual_batch_117()
  let e = fixture_dual_effects_127()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_exact_agreement_limit() {
  let batch = fixture_dual_batch_131()
  let e = fixture_dual_effects_135()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_maximum_line() {
  let batch = fixture_dual_batch_148()
  let e = fixture_dual_effects_158()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_aggregate_above_u64() {
  let batch = fixture_dual_batch_168()
  let e = fixture_dual_effects_180()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_sixteen_lines() {
  let batch = fixture_dual_batch_222()
  let e = fixture_dual_effects_247()
  compose_dual_state_effects_once(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test once_vector_seventeen_lines() {
  let batch = fixture_dual_batch_250()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_full_partial() {
  let batch = fixture_dual_batch_252()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_full_not_selected() {
  let batch = fixture_dual_batch_253()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_full_omitted() {
  let batch = fixture_dual_batch_255()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_global_demand() {
  let batch = fixture_dual_batch_259()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_global_authorization() {
  let batch = fixture_dual_batch_261()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_shared_total() {
  let batch = fixture_dual_batch_264()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_shared_category() {
  let batch = fixture_dual_batch_268()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_shared_relation() {
  let batch = fixture_dual_batch_274()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_shared_balance() {
  let batch = fixture_dual_batch_278()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_invalid_conservation() {
  let batch = fixture_dual_batch_280()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_wrong_funder() {
  let batch = fixture_dual_batch_282()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_wrong_project() {
  let batch = fixture_dual_batch_286()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_wrong_recipient() {
  let batch = fixture_dual_batch_288()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_wrong_agreement_version() {
  let batch = fixture_dual_batch_290()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_wrong_valuation_version() {
  let batch = fixture_dual_batch_292()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_wrong_quanta() {
  let batch = fixture_dual_batch_294()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_wrong_total() {
  let batch = fixture_dual_batch_295()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_duplicate_line() {
  let batch = fixture_dual_batch_296()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_noncanonical_lines() {
  let batch = fixture_dual_batch_298()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_zero_line() {
  let batch = fixture_dual_batch_300()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_negative_line() {
  let batch = fixture_dual_batch_302()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_oversize_line() {
  let batch = fixture_dual_batch_304()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_commitment() {
  let batch = fixture_dual_batch_307()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_agreement() {
  let batch = fixture_dual_batch_311()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_valuation() {
  let batch = fixture_dual_batch_315()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_authorization() {
  let batch = fixture_dual_batch_317()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_rate() {
  let batch = fixture_dual_batch_319()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_project() {
  let batch = fixture_dual_batch_321()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_authority() {
  let batch = fixture_dual_batch_323()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_expired_rules() {
  let batch = fixture_dual_batch_325()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_nonreduced_rate() {
  let batch = fixture_dual_batch_328()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_nonrepresentable_rate() {
  let batch = fixture_dual_batch_331()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_inconsistent_history() {
  let batch = fixture_dual_batch_335()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_inconsistent_category() {
  let batch = fixture_dual_batch_339()
  compose_dual_state_effects_once(batch) == None
}

test once_vector_empty_order() {
  let batch = fixture_dual_batch_340()
  compose_dual_state_effects_once(batch) == None
}

test grouped_vector_single() {
  let batch = single_batch()
  let e = single_effects()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_shared_agreement() {
  let batch = fixture_dual_batch_34()
  let e = fixture_dual_effects_48()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_full_cooperative() {
  let batch = fixture_dual_batch_58()
  let e = fixture_dual_effects_71()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_distinct_recipients() {
  let batch = fixture_dual_batch_77()
  let e = fixture_dual_effects_94()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_historical_rate() {
  let batch = fixture_dual_batch_105()
  let e = fixture_dual_effects_114()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_exact_time_boundaries() {
  let batch = fixture_dual_batch_117()
  let e = fixture_dual_effects_127()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_exact_agreement_limit() {
  let batch = fixture_dual_batch_131()
  let e = fixture_dual_effects_135()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_maximum_line() {
  let batch = fixture_dual_batch_148()
  let e = fixture_dual_effects_158()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_aggregate_above_u64() {
  let batch = fixture_dual_batch_168()
  let e = fixture_dual_effects_180()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_sixteen_lines() {
  let batch = fixture_dual_batch_222()
  let e = fixture_dual_effects_247()
  compose_dual_state_effects_grouped(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test grouped_vector_seventeen_lines() {
  let batch = fixture_dual_batch_250()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_full_partial() {
  let batch = fixture_dual_batch_252()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_full_not_selected() {
  let batch = fixture_dual_batch_253()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_full_omitted() {
  let batch = fixture_dual_batch_255()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_global_demand() {
  let batch = fixture_dual_batch_259()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_global_authorization() {
  let batch = fixture_dual_batch_261()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_shared_total() {
  let batch = fixture_dual_batch_264()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_shared_category() {
  let batch = fixture_dual_batch_268()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_shared_relation() {
  let batch = fixture_dual_batch_274()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_shared_balance() {
  let batch = fixture_dual_batch_278()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_invalid_conservation() {
  let batch = fixture_dual_batch_280()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_wrong_funder() {
  let batch = fixture_dual_batch_282()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_wrong_project() {
  let batch = fixture_dual_batch_286()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_wrong_recipient() {
  let batch = fixture_dual_batch_288()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_wrong_agreement_version() {
  let batch = fixture_dual_batch_290()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_wrong_valuation_version() {
  let batch = fixture_dual_batch_292()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_wrong_quanta() {
  let batch = fixture_dual_batch_294()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_wrong_total() {
  let batch = fixture_dual_batch_295()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_duplicate_line() {
  let batch = fixture_dual_batch_296()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_noncanonical_lines() {
  let batch = fixture_dual_batch_298()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_zero_line() {
  let batch = fixture_dual_batch_300()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_negative_line() {
  let batch = fixture_dual_batch_302()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_oversize_line() {
  let batch = fixture_dual_batch_304()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_commitment() {
  let batch = fixture_dual_batch_307()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_agreement() {
  let batch = fixture_dual_batch_311()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_valuation() {
  let batch = fixture_dual_batch_315()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_authorization() {
  let batch = fixture_dual_batch_317()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_rate() {
  let batch = fixture_dual_batch_319()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_project() {
  let batch = fixture_dual_batch_321()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_authority() {
  let batch = fixture_dual_batch_323()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_expired_rules() {
  let batch = fixture_dual_batch_325()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_nonreduced_rate() {
  let batch = fixture_dual_batch_328()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_nonrepresentable_rate() {
  let batch = fixture_dual_batch_331()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_inconsistent_history() {
  let batch = fixture_dual_batch_335()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_inconsistent_category() {
  let batch = fixture_dual_batch_339()
  compose_dual_state_effects_grouped(batch) == None
}

test grouped_vector_empty_order() {
  let batch = fixture_dual_batch_340()
  compose_dual_state_effects_grouped(batch) == None
}

test fused_vector_single() {
  let batch = single_batch()
  let e = single_effects()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_shared_agreement() {
  let batch = fixture_dual_batch_34()
  let e = fixture_dual_effects_48()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_full_cooperative() {
  let batch = fixture_dual_batch_58()
  let e = fixture_dual_effects_71()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_distinct_recipients() {
  let batch = fixture_dual_batch_77()
  let e = fixture_dual_effects_94()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_historical_rate() {
  let batch = fixture_dual_batch_105()
  let e = fixture_dual_effects_114()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_exact_time_boundaries() {
  let batch = fixture_dual_batch_117()
  let e = fixture_dual_effects_127()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_exact_agreement_limit() {
  let batch = fixture_dual_batch_131()
  let e = fixture_dual_effects_135()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_maximum_line() {
  let batch = fixture_dual_batch_148()
  let e = fixture_dual_effects_158()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_aggregate_above_u64() {
  let batch = fixture_dual_batch_168()
  let e = fixture_dual_effects_180()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_sixteen_lines() {
  let batch = fixture_dual_batch_222()
  let e = fixture_dual_effects_247()
  compose_dual_state_effects_fused(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test fused_vector_seventeen_lines() {
  let batch = fixture_dual_batch_250()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_full_partial() {
  let batch = fixture_dual_batch_252()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_full_not_selected() {
  let batch = fixture_dual_batch_253()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_full_omitted() {
  let batch = fixture_dual_batch_255()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_global_demand() {
  let batch = fixture_dual_batch_259()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_global_authorization() {
  let batch = fixture_dual_batch_261()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_shared_total() {
  let batch = fixture_dual_batch_264()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_shared_category() {
  let batch = fixture_dual_batch_268()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_shared_relation() {
  let batch = fixture_dual_batch_274()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_shared_balance() {
  let batch = fixture_dual_batch_278()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_invalid_conservation() {
  let batch = fixture_dual_batch_280()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_wrong_funder() {
  let batch = fixture_dual_batch_282()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_wrong_project() {
  let batch = fixture_dual_batch_286()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_wrong_recipient() {
  let batch = fixture_dual_batch_288()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_wrong_agreement_version() {
  let batch = fixture_dual_batch_290()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_wrong_valuation_version() {
  let batch = fixture_dual_batch_292()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_wrong_quanta() {
  let batch = fixture_dual_batch_294()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_wrong_total() {
  let batch = fixture_dual_batch_295()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_duplicate_line() {
  let batch = fixture_dual_batch_296()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_noncanonical_lines() {
  let batch = fixture_dual_batch_298()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_zero_line() {
  let batch = fixture_dual_batch_300()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_negative_line() {
  let batch = fixture_dual_batch_302()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_oversize_line() {
  let batch = fixture_dual_batch_304()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_commitment() {
  let batch = fixture_dual_batch_307()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_agreement() {
  let batch = fixture_dual_batch_311()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_valuation() {
  let batch = fixture_dual_batch_315()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_authorization() {
  let batch = fixture_dual_batch_317()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_rate() {
  let batch = fixture_dual_batch_319()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_project() {
  let batch = fixture_dual_batch_321()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_authority() {
  let batch = fixture_dual_batch_323()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_expired_rules() {
  let batch = fixture_dual_batch_325()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_nonreduced_rate() {
  let batch = fixture_dual_batch_328()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_nonrepresentable_rate() {
  let batch = fixture_dual_batch_331()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_inconsistent_history() {
  let batch = fixture_dual_batch_335()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_inconsistent_category() {
  let batch = fixture_dual_batch_339()
  compose_dual_state_effects_fused(batch) == None
}

test fused_vector_empty_order() {
  let batch = fixture_dual_batch_340()
  compose_dual_state_effects_fused(batch) == None
}

// Pruebas propias del contrato de estados tocados, no del snapshot F1.
test fused_vector_rejects_duplicate_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  compose_dual_state_effects_fused(DualBatch { ..b, commitments: [c, c] }) == None
}
test fused_vector_rejects_duplicate_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  compose_dual_state_effects_fused(DualBatch { ..b, agreements: [a, a] }) == None
}
test fused_vector_rejects_duplicate_need() {
  let b = single_batch()
  expect [n] = b.needs
  compose_dual_state_effects_fused(DualBatch { ..b, needs: [n, n] }) == None
}
test fused_vector_rejects_unused_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  let extra = DualCommitment { ..c, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000064" }
  compose_dual_state_effects_fused(DualBatch { ..b, commitments: [c, extra] }) == None
}
test fused_vector_rejects_unused_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  let s = a.state
  let i = s.identity
  let extra = AgreementPosition { ..a, state: DualAgreement { ..s, identity: DualAgreementIdentity { ..i, agreement_id: #"0000000000000000000000000000000000000000000000000000000000000064" } } }
  compose_dual_state_effects_fused(DualBatch { ..b, agreements: [a, extra] }) == None
}
test fused_vector_rejects_unused_need() {
  let b = single_batch()
  expect [n] = b.needs
  let s = n.state
  let i = s.identity
  let extra = NeedPosition { ..n, state: DualNeed { ..s, identity: DualNeedIdentity { ..i, obligation_key: #"0000000000000000000000000000000000000000000000000000000000000064" } } }
  compose_dual_state_effects_fused(DualBatch { ..b, needs: [n, extra] }) == None
}
test fused_vector_rejects_missing_commitment() {
  let b = single_batch()
  compose_dual_state_effects_fused(DualBatch { ..b, commitments: [] }) == None
}
test fused_vector_rejects_missing_agreement() {
  let b = single_batch()
  compose_dual_state_effects_fused(DualBatch { ..b, agreements: [] }) == None
}
test fused_vector_rejects_missing_need() {
  let b = single_batch()
  compose_dual_state_effects_fused(DualBatch { ..b, needs: [] }) == None
}
test fused_vector_rejects_selected_partial() {
  let b = single_batch()
  compose_dual_state_effects_fused(DualBatch { ..b, selected_full: [#"000000000000000000000000000000000000000000000000000000000000001e"] }) == None
}

test fused_vector_interleaved_four_lines() {
  let b = single_batch()
  expect [c] = b.commitments
  expect [n] = b.needs
  expect [l] = b.lines
  let c2 = DualCommitment { ..c, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015" }
  let s = n.state
  let ident = s.identity
  let n2 = NeedPosition { ..n, state: DualNeed { ..s, identity: DualNeedIdentity { ..ident, obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f" } } }
  let batch = DualBatch { ..b, commitments: [c, c2], needs: [n, n2],
    lines: [l, DualLine { ..l, obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f", lovelace: 3, quanta: 21 },
      DualLine { ..l, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015", lovelace: 4, quanta: 28 },
      DualLine { ..l, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015", obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f", lovelace: 5, quanta: 35 }],
    nominal_total: 14, recognized_total: 98 }
  expect Some(effects) = compose_dual_state_effects_fused(batch)
  expect [c_first, c_second] = effects.commitments
  expect [n_first, n_second] = effects.needs
  expect [a] = effects.agreements
  Some(effects) == compose_dual_state_effects_once(batch) &&
    c_first.disbursed == 5 && c_second.disbursed == 9 &&
    n_first.state.paid == 42 && n_second.state.paid == 56 && a.state.budget.spent == 98
}

test resolved_vector_single() {
  let batch = single_batch()
  let e = single_effects()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_shared_agreement() {
  let batch = fixture_dual_batch_34()
  let e = fixture_dual_effects_48()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_full_cooperative() {
  let batch = fixture_dual_batch_58()
  let e = fixture_dual_effects_71()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_distinct_recipients() {
  let batch = fixture_dual_batch_77()
  let e = fixture_dual_effects_94()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_historical_rate() {
  let batch = fixture_dual_batch_105()
  let e = fixture_dual_effects_114()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_exact_time_boundaries() {
  let batch = fixture_dual_batch_117()
  let e = fixture_dual_effects_127()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_exact_agreement_limit() {
  let batch = fixture_dual_batch_131()
  let e = fixture_dual_effects_135()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_maximum_line() {
  let batch = fixture_dual_batch_148()
  let e = fixture_dual_effects_158()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_aggregate_above_u64() {
  let batch = fixture_dual_batch_168()
  let e = fixture_dual_effects_180()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_sixteen_lines() {
  let batch = fixture_dual_batch_222()
  let e = fixture_dual_effects_247()
  compose_dual_state_effects_resolved(batch) == Some(DualStateEffects { commitments: e.commitments, agreements: e.agreements, needs: e.needs })
}

test resolved_vector_seventeen_lines() {
  let batch = fixture_dual_batch_250()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_full_partial() {
  let batch = fixture_dual_batch_252()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_full_not_selected() {
  let batch = fixture_dual_batch_253()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_full_omitted() {
  let batch = fixture_dual_batch_255()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_global_demand() {
  let batch = fixture_dual_batch_259()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_global_authorization() {
  let batch = fixture_dual_batch_261()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_shared_total() {
  let batch = fixture_dual_batch_264()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_shared_category() {
  let batch = fixture_dual_batch_268()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_shared_relation() {
  let batch = fixture_dual_batch_274()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_shared_balance() {
  let batch = fixture_dual_batch_278()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_invalid_conservation() {
  let batch = fixture_dual_batch_280()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_wrong_funder() {
  let batch = fixture_dual_batch_282()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_wrong_project() {
  let batch = fixture_dual_batch_286()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_wrong_recipient() {
  let batch = fixture_dual_batch_288()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_wrong_agreement_version() {
  let batch = fixture_dual_batch_290()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_wrong_valuation_version() {
  let batch = fixture_dual_batch_292()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_wrong_quanta() {
  let batch = fixture_dual_batch_294()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_wrong_total() {
  let batch = fixture_dual_batch_295()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_duplicate_line() {
  let batch = fixture_dual_batch_296()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_noncanonical_lines() {
  let batch = fixture_dual_batch_298()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_zero_line() {
  let batch = fixture_dual_batch_300()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_negative_line() {
  let batch = fixture_dual_batch_302()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_oversize_line() {
  let batch = fixture_dual_batch_304()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_commitment() {
  let batch = fixture_dual_batch_307()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_agreement() {
  let batch = fixture_dual_batch_311()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_valuation() {
  let batch = fixture_dual_batch_315()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_authorization() {
  let batch = fixture_dual_batch_317()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_rate() {
  let batch = fixture_dual_batch_319()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_project() {
  let batch = fixture_dual_batch_321()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_authority() {
  let batch = fixture_dual_batch_323()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_expired_rules() {
  let batch = fixture_dual_batch_325()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_nonreduced_rate() {
  let batch = fixture_dual_batch_328()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_nonrepresentable_rate() {
  let batch = fixture_dual_batch_331()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_inconsistent_history() {
  let batch = fixture_dual_batch_335()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_inconsistent_category() {
  let batch = fixture_dual_batch_339()
  compose_dual_state_effects_resolved(batch) == None
}

test resolved_vector_empty_order() {
  let batch = fixture_dual_batch_340()
  compose_dual_state_effects_resolved(batch) == None
}

// Pruebas propias del contrato de estados tocados, no del snapshot F1.
test resolved_vector_rejects_duplicate_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  compose_dual_state_effects_resolved(DualBatch { ..b, commitments: [c, c] }) == None
}
test resolved_vector_rejects_duplicate_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  compose_dual_state_effects_resolved(DualBatch { ..b, agreements: [a, a] }) == None
}
test resolved_vector_rejects_duplicate_need() {
  let b = single_batch()
  expect [n] = b.needs
  compose_dual_state_effects_resolved(DualBatch { ..b, needs: [n, n] }) == None
}
test resolved_vector_rejects_unused_commitment() {
  let b = single_batch()
  expect [c] = b.commitments
  let extra = DualCommitment { ..c, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000064" }
  compose_dual_state_effects_resolved(DualBatch { ..b, commitments: [c, extra] }) == None
}
test resolved_vector_rejects_unused_agreement() {
  let b = single_batch()
  expect [a] = b.agreements
  let s = a.state
  let i = s.identity
  let extra = AgreementPosition { ..a, state: DualAgreement { ..s, identity: DualAgreementIdentity { ..i, agreement_id: #"0000000000000000000000000000000000000000000000000000000000000064" } } }
  compose_dual_state_effects_resolved(DualBatch { ..b, agreements: [a, extra] }) == None
}
test resolved_vector_rejects_unused_need() {
  let b = single_batch()
  expect [n] = b.needs
  let s = n.state
  let i = s.identity
  let extra = NeedPosition { ..n, state: DualNeed { ..s, identity: DualNeedIdentity { ..i, obligation_key: #"0000000000000000000000000000000000000000000000000000000000000064" } } }
  compose_dual_state_effects_resolved(DualBatch { ..b, needs: [n, extra] }) == None
}
test resolved_vector_rejects_missing_commitment() {
  let b = single_batch()
  compose_dual_state_effects_resolved(DualBatch { ..b, commitments: [] }) == None
}
test resolved_vector_rejects_missing_agreement() {
  let b = single_batch()
  compose_dual_state_effects_resolved(DualBatch { ..b, agreements: [] }) == None
}
test resolved_vector_rejects_missing_need() {
  let b = single_batch()
  compose_dual_state_effects_resolved(DualBatch { ..b, needs: [] }) == None
}
test resolved_vector_rejects_selected_partial() {
  let b = single_batch()
  compose_dual_state_effects_resolved(DualBatch { ..b, selected_full: [#"000000000000000000000000000000000000000000000000000000000000001e"] }) == None
}

test resolved_vector_interleaved_four_lines() {
  let b = single_batch()
  expect [c] = b.commitments
  expect [n] = b.needs
  expect [l] = b.lines
  let c2 = DualCommitment { ..c, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015" }
  let s = n.state
  let ident = s.identity
  let n2 = NeedPosition { ..n, state: DualNeed { ..s, identity: DualNeedIdentity { ..ident, obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f" } } }
  let batch = DualBatch { ..b, commitments: [c, c2], needs: [n, n2],
    lines: [l, DualLine { ..l, obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f", lovelace: 3, quanta: 21 },
      DualLine { ..l, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015", lovelace: 4, quanta: 28 },
      DualLine { ..l, commitment_id: #"0000000000000000000000000000000000000000000000000000000000000015", obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f", lovelace: 5, quanta: 35 }],
    nominal_total: 14, recognized_total: 98 }
  expect Some(effects) = compose_dual_state_effects_resolved(batch)
  expect [c_first, c_second] = effects.commitments
  expect [n_first, n_second] = effects.needs
  expect [a] = effects.agreements
  Some(effects) == compose_dual_state_effects_fused(batch) &&
    c_first.disbursed == 5 && c_second.disbursed == 9 &&
    n_first.state.paid == 42 && n_second.state.paid == 56 && a.state.budget.spent == 98
}

test resolved_vector_late_wrong_recipient() {
  let b = fixture_dual_batch_34()
  expect [first, last] = b.lines
  let batch = DualBatch { ..b, lines: [first, DualLine { ..last, recipient: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd" }] }
  compose_dual_state_effects_fused(batch) == None && compose_dual_state_effects_resolved(batch) == None
}
test resolved_vector_late_wrong_valuation_version() {
  let b = fixture_dual_batch_34()
  expect [first, last] = b.lines
  let batch = DualBatch { ..b, lines: [first, DualLine { ..last, valuation_version: last.valuation_version + 1 }] }
  compose_dual_state_effects_fused(batch) == None && compose_dual_state_effects_resolved(batch) == None
}
test resolved_vector_distinct_categories() {
  let b = fixture_dual_batch_34()
  expect [first, last] = b.needs
  expect [a] = b.agreements
  let state = last.state
  let ident = state.identity
  let n = NeedPosition { ..last, state: DualNeed { ..state, identity: DualNeedIdentity { ..ident, category: #"02" } } }
  let agreement = a.state
  let budget = agreement.budget
  expect [cat] = budget.categories
  expect [n1, n2] = budget.needs
  let new_budget = AgreementBudget { ..budget, categories: [cat, CategoryBudget { category: #"02", limit: 100, spent: 0 }], needs: [n1, NeedBudget { ..n2, category: #"02" }] }
  let batch = DualBatch { ..b, needs: [first, n], agreements: [AgreementPosition { ..a, state: DualAgreement { ..agreement, budget: new_budget } }] }
  expect Some(effects) = compose_dual_state_effects_resolved(batch)
  expect [after] = effects.agreements
  expect [first_cat, last_cat] = after.state.budget.categories
  Some(effects) == compose_dual_state_effects_fused(batch) && first_cat.spent == 28 && last_cat.spent == 42
}
