// ARCH-B1: derives C from actual spending input; exact P asset and datum.
// No historical fallback, no arbitrary delegate, no registered dependency for phase/burn.
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/transaction.{OutputReference, Transaction, Mint, InlineDatum}
use grantflow/dual_lifecycle_genesis.{LifecycleNode}
use grantflow/dual_split_identity.{SplitSpend, SplitMint, SplitIssue, SplitPredecessor, SplitBeginClosing, SplitCloseFinancial, SplitRetire, own_input, distinct_triple, issue_link, split_node_output}
use grantflow/dual_split_terminal.{phase_step, terminal_piece, burn_link}
validator custody_dual_split_probe(issuance_hash: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray) {
  spend(datum: Option<Data>, action: SplitSpend, own_ref: OutputReference, tx: Transaction) {
    let i = own_input(own_ref,datum,tx)
    expect Script(custody) = i.output.address.payment_credential
    when action is {
      SplitPredecessor -> {
        expect InlineDatum(raw) = i.output.datum
        expect n: LifecycleNode = raw
        let policy = n.project_policy
        expect True = i.output == split_node_output(custody,n)
        expect Some(mint) = pairs.get_first(tx.redeemers,Mint(policy))
        expect a: SplitMint = mint
        expect SplitIssue(p) = a
        p.predecessor == own_ref && issue_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      }
      SplitBeginClosing(_) -> phase_step(custody,agreement_hash,action,i,tx)
      SplitCloseFinancial(_) -> phase_step(custody,agreement_hash,action,i,tx)
      SplitRetire(policy) -> {
        expect True = distinct_triple(policy,custody,issuance_hash)
        // Force exact identity validation, then require actual P mint purpose.
        let (_,_,deposit) = terminal_piece(policy,custody,agreement_hash,i)
        deposit > 0 && burn_link(policy,tx)
      }
    }
  }
  else(_) { fail }
}
