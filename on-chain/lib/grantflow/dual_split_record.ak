// ARCH-B2: policy owns actual receipt, root, signers and payment checks.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Spend, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_order_io.{dual_project_output, valid_context, dual_receipted_order_hash, exact_payment}
use grantflow/dual_ownership.{valid_deposit_owner, owned_root_output}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_receipt.{DualReceiptContent, dual_receipt_token}
use grantflow/dual_settlement.{batch_nominal_payments, max_order_lines}
use grantflow/identity.{project_token_name}
use grantflow/dual_split_identity.{at_custody, split_protected, holders}
use grantflow/dual_split_financial_link.{SplitSettlementForward, FinanceFollow, settlement_order}
use grantflow/dual_split_receipt.{checked_split_receipt_io}
fn valid_ref(r: OutputReference) -> Bool { length_of_bytearray(r.transaction_id) == 32 && r.output_index >= 0 && r.output_index <= max_u64 }
fn owned_root_ref(policy: PolicyId,custody: ScriptHash, o: OwnedOrder, tx: Transaction) -> Option<OutputReference> {
  let r = o.order.root
  if !valid_deposit_owner(o.root_owner) || !valid_context(policy, r, o.order.batch.context) { None } else {
    when list.filter(tx.reference_inputs, fn(i) { assets.quantity_of(i.output.value, policy, project_token_name) != 0 }) is {
      [input] -> if input.output == at_custody(custody,owned_root_output(dual_project_output(r), o.root_owner)) && valid_ref(input.output_reference) && !list.any(tx.inputs, fn(i) { i.output_reference == input.output_reference }) {
        Some(input.output_reference)
      } else { None }
      _ -> None
    }
  }
}
pub fn validate_split_record(specialist: ScriptHash, f: SplitSettlementForward, tx: Transaction) -> Bool {
  let o = settlement_order(specialist,f,tx)
  let order = o.order
  let b = order.batch
  expect Some(anchor) = list.find(tx.inputs, fn(i) { i.output_reference == f.anchor })
  expect Some(first) = list.head(b.lines)
  let follower: Data = FinanceFollow(f.policy,f.anchor)
  expect True = and {
    order.root.agreement_hash == f.agreement_hash,
    tx.mint == assets.from_asset(f.policy,dual_receipt_token(order.receipt.order_id),1),
    list.length(tx.redeemers) == list.length(list.filter(tx.inputs,fn(i) { split_protected(f.policy,f.custody,i.output) })) + 2,
    assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
    list.all(tx.inputs, fn(i) {
      if split_protected(f.policy,f.custody,i.output) && i.output_reference != f.anchor {
        pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
      } else { True }
    }),
    list.length(b.lines) <= max_order_lines,
    list.length(b.commitments) <= max_order_lines,
    list.has(tx.extra_signatories, order.root.order_authority),
  }
  expect Some(root) = owned_root_ref(f.policy,f.custody,o,tx)
  expect [root_input] = list.filter(tx.reference_inputs,fn(i) { split_protected(f.policy,f.custody,i.output) })
  expect True = root_input.output_reference == root && holders(f.policy,f.custody,[f.policy,f.custody,specialist],list.filter(tx.reference_inputs,fn(i) { i != root_input }),tx)
  let refs = list.filter(tx.inputs, fn(i) { split_protected(f.policy,f.custody,i.output) && i.output_reference != order.receipt.predecessor }) |> list.map(fn(i) { i.output_reference })
  let hash = dual_receipted_order_hash(f.policy, root, b, order.common, refs, order.receipt.order_id)
  let content = DualReceiptContent { content_hash: hash, nominal_total: b.nominal_total, recognized_total: b.recognized_total }
  and {
    checked_split_receipt_io(f.policy,f.custody,order.receipt,content,tx) != None,
    list.all(b.commitments, fn(c) { list.has(tx.extra_signatories, c.funder) }),
    list.all(batch_nominal_payments(b.lines), fn(p) { exact_payment(f.policy, hash, p, tx.outputs) }),
  }
}
