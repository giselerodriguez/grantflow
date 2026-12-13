// FIX-004C2: igualdad completa y aislamiento de top-up de estados.
use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Spend, Withdraw, placeholder}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_settlement.{DualContext, AgreementPosition}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget, Open, Closing, Closed}
use grantflow/dual_authorization.{NeedAuthorization, AuthorizedNeed}
use grantflow/dual_receipt.{DualOrderNode, DualReceiptContent, initial_dual_orders, dual_order_node_output}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/dual_state_maintenance.{StateMaintenanceAction, StateTopup}
use cardano/address.{Script}
use grantflow/dual_maintenance_forward.{MaintenanceForward, validate_delegated_spend, validate_maintenance_withdraw}
const maintenance = #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
const owner = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const sponsor = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const specialist = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
const agreement_hash = #"4444444444444444444444444444444444444444444444444444444444444444"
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
fn position() -> AuthorizedNeed {
  AuthorizedNeed { state: fixture_dual_need_14(), technical_deposit: 5, authorization: grant() }
}


fn ref(index: Int) -> OutputReference {
  OutputReference { transaction_id: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd", output_index: index }
}
fn range(lo: Int, hi: Int) -> Interval {
  Interval { lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: True },
    upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: False } }
}
fn policy() -> ByteArray { fixture_dual_context_2().project_policy }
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

fn node(receipt: Bool) -> DualOrderNode {
  let n = initial_dual_orders(policy(), 5, owner)
  if receipt {
    DualOrderNode { ..n, node: RegistryNode { key: Some(#"0101010101010101010101010101010101010101010101010101010101010101"), next_key: Some(#"0202020202020202020202020202020202020202020202020202020202020202") }, receipt: Some(DualReceiptContent { content_hash: #"0303030303030303030303030303030303030303030303030303030303030303", nominal_total: 20, recognized_total: 140 }) }
  } else { n }
}
fn out(kind: Int, deposit: Int, key: ByteArray) -> Output {
  if kind == 0 {
    let r = root()
    owned_root_output(dual_project_output(DualProjectContext { ..r, technical_deposit: deposit, live_commitments: 0 }), key)
  } else if kind == 1 {
    let a = fixture_agreement_position_11()
    owned_financial_output(dual_financial_output(policy(), DualAgreementDatum { agreement: AgreementPosition { ..a, technical_deposit: deposit } }), key)
  } else if kind == 2 {
    let n = position()
    owned_financial_output(dual_financial_output(policy(), DualNeedDatum { need: AuthorizedNeed { ..n, technical_deposit: deposit } }), key)
  } else {
    let n = node(kind == 4)
    dual_order_node_output(DualOrderNode { ..n, technical_deposit: deposit, deposit_owner: key })
  }
}
fn ordinary(key: ByteArray, coin: Int) -> Output { Output { address: address.from_verification_key(key), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None } }
fn act(kind: Int) -> StateMaintenanceAction { StateTopup { sponsor, increase: 2, kind } }
fn tx(kind: Int) -> Transaction {
  let action: Data = act(kind)
  Transaction { ..placeholder, inputs: [Input { output_reference: ref(2), output: out(kind,5,owner) }, Input { output_reference: ref(4), output: ordinary(sponsor,10) }],
    reference_inputs: if kind == 0 { [] } else { [Input { output_reference: ref(3), output: out(0,5,owner) }] },
    outputs: [out(kind,7,owner), ordinary(sponsor,7)], fee: 1,
    extra_signatories: [sponsor], redeemers: [Pair(Spend(ref(2)),action)], validity_range: range(1000,1010),
  }
}
fn forward() -> MaintenanceForward { MaintenanceForward { policy: policy(), target: ref(2), agreement_hash } }
fn delegated(t: Transaction, f: MaintenanceForward, hash: ByteArray, amount: Int) -> Transaction {
  let raw: Data = f
  Transaction { ..t, withdrawals: [Pair(Script(hash), amount)], redeemers: list.concat(t.redeemers, [Pair(Withdraw(Script(hash)), raw)]) }
}
fn core(t: Transaction, a: StateMaintenanceAction) -> Bool {
  expect [i,..] = t.inputs
  expect InlineDatum(raw) = i.output.datum
  validate_delegated_spend(ref(0),agreement_hash,specialist,maintenance,Some(raw),a,ref(2),t)
}
fn run(t: Transaction, a: StateMaintenanceAction) -> Bool {
  let f = forward()
  let d = delegated(t,f,maintenance,0)
  core(d,a) && validate_maintenance_withdraw(f,Script(maintenance),d)
}
fn replace_output(t: Transaction, o: Output) -> Transaction {
  expect [_,c] = t.outputs
  Transaction { ..t, outputs: [o,c] }
}
test topup_root_only_sponsor() { run(tx(0),act(0)) }
test topup_agreement_only_sponsor() { run(tx(1),act(1)) }
test topup_need_only_sponsor() { run(tx(2),act(2)) }
test topup_sentinel_only_sponsor() { run(tx(3),act(3)) }
test topup_receipt_only_sponsor() { run(tx(4),act(4)) }

test root_closing() {
  let t = tx(0)
  let r = root()
  let before = DualProjectContext { ..r, phase: Closing }
  expect [i,f] = t.inputs
  expect [_,c] = t.outputs
  run(Transaction { ..t, inputs: [Input { ..i, output: owned_root_output(dual_project_output(before),owner) },f], outputs: [owned_root_output(dual_project_output(DualProjectContext { ..before, technical_deposit: 7 }),owner),c] },act(0))
}
test reject_missing_sponsor() fail { let t = tx(1)
 expect True = run(Transaction { ..t, extra_signatories: [owner] },act(1))
 True }
test reject_root_counter_change() fail { let r = root()
 expect True = run(replace_output(tx(0),owned_root_output(dual_project_output(DualProjectContext { ..r, technical_deposit: 7, live_commitments: 1 }),owner)),act(0))
 True }
test reject_closed_root() fail { let t = tx(1)
 let r = root()
 expect True = run(Transaction { ..t, reference_inputs: [Input { output_reference: ref(3), output: owned_root_output(dual_project_output(DualProjectContext { ..r, phase: Closed }),owner) }] },act(1))
 True }
test reject_missing_root() fail { let t = tx(1)
 expect True = run(Transaction { ..t, reference_inputs: [] },act(1))
 True }
test reject_root_duplicate() fail { let t = tx(1)
 expect [r] = t.reference_inputs
 expect True = run(Transaction { ..t, reference_inputs: [r,Input { ..r, output_reference: ref(5) }] },act(1))
 True }
test reject_root_ref_when_consumed() fail { let t = tx(0)
 expect True = run(Transaction { ..t, reference_inputs: [Input { output_reference: ref(3), output: out(0,5,owner) }] },act(0))
 True }
test reject_receipt_link_change() fail { let n = node(True)
 let link = n.node
 let changed = DualOrderNode { ..n, technical_deposit: 7, node: RegistryNode { ..link, next_key: None } }
 expect True = run(replace_output(tx(4),dual_order_node_output(changed)),act(4))
 True }
test reject_receipt_content_change() fail { let n = node(True)
 expect Some(c) = n.receipt
 expect True = run(replace_output(tx(4),dual_order_node_output(DualOrderNode { ..n, technical_deposit: 7, receipt: Some(DualReceiptContent { ..c, nominal_total: 21 }) })),act(4))
 True }
test reject_need_paid_change() fail { let n = position()
 let s = n.state
 let o = owned_financial_output(dual_financial_output(policy(),DualNeedDatum { need: AuthorizedNeed { ..n, technical_deposit: 7, state: DualNeed { ..s, paid: 1 } } }),owner)
 expect True = run(replace_output(tx(2),o),act(2))
 True }
test reject_agreement_history_change() fail { let a = fixture_agreement_position_11()
 let s = a.state
 let b = s.budget
 let o = owned_financial_output(dual_financial_output(policy(),DualAgreementDatum { agreement: AgreementPosition { technical_deposit: 7, state: DualAgreement { ..s, budget: AgreementBudget { ..b, spent: 1 } } } }),owner)
 expect True = run(replace_output(tx(1),o),act(1))
 True }
test reject_wrong_kind() fail { let t = tx(4)
 let a = act(3)
 let raw: Data = a
 expect True = run(Transaction { ..t, redeemers: [Pair(Spend(ref(2)),raw)] },a)
 True }
test reject_overflow() fail { let t = tx(0)
 let a = StateTopup { sponsor, increase: max_u64, kind: 0 }
 let raw: Data = a
 expect True = run(Transaction { ..t, redeemers: [Pair(Spend(ref(2)),raw)] },a)
 True }
test reject_extra_mint() fail { let t = tx(2)
 expect True = run(Transaction { ..t, mint: assets.from_asset(policy(),"X",1) },act(2))
 True }
test reject_other_funding() fail { let t = tx(3)
 expect [i,f] = t.inputs
 expect True = run(Transaction { ..t, inputs: [i,Input { ..f, output: ordinary(owner,10) }] },act(3))
 True }
test reject_wrong_change() fail { let t = tx(4)
 expect [a,_] = t.outputs
 expect True = run(Transaction { ..t, outputs: [a,ordinary(owner,7)] },act(4))
 True }
test reject_extra_output() fail { let t = tx(1)
 expect True = run(Transaction { ..t, outputs: [ordinary(sponsor,1),..t.outputs] },act(1))
 True }
test reject_owner_change_0() fail { expect True = run(replace_output(tx(0),out(0,7,sponsor)),act(0))
 True }
test reject_owner_change_1() fail { expect True = run(replace_output(tx(1),out(1,7,sponsor)),act(1))
 True }
test reject_owner_change_2() fail { expect True = run(replace_output(tx(2),out(2,7,sponsor)),act(2))
 True }
test reject_owner_change_3() fail { expect True = run(replace_output(tx(3),out(3,7,sponsor)),act(3))
 True }
test reject_owner_change_4() fail { expect True = run(replace_output(tx(4),out(4,7,sponsor)),act(4))
 True }
test sentinel_nonempty_link_preserved() {
  let t = tx(3)
  let n = node(False)
  let link = n.node
  let before = DualOrderNode { ..n, node: RegistryNode { ..link, next_key: Some(#"0101010101010101010101010101010101010101010101010101010101010101") } }
  expect [i,f] = t.inputs
  expect [_,c] = t.outputs
  run(Transaction { ..t, inputs: [Input { ..i, output: dual_order_node_output(before) },f], outputs: [dual_order_node_output(DualOrderNode { ..before, technical_deposit: 7 }),c] },act(3))
}
test reject_root_version_change() fail {
  let r = root()
  expect True = run(replace_output(tx(0),owned_root_output(dual_project_output(DualProjectContext { ..r, technical_deposit: 7, live_commitments: 0, version: 2 }),owner)),act(0))
  True
}
test reject_wrong_agreement_root() fail {
  let t = tx(2)
  let r = root()
  expect True = run(Transaction { ..t, reference_inputs: [Input { output_reference: ref(3), output: owned_root_output(dual_project_output(DualProjectContext { ..r, agreement_hash: #"5555555555555555555555555555555555555555555555555555555555555555" }),owner) }] },act(2))
  True
}
test reject_zero_increase() fail {
  let t = tx(0)
  let a = StateTopup { sponsor, increase: 0, kind: 0 }
  let raw: Data = a
  expect True = run(Transaction { ..t, redeemers: [Pair(Spend(ref(2)),raw)] },a)
  True
}
test reject_duplicate_successor() fail {
  let t = tx(4)
  expect [a,c] = t.outputs
  expect True = run(Transaction { ..t, outputs: [a,a,c] },act(4))
  True
}

test reject_delegate_missing() fail { expect True = core(tx(1),act(1)) True }
test reject_delegate_settlement_credential() fail { expect True = core(delegated(tx(1),forward(),specialist,0),act(1)) True }
test reject_delegate_nonzero() fail { expect True = core(delegated(tx(1),forward(),maintenance,1),act(1)) True }
test reject_delegate_wrong_policy() fail { let f = forward()
 expect True = core(delegated(tx(1),MaintenanceForward { ..f, policy: owner },maintenance,0),act(1)) True }
test reject_delegate_wrong_target() fail { let f = forward()
 expect True = core(delegated(tx(1),MaintenanceForward { ..f, target: ref(3) },maintenance,0),act(1)) True }
test reject_delegate_wrong_agreement() fail { let f = forward()
 expect True = core(delegated(tx(1),MaintenanceForward { ..f, agreement_hash: #"00" },maintenance,0),act(1)) True }
test reject_delegate_other_action() fail { expect True = core(delegated(tx(1),forward(),maintenance,0),act(2)) True }
test reject_delegate_extra_withdraw() fail { let d = delegated(tx(1),forward(),maintenance,0)
 expect True = core(Transaction { ..d, withdrawals: [Pair(Script(specialist),0),..d.withdrawals] },act(1)) True }
test reject_delegate_extra_redeemer() fail { let d = delegated(tx(1),forward(),maintenance,0)
 let raw: Data = act(1)
 expect True = core(Transaction { ..d, redeemers: [Pair(Spend(ref(9)),raw),..d.redeemers] },act(1)) True }
test reject_specialist_wrong_policy() fail { let f = forward()
 let other = MaintenanceForward { ..f, policy: owner }
 expect True = validate_maintenance_withdraw(other,Script(maintenance),delegated(tx(1),other,maintenance,0)) True }
test reject_specialist_wrong_target() fail { let f = forward()
 let other = MaintenanceForward { ..f, target: ref(3) }
 expect True = validate_maintenance_withdraw(other,Script(maintenance),delegated(tx(1),other,maintenance,0)) True }
test reject_specialist_wrong_agreement() fail { let f = forward()
 let other = MaintenanceForward { ..f, agreement_hash: #"00" }
 expect True = validate_maintenance_withdraw(other,Script(maintenance),delegated(tx(1),other,maintenance,0)) True }
