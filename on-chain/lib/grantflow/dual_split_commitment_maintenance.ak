// ARCH-B2: port C1 independent maintenance, same successor and sponsor funding.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, InlineDatum, Output, OutputReference, Spend, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_custody.{DualFinancialDatum, DualCommitmentDatum, dual_commitment_token_name, dual_financial_output}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, valid_deposit_owner, owned_root_output, owned_financial_output}
use grantflow/dual_recovery.{DualRefundPayment, refund_payment}
use grantflow/dual_commitment_maintenance.{MaintenanceAction, MaintenanceRefund, SponsoredTopup, SponsoredRefund, maintenance_successor, sponsor_funding}
use grantflow/dual_split_identity.{at_custody, split_protected, holders}
use grantflow/dual_split_financial_link.{FinanceCommitmentMaintenance, actual_policy}
use grantflow/dual_time.{ledger_window, ledger_expiry_time_reached, valid_window}
use grantflow/identity.{project_token_name}
use grantflow/types.{Open, Closing}
fn uint64(n: Int) -> Bool { n >= 0 && n <= max_u64 }
fn positive64(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_ref(r: OutputReference) -> Bool {
  length_of_bytearray(r.transaction_id) == 32 && uint64(r.output_index)
}
fn tagged_for(out: Output, policy: PolicyId, ref: OutputReference) -> Bool {
  when out.datum is {
    InlineDatum(raw) -> if raw is DualRefundPayment { raw.project_policy == policy && raw.commitment_ref == ref } else { False }
    _ -> False
  }
}
pub fn validate_split_commitment_maintenance(policy: PolicyId, custody: ScriptHash, agreement_hash: ByteArray, input: Input, action: MaintenanceAction, tx: Transaction) -> Bool {
  let (refund, increase, supplement, sponsor) = when action is {
    MaintenanceRefund(s) -> { expect True = s == 0
      (True, 0, 0, None) }
    SponsoredTopup { sponsor, increase } -> (False, increase, 0, Some(sponsor))
    SponsoredRefund { sponsor, increase, payment_supplement } -> {
      expect True = increase > 0 || payment_supplement > 0
      (True, increase, payment_supplement, Some(sponsor))
    }
    _ -> fail
  }
  let own_ref = input.output_reference
  expect InlineDatum(raw) = input.output.datum
  expect owned: OwnedDatum = raw
  expect OwnedFinancial { payload, deposit_owner } = owned
  expect financial: DualFinancialDatum = payload
  expect DualCommitmentDatum { seed, commitment: before } = financial
  expect Some(after) = maintenance_successor(before, refund, increase)
  expect True = and {
    actual_policy(policy,custody,input), valid_deposit_owner(deposit_owner), valid_ref(own_ref), valid_ref(seed),
    before.project_policy == policy, before.commitment_id == dual_commitment_token_name(seed),
    input.output == at_custody(custody,owned_financial_output(dual_financial_output(policy, financial), deposit_owner)),
    uint64(supplement), uint64(before.balance + supplement),
  }
  expect [only] = list.filter(tx.inputs, fn(i) { split_protected(policy,custody,i.output) })
  let raw_action: Data = FinanceCommitmentMaintenance(policy,action)
  expect True = and {
    only == input, tx.redeemers == [Pair(Spend(own_ref), raw_action)],
    tx.mint == assets.zero, tx.withdrawals == [], tx.certificates == [],
    tx.votes == [], tx.proposal_procedures == [], tx.current_treasury_amount == None, tx.treasury_donation == None,
  }
  expect [root_input] = list.filter(tx.reference_inputs, fn(i) { split_protected(policy,custody,i.output) })
  expect True = !list.any(tx.inputs,fn(i) { i.output_reference == root_input.output_reference }) && list.length(list.filter(tx.reference_inputs,fn(i) { i.output_reference == root_input.output_reference })) == 1
  expect True = holders(policy,custody,[custody],list.filter(tx.reference_inputs,fn(i) { i != root_input }),tx)
  expect InlineDatum(root_raw) = root_input.output.datum
  expect owned_root: OwnedDatum = root_raw
  expect OwnedRoot { payload: root_payload, deposit_owner: root_owner } = owned_root
  expect root: DualProjectContext = root_payload
  expect True = and {
    valid_deposit_owner(root_owner), valid_ref(root_input.output_reference), root_input.output_reference != own_ref,
    root.project_policy == policy, length_of_bytearray(agreement_hash) == 32, root.agreement_hash == agreement_hash,
    positive64(root.version), positive64(root.live_commitments), positive64(root.technical_deposit), valid_window(root.project_window),
    assets.quantity_of(root_input.output.value, policy, project_token_name) == 1,
    root_input.output == at_custody(custody,owned_root_output(dual_project_output(root), root_owner)),
    root.phase == Open || root.phase == Closing, ledger_window(tx.validity_range) != None,
    !refund || root.phase == Closing || ledger_expiry_time_reached(tx.validity_range, before.window),
  }
  expect [successor] = list.filter(tx.outputs, fn(o) { split_protected(policy,custody,o) })
  expect True = successor == at_custody(custody,owned_financial_output(dual_financial_output(policy, DualCommitmentDatum { seed, commitment: after }), deposit_owner))
  let payments = list.filter(tx.outputs, fn(o) { tagged_for(o, policy, own_ref) })
  let payment = if refund {
    expect [out] = payments
    expect True = out == refund_payment(policy, own_ref, before, supplement)
    Some(out)
  } else { expect True = payments == []
     None }
  when sponsor is {
    None -> True
    Some(key) -> sponsor_funding(key, own_ref, successor, payment, increase, supplement, tx)
  }
}
