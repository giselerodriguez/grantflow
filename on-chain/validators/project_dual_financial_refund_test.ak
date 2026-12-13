// FIX-004C1: mantenimiento unitario, fixtures sintéticos.
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Spend, Withdraw, placeholder}
use grantflow/dual_custody.{DualCommitmentDatum, dual_commitment_token_name, dual_financial_output}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_settlement.{DualCommitment}
use grantflow/dual_time.{TimeWindow}
use grantflow/dual_recovery.{refund_payment}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/dual_commitment_maintenance.{MaintenanceAction, MaintenanceRefund, SponsoredTopup, SponsoredRefund, maintenance_successor}
use grantflow/types.{Open}

use cardano/address.{Script}
use aiken/collection/list
use grantflow/dual_maintenance_forward.{MaintenanceForward}
use custody_dual_financial_probe
use grantflow/dual_split_financial_link.{FinanceCommitmentMaintenance}
use grantflow/dual_split_identity.{at_custody}
const custody = #"12121212121212121212121212121212121212121212121212121212"
const issuance = #"13131313131313131313131313131313131313131313131313131313"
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
  at_custody(custody,owned_financial_output(dual_financial_output(policy, DualCommitmentDatum { seed: ref(1), commitment: c }), owner))
}
fn r_input(r: DualProjectContext) -> Input {
  Input { output_reference: ref(3), output: at_custody(custody,owned_root_output(dual_project_output(r), root_owner)) }
}
fn ordinary(key: ByteArray, coin: Int) -> Output {
  Output { address: address.from_verification_key(key), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None }
}
fn plain() -> MaintenanceAction { MaintenanceRefund(0) }
fn topup() -> MaintenanceAction { SponsoredTopup { sponsor: operator, increase: 2000000 } }
fn combined() -> MaintenanceAction { SponsoredRefund { sponsor: operator, increase: 2000000, payment_supplement: 1000000 } }
fn fixture(c: DualCommitment, r: DualProjectContext, action: MaintenanceAction, refund: Bool, increase: Int, supplement: Int) -> Transaction {
  expect Some(next) = maintenance_successor(c, refund, increase)
  let raw: Data = FinanceCommitmentMaintenance(policy,action)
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
  custody_dual_financial_probe.custody_dual_financial_probe.spend(issuance,specialist,maintenance,ref(0),agreement_hash,agreement_hash,Some(raw),FinanceCommitmentMaintenance(policy,action),ref(2),tx)
}
test plain_refund_no_extra_signer() {
  let tx = fixture(commitment(), root(), plain(), True, 0, 0)
  run(Transaction { ..tx, extra_signatories: [] }, plain())
}
test combined_refund_only_sponsor_signs() { run(t(), combined()) }
test topup_before_expiry() { let tx = u()
 run(Transaction { ..tx, validity_range: range(20,30) }, topup()) }
test refund_rejects_cross_delegation() fail {
 let tx = fixture(commitment(),root(),plain(),True,0,0)
 let f: Data = MaintenanceForward { policy, target: ref(2), agreement_hash }
 expect True = run(Transaction { ..tx, withdrawals: [Pair(Script(maintenance),0)], redeemers: list.concat(tx.redeemers,[Pair(Withdraw(Script(maintenance)),f)]) },plain())
}

test reject_refund_foreign_policy_action() fail {
  let tx = t()
  expect [i,..] = tx.inputs
  expect InlineDatum(raw) = i.output.datum
  let action = FinanceCommitmentMaintenance(funder,combined())
  let d: Data = action
  expect True = custody_dual_financial_probe.custody_dual_financial_probe.spend(issuance,specialist,maintenance,ref(0),agreement_hash,agreement_hash,Some(raw),action,ref(2),Transaction { ..tx,redeemers:[Pair(Spend(ref(2)),d)] })
}
test reject_refund_wrong_root_address() fail {
  let tx = t()
  expect [r] = tx.reference_inputs
  expect True = run(Transaction { ..tx,reference_inputs:[Input { ..r,output:at_custody(policy,r.output) }] },combined())
}
test reject_refund_foreign_protected_output() fail {
  let tx = t()
  let fake = at_custody(custody,ordinary(operator,1))
  expect True = run(Transaction { ..tx,outputs:[fake,..tx.outputs] },combined())
}
test reject_refund_before_expiry() fail {
  let tx = t()
  expect True = run(Transaction { ..tx,validity_range:range(20,30) },combined())
}
