// FIX-004B2: ABI versionado, sólo candidato. No alta ni retiro terminal.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_forwarding.{DualForward, DualMintAction, RecordDualOrder}
use grantflow/dual_owned_profile.{OwnedSpendAction, validate_owned_mint, validate_owned_spend}
validator project_dual_owned_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash) {
  mint(action: DualMintAction, policy_id: PolicyId, tx: Transaction) {
    let RecordDualOrder(anchor) = action
    validate_owned_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
  }
  spend(datum: Option<Data>, action: OwnedSpendAction, own_ref: OutputReference, tx: Transaction) {
    validate_owned_spend(seed, agreement_hash, settlement_hash, datum, action, own_ref, tx)
  }
  else(_) { fail }
}
