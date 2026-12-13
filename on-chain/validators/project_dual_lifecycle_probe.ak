// FIX-005B2A: sonda integrada C2R + genesis. No desplegar: no hay salida terminal.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_forwarding.{DualForward}
use grantflow/dual_owned_profile.{validate_owned_mint}
use grantflow/dual_state_maintenance.{StateMaintenanceAction}
use grantflow/dual_maintenance_forward.{validate_delegated_spend}
use grantflow/dual_lifecycle_genesis.{LifecycleMintAction, LifecycleRecordOrder, LifecycleGenesis, validate_genesis}
validator project_dual_lifecycle_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash, maintenance_hash: ScriptHash, manifest_hash: ByteArray) {
  mint(action: LifecycleMintAction, policy_id: PolicyId, tx: Transaction) {
    expect True = settlement_hash != maintenance_hash && policy_id != settlement_hash && policy_id != maintenance_hash
    when action is {
      LifecycleRecordOrder(anchor) -> validate_owned_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
      LifecycleGenesis(p) -> validate_genesis(seed, agreement_hash, manifest_hash, policy_id, p, tx)
    }
  }
  spend(datum: Option<Data>, action: StateMaintenanceAction, own_ref: OutputReference, tx: Transaction) {
    validate_delegated_spend(seed, agreement_hash, settlement_hash, maintenance_hash, datum, action, own_ref, tx)
  }
  else(_) { fail }
}
