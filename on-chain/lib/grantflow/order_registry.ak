use aiken/builtin.{blake2b_256, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Output, Transaction}
use grantflow/obligation_registry.{RegistryNode, empty_registry, valid_insertion}

pub const order_registry_token_name = "ORDERS"

type ReceiptSeed {
  domain: ByteArray,
  id: ByteArray,
}

pub fn receipt_token_name(id: ByteArray) -> ByteArray {
  ReceiptSeed { domain: "GRANTFLOW/ORDER-RECEIPT/V1", id }
    |> cbor.serialise |> blake2b_256
}

pub type OrderRegistryState {
  project_policy: PolicyId,
  node: RegistryNode,
  content_hash: Option<ByteArray>,
  technical_deposit: Int,
}

pub fn initial_order_registry(policy: PolicyId, deposit: Int) -> OrderRegistryState {
  OrderRegistryState { project_policy: policy, node: empty_registry,
    content_hash: None, technical_deposit: deposit }
}

pub fn order_node_token_name(node: RegistryNode) -> ByteArray {
  when node.key is {
    None -> order_registry_token_name
    Some(id) -> receipt_token_name(id)
  }
}

pub fn valid_order_state(out: Output, state: OrderRegistryState, policy: PolicyId) -> Bool {
  let raw: Data = state
  let valid_identity = when state.node.key is {
    None -> state.content_hash == None
    Some(id) -> when state.content_hash is {
      None -> False
      Some(hash) -> length_of_bytearray(id) == 32 && length_of_bytearray(hash) == 32
    }
  }
  and {
    valid_identity,
    state.project_policy == policy,
    state.technical_deposit > 0,
    out.address == address.from_script(policy),
    out.value == (assets.from_lovelace(state.technical_deposit)
      |> assets.add(policy, order_node_token_name(state.node), 1)),
    out.datum == InlineDatum(raw),
    out.reference_script == None,
  }
}

pub fn valid_empty_order_registry(out: Output, policy: PolicyId) -> Bool {
  valid_order_state(out, initial_order_registry(policy, assets.lovelace_of(out.value)), policy)
}

// La política de emisión y el ancla deben validar esta misma ejecución.
// No se acepta ningún cambio del hash histórico del predecesor.
pub fn validate_receipt(input: Input, id: ByteArray, hash: ByteArray, deposit: Int, policy: PolicyId, tx: Transaction) -> Bool {
  expect InlineDatum(raw) = input.output.datum
  expect before: OrderRegistryState = raw
  expect True = valid_order_state(input.output, before, policy)
  let predecessor_name = order_node_token_name(before.node)
  let receipt_name = receipt_token_name(id)
  expect True = assets.tokens(tx.mint, policy) == assets.tokens(assets.from_asset(policy, receipt_name, 1), policy)
  expect [successor] = list.filter(tx.outputs, fn(out) { assets.quantity_of(out.value, policy, predecessor_name) != 0 })
  expect [receipt] = list.filter(tx.outputs, fn(out) { assets.quantity_of(out.value, policy, receipt_name) != 0 })
  let after = RegistryNode { key: before.node.key, next_key: Some(id) }
  let inserted = RegistryNode { key: Some(id), next_key: before.node.next_key }
  and {
    valid_insertion(before.node, after, inserted),
    valid_order_state(successor, OrderRegistryState { ..before, node: after }, policy),
    valid_order_state(receipt, OrderRegistryState { project_policy: policy, node: inserted,
      content_hash: Some(hash), technical_deposit: deposit }, policy),
  }
}
