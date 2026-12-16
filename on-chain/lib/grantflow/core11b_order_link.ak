// Enlace físico de los propósitos de una orden Atomic; NO decide la economía.
// S debe además verificar todas las líneas, autoridades, límites, registros,
// capacidad, mint exacto y todos los efectos. No activar antes de integrar S.
use aiken/builtin.{blake2b_256, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use aiken/collection/pairs
use cardano/address.{Script}
use cardano/transaction.{Input, OutputReference, Transaction, Mint, Spend, Withdraw}
use grantflow/core11b_state.{Family, valid_family, valid_id}
use grantflow/core11b_recovery.{protected}
use grantflow/dual_split_identity.{no_other_effects}
use grantflow/dual_custody.{unique_refs}

pub type OrderBinding {
  family: Family,
  order_id: ByteArray,
  intent_hash: ByteArray,
  inputs: List<OutputReference>,
  references: List<OutputReference>,
  outputs_hash: ByteArray,
  plan: Data,
}
pub const order_tag = "GF11B/S"
pub type RecordMint { RecordOrder(ByteArray, ByteArray) }
pub type FollowerSpend { FollowOrder(ByteArray, ByteArray) }
pub type SettlementWithdraw { ExecuteOrder(OrderBinding) }
pub fn binding_hash(b: OrderBinding) -> ByteArray { b |> cbor.serialise |> blake2b_256 }
pub fn outputs_hash(tx: Transaction) -> ByteArray { tx.outputs |> cbor.serialise |> blake2b_256 }
fn same_refs(actual: List<Input>, declared: List<OutputReference>) -> Bool {
  list.length(actual) == list.length(declared) && list.all(actual,fn(i) { list.has(declared,i.output_reference) })
}
// Seguidor: f debe proceder de estado auténtico. Comprueba Mint y Spend
// compactos y presencia obligatoria de S auténtico; S verifica su propia
// acción, la igualdad del digest y TODOS los inputs, referencias y efectos.
// Sin S ejecutado satisfactoriamente no existe transacción válida. Esto no
// convierte el hash en autorización. P/C/F todavía deben integrar esta regla.
pub fn follower_link(f: Family,own_ref: OutputReference,tx: Transaction) -> Bool {
  expect Some(raw) = pairs.get_first(tx.redeemers,Mint(f.policy))
  expect m: RecordMint = raw
  let RecordOrder(tag,h) = m
  let follow: Data = FollowOrder(order_tag,h)
  expect [i] = list.filter(tx.inputs,fn(x) { x.output_reference == own_ref })
  tag == order_tag && valid_family(f) && length_of_bytearray(h) == 32 && protected(f,i.output) &&
  tx.withdrawals == [Pair(Script(f.settlement),0)] &&
  pairs.get_first(tx.redeemers,Withdraw(Script(f.settlement))) != None &&
  pairs.get_first(tx.redeemers,Spend(own_ref)) == Some(follow)
}
pub fn order_envelope(f: Family,b: OrderBinding,tx: Transaction) -> Bool {
  let ins = list.filter(tx.inputs,fn(i) { protected(f,i.output) })
  let refs = list.filter(tx.reference_inputs,fn(i) { protected(f,i.output) })
  let h = binding_hash(b)
  let m: Data = RecordOrder(order_tag,h)
  let s: Data = ExecuteOrder(b)
  let follow: Data = FollowOrder(order_tag,h)
  and {
    b.family == f,valid_family(f),valid_id(b.order_id),length_of_bytearray(b.intent_hash) == 32,
    b.outputs_hash == outputs_hash(tx),no_other_effects(tx),unique_refs(list.concat(tx.inputs,tx.reference_inputs)),
    ins != [],same_refs(ins,b.inputs),same_refs(refs,b.references),
    tx.withdrawals == [Pair(Script(f.settlement),0)],
    list.length(tx.redeemers) == list.length(ins)+2,
    pairs.get_first(tx.redeemers,Mint(f.policy)) == Some(m),
    pairs.get_first(tx.redeemers,Withdraw(Script(f.settlement))) == Some(s),
    list.all(ins,fn(i) { pairs.get_first(tx.redeemers,Spend(i.output_reference)) == Some(follow) }),
  }
}
