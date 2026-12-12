use grantflow/dual_order_io.{DualProjectContext, dual_project_output, dual_order_hash, dual_payment_output, valid_dual_order_io, dual_receipted_order_hash, valid_dual_order_with_receipt}
use grantflow/identity.{project_token_name}
use aiken/collection/list
use aiken/collection/pairs
use grantflow/dual_split_forwarding.{validate_split_mint, validate_split_spend, validate_split_withdraw, validate_context_split_mint, validate_context_split_withdraw, validate_payment_split_mint, validate_payment_split_withdraw, validate_lean_withdraw, validate_once_withdraw, validate_grouped_withdraw, validate_fused_withdraw, validate_resolved_withdraw, validate_paired_withdraw, validate_runs_split_mint}
use cardano/address.{Script, VerificationKey}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_receipt.{DualOrderNode, DualReceiptRequest, DualReceiptContent, initial_dual_orders, dual_order_node_output, dual_receipt_token}
use grantflow/dual_forwarding.{DualOrder, DualForward, DualSpendAction, ExecuteDualOrder, FollowDualOrder, RecordDualOrder, require_dual_forward, validate_dual_forward}
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/dual_custody.{DualCommitmentDatum, DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_commitment_token_name}
// FIX-003F3C1. Fixture de IO sintética, sin emisión ni recibo.
use grantflow/dual_settlement.{DualCommitment, AgreementPosition, NeedPosition, DualLine, DualContext, DualBatch, NominalPayment, batch_nominal_payments, batch_nominal_payment_runs}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget, Open, Closing}
use grantflow/dual_authorization.{NeedAuthorization, AuthorizationContext, AuthorizedNeed, compose_authorized_effects, compose_authorized_states, compose_authorized_states_once, compose_authorized_states_grouped, compose_authorized_states_fused, compose_authorized_states_resolved}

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

// F3C2: inserción de recibo, pagos vinculados a identidad y propósitos.
const new_order_id = #"5555555555555555555555555555555555555555555555555555555555555555"
const historical_id = #"2222222222222222222222222222222222222222222222222222222222222222"
const next_order_id = #"7777777777777777777777777777777777777777777777777777777777777777"
const specialist_hash = #"88888888888888888888888888888888888888888888888888888888"
const foreign_hash = #"99999999999999999999999999999999999999999999999999999999"
fn request() -> DualReceiptRequest {
  DualReceiptRequest { predecessor: ref(4), order_id: new_order_id, technical_deposit: 6,
    deposit_owner: fixture_dual_need_identity_12().recipient }
}
fn initial_node() -> DualOrderNode { initial_dual_orders(policy(), 5, root().order_authority) }
fn historical_node() -> DualOrderNode {
  let initial = initial_node()
  DualOrderNode { ..initial, node: RegistryNode { key: Some(historical_id), next_key: Some(next_order_id) },
    receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 3, recognized_total: 21 }) }
}
fn receipt_hash(req: DualReceiptRequest) -> ByteArray {
  dual_receipted_order_hash(policy(), ref(3), fixture_dual_batch_17(), common(), [ref(0), ref(1), ref(2)], req.order_id)
}
fn inserted_node(before: DualOrderNode, req: DualReceiptRequest) -> DualOrderNode {
  DualOrderNode { project_policy: policy(), node: RegistryNode { key: Some(req.order_id), next_key: before.node.next_key },
    receipt: Some(DualReceiptContent { content_hash: receipt_hash(req), nominal_total: 2, recognized_total: 14 }),
    technical_deposit: req.technical_deposit, deposit_owner: req.deposit_owner }
}
fn successor_node(before: DualOrderNode, req: DualReceiptRequest) -> DualOrderNode {
  DualOrderNode { ..before, node: RegistryNode { key: before.node.key, next_key: Some(req.order_id) } }
}
fn receipt_tx(before: DualOrderNode, req: DualReceiptRequest) -> Transaction {
  let tx = order_tx()
  let p = dual_payment_output(policy(), receipt_hash(req), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  expect [_, ..outputs] = tx.outputs
  Transaction { ..tx,
    inputs: list.concat(tx.inputs, [Input { output_reference: req.predecessor, output: dual_order_node_output(before) }]),
    outputs: [p, dual_order_node_output(successor_node(before, req)), dual_order_node_output(inserted_node(before, req)), ..outputs],
    mint: assets.from_asset(policy(), dual_receipt_token(req.order_id), 1),
    extra_signatories: [req.deposit_owner, ..tx.extra_signatories] }
}
fn run_receipt(tx: Transaction, req: DualReceiptRequest) -> Bool {
  valid_dual_order_with_receipt(policy(), root(), fixture_dual_batch_17(), common(), [position()], [seed()], req, tx)
}
fn replace_receipt_output(tx: Transaction, out: Output) -> Transaction {
  Transaction { ..tx, outputs: list.map(tx.outputs, fn(o) {
    if assets.quantity_of(o.value, policy(), dual_receipt_token(new_order_id)) != 0 { out } else { o }
  }) }
}
fn replace_predecessor_output(tx: Transaction, out: Output) -> Transaction {
  Transaction { ..tx, outputs: list.map(tx.outputs, fn(o) {
    if assets.quantity_of(o.value, policy(), dual_receipt_token(historical_id)) != 0 { out } else { o }
  }) }
}
test receipt_accepts_initial_insertion() { run_receipt(receipt_tx(initial_node(), request()), request()) }
test receipt_accepts_historical_gap() { run_receipt(receipt_tx(historical_node(), request()), request()) }
test receipt_rejects_replay_at_same_key() {
  let req = request()
  let before = inserted_node(initial_node(), req)
  !run_receipt(receipt_tx(before, req), req)
}
test receipt_rejects_replay_at_previous_gap() {
  let req = request()
  let before = successor_node(initial_node(), req)
  !run_receipt(receipt_tx(before, req), req)
}
test receipt_rejects_id_outside_gap() {
  let req = DualReceiptRequest { ..request(), order_id: next_order_id }
  !run_receipt(receipt_tx(historical_node(), req), req)
}
test receipt_rejects_wrong_id_length() {
  let req = DualReceiptRequest { ..request(), order_id: #"01" }
  !run_receipt(receipt_tx(initial_node(), req), req)
}
test receipt_rejects_missing_mint() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, mint: assets.zero }, request())
}
test receipt_rejects_two_minted() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, mint: assets.from_asset(policy(), dual_receipt_token(new_order_id), 2) }, request())
}
test receipt_rejects_extra_own_mint() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }, request())
}
test receipt_rejects_missing_predecessor() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, inputs: list.filter(tx.inputs, fn(i) { i.output_reference != ref(4) }) }, request())
}
test receipt_rejects_duplicate_predecessor_ref() {
  let tx = receipt_tx(initial_node(), request())
  expect Some(i) = list.find(tx.inputs, fn(x) { x.output_reference == ref(4) })
  !run_receipt(Transaction { ..tx, inputs: [i, ..tx.inputs] }, request())
}
test receipt_rejects_additional_protected_input() {
  let tx = receipt_tx(initial_node(), request())
  let extra = Input { output_reference: ref(5), output: dual_order_node_output(initial_node()) }
  !run_receipt(Transaction { ..tx, inputs: [extra, ..tx.inputs] }, request())
}
test receipt_rejects_additional_protected_output() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }, request())
}
test receipt_rejects_missing_receipt() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, outputs: list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy(), dual_receipt_token(new_order_id)) == 0 }) }, request())
}
test receipt_rejects_duplicate_receipt() {
  let tx = receipt_tx(initial_node(), request())
  let out = dual_order_node_output(inserted_node(initial_node(), request()))
  !run_receipt(Transaction { ..tx, outputs: [out, ..tx.outputs] }, request())
}
test receipt_rejects_duplicate_successor() {
  let tx = receipt_tx(initial_node(), request())
  let out = dual_order_node_output(successor_node(initial_node(), request()))
  !run_receipt(Transaction { ..tx, outputs: [out, ..tx.outputs] }, request())
}
test receipt_rejects_changed_historical_hash() {
  let tx = receipt_tx(historical_node(), request())
  let state = successor_node(historical_node(), request())
  let changed = DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: new_order_id, nominal_total: 3, recognized_total: 21 }) }
  !run_receipt(replace_predecessor_output(tx, dual_order_node_output(changed)), request())
}
test receipt_rejects_changed_historical_owner() {
  let tx = receipt_tx(historical_node(), request())
  let state = successor_node(historical_node(), request())
  !run_receipt(replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, deposit_owner: request().deposit_owner })), request())
}
test receipt_rejects_changed_historical_deposit() {
  let tx = receipt_tx(historical_node(), request())
  let state = successor_node(historical_node(), request())
  !run_receipt(replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 })), request())
}
test receipt_rejects_changed_recognition() {
  let tx = receipt_tx(initial_node(), request())
  let state = inserted_node(initial_node(), request())
  let changed = DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }
  !run_receipt(replace_receipt_output(tx, dual_order_node_output(changed)), request())
}
test receipt_rejects_wrong_owner_signature() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, extra_signatories: [root().order_authority, fixture_dual_commitment_3().funder] }, request())
}
test receipt_rejects_zero_deposit() {
  let req = DualReceiptRequest { ..request(), technical_deposit: 0 }
  !run_receipt(receipt_tx(initial_node(), req), req)
}
test receipt_rejects_foreign_output_address() {
  let tx = receipt_tx(initial_node(), request())
  let out = dual_order_node_output(inserted_node(initial_node(), request()))
  !run_receipt(replace_receipt_output(tx, Output { ..out, address: payment().address }), request())
}
test receipt_rejects_old_payment_tag() {
  let tx = receipt_tx(initial_node(), request())
  expect [_, ..rest] = tx.outputs
  !run_receipt(Transaction { ..tx, outputs: [payment(), ..rest] }, request())
}
test receipt_order_id_changes_payment_hash() {
  receipt_hash(request()) != receipt_hash(DualReceiptRequest { ..request(), order_id: historical_id })
}
test receipt_rejects_no_funder_signature() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, extra_signatories: [request().deposit_owner, root().order_authority] }, request())
}
test receipt_rejects_no_root_signature() {
  let tx = receipt_tx(initial_node(), request())
  !run_receipt(Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }, request())
}
test receipt_old_c1_path_still_closed() { !run(receipt_tx(initial_node(), request())) }

fn forward() -> DualForward {
  DualForward { policy: policy(), anchor: ref(0), project_seed: seed(), agreement_hash: root().agreement_hash }
}
fn forwarded_tx() -> Transaction {
  let tx = receipt_tx(initial_node(), request())
  let action: Data = ExecuteDualOrder(DualOrder { root: root(), batch: fixture_dual_batch_17(), common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let follower: Data = FollowDualOrder(ref(0))
  let mint_action: Data = RecordDualOrder(ref(0))
  let raw: Data = forward()
  let account = Script(specialist_hash)
  Transaction { ..tx, withdrawals: [Pair(account, 0)], redeemers: [Pair(Spend(ref(0)), action), Pair(Spend(ref(1)), follower), Pair(Spend(ref(2)), follower), Pair(Spend(ref(4)), follower), Pair(Mint(policy()), mint_action), Pair(Withdraw(account), raw)] }
}
fn delegated(tx: Transaction) -> Bool { validate_dual_forward(forward(), Script(specialist_hash), tx) }
fn replace_spend(tx: Transaction, target_ref: OutputReference, raw: Data) -> Transaction {
  Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Spend(target_ref) { Pair(Spend(target_ref), raw) } else { p } }) }
}
test dual_forward_accepts_complete_order() { require_dual_forward(specialist_hash, forward(), forwarded_tx()) && delegated(forwarded_tx()) }
test dual_forward_rejects_no_withdrawal() {
  let tx = forwarded_tx()
  !require_dual_forward(specialist_hash, forward(), Transaction { ..tx, withdrawals: [] })
}
test dual_forward_rejects_positive_withdrawal() {
  let tx = forwarded_tx()
  !require_dual_forward(specialist_hash, forward(), Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] })
}
test dual_forward_rejects_key_credential() {
  let tx = forwarded_tx()
  !require_dual_forward(specialist_hash, forward(), Transaction { ..tx, withdrawals: [Pair(VerificationKey(specialist_hash), 0)] })
}
test dual_forward_rejects_other_specialist() { !require_dual_forward(foreign_hash, forward(), forwarded_tx()) }
test dual_forward_rejects_other_anchor() { !require_dual_forward(specialist_hash, DualForward { ..forward(), anchor: ref(1) }, forwarded_tx()) }
test dual_forward_rejects_other_seed() { !require_dual_forward(specialist_hash, DualForward { ..forward(), project_seed: ref(1) }, forwarded_tx()) }
test dual_forward_rejects_other_agreement() { !require_dual_forward(specialist_hash, DualForward { ..forward(), agreement_hash: new_order_id }, forwarded_tx()) }
test dual_forward_rejects_no_anchor() {
  let tx = forwarded_tx()
  !require_dual_forward(specialist_hash, forward(), Transaction { ..tx, inputs: list.filter(tx.inputs, fn(i) { i.output_reference != ref(0) }) })
}
test dual_forward_rejects_missing_withdraw_redeemer() {
  let tx = forwarded_tx()
  !require_dual_forward(specialist_hash, forward(), Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) })
}
test dual_forward_rejects_missing_mint_redeemer() {
  let tx = forwarded_tx()
  !delegated(Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) })
}
test dual_forward_rejects_missing_registry_spend() {
  let tx = forwarded_tx()
  !delegated(Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Spend(ref(4)) }) })
}
test dual_forward_rejects_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  !delegated(replace_spend(forwarded_tx(), ref(2), raw))
}
test dual_forward_rejects_follower_as_anchor() fail {
  let raw: Data = FollowDualOrder(ref(0))
  delegated(replace_spend(forwarded_tx(), ref(0), raw))
}
test dual_forward_rejects_missing_anchor_redeemer() fail {
  let tx = forwarded_tx()
  delegated(Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Spend(ref(0)) }) })
}
test dual_forward_rejects_missing_payment() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  !delegated(Transaction { ..tx, outputs: rest })
}
test dual_forward_rejects_wrong_root_agreement() {
  let tx = forwarded_tx()
  let f = DualForward { ..forward(), agreement_hash: new_order_id }
  let raw: Data = f
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Withdraw(Script(specialist_hash)) { Pair(Withdraw(Script(specialist_hash)), raw) } else { p } }) }
  !validate_dual_forward(f, Script(specialist_hash), changed)
}

// F3C3A: mismos fixtures y predicado integral histórico, propósitos separados.
fn split_mint(tx: Transaction) -> Bool { validate_split_mint(specialist_hash, forward(), tx) }
fn split_withdraw(tx: Transaction) -> Bool { validate_split_withdraw(forward(), Script(specialist_hash), tx) }
fn split_spend(ref_: OutputReference, tx: Transaction) -> Bool {
  expect Some(input) = list.find(tx.inputs, fn(i) { i.output_reference == ref_ })
  expect InlineDatum(raw) = input.output.datum
  expect Some(action_raw) = pairs.get_first(tx.redeemers, Spend(ref_))
  expect action: DualSpendAction = action_raw
  validate_split_spend(seed(), root().agreement_hash, specialist_hash, Some(raw), action, ref_, tx)
}
fn split_all(tx: Transaction) -> Bool {
  split_mint(tx) && split_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
fn with_purposes(tx: Transaction) -> Transaction {
  let base = forwarded_tx()
  Transaction { ..tx, withdrawals: base.withdrawals, redeemers: base.redeemers }
}
fn same_result(tx: Transaction) -> Bool { delegated(tx) == split_all(tx) }
test split_mint_cost() { split_mint(forwarded_tx()) }
test split_withdraw_cost() { split_withdraw(forwarded_tx()) }
test split_spend_anchor_cost() { split_spend(ref(0), forwarded_tx()) }
test split_spend_follower_cost() { split_spend(ref(1), forwarded_tx()) }
test split_spend_registry_cost() { split_spend(ref(4), forwarded_tx()) }
test split_equivalence_initial() {
  let tx = forwarded_tx()
  delegated(tx) && split_all(tx)
}
test split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  delegated(tx) && split_all(tx)
}
test split_equivalence_output_permutation() {
  let tx = forwarded_tx()
  let perm = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  delegated(perm) && split_all(perm)
}
test split_mint_valid_economy_invalid() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  split_mint(changed) && !split_withdraw(changed) && !delegated(changed) && !split_all(changed)
}
test split_economy_valid_registry_invalid() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  split_withdraw(changed) && !split_mint(changed) && !delegated(changed) && !split_all(changed)
}
test split_hash_adulteration_requires_withdraw() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  split_mint(changed) && !split_withdraw(changed) && !delegated(changed) && !split_all(changed)
}
test split_receipt_totals_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_fake_mint_redeemer_without_asset() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !require_dual_forward(specialist_hash, forward(), changed) &&
  !split_spend(ref(0), changed) &&
  !split_mint(changed) && !split_withdraw(changed) && !split_all(changed)
}
test split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_extra_protected_input() {
  let tx = forwarded_tx()
  let extra = Input { output_reference: ref(5), output: before_n() }
  let follower: Data = FollowDualOrder(ref(0))
  let changed = Transaction { ..tx, inputs: [extra, ..tx.inputs], redeemers: [Pair(Spend(ref(5)), follower), ..tx.redeemers] }
  !split_withdraw(changed) && same_result(changed)
}
test split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_registry_output_with_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !split_mint(changed) && !split_all(changed) && !delegated(changed)
}
test split_replay_previous_gap() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !split_mint(changed) && !split_all(changed) && !delegated(changed)
}
test split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  split_mint(changed) && !split_withdraw(changed) && same_result(changed)
}
test split_registry_input_with_financial_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !split_mint(changed) && !split_all(changed) && !delegated(changed)
}
test split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !require_dual_forward(specialist_hash, forward(), changed) &&
  !split_spend(ref(0), changed) &&
  !split_mint(changed) && !split_withdraw(changed) && !split_all(changed)
}
test split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !require_dual_forward(specialist_hash, forward(), changed) &&
  !split_spend(ref(0), changed) &&
  !split_mint(changed) && !split_withdraw(changed) && !split_all(changed)
}
test split_wrong_specialist() {
  !validate_split_mint(foreign_hash, forward(), forwarded_tx())
}

// F3C3A: rechazo por aborto del predicado histórico.
test historical_split_no_withdraw_aborts() fail {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  delegated(changed)
}
test historical_split_no_withdraw_redeemer_aborts() fail {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  delegated(changed)
}
test historical_split_positive_withdraw_aborts() fail {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  delegated(changed)
}

// F3C3B: raíz/hash se trasladan a Mint. Mantener pruebas F3C2 y C3A.
fn context_mint(tx: Transaction) -> Bool { validate_context_split_mint(specialist_hash, forward(), tx) }
fn context_withdraw(tx: Transaction) -> Bool { validate_context_split_withdraw(forward(), Script(specialist_hash), tx) }
fn context_all(tx: Transaction) -> Bool {
  context_mint(tx) && context_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
fn context_with_root(tx: Transaction, r: DualProjectContext) -> Transaction {
  let raw: Data = ExecuteDualOrder(DualOrder { root: r, batch: fixture_dual_batch_17(), common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let changed = replace_spend(tx, ref(0), raw)
  Transaction { ..changed, reference_inputs: [root_input(r)] }
}
test context_split_mint_cost() { context_mint(forwarded_tx()) }
test context_split_withdraw_cost() { context_withdraw(forwarded_tx()) }
test context_split_equivalence_initial() {
  let tx = forwarded_tx()
  delegated(tx) && split_all(tx) && context_all(tx)
}
test context_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  delegated(tx) && split_all(tx) && context_all(tx)
}
test context_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  delegated(changed) && split_all(changed) && context_all(changed)
}
test context_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !context_mint(changed) && context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !context_mint(changed) && context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !context_mint(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !context_mint(changed) && context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !context_mint(changed) && context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !context_mint(changed) && context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !context_mint(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !context_mint(changed) && context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !context_mint(changed) && context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Aceptación parcial deliberada: Mint debe autenticar el hash, aunque
  // recibo y pago falsificados concuerden entre sí.
  context_withdraw(altered) && !context_mint(altered) && !context_all(altered) && !delegated(altered)
}
test context_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  context_withdraw(changed) && !context_mint(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !context_mint(changed) && !context_withdraw(changed) && !split_spend(ref(0), changed) && !context_all(changed)
}
test context_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !context_mint(changed) && !context_withdraw(changed) && !split_spend(ref(0), changed) && !context_all(changed)
}
test context_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !context_mint(changed) && !context_withdraw(changed) && !split_spend(ref(0), changed) && !context_all(changed)
}
test context_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !context_mint(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !context_mint(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_wrong_specialist() {
  !validate_context_split_mint(foreign_hash, forward(), forwarded_tx())
}

test context_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  context_mint(changed) && !context_withdraw(changed) && !context_all(changed) && !delegated(changed)
}
test context_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !context_mint(changed) && !context_all(changed) && !delegated(changed)
}

// C3C: registro, contexto, pagos, firmantes y seguidores en Mint.
fn payment_mint(tx: Transaction) -> Bool { validate_payment_split_mint(specialist_hash, forward(), tx) }
fn payment_withdraw(tx: Transaction) -> Bool { validate_payment_split_withdraw(forward(), Script(specialist_hash), tx) }
fn payment_all(tx: Transaction) -> Bool {
  payment_mint(tx) && payment_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test payment_split_mint_cost() { payment_mint(forwarded_tx()) }
test payment_split_withdraw_cost() { payment_withdraw(forwarded_tx()) }
test payment_split_equivalence_initial() {
  let tx = forwarded_tx()
  delegated(tx) && split_all(tx) && context_all(tx) && payment_all(tx)
}
test payment_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  delegated(tx) && split_all(tx) && context_all(tx) && payment_all(tx)
}
test payment_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  delegated(changed) && split_all(changed) && context_all(changed) && payment_all(changed)
}
test payment_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  payment_withdraw(altered) && !payment_mint(altered) && !payment_all(altered) && !delegated(altered)
}
test payment_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  payment_withdraw(changed) && !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !payment_mint(changed) && !payment_withdraw(changed) && !split_spend(ref(0), changed) && !payment_all(changed)
}
test payment_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !payment_mint(changed) && !payment_withdraw(changed) && !split_spend(ref(0), changed) && !payment_all(changed)
}
test payment_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !payment_mint(changed) && !payment_withdraw(changed) && !split_spend(ref(0), changed) && !payment_all(changed)
}
test payment_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_wrong_specialist() {
  !validate_payment_split_mint(foreign_hash, forward(), forwarded_tx())
}

test payment_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}


test payment_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  payment_withdraw(changed) && !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  payment_withdraw(changed) && !payment_mint(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !payment_mint(changed) && !payment_withdraw(changed) && !payment_all(changed) && !delegated(changed)
}
test payment_split_grouping_matches_effects() {
  let b = fixture_dual_batch_17()
  expect Some(e) = compose_authorized_effects(b, common(), [position()])
  batch_nominal_payments(b.lines) == e.effects.payments
}
test payment_split_grouping_multiple_recipients() {
  let l = fixture_dual_line_16()
  let second = DualLine { ..l, recipient: foreign_hash, lovelace: 3 }
  let third = DualLine { ..l, lovelace: 5 }
  let grouped = batch_nominal_payments([l, second, third])
  list.length(grouped) == 2 && list.has(grouped, NominalPayment { recipient: l.recipient, lovelace: 7 }) &&
    list.has(grouped, NominalPayment { recipient: foreign_hash, lovelace: 3 }) &&
    grouped == batch_nominal_payments([third, second, l])
}


// C3D: misma ruta Mint y Spend de C3C, interfaz estrecha de Withdraw.
fn lean_withdraw(tx: Transaction) -> Bool { validate_lean_withdraw(forward(), Script(specialist_hash), tx) }
fn lean_all(tx: Transaction) -> Bool {
  payment_mint(tx) && lean_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test lean_split_withdraw_cost() { lean_withdraw(forwarded_tx()) }

test lean_split_equivalence_initial() {
  let tx = forwarded_tx()
  payment_all(tx) && lean_all(tx)
}

test lean_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  payment_all(tx) && lean_all(tx)
}

test lean_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  payment_all(changed) && lean_all(changed)
}

test lean_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  lean_withdraw(altered) && !payment_mint(altered) && !lean_all(altered) && !delegated(altered)
}

test lean_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  lean_withdraw(changed) && !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !payment_mint(changed) && !lean_withdraw(changed) && !split_spend(ref(0), changed) && !lean_all(changed)
}

test lean_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !payment_mint(changed) && !lean_withdraw(changed) && !split_spend(ref(0), changed) && !lean_all(changed)
}

test lean_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !payment_mint(changed) && !lean_withdraw(changed) && !split_spend(ref(0), changed) && !lean_all(changed)
}

test lean_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  lean_withdraw(changed) && !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  lean_withdraw(changed) && !payment_mint(changed) && !lean_all(changed) && !delegated(changed)
}

test lean_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !payment_mint(changed) && !lean_withdraw(changed) && !lean_all(changed) && !delegated(changed)
}

// Igual cardinalidad no basta: duplicar un sucesor exacto y omitir otro falla.
test lean_split_duplicate_financial_replaces_other() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, _a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, c, c, n] }
  !lean_withdraw(changed) && !payment_withdraw(changed)
}
test lean_split_wrong_value_same_token() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, value: assets.add(c.value, policy(), "OTHER", 1) }, a, n] }
  !lean_withdraw(changed) && !payment_withdraw(changed)
}
test lean_split_authorized_successors_exact() {
  let b = fixture_dual_batch_17()
  expect Some(old) = compose_authorized_effects(b, common(), [position()])
  expect Some(light) = compose_authorized_states(b, common(), [position()])
  light.effects.commitments == old.effects.commitments && light.effects.agreements == old.effects.agreements &&
    light.effects.needs == old.effects.needs && light.needs == old.needs
}
test lean_split_authorization_wrong_version() {
  let b = fixture_dual_batch_17()
  let auth = common()
  let changed = AuthorizationContext { ..auth, version: auth.version + 1 }
  compose_authorized_states(b, changed, [position()]) == None && compose_authorized_effects(b, changed, [position()]) == None
}

// C5A: misma matriz adversarial con presupuesto validado una vez.
fn once_withdraw(tx: Transaction) -> Bool { validate_once_withdraw(forward(), Script(specialist_hash), tx) }
fn once_all(tx: Transaction) -> Bool {
  payment_mint(tx) && once_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test once_split_withdraw_cost() { once_withdraw(forwarded_tx()) }

test once_split_equivalence_initial() {
  let tx = forwarded_tx()
  payment_all(tx) && lean_all(tx) && once_all(tx)
}

test once_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  payment_all(tx) && lean_all(tx) && once_all(tx)
}

test once_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  payment_all(changed) && lean_all(changed) && once_all(changed)
}

test once_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  once_withdraw(altered) && !payment_mint(altered) && !once_all(altered) && !delegated(altered)
}

test once_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  once_withdraw(changed) && !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !payment_mint(changed) && !once_withdraw(changed) && !split_spend(ref(0), changed) && !once_all(changed)
}

test once_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !payment_mint(changed) && !once_withdraw(changed) && !split_spend(ref(0), changed) && !once_all(changed)
}

test once_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !payment_mint(changed) && !once_withdraw(changed) && !split_spend(ref(0), changed) && !once_all(changed)
}

test once_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  once_withdraw(changed) && !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  once_withdraw(changed) && !payment_mint(changed) && !once_all(changed) && !delegated(changed)
}

test once_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !payment_mint(changed) && !once_withdraw(changed) && !once_all(changed) && !delegated(changed)
}

// Igual cardinalidad no basta: duplicar un sucesor exacto y omitir otro falla.
test once_split_duplicate_financial_replaces_other() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, _a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, c, c, n] }
  !once_withdraw(changed) && !payment_withdraw(changed)
}
test once_split_wrong_value_same_token() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, value: assets.add(c.value, policy(), "OTHER", 1) }, a, n] }
  !once_withdraw(changed) && !payment_withdraw(changed)
}
test once_split_authorized_successors_exact() {
  let b = fixture_dual_batch_17()
  expect Some(old) = compose_authorized_effects(b, common(), [position()])
  expect Some(light) = compose_authorized_states_once(b, common(), [position()])
  light.effects.commitments == old.effects.commitments && light.effects.agreements == old.effects.agreements &&
    light.effects.needs == old.effects.needs && light.needs == old.needs
}
test once_split_authorization_wrong_version() {
  let b = fixture_dual_batch_17()
  let auth = common()
  let changed = AuthorizationContext { ..auth, version: auth.version + 1 }
  compose_authorized_states_once(b, changed, [position()]) == None && compose_authorized_effects(b, changed, [position()]) == None
}

fn grouped_withdraw(tx: Transaction) -> Bool { validate_grouped_withdraw(forward(), Script(specialist_hash), tx) }
fn grouped_all(tx: Transaction) -> Bool {
  payment_mint(tx) && grouped_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test grouped_split_withdraw_cost() { grouped_withdraw(forwarded_tx()) }

test grouped_split_equivalence_initial() {
  let tx = forwarded_tx()
  payment_all(tx) && lean_all(tx) && once_all(tx) && grouped_all(tx)
}

test grouped_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  payment_all(tx) && lean_all(tx) && once_all(tx) && grouped_all(tx)
}

test grouped_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  payment_all(changed) && lean_all(changed) && once_all(changed) && grouped_all(changed)
}

test grouped_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  grouped_withdraw(altered) && !payment_mint(altered) && !grouped_all(altered) && !delegated(altered)
}

test grouped_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  grouped_withdraw(changed) && !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !payment_mint(changed) && !grouped_withdraw(changed) && !split_spend(ref(0), changed) && !grouped_all(changed)
}

test grouped_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !payment_mint(changed) && !grouped_withdraw(changed) && !split_spend(ref(0), changed) && !grouped_all(changed)
}

test grouped_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !payment_mint(changed) && !grouped_withdraw(changed) && !split_spend(ref(0), changed) && !grouped_all(changed)
}

test grouped_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  grouped_withdraw(changed) && !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  grouped_withdraw(changed) && !payment_mint(changed) && !grouped_all(changed) && !delegated(changed)
}

test grouped_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !payment_mint(changed) && !grouped_withdraw(changed) && !grouped_all(changed) && !delegated(changed)
}

// Igual cardinalidad no basta: duplicar un sucesor exacto y omitir otro falla.
test grouped_split_duplicate_financial_replaces_other() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, _a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, c, c, n] }
  !grouped_withdraw(changed) && !payment_withdraw(changed)
}
test grouped_split_wrong_value_same_token() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, value: assets.add(c.value, policy(), "OTHER", 1) }, a, n] }
  !grouped_withdraw(changed) && !payment_withdraw(changed)
}
test grouped_split_authorized_successors_exact() {
  let b = fixture_dual_batch_17()
  expect Some(old) = compose_authorized_effects(b, common(), [position()])
  expect Some(light) = compose_authorized_states_grouped(b, common(), [position()])
  light.effects.commitments == old.effects.commitments && light.effects.agreements == old.effects.agreements &&
    light.effects.needs == old.effects.needs && light.needs == old.needs
}
test grouped_split_authorization_wrong_version() {
  let b = fixture_dual_batch_17()
  let auth = common()
  let changed = AuthorizationContext { ..auth, version: auth.version + 1 }
  compose_authorized_states_grouped(b, changed, [position()]) == None && compose_authorized_effects(b, changed, [position()]) == None
}


// C5C: misma composición obligatoria, sólo acumulación nominal fusionada.
fn fused_withdraw(tx: Transaction) -> Bool { validate_fused_withdraw(forward(), Script(specialist_hash), tx) }
fn fused_all(tx: Transaction) -> Bool {
  payment_mint(tx) && fused_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test fused_split_withdraw_cost() { fused_withdraw(forwarded_tx()) }

test fused_split_equivalence_initial() {
  let tx = forwarded_tx()
  payment_all(tx) && lean_all(tx) && fused_all(tx)
}

test fused_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  payment_all(tx) && lean_all(tx) && fused_all(tx)
}

test fused_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  payment_all(changed) && lean_all(changed) && fused_all(changed)
}

test fused_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  fused_withdraw(altered) && !payment_mint(altered) && !fused_all(altered) && !delegated(altered)
}

test fused_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  fused_withdraw(changed) && !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !payment_mint(changed) && !fused_withdraw(changed) && !split_spend(ref(0), changed) && !fused_all(changed)
}

test fused_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !payment_mint(changed) && !fused_withdraw(changed) && !split_spend(ref(0), changed) && !fused_all(changed)
}

test fused_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !payment_mint(changed) && !fused_withdraw(changed) && !split_spend(ref(0), changed) && !fused_all(changed)
}

test fused_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  fused_withdraw(changed) && !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  fused_withdraw(changed) && !payment_mint(changed) && !fused_all(changed) && !delegated(changed)
}

test fused_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !payment_mint(changed) && !fused_withdraw(changed) && !fused_all(changed) && !delegated(changed)
}

// Igual cardinalidad no basta: duplicar un sucesor exacto y omitir otro falla.
test fused_split_duplicate_financial_replaces_other() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, _a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, c, c, n] }
  !fused_withdraw(changed) && !payment_withdraw(changed)
}
test fused_split_wrong_value_same_token() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, value: assets.add(c.value, policy(), "OTHER", 1) }, a, n] }
  !fused_withdraw(changed) && !payment_withdraw(changed)
}
test fused_split_authorized_successors_exact() {
  let b = fixture_dual_batch_17()
  expect Some(old) = compose_authorized_effects(b, common(), [position()])
  expect Some(light) = compose_authorized_states_fused(b, common(), [position()])
  light.effects.commitments == old.effects.commitments && light.effects.agreements == old.effects.agreements &&
    light.effects.needs == old.effects.needs && light.needs == old.needs &&
    compose_authorized_states_once(b, common(), [position()]) == Some(light)
}
test fused_split_authorization_wrong_version() {
  let b = fixture_dual_batch_17()
  let auth = common()
  let changed = AuthorizationContext { ..auth, version: auth.version + 1 }
  compose_authorized_states_fused(b, changed, [position()]) == None && compose_authorized_effects(b, changed, [position()]) == None
}

// C5D: misma composición obligatoria, una resolución de necesidad por línea.
fn resolved_withdraw(tx: Transaction) -> Bool { validate_resolved_withdraw(forward(), Script(specialist_hash), tx) }
fn resolved_all(tx: Transaction) -> Bool {
  payment_mint(tx) && resolved_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test resolved_split_withdraw_cost() { resolved_withdraw(forwarded_tx()) }

test resolved_split_equivalence_initial() {
  let tx = forwarded_tx()
  payment_all(tx) && lean_all(tx) && resolved_all(tx)
}

test resolved_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  payment_all(tx) && lean_all(tx) && resolved_all(tx)
}

test resolved_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  payment_all(changed) && lean_all(changed) && resolved_all(changed)
}

test resolved_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  resolved_withdraw(altered) && !payment_mint(altered) && !resolved_all(altered) && !delegated(altered)
}

test resolved_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  resolved_withdraw(changed) && !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !payment_mint(changed) && !resolved_withdraw(changed) && !split_spend(ref(0), changed) && !resolved_all(changed)
}

test resolved_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !payment_mint(changed) && !resolved_withdraw(changed) && !split_spend(ref(0), changed) && !resolved_all(changed)
}

test resolved_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !payment_mint(changed) && !resolved_withdraw(changed) && !split_spend(ref(0), changed) && !resolved_all(changed)
}

test resolved_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  resolved_withdraw(changed) && !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  resolved_withdraw(changed) && !payment_mint(changed) && !resolved_all(changed) && !delegated(changed)
}

test resolved_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !payment_mint(changed) && !resolved_withdraw(changed) && !resolved_all(changed) && !delegated(changed)
}

// Igual cardinalidad no basta: duplicar un sucesor exacto y omitir otro falla.
test resolved_split_duplicate_financial_replaces_other() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, _a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, c, c, n] }
  !resolved_withdraw(changed) && !payment_withdraw(changed)
}
test resolved_split_wrong_value_same_token() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, value: assets.add(c.value, policy(), "OTHER", 1) }, a, n] }
  !resolved_withdraw(changed) && !payment_withdraw(changed)
}
test resolved_split_authorized_successors_exact() {
  let b = fixture_dual_batch_17()
  expect Some(old) = compose_authorized_effects(b, common(), [position()])
  expect Some(light) = compose_authorized_states_resolved(b, common(), [position()])
  light.effects.commitments == old.effects.commitments && light.effects.agreements == old.effects.agreements &&
    light.effects.needs == old.effects.needs && light.needs == old.needs &&
    compose_authorized_states_fused(b, common(), [position()]) == Some(light)
}
test resolved_split_authorization_wrong_version() {
  let b = fixture_dual_batch_17()
  let auth = common()
  let changed = AuthorizationContext { ..auth, version: auth.version + 1 }
  compose_authorized_states_resolved(b, changed, [position()]) == None && compose_authorized_effects(b, changed, [position()]) == None
}

// C5E: misma composición económica C5D, correspondencia de estados emparejada.
fn paired_withdraw(tx: Transaction) -> Bool { validate_paired_withdraw(forward(), Script(specialist_hash), tx) }
fn paired_all(tx: Transaction) -> Bool {
  payment_mint(tx) && paired_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test paired_split_withdraw_cost() { paired_withdraw(forwarded_tx()) }

test paired_split_equivalence_initial() {
  let tx = forwarded_tx()
  payment_all(tx) && resolved_all(tx) && paired_all(tx)
}

test paired_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  payment_all(tx) && resolved_all(tx) && paired_all(tx)
}

test paired_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  payment_all(changed) && resolved_all(changed) && paired_all(changed)
}

test paired_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_root_mismatch() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(DualProjectContext { ..root(), rate_version: 2 })] }
  !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_closing() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), phase: Closing })
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_rate_substitution() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), p: 9 })
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_wrong_agreement() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), agreement_hash: historical_id })
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_wrong_window() {
  let changed = context_with_root(forwarded_tx(), DualProjectContext { ..root(), rate_window: TimeWindow { valid_from: 0, valid_until: 21 } })
  !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_root_ref_replaced() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  paired_withdraw(altered) && !payment_mint(altered) && !paired_all(altered) && !delegated(altered)
}

test paired_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  paired_withdraw(changed) && !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !payment_mint(changed) && !paired_withdraw(changed) && !split_spend(ref(0), changed) && !paired_all(changed)
}

test paired_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !payment_mint(changed) && !paired_withdraw(changed) && !split_spend(ref(0), changed) && !paired_all(changed)
}

test paired_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !payment_mint(changed) && !paired_withdraw(changed) && !split_spend(ref(0), changed) && !paired_all(changed)
}

test paired_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_registry_extra_financial_token() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let out = dual_order_node_output(successor_node(historical_node(), request()))
  let changed = replace_predecessor_output(tx, Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) })
  !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_wrong_ledger_window() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, validity_range: range(21, 30) }
  payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_registry_input_extra_token() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, value: assets.add(out.value, policy(), fixture_dual_commitment_3().commitment_id, 1) } }
    } else { i }
  }) }
  !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !payment_mint(changed) && paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  paired_withdraw(changed) && !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  paired_withdraw(changed) && !payment_mint(changed) && !paired_all(changed) && !delegated(changed)
}

test paired_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !payment_mint(changed) && !paired_withdraw(changed) && !paired_all(changed) && !delegated(changed)
}

// Igual cardinalidad no basta: duplicar un sucesor exacto y omitir otro falla.
test paired_split_duplicate_financial_replaces_other() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, _a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, c, c, n] }
  !paired_withdraw(changed) && !payment_withdraw(changed)
}
test paired_split_wrong_value_same_token() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, value: assets.add(c.value, policy(), "OTHER", 1) }, a, n] }
  !paired_withdraw(changed) && !payment_withdraw(changed)
}

test paired_split_input_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.reverse(tx.inputs) }
  resolved_withdraw(changed) && paired_withdraw(changed)
}
test paired_split_wrong_financial_datum() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, datum: NoDatum }, a, n] }
  !resolved_withdraw(changed) && !paired_withdraw(changed)
}
test paired_split_wrong_financial_address() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, address: address.from_verification_key(root().order_authority) }, a, n] }
  !resolved_withdraw(changed) && !paired_withdraw(changed)
}
test paired_split_wrong_financial_reference_script() {
  let tx = forwarded_tx()
  expect [p, pred, rec, c, a, n] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, pred, rec, Output { ..c, reference_script: Some(specialist_hash) }, a, n] }
  !resolved_withdraw(changed) && !paired_withdraw(changed)
}

test paired_split_duplicate_financial_input_ref() {
  let tx = forwarded_tx()
  expect [c, a, n, registry] = tx.inputs
  let changed = Transaction { ..tx, inputs: [c, Input { ..a, output_reference: c.output_reference }, n, registry] }
  !resolved_withdraw(changed) && !paired_withdraw(changed)
}

// C5F: mismo Withdraw y Spend que C5E.
fn runs_mint(tx: Transaction) -> Bool { validate_runs_split_mint(specialist_hash, forward(), tx) }
fn runs_all(tx: Transaction) -> Bool {
  runs_mint(tx) && paired_withdraw(tx) && list.all(tx.inputs, fn(i) {
    if i.output.address.payment_credential == Script(policy()) { split_spend(i.output_reference, tx) } else { True }
  })
}
test runs_split_mint_cost() { runs_mint(forwarded_tx()) }

test runs_split_equivalence_initial() {
  let tx = forwarded_tx()
  paired_all(tx) && runs_all(tx)
}

test runs_split_equivalence_historical() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  paired_all(tx) && runs_all(tx)
}

test runs_split_equivalence_permutation() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: list.reverse(tx.outputs) }
  paired_all(changed) && runs_all(changed)
}

test runs_split_no_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [] }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_duplicate_root() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, reference_inputs: [root_input(root()), Input { output_reference: ref(8), output: dual_project_output(root()) }] }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_missing_authority() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [request().deposit_owner, fixture_dual_commitment_3().funder] }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_missing_funder() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, extra_signatories: [root().order_authority, request().deposit_owner] }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_hash_and_payment_adulterated() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: historical_id, nominal_total: 2, recognized_total: 14 }) }))
  expect [_, ..rest] = changed.outputs
  let p = dual_payment_output(policy(), historical_id, NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 2 })
  let altered = Transaction { ..changed, outputs: [p, ..rest] }
  // Mint deriva el hash real y verifica pagos; Withdraw sólo acredita economía/custodia.
  paired_withdraw(altered) && !runs_mint(altered) && !runs_all(altered) && !delegated(altered)
}

test runs_split_payment_missing() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_total_adulteration() {
  let tx = forwarded_tx()
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(tx, dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 2, recognized_total: 15 }) }))
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_historical_tampering() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let changed = replace_predecessor_output(tx, dual_order_node_output(DualOrderNode { ..state, technical_deposit: 1 }))
  paired_withdraw(changed) && !runs_mint(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_fake_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.zero }
  !runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_extra_mint() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, mint: assets.add(tx.mint, policy(), "OTHER", 1) }
  !runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_no_mint_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(policy()) }) }
  !runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_no_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [] }
  !runs_mint(changed) && !paired_withdraw(changed) && !split_spend(ref(0), changed) && !runs_all(changed)
}

test runs_split_no_withdraw_redeemer() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Withdraw(Script(specialist_hash)) }) }
  !runs_mint(changed) && !paired_withdraw(changed) && !split_spend(ref(0), changed) && !runs_all(changed)
}

test runs_split_positive_withdraw() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 1)] }
  !runs_mint(changed) && !paired_withdraw(changed) && !split_spend(ref(0), changed) && !runs_all(changed)
}

test runs_split_wrong_mint_anchor() {
  let tx = forwarded_tx()
  let raw: Data = RecordDualOrder(ref(1))
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Mint(policy()) { Pair(Mint(policy()), raw) } else { p } }) }
  !runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_wrong_follower() {
  let raw: Data = FollowDualOrder(ref(1))
  let changed = replace_spend(forwarded_tx(), ref(2), raw)
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_replay() {
  let changed = with_purposes(receipt_tx(successor_node(initial_node(), request()), request()))
  !runs_mint(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_extra_protected_output() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [before_n(), ..tx.outputs] }
  runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_forged_batch_and_receipt_totals() {
  let tx = forwarded_tx()
  let batch = DualBatch { ..fixture_dual_batch_17(), nominal_total: 3, recognized_total: 21 }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let state = inserted_node(initial_node(), request())
  let changed = replace_receipt_output(replace_spend(tx, ref(0), raw), dual_order_node_output(DualOrderNode { ..state, receipt: Some(DualReceiptContent { content_hash: receipt_hash(request()), nominal_total: 3, recognized_total: 21 }) }))
  // El hash liga las líneas, no totales libres: Withdraw deriva los totales.
  runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_duplicate_payment() {
  let tx = forwarded_tx()
  expect Some(p) = list.head(tx.outputs)
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_wrong_payment_amount() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: fixture_dual_need_identity_12().recipient, lovelace: 1 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_wrong_payment_recipient() {
  let tx = forwarded_tx()
  expect [_, ..rest] = tx.outputs
  let p = dual_payment_output(policy(), receipt_hash(request()), NominalPayment { recipient: foreign_hash, lovelace: 2 })
  let changed = Transaction { ..tx, outputs: [p, ..rest] }
  !runs_mint(changed) && paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_declared_funder_not_authenticated() {
  let tx = forwarded_tx()
  let c = DualCommitment { ..fixture_dual_commitment_3(), funder: foreign_hash }
  let b = DualBatch { ..fixture_dual_batch_17(), commitments: [c] }
  let raw: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let altered = replace_spend(tx, ref(0), raw)
  let changed = Transaction { ..altered, extra_signatories: [root().order_authority, request().deposit_owner, foreign_hash] }
  // Mint sólo ve la declaración; Withdraw verifica identidad/acuerdo y UTxO real.
  runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_registry_no_datum() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let out = i.output
      Input { ..i, output: Output { ..out, datum: NoDatum } }
    } else { i }
  }) }
  // La localización por NFT no acredita datum; Mint sí.
  paired_withdraw(changed) && !runs_mint(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_false_registry_asset() {
  let tx = with_purposes(receipt_tx(historical_node(), request()))
  let state = successor_node(historical_node(), request())
  let out = dual_order_node_output(state)
  let changed_output = replace_predecessor_output(tx, Output { ..out, value: assets.from_lovelace(state.technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) })
  let changed = Transaction { ..changed_output, inputs: list.map(changed_output.inputs, fn(i) {
    if i.output_reference == request().predecessor {
      let before = i.output
      Input { ..i, output: Output { ..before, value: assets.from_lovelace(historical_node().technical_deposit) |> assets.add(policy(), "FALSE_REGISTRY", 1) } }
    } else { i }
  }) }
  // Se localiza un par aparente por el activo real; el Mint exacto lo rechaza.
  paired_withdraw(changed) && !runs_mint(changed) && !runs_all(changed) && !delegated(changed)
}

test runs_split_duplicate_registry_successor() {
  let tx = forwarded_tx()
  let changed = Transaction { ..tx, outputs: [dual_order_node_output(successor_node(initial_node(), request())), ..tx.outputs] }
  !runs_mint(changed) && !paired_withdraw(changed) && !runs_all(changed) && !delegated(changed)
}

// C5F: compara agrupación exacta (incluido orden), no sólo totales.
fn runs_line(recipient: ByteArray, amount: Int) -> DualLine {
  DualLine { ..fixture_dual_line_16(), recipient, lovelace: amount }
}
fn runs_equal(lines: List<DualLine>) -> Bool {
  batch_nominal_payment_runs(lines) == batch_nominal_payments(lines)
}
test runs_group_empty() { runs_equal([]) }
test runs_group_single() { runs_equal([fixture_dual_line_16()]) }
test runs_group_same_recipient() {
  let l = fixture_dual_line_16()
  let lines = [l, runs_line(l.recipient, 3), runs_line(l.recipient, 5)]
  runs_equal(lines) && batch_nominal_payment_runs(lines) == [NominalPayment { recipient: l.recipient, lovelace: l.lovelace + 8 }]
}
test runs_group_interleaved() {
  let a = fixture_dual_line_16().recipient
  let lines = [runs_line(a, 2), runs_line(foreign_hash, 3), runs_line(a, 5), runs_line(foreign_hash, 7)]
  runs_equal(lines) && runs_equal(list.reverse(lines)) && batch_nominal_payment_runs(lines) == batch_nominal_payment_runs(list.reverse(lines))
}
test runs_group_distinct() {
  let lines = [runs_line(foreign_hash, 2), runs_line(root().order_authority, 3), runs_line(fixture_dual_line_16().recipient, 5)]
  runs_equal(lines) && runs_equal(list.reverse(lines))
}
test runs_group_zero_negative() {
  let a = fixture_dual_line_16().recipient
  runs_equal([runs_line(a, 4), runs_line(a, -4), runs_line(foreign_hash, 0), runs_line(a, 5)])
}
test runs_group_sixteen() {
  let l = fixture_dual_line_16()
  let x = [l,l,l,l,l,l,l,l,l,l,l,l,l,l,l,l]
  runs_equal(x) && batch_nominal_payment_runs(x) == [NominalPayment { recipient: l.recipient, lovelace: 16 * l.lovelace }]
}
// Sólo prueba el propósito Mint sobre un lote sintético con varios destinatarios.
// No implica que el lote modificado tenga sucesores económicos válidos.
fn runs_multi_tx() -> Transaction {
  let tx = forwarded_tx()
  let l = fixture_dual_line_16()
  let b = DualBatch { ..fixture_dual_batch_17(), lines: [l, runs_line(foreign_hash, 3), runs_line(l.recipient, 5)], nominal_total: l.lovelace + 8, recognized_total: 7 * (l.lovelace + 8) }
  let hash = dual_receipted_order_hash(policy(), ref(3), b, common(), [ref(0), ref(1), ref(2)], request().order_id)
  let action: Data = ExecuteDualOrder(DualOrder { root: root(), batch: b, common: common(), needs: [position()], seeds: [seed()], receipt: request() })
  let inserted = inserted_node(initial_node(), request())
  let receipt = dual_order_node_output(DualOrderNode { ..inserted, receipt: Some(DualReceiptContent { content_hash: hash, nominal_total: b.nominal_total, recognized_total: b.recognized_total }) })
  let updated = replace_receipt_output(replace_spend(tx, ref(0), action), receipt)
  expect [_, ..rest] = updated.outputs
  let payments = list.map(batch_nominal_payments(b.lines), fn(p) { dual_payment_output(policy(), hash, p) })
  Transaction { ..updated, outputs: list.concat(payments, rest) }
}
test runs_split_multi_mint() {
  let tx = runs_multi_tx()
  payment_mint(tx) && runs_mint(tx)
}
test runs_split_multi_mint_duplicate() {
  let tx = runs_multi_tx()
  expect [p, .._] = tx.outputs
  let changed = Transaction { ..tx, outputs: [p, ..tx.outputs] }
  !payment_mint(changed) && !runs_mint(changed)
}
test runs_split_multi_mint_missing() {
  let tx = runs_multi_tx()
  expect [_, ..rest] = tx.outputs
  let changed = Transaction { ..tx, outputs: rest }
  !payment_mint(changed) && !runs_mint(changed)
}
