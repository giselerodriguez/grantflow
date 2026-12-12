// FIX-003F3C2. Composición de propósitos de la sonda dual; sin alta ni retiro.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, OutputReference, Mint, Spend, Withdraw, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_custody.{protected}
use grantflow/dual_order_io.{DualProjectContext, valid_dual_order_with_receipt}
use grantflow/dual_settlement.{DualBatch}
use grantflow/dual_authorization.{AuthorizationContext, AuthorizedNeed}
use grantflow/dual_receipt.{DualReceiptRequest}

pub type DualOrder {
  root: DualProjectContext,
  batch: DualBatch,
  common: AuthorizationContext,
  needs: List<AuthorizedNeed>,
  seeds: List<OutputReference>,
  receipt: DualReceiptRequest,
}
pub type DualSpendAction {
  ExecuteDualOrder(DualOrder)
  FollowDualOrder(OutputReference)
}
pub type DualMintAction { RecordDualOrder(OutputReference) }
pub type DualForward {
  policy: PolicyId,
  anchor: OutputReference,
  project_seed: OutputReference,
  agreement_hash: ByteArray,
}
fn valid_ref(r: OutputReference) -> Bool {
  length_of_bytearray(r.transaction_id) == 32 && r.output_index >= 0 && r.output_index <= max_u64
}
fn anchor_input(f: DualForward, tx: Transaction) -> Option<Input> {
  when list.filter(tx.inputs, fn(i) { i.output_reference == f.anchor }) is {
    [i] -> if i.output.address == address.from_script(f.policy) { Some(i) } else { None }
    _ -> None
  }
}
// El Core no decodifica ni vuelve a componer la orden del ancla por seguidor.
// El hash del especialista es parámetro inmutable del Core. El ledger exige
// ejecutar el withdraw de esa credencial; el especialista valida todo el lote.
pub fn require_dual_forward(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Bool {
  let account = Script(specialist)
  let raw: Data = f
  and {
    length_of_bytearray(f.policy) == 28,
    length_of_bytearray(f.agreement_hash) == 32,
    valid_ref(f.project_seed), valid_ref(f.anchor),
    pairs.get_first(tx.withdrawals, account) == Some(0),
    pairs.get_first(tx.redeemers, Withdraw(account)) == Some(raw),
    anchor_input(f, tx) != None,
  }
}
// El especialista obtiene la orden exclusivamente del redeemer Spend real.
// Comprueba además todos los propósitos del proyecto (sin copiar el lote en
// seguidores). No acepta que el registro, un acuerdo o una necesidad sea ancla.
pub fn validate_dual_forward(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  expect True = require_dual_forward(specialist, f, tx)
  expect Some(anchor) = anchor_input(f, tx)
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(f.anchor))
  expect action: DualSpendAction = raw
  expect ExecuteDualOrder(order) = action
  expect Some(first) = list.head(order.batch.lines)
  let mint_action: Data = RecordDualOrder(f.anchor)
  let follower: Data = FollowDualOrder(f.anchor)
  and {
    order.root.agreement_hash == f.agreement_hash,
    assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
    pairs.get_first(tx.redeemers, Mint(f.policy)) == Some(mint_action),
    list.all(tx.inputs, fn(i) {
      if protected(f.policy, i.output) && i.output_reference != f.anchor {
        pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
      } else { True }
    }),
    valid_dual_order_with_receipt(f.policy, order.root, order.batch, order.common, order.needs, order.seeds, order.receipt, tx),
  }
}
