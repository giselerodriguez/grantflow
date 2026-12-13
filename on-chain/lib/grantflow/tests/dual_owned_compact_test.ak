// FIX-004B2R: fixture histórica mínima adaptada al ABI v2; sin alta ni fase 1.
use aiken/collection/list
use aiken/collection/pairs
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/dual_custody.{DualCommitmentDatum, DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_commitment_token_name, protected}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output, dual_order_hash, dual_payment_output, dual_receipted_order_hash}
use grantflow/dual_settlement.{DualCommitment, AgreementPosition, NeedPosition, DualLine, DualContext, DualBatch, NominalPayment}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget, Open}
use grantflow/dual_authorization.{NeedAuthorization, AuthorizationContext, AuthorizedNeed, compose_authorized_effects}
use grantflow/dual_receipt.{DualOrderNode, DualReceiptRequest, DualReceiptContent, initial_dual_orders, dual_order_node_output, dual_receipt_token}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_forwarding.{DualOrder, DualForward, DualSpendAction, ExecuteDualOrder, FollowDualOrder, RecordDualOrder}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output, owner_accepts_creation}
use grantflow/dual_owned_profile.{OwnedOrder, OwnedSpendAction, OwnedExecute, OwnedRefund, validate_owned_mint, validate_owned_spend, validate_owned_withdraw}
use grantflow/dual_owned_compact.{validate_compact_withdraw}
use grantflow/dual_recovery.{refund_successor, refund_payment}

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
const new_order_id = #"5555555555555555555555555555555555555555555555555555555555555555"
const specialist_hash = #"88888888888888888888888888888888888888888888888888888888"
fn request() -> DualReceiptRequest {
  DualReceiptRequest { predecessor: ref(4), order_id: new_order_id, technical_deposit: 6,
    deposit_owner: fixture_dual_need_identity_12().recipient }
}
fn initial_node() -> DualOrderNode { initial_dual_orders(policy(), 5, root().order_authority) }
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
const owner_c = #"10101010101010101010101010101010101010101010101010101010"
const owner_a = #"20202020202020202020202020202020202020202020202020202020"
const owner_n = #"30303030303030303030303030303030303030303030303030303030"
const owner_r = #"40404040404040404040404040404040404040404040404040404040"
fn owned_order(tx: Transaction) -> OwnedOrder {
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(ref(0)))
  expect old: DualSpendAction = raw
  expect ExecuteDualOrder(order) = old
  OwnedOrder { order, root_owner: owner_r, owners: [owner_c, owner_a, owner_n] }
}
fn set_order(t: Transaction, o: OwnedOrder) -> Transaction {
  let raw: Data = OwnedExecute(o)
  Transaction { ..t, redeemers: list.map(t.redeemers, fn(p) { if p.1st == Spend(ref(0)) { Pair(Spend(ref(0)), raw) } else { p } }) }
}
fn owned_fixture() -> Transaction {
  let t = forwarded_tx()
  let o = owned_order(t)
  expect [c,a,n,registry] = t.inputs
  expect [payment,rs,receipt,co,ao,no] = t.outputs
  expect [r] = t.reference_inputs
  let changed = Transaction { ..t,
    inputs: [Input { ..c, output: owned_financial_output(c.output, owner_c) }, Input { ..a, output: owned_financial_output(a.output, owner_a) }, Input { ..n, output: owned_financial_output(n.output, owner_n) }, registry],
    outputs: [payment, rs, receipt, owned_financial_output(co, owner_c), owned_financial_output(ao, owner_a), owned_financial_output(no, owner_n)],
    reference_inputs: [Input { ..r, output: owned_root_output(r.output, owner_r) }],
  }
  set_order(changed, o)
}
fn mint_ok(t: Transaction) -> Bool { validate_owned_mint(specialist_hash, forward(), t) }
fn withdraw_ok(t: Transaction) -> Bool { validate_compact_withdraw(forward(), Script(specialist_hash), t) }
fn all_ok(t: Transaction) -> Bool {
  mint_ok(t) && withdraw_ok(t) && list.all(t.inputs, fn(i) {
    if protected(policy(), i.output) {
      expect InlineDatum(raw) = i.output.datum
      expect Some(action_raw) = pairs.get_first(t.redeemers, Spend(i.output_reference))
      expect action: OwnedSpendAction = action_raw
      validate_owned_spend(seed(), root().agreement_hash, specialist_hash, Some(raw), action, i.output_reference, t)
    } else { True }
  })
}
fn read_order(t: Transaction) -> OwnedOrder {
  expect Some(raw) = pairs.get_first(t.redeemers, Spend(ref(0)))
  expect action: OwnedSpendAction = raw
  expect OwnedExecute(o) = action
  o
}
test owned_settlement_full_without_technical_owner_signatures() { all_ok(owned_fixture()) }
test owned_settlement_permuted_outputs() {
  let t = owned_fixture()
  all_ok(Transaction { ..t, outputs: list.reverse(t.outputs) })
}
test owned_settlement_reject_missing_owner() fail {
  let t = owned_fixture()
  let o = read_order(t)
  expect True = withdraw_ok(set_order(t, OwnedOrder { ..o, owners: [owner_c, owner_a] }))
  True
}
test owned_settlement_reject_extra_owner() fail {
  let t = owned_fixture()
  let o = read_order(t)
  expect True = withdraw_ok(set_order(t, OwnedOrder { ..o, owners: [owner_c, owner_a, owner_n, owner_r] }))
  True
}
test owned_settlement_reject_swapped_owner() fail {
  let t = owned_fixture()
  let o = read_order(t)
  expect True = withdraw_ok(set_order(t, OwnedOrder { ..o, owners: [owner_a, owner_c, owner_n] }))
  True
}
test owned_settlement_reject_wrong_root_owner() fail {
  let t = owned_fixture()
  let o = read_order(t)
  expect True = mint_ok(set_order(t, OwnedOrder { ..o, root_owner: owner_c }))
  True
}
test owned_settlement_reject_legacy_root() fail {
  let t = owned_fixture()
  expect True = mint_ok(Transaction { ..t, reference_inputs: [root_input(root())] })
  True
}
test owned_settlement_reject_legacy_order() fail {
  expect True = all_ok(forwarded_tx())
  True
}
test owned_settlement_reject_commitment_owner_change() fail {
  let t = owned_fixture()
  expect [p,rs,r,_,a,n] = t.outputs
  expect [_,_,_,c,_,_] = forwarded_tx().outputs
  expect True = withdraw_ok(Transaction { ..t, outputs: [p,rs,r,owned_financial_output(c,owner_a),a,n] })
  True
}
test owned_settlement_reject_agreement_owner_change() fail {
  let t = owned_fixture()
  expect [p,rs,r,c,_,n] = t.outputs
  expect [_,_,_,_,a,_] = forwarded_tx().outputs
  expect True = withdraw_ok(Transaction { ..t, outputs: [p,rs,r,c,owned_financial_output(a,owner_n),n] })
  True
}
test owned_settlement_reject_need_owner_change() fail {
  let t = owned_fixture()
  expect [p,rs,r,c,a,_] = t.outputs
  expect [_,_,_,_,_,n] = forwarded_tx().outputs
  expect True = withdraw_ok(Transaction { ..t, outputs: [p,rs,r,c,a,owned_financial_output(n,owner_c)] })
  True
}
test owned_settlement_reject_legacy_financial_output() fail {
  let t = owned_fixture()
  expect True = withdraw_ok(Transaction { ..t, outputs: forwarded_tx().outputs })
  True
}
fn refund_fixture() -> Transaction {
  let c = fixture_dual_commitment_3()
  expect Some(next) = refund_successor(c)
  let raw: Data = OwnedRefund(0)
  Transaction { ..placeholder,
    inputs: [Input { output_reference: ref(0), output: owned_financial_output(before_c(), owner_c) }],
    reference_inputs: [Input { output_reference: ref(3), output: owned_root_output(dual_project_output(root()), owner_r) }],
    outputs: [owned_financial_output(dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: next }), owner_c), refund_payment(policy(), ref(0), c, 0)],
    validity_range: range(100,110), redeemers: [Pair(Spend(ref(0)), raw)],
  }
}
fn refund_ok(t: Transaction) -> Bool {
  expect [i] = t.inputs
  expect InlineDatum(raw) = i.output.datum
  validate_owned_spend(seed(), root().agreement_hash, specialist_hash, Some(raw), OwnedRefund(0), ref(0), t)
}
test owned_refund_no_discretionary_signatures() { refund_ok(refund_fixture()) }
test owned_refund_reject_early() fail {
  let t = refund_fixture()
  expect True = refund_ok(Transaction { ..t, validity_range: range(90,99) })
  True
}
test owned_refund_reject_owner_change() fail {
  let t = refund_fixture()
  expect [_,p] = t.outputs
  expect Some(next) = refund_successor(fixture_dual_commitment_3())
  let out = owned_financial_output(dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: next }), owner_n)
  expect True = refund_ok(Transaction { ..t, outputs: [out,p] })
  True
}
test owned_refund_reject_legacy_input() fail {
  let t = refund_fixture()
  expect True = refund_ok(Transaction { ..t, inputs: [Input { output_reference: ref(0), output: before_c() }] })
  True
}
test owned_refund_reject_short_owner() fail {
  let t = refund_fixture()
  expect True = refund_ok(Transaction { ..t, inputs: [Input { output_reference: ref(0), output: owned_financial_output(before_c(), #"00") }] })
  True
}
test owned_refund_reject_legacy_root() fail {
  let t = refund_fixture()
  expect True = refund_ok(Transaction { ..t, reference_inputs: [root_input(root())] })
  True
}
test owned_creation_consent_explicit() {
  owner_accepts_creation(owner_c, [owner_c]) &&
    !owner_accepts_creation(owner_c, [owner_a]) &&
    !owner_accepts_creation(#"00", [#"00"])
}
test owned_settlement_reject_owner_change_order_and_successor() fail {
  let t = owned_fixture()
  let o = read_order(t)
  expect [p,rs,r,_,a,n] = t.outputs
  expect [_,_,_,c,_,_] = forwarded_tx().outputs
  let changed = Transaction { ..t, outputs: [p,rs,r,owned_financial_output(c,owner_a),a,n] }
  expect True = withdraw_ok(set_order(changed, OwnedOrder { ..o, owners: [owner_a,owner_a,owner_n] }))
  True
}
test owned_settlement_reject_legacy_financial_input() fail {
  let t = owned_fixture()
  expect True = withdraw_ok(Transaction { ..t, inputs: forwarded_tx().inputs })
  True
}
test owned_refund_reject_deposit_change() fail {
  let t = refund_fixture()
  expect [_,p] = t.outputs
  expect Some(next) = refund_successor(fixture_dual_commitment_3())
  let changed = DualCommitment { ..next, technical_deposit: next.technical_deposit + 1 }
  let out = owned_financial_output(dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: changed }), owner_c)
  expect True = refund_ok(Transaction { ..t, outputs: [out,p] })
  True
}
test owned_refund_reject_legacy_successor() fail {
  let t = refund_fixture()
  expect [_,p] = t.outputs
  expect Some(next) = refund_successor(fixture_dual_commitment_3())
  expect True = refund_ok(Transaction { ..t, outputs: [dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: next }),p] })
  True
}

test compact_reject_nonzero_withdraw() fail {
  let t = owned_fixture()
  expect True = withdraw_ok(Transaction { ..t, withdrawals: [Pair(Script(specialist_hash), 1)] })
  True
}
test compact_reject_missing_mint_redeemer() fail {
  let t = owned_fixture()
  expect True = withdraw_ok(Transaction { ..t, redeemers: list.filter(t.redeemers, fn(p) { p.1st != Mint(policy()) }) })
  True
}
test compact_reject_missing_mint() fail {
  let t = owned_fixture()
  expect True = withdraw_ok(Transaction { ..t, mint: assets.zero })
  True
}
test compact_reject_duplicate_registry_output() fail {
  let t = owned_fixture()
  expect [_,rs,.._] = t.outputs
  expect True = withdraw_ok(Transaction { ..t, outputs: [rs, ..t.outputs] })
  True
}
test compact_reject_duplicate_predecessor() fail {
  let t = owned_fixture()
  expect [_,_,_,registry] = t.inputs
  expect True = withdraw_ok(Transaction { ..t, inputs: [registry, ..t.inputs] })
  True
}
test compact_reject_missing_seed() fail {
  let t = owned_fixture()
  let o = read_order(t)
  let order = o.order
  expect True = withdraw_ok(set_order(t, OwnedOrder { ..o, order: DualOrder { ..order, seeds: [] } }))
  True
}
test compact_reject_extra_seed() fail {
  let t = owned_fixture()
  let o = read_order(t)
  let order = o.order
  expect True = withdraw_ok(set_order(t, OwnedOrder { ..o, order: DualOrder { ..order, seeds: [seed(), seed()] } }))
  True
}
test compact_reject_wrong_seed() fail {
  let t = owned_fixture()
  let o = read_order(t)
  let order = o.order
  expect True = withdraw_ok(set_order(t, OwnedOrder { ..o, order: DualOrder { ..order, seeds: [ref(1)] } }))
  True
}
test compact_reject_extra_protected_output() fail {
  let t = owned_fixture()
  expect [_,_,_,c,.._] = t.outputs
  expect True = withdraw_ok(Transaction { ..t, outputs: [c, ..t.outputs] })
  True
}
test compact_reject_duplicate_input_ref() fail {
  let t = owned_fixture()
  expect [c,a,n,r] = t.inputs
  expect True = withdraw_ok(Transaction { ..t, inputs: [c, a, Input { ..n, output_reference: a.output_reference }, r] })
  True
}

test compact_differential_original_fixture() {
  let t = owned_fixture()
  validate_owned_withdraw(forward(), Script(specialist_hash), t) && withdraw_ok(t)
}
test compact_differential_permutation() {
  let t = owned_fixture()
  let reordered = Transaction { ..t, outputs: list.reverse(t.outputs) }
  validate_owned_withdraw(forward(), Script(specialist_hash), reordered) && withdraw_ok(reordered)
}
test compact_reject_altered_value() fail {
  let t = owned_fixture()
  expect [p,rs,r,c,a,n] = t.outputs
  let altered = Output { ..c, value: assets.merge(c.value, assets.from_lovelace(1)) }
  expect True = withdraw_ok(Transaction { ..t, outputs: [p,rs,r,altered,a,n] })
  True
}

test compact_shared_technical_owner_allowed() {
  let t = owned_fixture()
  let o = read_order(t)
  expect [c,a,n,registry] = forwarded_tx().inputs
  expect [p,rs,r,co,ao,no] = forwarded_tx().outputs
  let updated = Transaction { ..t,
    inputs: [Input { ..c, output: owned_financial_output(c.output, owner_c) }, Input { ..a, output: owned_financial_output(a.output, owner_c) }, Input { ..n, output: owned_financial_output(n.output, owner_c) }, registry],
    outputs: [p,rs,r,owned_financial_output(co,owner_c),owned_financial_output(ao,owner_c),owned_financial_output(no,owner_c)],
  }
  let u = set_order(updated, OwnedOrder { ..o, owners: [owner_c,owner_c,owner_c] })
  validate_owned_withdraw(forward(), Script(specialist_hash), u) && all_ok(u)
}
