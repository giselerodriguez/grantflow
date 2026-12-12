use grantflow/dual_order_io.{DualProjectContext, dual_project_output, dual_order_hash, dual_payment_output, valid_dual_order_io}
use grantflow/identity.{project_token_name}
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, NoDatum, placeholder}
use grantflow/dual_custody.{DualCommitmentDatum, DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_commitment_token_name}
// FIX-003F3C1. Fixture de IO sintética, sin emisión ni recibo.
use grantflow/dual_settlement.{DualCommitment, AgreementPosition, NeedPosition, DualLine, DualContext, DualBatch, NominalPayment}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget, Open, Closing}
use grantflow/dual_authorization.{NeedAuthorization, AuthorizationContext, AuthorizedNeed, compose_authorized_effects}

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
    commitment_id: dual_commitment_token_name(seed()),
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
    commitment_id: dual_commitment_token_name(seed()),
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


fn seed() -> OutputReference {
  OutputReference { transaction_id: #"abababababababababababababababababababababababababababababababab", output_index: 0 }
}
fn ref(index: Int) -> OutputReference {
  OutputReference { transaction_id: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd", output_index: index }
}
fn range(lo: Int, hi: Int) -> Interval {
  Interval { lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: True },
    upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: False } }
}
fn policy() -> ByteArray { fixture_dual_context_2().project_policy }
fn before_c() -> Output { dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: fixture_dual_commitment_3() }) }
fn before_a() -> Output { dual_financial_output(policy(), DualAgreementDatum { agreement: fixture_agreement_position_11() }) }
fn before_n() -> Output { dual_financial_output(policy(), DualNeedDatum { need: position() }) }
fn tx_fixture() -> Transaction {
  expect Some(e) = compose_authorized_effects(fixture_dual_batch_17(), common(), [position()])
  expect [c] = e.effects.commitments
  expect [a] = e.effects.agreements
  expect [n] = e.needs
  Transaction { ..placeholder,
    inputs: [Input { output_reference: ref(0), output: before_c() }, Input { output_reference: ref(1), output: before_a() }, Input { output_reference: ref(2), output: before_n() }],
    outputs: [dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: c }), dual_financial_output(policy(), DualAgreementDatum { agreement: a }), dual_financial_output(policy(), DualNeedDatum { need: n })],
    validity_range: range(20, 30),
    mint: assets.zero,
  }
}


fn root() -> DualProjectContext {
  let c = fixture_dual_context_2()
  DualProjectContext { project_policy: policy(), phase: Open, version: 1,
    agreement_hash: #"4444444444444444444444444444444444444444444444444444444444444444", live_commitments: 1, currency: "USD",
    quantum: c.quantum, p: c.p, q: c.q, rate_version: 1,
    rate_evidence: #"1111111111111111111111111111111111111111111111111111111111111111",
    order_authority: #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
    authority_evidence: #"2222222222222222222222222222222222222222222222222222222222222222",
    rules_evidence: #"3333333333333333333333333333333333333333333333333333333333333333",
    project_window: c.project_window, rate_window: c.rate_window,
    authority_window: c.authority_window, rules_window: c.rules_window, technical_deposit: 5 }
}
fn root_input(r: DualProjectContext) -> Input {
  Input { output_reference: ref(3), output: dual_project_output(r) }
}
fn order_hash() -> ByteArray {
  dual_order_hash(policy(), ref(3), fixture_dual_batch_17(), common(), [ref(0),ref(1),ref(2)])
}
fn payment() -> Output {
  dual_payment_output(policy(), order_hash(), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
}
fn order_tx() -> Transaction {
  let tx = tx_fixture()
  Transaction { ..tx, reference_inputs: [root_input(root())], outputs: [payment(), ..tx.outputs],
    extra_signatories: [root().order_authority, fixture_dual_commitment_3().funder] }
}
fn run(tx: Transaction) -> Bool {
  valid_dual_order_io(policy(), root(), fixture_dual_batch_17(), common(), [position()], [seed()], tx)
}
fn run_root(r: DualProjectContext) -> Bool {
  let tx = order_tx()
  valid_dual_order_io(policy(), r, fixture_dual_batch_17(), common(), [position()], [seed()],
    Transaction { ..tx, reference_inputs: [root_input(r)] })
}
fn replace_payment(out: Output) -> Transaction {
  let tx = order_tx()
  expect [_, ..rest] = tx.outputs
  Transaction { ..tx, outputs: [out, ..rest] }
}
fn replace_root(out: Output) -> Transaction {
  let tx = order_tx()
  Transaction { ..tx, reference_inputs: [Input { output_reference: ref(3), output: out }] }
}
test exact_order_io() { run(order_tx()) }
test extra_wallet_output_allowed() {
  let tx = order_tx()
  let p = payment()
  let o = Output { ..p, datum: NoDatum }
  run(Transaction { ..tx, outputs: [o, ..tx.outputs] })
}
test extra_signer_allowed() {
  let tx = order_tx()
  run(Transaction { ..tx, extra_signatories: [fixture_dual_need_identity_12().recipient, ..tx.extra_signatories] })
}
test reject_no_root() {
  let tx = order_tx()
  !run(Transaction { ..tx, reference_inputs: [] })
}
test reject_duplicate_root() {
  let tx = order_tx()
  !run(Transaction { ..tx, reference_inputs: [root_input(root()), root_input(root())] })
}
test reject_root_without_nft() {
  let o = dual_project_output(root())
  !run(replace_root(Output { ..o, value: assets.from_lovelace(5) }))
}
test reject_root_two_nfts() {
  let o = dual_project_output(root())
  !run(replace_root(Output { ..o, value: assets.add(o.value, policy(), project_token_name, 1) }))
}
test reject_root_wrong_address() {
  let o = dual_project_output(root())
  !run(replace_root(Output { ..o, address: payment().address }))
}
test reject_root_wrong_deposit() {
  let o = dual_project_output(root())
  !run(replace_root(Output { ..o, value: assets.from_lovelace(6) |> assets.add(policy(), project_token_name, 1) }))
}
test reject_root_no_datum() {
  let o = dual_project_output(root())
  !run(replace_root(Output { ..o, datum: NoDatum }))
}
test reject_root_mismatched_datum() {
  let r = root()
  !run(replace_root(dual_project_output(DualProjectContext { ..r, rate_version: 2 })))
}
test reject_root_consumed() {
  let tx = order_tx()
  !run(Transaction { ..tx, inputs: [root_input(root()), ..tx.inputs] })
}
test reject_closing() {
  let r = root()
  !run_root(DualProjectContext { ..r, phase: Closing })
}
test reject_root_zero_version() {
  let r = root()
  !run_root(DualProjectContext { ..r, version: 0 })
}
test reject_rate_zero_version() {
  let r = root()
  !run_root(DualProjectContext { ..r, rate_version: 0 })
}
test reject_bad_currency_length() {
  let r = root()
  !run_root(DualProjectContext { ..r, currency: "US" })
}
test reject_bad_rate_evidence() {
  let r = root()
  !run_root(DualProjectContext { ..r, rate_evidence: #"01" })
}
test reject_bad_authority_evidence() {
  let r = root()
  !run_root(DualProjectContext { ..r, authority_evidence: #"01" })
}
test reject_bad_rules_evidence() {
  let r = root()
  !run_root(DualProjectContext { ..r, rules_evidence: #"01" })
}
test reject_wrong_rate() {
  let r = root()
  !run_root(DualProjectContext { ..r, p: 8 })
}
test reject_wrong_quantum() {
  let r = root()
  !run_root(DualProjectContext { ..r, quantum: 20 })
}
test reject_project_window() {
  let r = root()
  !run_root(DualProjectContext { ..r, project_window: fixture_time_window_0() })
}
test reject_rate_window() {
  let r = root()
  !run_root(DualProjectContext { ..r, rate_window: fixture_time_window_0() })
}
test reject_authority_window() {
  let r = root()
  !run_root(DualProjectContext { ..r, authority_window: fixture_time_window_0() })
}
test reject_rules_window() {
  let r = root()
  !run_root(DualProjectContext { ..r, rules_window: fixture_time_window_0() })
}
test reject_missing_authority() {
  let tx = order_tx()
  !run(Transaction { ..tx, extra_signatories: [fixture_dual_commitment_3().funder] })
}
test reject_missing_funder() {
  let tx = order_tx()
  !run(Transaction { ..tx, extra_signatories: [root().order_authority] })
}
test reject_missing_payment() {
  let tx = order_tx()
  expect [_, ..rest] = tx.outputs
  !run(Transaction { ..tx, outputs: rest })
}
test reject_duplicate_payment() {
  let tx = order_tx()
  !run(Transaction { ..tx, outputs: [payment(), ..tx.outputs] })
}
test reject_payment_untagged() {
  let p = payment()
  !run(replace_payment(Output { ..p, datum: NoDatum }))
}
test reject_payment_wrong_recipient() {
  let p = payment()
  !run(replace_payment(Output { ..p, address: address.from_verification_key(root().order_authority) }))
}
test reject_payment_short() {
  let p = payment()
  !run(replace_payment(Output { ..p, value: assets.from_lovelace(1) }))
}
test reject_payment_over() {
  let p = payment()
  !run(replace_payment(Output { ..p, value: assets.from_lovelace(3) }))
}
test reject_payment_asset() {
  let p = payment()
  !run(replace_payment(Output { ..p, value: assets.add(payment().value, root().order_authority, "X", 1) }))
}
test reject_payment_other_order() {
  !run(replace_payment(dual_payment_output(policy(), root().rate_evidence, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })))
}
test reject_payment_other_project() {
  !run(replace_payment(dual_payment_output(root().order_authority, order_hash(), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })))
}
test reject_changed_input_ref() {
  let tx = order_tx()
  expect [c, ..rest] = tx.inputs
  !run(Transaction { ..tx, inputs: [Input { ..c, output_reference: ref(8) }, ..rest] })
}
test reject_changed_root_ref() {
  let tx = order_tx()
  let r = root_input(root())
  !run(Transaction { ..tx, reference_inputs: [Input { ..r, output_reference: ref(8) }] })
}
test reject_financial_successor_changed() {
  let tx = order_tx()
  expect [p,c, ..rest] = tx.outputs
  !run(Transaction { ..tx, outputs: [p, Output { ..c, datum: NoDatum }, ..rest] })
}
test reject_mint_still_closed() {
  let tx = order_tx()
  !run(Transaction { ..tx, mint: assets.add(assets.zero, policy(), "RECEIPT", 1) })
}
test reject_bad_agreement_hash() {
  let r = root()
  !run_root(DualProjectContext { ..r, agreement_hash: #"01" })
}
test reject_negative_live_commitments() {
  let r = root()
  !run_root(DualProjectContext { ..r, live_commitments: -1 })
}
test reject_bad_authority_key() {
  let r = root()
  !run_root(DualProjectContext { ..r, order_authority: #"01" })
}
test reject_root_extra_asset() {
  let o = dual_project_output(root())
  !run(replace_root(Output { ..o, value: assets.add(o.value, root().order_authority, "X", 1) }))
}
test changed_context_changes_hash() {
  let b = fixture_dual_batch_17()
  let c = b.context
  let r = [ref(0),ref(1),ref(2)]
  let after = DualBatch { ..b, context: DualContext { ..c, tx_window: fixture_time_window_1() } }
  dual_order_hash(policy(), ref(3), after, common(), r) != order_hash()
}
test output_permutation_allowed() {
  let tx = order_tx()
  expect [p,c,a,n] = tx.outputs
  run(Transaction { ..tx, outputs: [n,a,p,c] })
}
test unrelated_input_does_not_change_binding() {
  let tx = order_tx()
  let p = payment()
  let o = Output { ..p, datum: NoDatum }
  run(Transaction { ..tx, inputs: [Input { output_reference: ref(9), output: o }, ..tx.inputs] })
}
test changed_authorization_context_changes_hash() {
  let a = common()
  let after = AuthorizationContext { ..a, version: 2 }
  dual_order_hash(policy(), ref(3), fixture_dual_batch_17(), after, [ref(0),ref(1),ref(2)]) != order_hash()
}
