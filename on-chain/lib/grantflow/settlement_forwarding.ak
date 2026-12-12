use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, OutputReference, Spend, Transaction, Withdraw}
use grantflow/types.{LinkedBatchSettlement, ProjectSpendAction}

// ABI experimental de la delegación. El hash del especialista es parámetro
// del núcleo, no un dato que el constructor pueda elegir por transacción.
pub type SettlementForward {
  policy: PolicyId,
  anchor: OutputReference,
  agreement_hash: ByteArray,
}

// Requiere un ancla real consumida en la dirección exacta del núcleo.
pub fn linked_anchor(forward: SettlementForward, tx: Transaction) -> Input {
  expect Some(input) = list.find(tx.inputs, fn(i) { i.output_reference == forward.anchor })
  expect True = input.output.address == address.from_script(forward.policy)
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(forward.anchor))
  expect action: ProjectSpendAction = raw
  expect LinkedBatchSettlement(_, lines) = action
  expect Some(first) = list.head(lines)
  expect True = first.commitment_ref == forward.anchor
  input
}

// La misma orden, proyecto y acuerdo deben figurar en el propósito Withdraw
// del script fijado. Ver sólo un redeemer, sin retiro, no obliga al ledger
// a ejecutar ese propósito.
pub fn require_settlement(settlement_hash: ScriptHash, policy: PolicyId, anchor: OutputReference, agreement_hash: ByteArray, tx: Transaction) -> Bool {
  let credential = Script(settlement_hash)
  let forward = SettlementForward { policy, anchor, agreement_hash }
  let raw: Data = forward
  expect True = pairs.get_first(tx.withdrawals, credential) == Some(0)
  expect True = pairs.get_first(tx.redeemers, Withdraw(credential)) == Some(raw)
  let input = linked_anchor(forward, tx)
  input.output_reference == anchor
}
