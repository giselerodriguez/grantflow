// FIX-004C1: mantenimiento unitario, fixtures sintéticos.
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Spend, Withdraw, placeholder}
use grantflow/dual_custody.{DualCommitmentDatum, dual_commitment_token_name, dual_financial_output}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_settlement.{DualCommitment}
use grantflow/dual_time.{TimeWindow}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_recovery.{refund_payment}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/dual_commitment_maintenance.{MaintenanceAction, MaintenanceRefund, SponsoredTopup, SponsoredRefund, maintenance_successor}
use grantflow/types.{Open, Closing, Closed}

use cardano/address.{Script}
use aiken/collection/list
use grantflow/dual_maintenance_forward.{MaintenanceForward, validate_delegated_spend}
use grantflow/dual_state_maintenance.{StateMaintenanceAction}
const maintenance = #"99999999999999999999999999999999999999999999999999999999"
const policy = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const funder = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const operator = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const owner = #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
const root_owner = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
const specialist = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
const agreement_hash = #"4444444444444444444444444444444444444444444444444444444444444444"
fn ref(i: Int) -> OutputReference {
  OutputReference { transaction_id: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd", output_index: i }
}
fn w(lo: Int, hi: Int) -> TimeWindow { TimeWindow { valid_from: lo, valid_until: hi } }
fn range(lo: Int, hi: Int) -> Interval {
  Interval { lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: True },
    upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: False } }
}
fn commitment() -> DualCommitment {
  DualCommitment { commitment_id: dual_commitment_token_name(ref(1)), project_policy: policy,
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder, contributed: 100000000, disbursed: 60000000, refunded: 10000000, balance: 30000000,
    technical_deposit: 10000000, window: w(10,100) }
}
fn root() -> DualProjectContext {
  DualProjectContext { project_policy: policy, phase: Open, version: 1,
    agreement_hash, live_commitments: 2, currency: "ARS", quantum: 10, p: 7, q: 10, rate_version: 1,
    rate_evidence: #"1111111111111111111111111111111111111111111111111111111111111111",
    order_authority: operator,
    authority_evidence: #"2222222222222222222222222222222222222222222222222222222222222222",
    rules_evidence: #"3333333333333333333333333333333333333333333333333333333333333333",
    project_window: w(0,500), rate_window: w(0,50), authority_window: w(0,50), rules_window: w(0,50),
    technical_deposit: 10000000 }
}
fn c_output(c: DualCommitment) -> Output {
  owned_financial_output(dual_financial_output(policy, DualCommitmentDatum { seed: ref(1), commitment: c }), owner)
}
fn r_input(r: DualProjectContext) -> Input {
  Input { output_reference: ref(3), output: owned_root_output(dual_project_output(r), root_owner) }
}
fn ordinary(key: ByteArray, coin: Int) -> Output {
  Output { address: address.from_verification_key(key), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None }
}
fn plain() -> MaintenanceAction { MaintenanceRefund(0) }
fn topup() -> MaintenanceAction { SponsoredTopup { sponsor: operator, increase: 2000000 } }
fn combined() -> MaintenanceAction { SponsoredRefund { sponsor: operator, increase: 2000000, payment_supplement: 1000000 } }
fn fixture(c: DualCommitment, r: DualProjectContext, action: MaintenanceAction, refund: Bool, increase: Int, supplement: Int) -> Transaction {
  expect Some(next) = maintenance_successor(c, refund, increase)
  let raw: Data = action
  let change = ordinary(operator, 9000000 - increase - supplement)
  let outputs = if refund { [c_output(next), refund_payment(policy, ref(2), c, supplement), change] } else { [c_output(next), change] }
  Transaction { ..placeholder,
    inputs: [Input { output_reference: ref(2), output: c_output(c) }, Input { output_reference: ref(4), output: ordinary(operator, 10000000) }],
    reference_inputs: [r_input(r)], outputs, fee: 1000000, validity_range: range(100,110),
    redeemers: [Pair(Spend(ref(2)), raw)], extra_signatories: [operator],
  }
}
fn t() -> Transaction { fixture(commitment(), root(), combined(), True, 2000000, 1000000) }
fn u() -> Transaction { fixture(commitment(), root(), topup(), False, 2000000, 0) }
fn run(tx: Transaction, action: MaintenanceAction) -> Bool {
  expect [input, ..] = tx.inputs
  expect InlineDatum(raw) = input.output.datum
  let data: Data = action
  expect routed: StateMaintenanceAction = data
  validate_delegated_spend(ref(0), agreement_hash, specialist, maintenance, Some(raw), routed, ref(2), tx)
}
fn replace_successor(tx: Transaction, out: Output) -> Transaction {
  expect [_, ..rest] = tx.outputs
  Transaction { ..tx, outputs: [out, ..rest] }
}
fn next() -> DualCommitment { expect Some(c) = maintenance_successor(commitment(), True, 2000000)
 c }

test plain_refund_no_extra_signer() {
  let tx = fixture(commitment(), root(), plain(), True, 0, 0)
  run(Transaction { ..tx, extra_signatories: [] }, plain())
}
test combined_refund_only_sponsor_signs() { run(t(), combined()) }
test topup_before_expiry() { let tx = u()
 run(Transaction { ..tx, validity_range: range(20,30) }, topup()) }
test topup_zero_residual() {
  let c = commitment()
  run(fixture(DualCommitment { ..c, refunded: 40000000, balance: 0 }, root(), topup(), False, 2000000, 0), topup())
}
test topup_after_project_expiry() { let tx = u()
 run(Transaction { ..tx, validity_range: range(600,610) }, topup()) }
test combined_closing_before_expiry() {
  let r = root()
  let tx = fixture(commitment(), DualProjectContext { ..r, phase: Closing }, combined(), True, 2000000, 1000000)
  run(Transaction { ..tx, validity_range: range(20,30) }, combined())
}
test combined_supplement_only() {
  let action = SponsoredRefund { sponsor: operator, increase: 0, payment_supplement: 1000000 }
  run(fixture(commitment(), root(), action, True, 0, 1000000), action)
}
test combined_topup_only() {
  let action = SponsoredRefund { sponsor: operator, increase: 2000000, payment_supplement: 0 }
  run(fixture(commitment(), root(), action, True, 2000000, 0), action)
}
test combined_permuted_outputs() { let tx = t()
 expect [a,b,c] = tx.outputs
 run(Transaction { ..tx, outputs: [c,b,a] }, combined()) }
test combined_exact_funding_no_change() {
  let tx = t()
  expect [i,f] = tx.inputs
  expect [a,b,_] = tx.outputs
  run(Transaction { ..tx, inputs: [i, Input { ..f, output: ordinary(operator,4000000) }], outputs: [a,b] }, combined())
}
test combined_requires_sponsor_signature() fail { let tx = t()
 expect True = run(Transaction { ..tx, extra_signatories: [] }, combined())
 True }
test owner_signature_cannot_replace_sponsor() fail { let tx = t()
 expect True = run(Transaction { ..tx, extra_signatories: [owner] }, combined())
 True }
test other_funding_rejected() fail {
  let tx = t()
  expect [i,f] = tx.inputs
  expect True = run(Transaction { ..tx, inputs: [i, Input { ..f, output: ordinary(owner,10000000) }] }, combined())
  True
}
test insufficient_funding_rejected() fail {
  let tx = t()
  expect [i,f] = tx.inputs
  expect True = run(Transaction { ..tx, inputs: [i, Input { ..f, output: ordinary(operator,3000000) }] }, combined())
  True
}
test wrong_change_rejected() fail {
  let tx = t()
  expect [a,b,_] = tx.outputs
  expect True = run(Transaction { ..tx, outputs: [a,b,ordinary(owner,6000000)] }, combined())
  True
}
test change_amount_rejected() fail {
  let tx = t()
  expect [a,b,_] = tx.outputs
  expect True = run(Transaction { ..tx, outputs: [a,b,ordinary(operator,6000001)] }, combined())
  True
}
test extra_output_rejected() fail { let tx = t()
 expect True = run(Transaction { ..tx, outputs: [ordinary(operator,1), ..tx.outputs] }, combined())
 True }
test owner_change_rejected() fail {
  let tx = t()
  let out = owned_financial_output(dual_financial_output(policy, DualCommitmentDatum { seed: ref(1), commitment: next() }), operator)
  expect True = run(replace_successor(tx,out),combined())
 True
}
test deposit_decrease_rejected() fail {
  let c = next()
  expect True = run(replace_successor(t(),c_output(DualCommitment { ..c, technical_deposit: 9000000 })),combined())
 True
}
test principal_history_rejected() fail {
  let c = next()
  expect True = run(replace_successor(t(),c_output(DualCommitment { ..c, contributed: c.contributed + 1, refunded: c.refunded + 1 })),combined())
 True
}
test payment_diverted_rejected() fail {
  let tx = t()
  expect [a,b,c] = tx.outputs
  expect True = run(Transaction { ..tx, outputs: [a,Output { ..b, address: address.from_verification_key(operator) },c] }, combined())
 True
}
test payment_short_rejected() fail {
  let tx = t()
  expect [a,b,c] = tx.outputs
  expect True = run(Transaction { ..tx, outputs: [a,Output { ..b, value: assets.from_lovelace(30000000) },c] }, combined())
 True
}
test early_refund_rejected() fail { let tx = t()
 expect True = run(Transaction { ..tx, validity_range: range(90,99) },combined())
 True }
test closed_root_rejected() fail { let tx = t()
 let r = root()
 expect True = run(Transaction { ..tx, reference_inputs: [r_input(DualProjectContext { ..r, phase: Closed })] },combined())
 True }
test absent_root_rejected() fail { let tx = t()
 expect True = run(Transaction { ..tx, reference_inputs: [] },combined())
 True }
test extra_mint_rejected() fail { let tx = t()
 expect True = run(Transaction { ..tx, mint: assets.from_asset(policy,"X",1) },combined())
 True }
test action_mismatch_rejected() fail { expect True = run(t(),topup())
 True }
test legacy_supplement_rejected() fail { let tx = fixture(commitment(),root(),MaintenanceRefund(1000000),True,0,1000000)
 expect True = run(tx,MaintenanceRefund(1000000))
 True }
test negative_increase_rejected() { maintenance_successor(commitment(),True,-1) == None }
test zero_topup_rejected() { maintenance_successor(commitment(),False,0) == None }
test overflow_rejected() { maintenance_successor(commitment(),True,max_u64) == None }
test pure_conservation() {
  let c = commitment()
  let a = next()
  a.contributed == c.contributed && a.disbursed == c.disbursed && a.refunded == c.refunded + c.balance && a.balance == 0 && a.technical_deposit == c.technical_deposit + 2000000
}

test refund_rejects_cross_delegation() fail {
 let tx = fixture(commitment(),root(),plain(),True,0,0)
 let f: Data = MaintenanceForward { policy, target: ref(2), agreement_hash }
 expect True = run(Transaction { ..tx, withdrawals: [Pair(Script(maintenance),0)], redeemers: list.concat(tx.redeemers,[Pair(Withdraw(Script(maintenance)),f)]) },plain())
 True
}
