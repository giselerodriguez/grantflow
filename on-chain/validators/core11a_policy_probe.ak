use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_split_identity.{genesis_link, issue_link}
use grantflow/core11a_capital_link.{CapitalMint, CapitalGenesis, CapitalIssue, CapitalCreate, CapitalForward, distinct_family, create_link}
validator core11a_policy_probe(custody: ScriptHash, issuance_hash: ScriptHash, capital_hash: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray) {
  mint(action: CapitalMint, policy: PolicyId, tx: Transaction) {
    expect True = distinct_family(policy,custody,issuance_hash,capital_hash)
    when action is {
      CapitalGenesis(p) -> genesis_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      CapitalIssue(p) -> issue_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      CapitalCreate(p) -> create_link(CapitalForward { policy,custody,issuance:issuance_hash,seed,agreement_hash,manifest_hash,target:p.root,kind:0 },capital_hash,p,tx)
    }
  }
  else(_) { fail }
}
