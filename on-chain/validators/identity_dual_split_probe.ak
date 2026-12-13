// ARCH-B1, experimental only. P binds C without a circular parameter.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_split_identity.{SplitMint, SplitGenesis, SplitIssue, SplitExtinguish, distinct_triple, genesis_link, issue_link}
use grantflow/dual_split_terminal.{extinguish}
validator identity_dual_split_probe(custody: ScriptHash, issuance_hash: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray) {
  mint(action: SplitMint, policy: PolicyId, tx: Transaction) {
    expect True = distinct_triple(policy,custody,issuance_hash)
    when action is {
      SplitGenesis(p) -> genesis_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      SplitIssue(p) -> issue_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      SplitExtinguish -> extinguish(policy,custody,agreement_hash,tx)
    }
  }
  else(_) { fail }
}
