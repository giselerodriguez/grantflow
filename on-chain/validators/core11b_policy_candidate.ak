use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/core11b_auth.{FamilyPins, ActionEnvelope, validate_policy}
validator core11b_policy_candidate(pins: FamilyPins, seed: OutputReference, manifest: ByteArray) {
  mint(action: ActionEnvelope, policy: PolicyId, tx: Transaction) {
    validate_policy(pins,seed,manifest,action,policy,tx)
  }
  else(_) { fail }
}
