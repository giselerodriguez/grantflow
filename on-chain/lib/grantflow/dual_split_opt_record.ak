// OPT-01: policy owns actual receipt, root, signers and payment checks.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/assets
use cardano/transaction.{OutputReference, Spend, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_order_io.{dual_project_output, valid_context, dual_receipted_order_hash, exact_payment}
use grantflow/dual_ownership.{valid_deposit_owner, owned_root_output}
use grantflow/dual_receipt.{DualReceiptContent, dual_receipt_token}
use grantflow/dual_settlement.{batch_nominal_payments, max_order_lines}
use grantflow/dual_split_identity.{at_custody, split_protected, holders}
use grantflow/dual_split_financial_link.{SplitSettlementForward, FinanceFollow, settlement_order}
use grantflow/dual_split_receipt.{checked_split_receipt_io}
fn valid_ref(r: OutputReference) -> Bool { length_of_bytearray(r.transaction_id) == 32 && r.output_index >= 0 && r.output_index <= max_u64 }
pub fn validate_split_record_opt(specialist: ScriptHash, f: SplitSettlementForward, tx: Transaction) -> Bool {
  let o = settlement_order(specialist,f,tx)
  let order = o.order
  let b = order.batch
  let protected_inputs = list.filter(tx.inputs, fn(i) { split_protected(f.policy,f.custody,i.output) })
  expect Some(anchor) = list.find(protected_inputs, fn(i) { i.output_reference == f.anchor })
  expect Some(first) = list.head(b.lines)
  let follower: Data = FinanceFollow(f.policy,f.anchor)
  expect True = and {
    order.root.agreement_hash == f.agreement_hash,
    tx.mint == assets.from_asset(f.policy,dual_receipt_token(order.receipt.order_id),1),
    list.length(tx.redeemers) == list.length(protected_inputs) + 2,
    assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
    list.all(protected_inputs, fn(i) {
      if i.output_reference != f.anchor {
        pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
      } else { True }
    }),
    list.length(b.lines) <= max_order_lines,
    list.length(b.commitments) <= max_order_lines,
    list.has(tx.extra_signatories, order.root.order_authority),
  }
  expect [root_input] = list.filter(tx.reference_inputs,fn(i) { split_protected(f.policy,f.custody,i.output) })
  let root = root_input.output_reference
  expect True = and {
    valid_deposit_owner(o.root_owner),
    valid_context(f.policy,order.root,b.context),
    root_input.output == at_custody(f.custody,owned_root_output(dual_project_output(order.root),o.root_owner)),
    valid_ref(root),
    !list.any(tx.inputs,fn(i) { i.output_reference == root }),
    holders(f.policy,f.custody,[f.policy,f.custody,specialist],list.filter(tx.reference_inputs,fn(i) { i != root_input }),tx),
  }
  let refs = list.filter(protected_inputs, fn(i) { i.output_reference != order.receipt.predecessor }) |> list.map(fn(i) { i.output_reference })
  let hash = dual_receipted_order_hash(f.policy, root, b, order.common, refs, order.receipt.order_id)
  let content = DualReceiptContent { content_hash: hash, nominal_total: b.nominal_total, recognized_total: b.recognized_total }
  and {
    checked_split_receipt_io(f.policy,f.custody,order.receipt,content,tx) != None,
    list.all(b.commitments, fn(c) { list.has(tx.extra_signatories, c.funder) }),
    list.all(batch_nominal_payments(b.lines), fn(p) { exact_payment(f.policy, hash, p, tx.outputs) }),
  }
}
