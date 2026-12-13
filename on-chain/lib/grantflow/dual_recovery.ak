// FIX-004B1: refund unitario sintético. No habilita altas, cierre ni retiro.
// ABI financiero histórico: el depósito permanece intacto. Su titularidad
// explícita pertenece a la siguiente versión; no se infiere en esta rama.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Spend, Transaction}
use grantflow/closure.{is_protected_input}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_custody.{DualFinancialDatum, DualCommitmentDatum, dual_commitment_token_name, dual_financial_output, protected}
use grantflow/dual_forwarding.{DualOrder, ExecuteDualOrder, FollowDualOrder}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_settlement.{DualCommitment}
use grantflow/dual_split_forwarding.{validate_split_spend}
use grantflow/dual_time.{ledger_expiry_time_reached, ledger_window, valid_window}
use grantflow/identity.{project_token_name}
use grantflow/types.{Open, Closing}

// Los índices 0 y 1 conservan la representación de DualSpendAction.
// El índice 2 queda reservado a la devolución sintética de principal.
pub type RecoverySpendAction {
  RecoveryExecute(DualOrder)
  RecoveryFollow(OutputReference)
  RecoveryRefund(Int)
}

pub type DualRefundPayment {
  domain: ByteArray,
  project_policy: PolicyId,
  commitment_ref: OutputReference,
  commitment_id: ByteArray,
  principal: Int,
}

fn uint64(n: Int) -> Bool { n >= 0 && n <= max_u64 }
fn positive64(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_ref(ref: OutputReference) -> Bool {
  length_of_bytearray(ref.transaction_id) == 32 && uint64(ref.output_index)
}

// No usa valid_commitment de liquidación: no exige vigencia para gastar.
pub fn refund_successor(before: DualCommitment) -> Option<DualCommitment> {
  let valid = and {
    length_of_bytearray(before.project_policy) == 28,
    length_of_bytearray(before.commitment_id) == 32,
    length_of_bytearray(before.agreement_id) == 32,
    length_of_bytearray(before.funder) == 28,
    positive64(before.contributed),
    uint64(before.disbursed), uint64(before.refunded), positive64(before.balance),
    positive64(before.technical_deposit),
    uint64(before.balance + before.technical_deposit),
    before.contributed == before.disbursed + before.refunded + before.balance,
    valid_window(before.window),
  }
  if valid {
    Some(DualCommitment { ..before, refunded: before.refunded + before.balance, balance: 0 })
  } else { None }
}

pub fn refund_payment(policy: PolicyId, ref: OutputReference, before: DualCommitment, supplement: Int) -> Output {
  let raw: Data = DualRefundPayment {
    domain: "GRANTFLOW/DUAL/REFUND/V1",
    project_policy: policy,
    commitment_ref: ref,
    commitment_id: before.commitment_id,
    principal: before.balance,
  }
  Output { address: address.from_verification_key(before.funder),
    value: assets.from_lovelace(before.balance + supplement),
    datum: InlineDatum(raw), reference_script: None }
}

fn tagged_for(out: Output, policy: PolicyId, ref: OutputReference) -> Bool {
  when out.datum is {
    InlineDatum(raw) -> if raw is DualRefundPayment {
      raw.project_policy == policy && raw.commitment_ref == ref
    } else { False }
    _ -> False
  }
}

// Sólo correspondencia estructural. La emisión única aún no existe.
pub fn validate_dual_refund(agreement_hash: ByteArray, datum: Option<Data>, own_ref: OutputReference, supplement: Int, tx: Transaction) -> Bool {
  expect Some(raw) = datum
  expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == own_ref })
  expect Script(policy) = input.output.address.payment_credential
  expect financial: DualFinancialDatum = raw
  expect DualCommitmentDatum { seed, commitment: before } = financial
  expect Some(after) = refund_successor(before)
  expect True = and {
    valid_ref(own_ref), valid_ref(seed),
    before.project_policy == policy,
    before.commitment_id == dual_commitment_token_name(seed),
    input.output == dual_financial_output(policy, financial),
    uint64(supplement), uint64(before.balance + supplement),
  }
  expect [only] = list.filter(tx.inputs, fn(i) { is_protected_input(i, policy) })
  let action: Data = RecoveryRefund(supplement)
  expect True = and {
    only == input,
    tx.redeemers == [Pair(Spend(own_ref), action)],
    tx.mint == assets.zero,
    tx.withdrawals == [], tx.certificates == [],
    tx.votes == [], tx.proposal_procedures == [],
    tx.current_treasury_amount == None, tx.treasury_donation == None,
  }
  expect [root_input] = list.filter(tx.reference_inputs, fn(i) { protected(policy, i.output) })
  expect InlineDatum(root_raw) = root_input.output.datum
  expect root: DualProjectContext = root_raw
  expect True = and {
    valid_ref(root_input.output_reference),
    root_input.output_reference != own_ref,
    root.project_policy == policy,
    length_of_bytearray(agreement_hash) == 32,
    root.agreement_hash == agreement_hash,
    positive64(root.version), positive64(root.live_commitments),
    positive64(root.technical_deposit),
    valid_window(root.project_window),
    assets.quantity_of(root_input.output.value, policy, project_token_name) == 1,
    root_input.output == dual_project_output(root),
    root.phase == Open || root.phase == Closing,
    ledger_window(tx.validity_range) != None,
    root.phase == Closing || ledger_expiry_time_reached(tx.validity_range, before.window),
  }
  expect [successor] = list.filter(tx.outputs, fn(o) { protected(policy, o) })
  expect [payment] = list.filter(tx.outputs, fn(o) { tagged_for(o, policy, own_ref) })
  and {
    successor == dual_financial_output(policy, DualCommitmentDatum { seed, commitment: after }),
    payment == refund_payment(policy, own_ref, before, supplement),
  }
}

pub fn validate_recovery_spend(seed: OutputReference, agreement_hash: ByteArray, specialist: ScriptHash, datum: Option<Data>, action: RecoverySpendAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  when action is {
    RecoveryExecute(order) -> validate_split_spend(seed, agreement_hash, specialist, datum, ExecuteDualOrder(order), own_ref, tx)
    RecoveryFollow(anchor) -> validate_split_spend(seed, agreement_hash, specialist, datum, FollowDualOrder(anchor), own_ref, tx)
    RecoveryRefund(supplement) -> validate_dual_refund(agreement_hash, datum, own_ref, supplement, tx)
  }
}
