use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/transaction.{OutputReference, Transaction, Mint, InlineDatum}
use grantflow/dual_lifecycle_genesis.{LifecycleNode}
use grantflow/dual_split_identity.{own_input, issue_link, split_node_output}
use grantflow/core11a_capital_link.{CapitalSpend, CapitalMint, CapitalPredecessor, CapitalRoot, CapitalExpand, CapitalIssue, CapitalCreate, CapitalForward, distinct_family, create_link, expand_link}
validator core11a_custody_probe(issuance_hash: ScriptHash, capital_hash: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray) {
  spend(datum: Option<Data>, action: CapitalSpend, own_ref: OutputReference, tx: Transaction) {
    let i = own_input(own_ref,datum,tx)
    expect Script(custody) = i.output.address.payment_credential
    when action is {
      CapitalPredecessor -> {
        expect InlineDatum(raw) = i.output.datum
        expect n: LifecycleNode = raw
        let policy = n.project_policy
        expect True = distinct_family(policy,custody,issuance_hash,capital_hash) && i.output == split_node_output(custody,n)
        expect Some(mint) = pairs.get_first(tx.redeemers,Mint(policy))
        expect a: CapitalMint = mint
        expect CapitalIssue(p) = a
        p.predecessor == own_ref && issue_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      }
      CapitalRoot(policy) -> {
        expect Some(mint) = pairs.get_first(tx.redeemers,Mint(policy))
        expect a: CapitalMint = mint
        expect CapitalCreate(p) = a
        p.root == own_ref && create_link(CapitalForward { policy,custody,issuance:issuance_hash,seed,agreement_hash,manifest_hash,target:own_ref,kind:0 },capital_hash,p,tx)
      }
      CapitalExpand(policy,p) -> expand_link(CapitalForward { policy,custody,issuance:issuance_hash,seed,agreement_hash,manifest_hash,target:own_ref,kind:1 },capital_hash,p,tx)
    }
  }
  else(_) { fail }
}
