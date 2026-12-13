// FIX-003F3C2: registro dual separado. La emisión del centinela y la
// conservación de la cadena de procedencia son precondiciones de despliegue.
use aiken/builtin.{blake2b_256, length_of_bytearray, less_than_bytearray}
use aiken/cbor
use aiken/collection/list
use aiken/collection/dict
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Output, OutputReference, Transaction}
use grantflow/dual_arithmetic.{max_u64, max_quanta}
use grantflow/obligation_registry.{RegistryNode, empty_registry, valid_insertion}

pub const dual_orders_token = "DUAL_ORDERS"
type DualReceiptSeed { domain: ByteArray, id: ByteArray }
pub fn dual_receipt_token(id: ByteArray) -> ByteArray {
  DualReceiptSeed { domain: "GRANTFLOW/DUAL/RECEIPT/V1", id }
    |> cbor.serialise |> blake2b_256
}
pub type DualReceiptContent {
  content_hash: ByteArray,
  nominal_total: Int,
  recognized_total: Int,
}
pub type DualOrderNode {
  project_policy: PolicyId,
  node: RegistryNode,
  receipt: Option<DualReceiptContent>,
  technical_deposit: Int,
  deposit_owner: ByteArray,
}
pub type DualReceiptRequest {
  predecessor: OutputReference,
  order_id: ByteArray,
  technical_deposit: Int,
  deposit_owner: ByteArray,
}
pub fn initial_dual_orders(policy: PolicyId, deposit: Int, owner: ByteArray) -> DualOrderNode {
  DualOrderNode { project_policy: policy, node: empty_registry, receipt: None,
    technical_deposit: deposit, deposit_owner: owner }
}
pub fn dual_order_node_token(node: RegistryNode) -> ByteArray {
  when node.key is {
    None -> dual_orders_token
    Some(id) -> dual_receipt_token(id)
  }
}
pub fn dual_order_node_output(state: DualOrderNode) -> Output {
  let raw: Data = state
  Output { address: address.from_script(state.project_policy),
    value: assets.from_lovelace(state.technical_deposit) |> assets.add(state.project_policy, dual_order_node_token(state.node), 1),
    datum: InlineDatum(raw), reference_script: None }
}
fn valid_content(c: DualReceiptContent) -> Bool {
  length_of_bytearray(c.content_hash) == 32 && c.nominal_total > 0 && c.nominal_total <= max_quanta &&
    c.recognized_total > 0 && c.recognized_total <= max_quanta
}
pub fn valid_node(s: DualOrderNode, policy: PolicyId) -> Bool {
  let identity = when (s.node.key, s.receipt) is {
    (None, None) -> True
    (Some(id), Some(c)) -> length_of_bytearray(id) == 32 && valid_content(c)
    _ -> False
  }
  let next_ok = when s.node.next_key is {
    None -> True
    Some(next) -> {
      let ordered = when s.node.key is {
        None -> True
        Some(id) -> less_than_bytearray(id, next)
      }
      length_of_bytearray(next) == 32 && ordered
    }
  }
  identity && next_ok && s.project_policy == policy && length_of_bytearray(policy) == 28 &&
    s.technical_deposit > 0 && s.technical_deposit <= max_u64 && length_of_bytearray(s.deposit_owner) == 28
}
// Exactamente un input por referencia, un sucesor y un recibo nuevos por NFT.
// No se confía en las posiciones de los outputs, ni en el contenido del predecesor
// aportado por redeemer. El propietario nuevo consiente mediante firma.
pub type CheckedDualReceipt { predecessor: Input, successor: Output, receipt: Output }
pub fn checked_dual_receipt_io(policy: PolicyId, request: DualReceiptRequest, content: DualReceiptContent, tx: Transaction) -> Option<CheckedDualReceipt> {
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
            input.output != dual_order_node_output(before) || predecessor_name == receipt_name ||
            assets.tokens(tx.mint, policy) != assets.tokens(assets.from_asset(policy, receipt_name, 1), policy) {
            None
          } else {
            when (list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, predecessor_name) != 0 }),
              list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, receipt_name) != 0 })) is {
              ([successor], [receipt]) -> if successor == dual_order_node_output(after) && receipt == dual_order_node_output(inserted) {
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

// F3C3A: selección de las mismas excepciones por referencia y NFT, SIN
// acreditar la inserción. Sólo es segura junto con el Mint obligatorio que
// ejecuta checked_dual_receipt_io. No usar como autorización independiente.
pub fn locate_split_receipt_io(policy: PolicyId, request: DualReceiptRequest, tx: Transaction) -> Option<CheckedDualReceipt> {
  let receipt_name = dual_receipt_token(request.order_id)
  if assets.tokens(tx.mint, policy) != assets.tokens(assets.from_asset(policy, receipt_name, 1), policy) {
    None
  } else {
    when list.filter(tx.inputs, fn(i) { i.output_reference == request.predecessor }) is {
      [input] -> when input.output.datum is {
        InlineDatum(raw) -> {
          expect before: DualOrderNode = raw
          let predecessor_name = dual_order_node_token(before.node)
          if predecessor_name == receipt_name { None } else {
            when (list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, predecessor_name) != 0 }),
              list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, receipt_name) != 0 })) is {
              ([successor], [receipt]) -> if successor != receipt {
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
pub fn split_receipt_content(out: Output) -> Option<DualReceiptContent> {
  when out.datum is {
    InlineDatum(raw) -> {
      expect node: DualOrderNode = raw
      node.receipt
    }
    _ -> None
  }
}
// Mint acredita la inserción completa con el predicado histórico. El hash
// leído del nuevo recibo se contrasta independientemente en Withdraw.
pub fn valid_split_receipt_mint(policy: PolicyId, request: DualReceiptRequest, nominal: Int, recognized: Int, tx: Transaction) -> Bool {
  let name = dual_receipt_token(request.order_id)
  when list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, name) != 0 }) is {
    [out] -> when split_receipt_content(out) is {
      Some(content) -> content.nominal_total == nominal && content.recognized_total == recognized &&
        checked_dual_receipt_io(policy, request, content, tx) != None
      None -> False
    }
    _ -> False
  }
}

// C3C: localización por activo real, SIN autenticar el contenido de registro.
// Mint obligatorio valida el datum, identidad, valor y la inserción exacta.
// Sólo puede excluir los tres objetos que ese Mint acredita.
pub fn locate_asset_receipt_io(policy: PolicyId, request: DualReceiptRequest, tx: Transaction) -> Option<CheckedDualReceipt> {
  let receipt_name = dual_receipt_token(request.order_id)
  if assets.tokens(tx.mint, policy) != assets.tokens(assets.from_asset(policy, receipt_name, 1), policy) {
    None
  } else {
    when list.filter(tx.inputs, fn(i) { i.output_reference == request.predecessor }) is {
      [input] -> when dict.to_pairs(assets.tokens(input.output.value, policy)) is {
        [Pair(name, quantity)] -> if quantity != 1 || name == receipt_name { None } else {
          when (list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, name) != 0 }),
            list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, receipt_name) != 0 })) is {
            ([successor], [receipt]) -> if successor != receipt {
              Some(CheckedDualReceipt { predecessor: input, successor, receipt })
            } else { None }
            _ -> None
          }
        }
        _ -> None
      }
      _ -> None
    }
  }
}
