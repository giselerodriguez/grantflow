// FIX-004C2: igualdad completa y aislamiento de top-up de estados.
use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Spend, Withdraw, placeholder}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_settlement.{DualContext, AgreementPosition}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget, Open, Closed}
use grantflow/dual_authorization.{NeedAuthorization, AuthorizedNeed}
use grantflow/dual_receipt.{DualOrderNode, DualReceiptContent, initial_dual_orders, dual_order_node_output}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use cardano/address.{Script}
use custody_dual_financial_probe
use maintenance_dual_financial_probe
use grantflow/dual_split_financial_link.{FinanceSpend, FinanceTopup, SplitMaintenanceForward}
use grantflow/dual_split_identity.{at_custody, split_node_output, SplitGenesisForward}
use grantflow/dual_lifecycle_genesis.{GenesisDeposit, initial_lifecycle_node, LifecycleNode}
use grantflow/dual_lifecycle_identity.{AgreementRegistry, NeedRegistry}
const custody = #"12121212121212121212121212121212121212121212121212121212"
const issuance = #"13131313131313131313131313131313131313131313131313131313"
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
fn legacy_out(kind: Int, deposit: Int, key: ByteArray) -> Output {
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
fn out(kind: Int, deposit: Int, key: ByteArray) -> Output {
  if kind == 5 || kind == 6 {
    let k = if kind == 5 { AgreementRegistry } else { NeedRegistry }
    let n = initial_lifecycle_node(policy(),k,GenesisDeposit { coin:deposit,owner:key })
    split_node_output(custody,LifecycleNode { ..n,node:RegistryNode { key:Some(#"0101010101010101010101010101010101010101010101010101010101010101"),next_key:Some(#"0202020202020202020202020202020202020202020202020202020202020202") } })
  } else { at_custody(custody,legacy_out(kind,deposit,key)) }
}
fn ordinary(key: ByteArray, coin: Int) -> Output { Output { address: address.from_verification_key(key), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None } }
fn act(kind: Int) -> FinanceSpend { FinanceTopup { policy:policy(),sponsor, increase: 2, kind } }
fn tx(kind: Int) -> Transaction {
  let action: Data = act(kind)
  Transaction { ..placeholder, inputs: [Input { output_reference: ref(2), output: out(kind,5,owner) }, Input { output_reference: ref(4), output: ordinary(sponsor,10) }],
    reference_inputs: if kind == 0 { [] } else { [Input { output_reference: ref(3), output: out(0,5,owner) }] },
    outputs: [out(kind,7,owner), ordinary(sponsor,7)], fee: 1,
    extra_signatories: [sponsor], redeemers: [Pair(Spend(ref(2)),action)], validity_range: range(1000,1010),
  }
}
fn forward() -> SplitMaintenanceForward { SplitMaintenanceForward { policy:policy(),custody,target:ref(2),agreement_hash } }
fn delegated(t: Transaction, f: SplitMaintenanceForward, hash: ByteArray, amount: Int) -> Transaction {
  let raw: Data = f
  Transaction { ..t,withdrawals:[Pair(Script(hash),amount)],redeemers:list.concat(t.redeemers,[Pair(Withdraw(Script(hash)),raw)]) }
}
fn core(t: Transaction, a: FinanceSpend) -> Bool {
  expect [i,..] = t.inputs
  expect InlineDatum(raw) = i.output.datum
  custody_dual_financial_probe.custody_dual_financial_probe.spend(issuance,specialist,maintenance,ref(0),agreement_hash,agreement_hash,Some(raw),a,ref(2),t)
}
fn run(t: Transaction, a: FinanceSpend) -> Bool {
  let f = forward()
  let d = delegated(t,f,maintenance,0)
  core(d,a) && maintenance_dual_financial_probe.maintenance_dual_financial_probe.withdraw(f,Script(maintenance),d)
}
test topup_root_only_sponsor() { run(tx(0),act(0)) }
test topup_agreement_only_sponsor() { run(tx(1),act(1)) }
test topup_need_only_sponsor() { run(tx(2),act(2)) }
test topup_sentinel_only_sponsor() { run(tx(3),act(3)) }
test topup_receipt_only_sponsor() { run(tx(4),act(4)) }
test topup_agreement_registry_node() { run(tx(5),act(5)) }
test topup_need_registry_node() { run(tx(6),act(6)) }
test topup_closed_root() {
  let t = tx(0)
  expect [i,payer] = t.inputs
  expect [_,change] = t.outputs
  let r = root()
  let before = DualProjectContext { ..r,phase:Closed,live_commitments:0 }
  let after = DualProjectContext { ..before,technical_deposit:7 }
  let d = Transaction { ..t,inputs:[Input { ..i,output:at_custody(custody,owned_root_output(dual_project_output(before),owner)) },payer],outputs:[at_custody(custody,owned_root_output(dual_project_output(after),owner)),change] }
  run(d,act(0))
}
test reject_missing_delegate() fail { expect True = core(tx(0),act(0)) }
test reject_genesis_forward_on_topup() fail {
 let t = tx(0)
 let raw: Data = SplitGenesisForward { policy:policy(),custody,seed:ref(0),agreement_hash,manifest_hash:agreement_hash }
 let d = Transaction { ..t,withdrawals:[Pair(Script(maintenance),0)],redeemers:list.concat(t.redeemers,[Pair(Withdraw(Script(maintenance)),raw)]) }
 expect True = core(d,act(0))
}
test reject_wrong_forward_custody() fail {
 let f = forward()
 expect True = core(delegated(tx(0),SplitMaintenanceForward { ..f,custody:policy() },maintenance,0),act(0))
}
test reject_wrong_forward_policy() fail {
 let f = forward()
 expect True = core(delegated(tx(0),SplitMaintenanceForward { ..f,policy:owner },maintenance,0),act(0))
}
test reject_wrong_delegate() fail { expect True = core(delegated(tx(0),forward(),specialist,0),act(0)) }
test reject_nonzero_delegate() fail { expect True = core(delegated(tx(0),forward(),maintenance,1),act(0)) }
test reject_registry_owner_change() fail {
 let t = tx(5)
 expect [_,change] = t.outputs
 expect True = run(Transaction { ..t,outputs:[out(5,7,sponsor),change] },act(5))
}
test reject_registry_kind_change() fail {
 let t = tx(5)
 expect [_,change] = t.outputs
 expect True = run(Transaction { ..t,outputs:[out(6,7,owner),change] },act(5))
}
test reject_missing_sponsor() fail { let t = tx(0) expect True = run(Transaction { ..t,extra_signatories:[] },act(0)) }
