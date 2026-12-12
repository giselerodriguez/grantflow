// Sonda de liquidación dual: NO desplegar. No hay alta, revisión ni retiro.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_split_forwarding.{validate_payment_split_mint, validate_split_spend}
use grantflow/dual_forwarding.{DualForward, DualMintAction, RecordDualOrder, DualSpendAction}

validator project_dual_resolved_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash) {
  mint(action: DualMintAction, policy_id: PolicyId, tx: Transaction) {
    let RecordDualOrder(anchor) = action
    validate_payment_split_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
  }
  spend(datum: Option<Data>, action: DualSpendAction, own_ref: OutputReference, tx: Transaction) {
    validate_split_spend(seed, agreement_hash, settlement_hash, datum, action, own_ref, tx)
  }
  else(_) { fail }
}
