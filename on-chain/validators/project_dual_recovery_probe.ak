// FIX-004B1: candidato aislado, no sustituye C5E. Sin alta ni cierre.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_split_forwarding.{validate_payment_split_mint}
use grantflow/dual_forwarding.{DualForward, DualMintAction, RecordDualOrder}
use grantflow/dual_recovery.{RecoverySpendAction, validate_recovery_spend}

validator project_dual_recovery_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash) {
  mint(action: DualMintAction, policy_id: PolicyId, tx: Transaction) {
    let RecordDualOrder(anchor) = action
    validate_payment_split_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
  }
  spend(datum: Option<Data>, action: RecoverySpendAction, own_ref: OutputReference, tx: Transaction) {
    validate_recovery_spend(seed, agreement_hash, settlement_hash, datum, action, own_ref, tx)
  }
  else(_) { fail }
}
