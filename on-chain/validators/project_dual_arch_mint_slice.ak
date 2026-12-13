// ARCH: medición aislada, NO política utilizable con custodia separada.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_lifecycle_issue.{IssueMintAction, IssueRecordOrder, IssueGenesis, IssueEconomicState, require_issue_forward}
use grantflow/dual_forwarding.{DualForward}
use grantflow/dual_owned_profile.{validate_owned_mint}
use grantflow/dual_lifecycle_forward.{require_genesis_forward}
validator project_dual_arch_mint_slice(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash, maintenance_hash: ScriptHash, issuance_hash: ScriptHash, manifest_hash: ByteArray) {
  mint(action: IssueMintAction, policy_id: PolicyId, tx: Transaction) {
    expect True = settlement_hash != maintenance_hash && settlement_hash != issuance_hash && maintenance_hash != issuance_hash && policy_id != settlement_hash && policy_id != maintenance_hash && policy_id != issuance_hash
    when action is {
      IssueRecordOrder(anchor) -> validate_owned_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
      IssueGenesis(_) -> { let raw: Data = action require_genesis_forward(issuance_hash, policy_id, seed, agreement_hash, manifest_hash, raw, tx) }
      IssueEconomicState(p) -> require_issue_forward(issuance_hash, policy_id, seed, agreement_hash, manifest_hash, p, tx)
    }
  }
  else(_) { fail }
}
