// FIX-005B2R: Core con genesis delegado. No desplegar.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_forwarding.{DualForward}
use grantflow/dual_owned_profile.{validate_owned_mint}
use grantflow/dual_state_maintenance.{StateMaintenanceAction}
use grantflow/dual_maintenance_forward.{validate_delegated_spend}
use grantflow/dual_lifecycle_genesis.{LifecycleMintAction, LifecycleRecordOrder, LifecycleGenesis}
use grantflow/dual_lifecycle_forward.{require_genesis_forward}
validator project_dual_lifecycle_forward_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash, maintenance_hash: ScriptHash, manifest_hash: ByteArray) {
  mint(action: LifecycleMintAction, policy_id: PolicyId, tx: Transaction) {
    expect True = settlement_hash != maintenance_hash && policy_id != settlement_hash && policy_id != maintenance_hash
    when action is {
      LifecycleRecordOrder(anchor) -> validate_owned_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
      LifecycleGenesis(_) -> {
        let raw: Data = action
        require_genesis_forward(maintenance_hash, policy_id, seed, agreement_hash, manifest_hash, raw, tx)
      }
    }
  }
  spend(datum: Option<Data>, action: StateMaintenanceAction, own_ref: OutputReference, tx: Transaction) {
    validate_delegated_spend(seed, agreement_hash, settlement_hash, maintenance_hash, datum, action, own_ref, tx)
  }
  else(_) { fail }
}
