// FIX-004B1: pruebas sintéticas, no emisión ni fase 1.
use aiken/interval.{Interval, IntervalBound, Finite, PositiveInfinity}
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Spend, placeholder}
use grantflow/dual_custody.{DualCommitmentDatum, dual_commitment_token_name, dual_financial_output}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_settlement.{DualCommitment}
use grantflow/dual_time.{TimeWindow}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_forwarding.{FollowDualOrder}
use grantflow/dual_recovery.{RecoveryFollow, RecoveryRefund, DualRefundPayment, refund_successor, refund_payment, validate_recovery_spend}
use grantflow/types.{Open, Closing, Closed}

const policy = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const funder = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const operator = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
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
fn c_output(c: DualCommitment) -> Output { dual_financial_output(policy, DualCommitmentDatum { seed: ref(1), commitment: c }) }
fn c_input(c: DualCommitment) -> Input { Input { output_reference: ref(2), output: c_output(c) } }
fn r_input(r: DualProjectContext) -> Input { Input { output_reference: ref(3), output: dual_project_output(r) } }
fn ordinary(coin: Int) -> Output { Output { address: address.from_verification_key(operator), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None } }
fn tx_fixture(c: DualCommitment, r: DualProjectContext, supplement: Int) -> Transaction {
  let next = DualCommitment { ..c, balance: 0, refunded: c.refunded + c.balance }
  let action: Data = RecoveryRefund(supplement)
  Transaction { ..placeholder,
    inputs: [c_input(c), Input { output_reference: ref(4), output: ordinary(10000000) }],
    reference_inputs: [r_input(r)],
    outputs: [c_output(next), refund_payment(policy, ref(2), c, supplement), ordinary(9000000 - supplement)],
    fee: 1000000,
    validity_range: range(100,110),
    redeemers: [Pair(Spend(ref(2)), action)],
  }
}
fn tx() -> Transaction { tx_fixture(commitment(), root(), 0) }
fn run(t: Transaction, supplement: Int) -> Bool {
  expect [input, ..] = t.inputs
  let datum = when input.output.datum is {
    InlineDatum(raw) -> Some(raw)
    _ -> None
  }
  validate_recovery_spend(ref(0), agreement_hash, specialist, datum, RecoveryRefund(supplement), ref(2), t)
}
fn replace_first(t: Transaction, out: Output) -> Transaction {
  expect [i, ..rest] = t.inputs
  Transaction { ..t, inputs: [Input { ..i, output: out }, ..rest] }
}
fn replace_successor(t: Transaction, out: Output) -> Transaction {
  expect [_, ..rest] = t.outputs
  Transaction { ..t, outputs: [out, ..rest] }
}
fn replace_payment(t: Transaction, out: Output) -> Transaction {
  expect [first, _, ..rest] = t.outputs
  Transaction { ..t, outputs: [first, out, ..rest] }
}
fn payment() -> Output { refund_payment(policy, ref(2), commitment(), 0) }
fn next_commitment() -> DualCommitment {
  expect Some(c) = refund_successor(commitment())
  c
}

test recovery_open_at_expiry_without_discretionary_signatures() { run(tx(), 0) }
test recovery_after_expiry() {
  let t = tx()
  run(Transaction { ..t, validity_range: range(110,120) }, 0)
}
test recovery_after_root_expiry() {
  let t = tx()
  run(Transaction { ..t, validity_range: range(600,610) }, 0)
}
test recovery_closing_before_commitment_expiry() {
  let r = root()
  let t = tx_fixture(commitment(), DualProjectContext { ..r, phase: Closing }, 0)
  run(Transaction { ..t, validity_range: range(60,70) }, 0)
}
test recovery_payment_supplement_external() { run(tx_fixture(commitment(), root(), 1000000), 1000000) }
test recovery_root_reference_replacement() {
  let t = tx()
  expect [r] = t.reference_inputs
  run(Transaction { ..t, reference_inputs: [Input { ..r, output_reference: ref(5) }] }, 0)
}
test recovery_preserves_nominal_history() {
  let c = commitment()
  refund_successor(c) == Some(DualCommitment { ..c, refunded: 40000000, balance: 0 })
}
test recovery_no_second_refund() { refund_successor(next_commitment()) == None }
test recovery_bad_conservation() {
  let c = commitment()
  refund_successor(DualCommitment { ..c, contributed: c.contributed + 1 }) == None
}
test recovery_negative_history() {
  let c = commitment()
  refund_successor(DualCommitment { ..c, disbursed: -1, contributed: c.balance + c.refunded - 1 }) == None
}
test recovery_deposit_overflow() {
  let c = commitment()
  refund_successor(DualCommitment { ..c, technical_deposit: max_u64 }) == None
}
test recovery_bad_window() {
  let c = commitment()
  refund_successor(DualCommitment { ..c, window: w(100,100) }) == None
}
test recovery_legacy_follower_encoding() {
  let a: Data = RecoveryFollow(ref(2))
  let b: Data = FollowDualOrder(ref(2))
  a == b
}

test recovery_reject_early_open() fail {
  let t = tx()
  expect True = run(Transaction { ..t, validity_range: range(90,99) }, 0)
  True
}

test recovery_reject_crosses_expiry() fail {
  let t = tx()
  expect True = run(Transaction { ..t, validity_range: range(99,101) }, 0)
  True
}

test recovery_reject_infinite_upper() fail {
  let t = tx()
  let r = t.validity_range
  expect True = run(Transaction { ..t, validity_range: Interval { ..r, upper_bound: IntervalBound { bound_type: PositiveInfinity, is_inclusive: False } } }, 0)
  True
}

test recovery_reject_closed_project() fail {
  let r = root()
  expect True = run(tx_fixture(commitment(), DualProjectContext { ..r, phase: Closed }, 0), 0)
  True
}

test recovery_reject_zero_counter() fail {
  let r = root()
  expect True = run(tx_fixture(commitment(), DualProjectContext { ..r, live_commitments: 0 }, 0), 0)
  True
}

test recovery_reject_wrong_agreement() fail {
  let r = root()
  expect True = run(tx_fixture(commitment(), DualProjectContext { ..r, agreement_hash: #"00" }, 0), 0)
  True
}

test recovery_reject_no_root() fail {
  let t = tx()
  expect True = run(Transaction { ..t, reference_inputs: [] }, 0)
  True
}

test recovery_reject_duplicate_root() fail {
  let t = tx()
  expect [r] = t.reference_inputs
  expect True = run(Transaction { ..t, reference_inputs: [r, Input { ..r, output_reference: ref(5) }] }, 0)
  True
}

test recovery_reject_root_wrong_value() fail {
  let t = tx()
  expect [r] = t.reference_inputs
  let o = r.output
  expect True = run(Transaction { ..t, reference_inputs: [Input { ..r, output: Output { ..o, value: assets.from_lovelace(10000000) } }] }, 0)
  True
}

test recovery_reject_wrong_commitment_seed() fail {
  let c = commitment()
  let t = tx()
  expect True = run(replace_first(t, dual_financial_output(policy, DualCommitmentDatum { seed: ref(7), commitment: c })), 0)
  True
}

test recovery_reject_wrong_commitment_value() fail {
  let o = c_output(commitment())
  expect True = run(replace_first(tx(), Output { ..o, value: assets.from_lovelace(40000000) }), 0)
  True
}

test recovery_reject_wrong_commitment_address() fail {
  let o = c_output(commitment())
  expect True = run(replace_first(tx(), Output { ..o, address: address.from_verification_key(funder) }), 0)
  True
}

test recovery_reject_no_datum() fail {
  let o = c_output(commitment())
  expect True = run(replace_first(tx(), Output { ..o, datum: NoDatum }), 0)
  True
}

test recovery_reject_additional_protected_input() fail {
  let t = tx()
  expect [r] = t.reference_inputs
  expect [i, ..rest] = t.inputs
  expect True = run(Transaction { ..t, inputs: [i, r, ..rest] }, 0)
  True
}

test recovery_reject_other_script_input() fail {
  let t = tx()
  let o = ordinary(1000000)
  let other = Input { output_reference: ref(6), output: Output { ..o, address: address.from_script(specialist) } }
  expect [i, ..rest] = t.inputs
  expect True = run(Transaction { ..t, inputs: [i, other, ..rest] }, 0)
  True
}

test recovery_reject_additional_protected_output() fail {
  let t = tx()
  expect True = run(Transaction { ..t, outputs: [dual_project_output(root()), ..t.outputs] }, 0)
  True
}

test recovery_reject_wrong_successor_deposit() fail {
  let c = next_commitment()
  expect True = run(replace_successor(tx(), c_output(DualCommitment { ..c, technical_deposit: c.technical_deposit - 1 })), 0)
  True
}

test recovery_reject_wrong_successor_history() fail {
  let c = next_commitment()
  expect True = run(replace_successor(tx(), c_output(DualCommitment { ..c, disbursed: c.disbursed - 1, refunded: c.refunded + 1 })), 0)
  True
}

test recovery_reject_wrong_successor_funder() fail {
  let c = next_commitment()
  expect True = run(replace_successor(tx(), c_output(DualCommitment { ..c, funder: operator })), 0)
  True
}

test recovery_reject_payment_wrong_destination() fail {
  let o = payment()
  expect True = run(replace_payment(tx(), Output { ..o, address: address.from_verification_key(operator) }), 0)
  True
}

test recovery_reject_payment_short() fail {
  let o = payment()
  expect True = run(replace_payment(tx(), Output { ..o, value: assets.from_lovelace(commitment().balance - 1) }), 0)
  True
}

test recovery_reject_payment_duplicate() fail {
  let t = tx()
  expect True = run(Transaction { ..t, outputs: [payment(), ..t.outputs] }, 0)
  True
}

test recovery_reject_payment_wrong_tag() fail {
  let o = payment()
  let raw: Data = DualRefundPayment { domain: "WRONG", project_policy: policy, commitment_ref: ref(2), commitment_id: commitment().commitment_id, principal: commitment().balance }
  expect True = run(replace_payment(tx(), Output { ..o, datum: InlineDatum(raw) }), 0)
  True
}

test recovery_reject_negative_supplement() fail {
  expect True = run(tx_fixture(commitment(), root(), -1), -1)
  True
}

test recovery_reject_wrong_redeemer() fail {
  let t = tx()
  expect True = run(Transaction { ..t, redeemers: [] }, 0)
  True
}

test recovery_reject_additional_mint() fail {
  let t = tx()
  expect True = run(Transaction { ..t, mint: assets.from_asset(policy, "EXTRA", 1) }, 0)
  True
}

test recovery_reject_additional_treasury_donation() fail {
  let t = tx()
  expect True = run(Transaction { ..t, treasury_donation: Some(1000000) }, 0)
  True
}

test recovery_reject_additional_withdraw() fail {
  let t = tx()
  expect True = run(Transaction { ..t, withdrawals: [Pair(Script(specialist), 0)] }, 0)
  True
}

test recovery_reject_follow_without_specialist() fail {
  let t = tx()
  expect [i, ..] = t.inputs
  expect InlineDatum(raw) = i.output.datum
  expect True = validate_recovery_spend(ref(0), agreement_hash, specialist, Some(raw), RecoveryFollow(ref(9)), ref(2), t)
  True
}


test recovery_reject_cross_policy_root() fail {
  let r = root()
  let t = tx_fixture(commitment(), DualProjectContext { ..r, project_policy: specialist }, 0)
  expect True = run(t, 0)
  True
}
test recovery_reject_datum_argument_mismatch() fail {
  let t = tx()
  let raw: Data = DualCommitmentDatum { seed: ref(1), commitment: next_commitment() }
  expect True = validate_recovery_spend(ref(0), agreement_hash, specialist, Some(raw), RecoveryRefund(0), ref(2), t)
  True
}
test recovery_reject_zero_balance_transaction() fail {
  let t = tx_fixture(next_commitment(), root(), 0)
  expect True = run(t, 0)
  True
}
test recovery_reject_inclusive_upper_bound() fail {
  let t = tx()
  let r = t.validity_range
  let upper = r.upper_bound
  expect True = run(Transaction { ..t, validity_range: Interval { ..r, upper_bound: IntervalBound { ..upper, is_inclusive: True } } }, 0)
  True
}
