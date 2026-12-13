// FIX-004C2: candidato de mantenimiento, no alta ni retiro terminal.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_forwarding.{DualForward, DualMintAction, RecordDualOrder}
use grantflow/dual_owned_profile.{validate_owned_mint}
use grantflow/dual_state_maintenance.{StateMaintenanceAction}
use grantflow/dual_maintenance_forward.{validate_delegated_spend}
validator project_dual_delegated_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash, maintenance_hash: ScriptHash) {
  mint(action: DualMintAction, policy_id: PolicyId, tx: Transaction) {
    let RecordDualOrder(anchor) = action
    validate_owned_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
  }
  spend(datum: Option<Data>, action: StateMaintenanceAction, own_ref: OutputReference, tx: Transaction) {
    validate_delegated_spend(seed, agreement_hash, settlement_hash, maintenance_hash, datum, action, own_ref, tx)
  }
  else(_) { fail }
}
