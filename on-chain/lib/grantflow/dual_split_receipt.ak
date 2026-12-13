// ARCH-B2: authenticated receipt insertion, with actual address C and asset P.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{Transaction, InlineDatum}
use grantflow/dual_arithmetic.{max_u64, max_quanta}
use grantflow/obligation_registry.{RegistryNode, valid_insertion}
use grantflow/dual_receipt.{DualReceiptRequest, DualReceiptContent, DualOrderNode, CheckedDualReceipt, valid_node, dual_order_node_token, dual_receipt_token, dual_order_node_output}
use grantflow/dual_split_identity.{at_custody}
fn valid_content(c: DualReceiptContent) -> Bool {
  length_of_bytearray(c.content_hash) == 32 && c.nominal_total > 0 && c.nominal_total <= max_quanta &&
    c.recognized_total > 0 && c.recognized_total <= max_quanta
}
pub fn checked_split_receipt_io(policy: PolicyId, custody: ScriptHash, request: DualReceiptRequest, content: DualReceiptContent, tx: Transaction) -> Option<CheckedDualReceipt> {
  if length_of_bytearray(request.predecessor.transaction_id) != 32 || request.predecessor.output_index < 0 ||
    request.predecessor.output_index > max_u64 || length_of_bytearray(request.order_id) != 32 ||
    !valid_content(content) || !list.has(tx.extra_signatories, request.deposit_owner) {
    None
  } else {
    when list.filter(tx.inputs, fn(i) { i.output_reference == request.predecessor }) is {
      [input] -> when input.output.datum is {
        InlineDatum(raw) -> {
          // Cast incorrecto falla cerrado, igual que los handlers nominales.
          expect before: DualOrderNode = raw
          let after_node = RegistryNode { key: before.node.key, next_key: Some(request.order_id) }
          let inserted_node = RegistryNode { key: Some(request.order_id), next_key: before.node.next_key }
          let after = DualOrderNode { ..before, node: after_node }
          let inserted = DualOrderNode { project_policy: policy, node: inserted_node, receipt: Some(content),
            technical_deposit: request.technical_deposit, deposit_owner: request.deposit_owner }
          let predecessor_name = dual_order_node_token(before.node)
          let receipt_name = dual_receipt_token(request.order_id)
          if !valid_node(before, policy) || !valid_node(inserted, policy) ||
            !valid_insertion(before.node, after_node, inserted_node) ||
            input.output != at_custody(custody,dual_order_node_output(before)) || predecessor_name == receipt_name ||
            assets.tokens(tx.mint, policy) != assets.tokens(assets.from_asset(policy, receipt_name, 1), policy) {
            None
          } else {
            when (list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, predecessor_name) != 0 }),
              list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, receipt_name) != 0 })) is {
              ([successor], [receipt]) -> if successor == at_custody(custody,dual_order_node_output(after)) && receipt == at_custody(custody,dual_order_node_output(inserted)) {
                Some(CheckedDualReceipt { predecessor: input, successor, receipt })
              } else { None }
              _ -> None
            }
          }
        }
        _ -> None
      }
      _ -> None
    }
  }
}

