// B4B2: original B4A composition; fixed, separate Capital credential.
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/transaction.{OutputReference, Transaction, Mint, InlineDatum}
use grantflow/dual_lifecycle_genesis.{LifecycleNode}
use grantflow/dual_split_identity.{SplitBeginClosing, SplitCloseFinancial, own_input, issue_link, split_node_output, distinct_triple}
use grantflow/dual_split_terminal.{phase_step, terminal_piece, burn_link}
use grantflow/dual_split_financial_link.{SplitMaintenanceForward, SplitSettlementForward, actual_policy, maintenance_link}
use grantflow/dual_split_opt3_link.{settlement_gate_opt3}
use grantflow/dual_split_commitment_maintenance.{validate_split_commitment_maintenance}
use grantflow/dual_split_capital_link.{FinanceSpend, FinanceMint, FinanceIssue, FinancePredecessor, FinanceBeginClosing, FinanceCloseFinancial, FinanceRetire, FinanceCommitmentMaintenance, FinanceTopup, FinanceExecute, FinanceFollow, FinanceCapital, FinanceCapitalRoot, capital_link}
validator custody_dual_capital_split_probe(issuance_hash: ScriptHash, capital_hash: ScriptHash, settlement_hash: ScriptHash, maintenance_hash: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray) {
  spend(datum: Option<Data>, action: FinanceSpend, own_ref: OutputReference, tx: Transaction) {
    let i = own_input(own_ref,datum,tx)
    expect Script(custody) = i.output.address.payment_credential
    let raw_action: Data = action
    when action is {
      FinanceCapitalRoot(policy) -> {
        expect Some(mint) = pairs.get_first(tx.redeemers,Mint(policy))
        expect a: FinanceMint = mint
        expect FinanceCapital(p) = a
        p.root == own_ref && actual_policy(policy,custody,i) && capital_link(policy,custody,capital_hash,seed,agreement_hash,manifest_hash,p,tx)
      }
      FinancePredecessor -> {
        expect InlineDatum(raw) = i.output.datum
        expect n: LifecycleNode = raw
        let policy = n.project_policy
        expect True = distinct_triple(policy,custody,issuance_hash) && i.output == split_node_output(custody,n)
        expect Some(mint) = pairs.get_first(tx.redeemers,Mint(policy))
        expect a: FinanceMint = mint
        expect FinanceIssue(p) = a
        p.predecessor == own_ref && issue_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      }
      FinanceBeginClosing(n) -> phase_step(custody,agreement_hash,SplitBeginClosing(n),i,tx)
      FinanceCloseFinancial(n) -> phase_step(custody,agreement_hash,SplitCloseFinancial(n),i,tx)
      FinanceRetire(policy) -> {
        expect True = distinct_triple(policy,custody,issuance_hash)
        let (_,_,deposit) = terminal_piece(policy,custody,agreement_hash,i)
        deposit > 0 && burn_link(policy,tx)
      }
      FinanceCommitmentMaintenance(policy,a) -> validate_split_commitment_maintenance(policy,custody,agreement_hash,i,a,tx)
      FinanceTopup { policy, .. } -> actual_policy(policy,custody,i) && maintenance_link(maintenance_hash,SplitMaintenanceForward { policy,custody,target:own_ref,agreement_hash },raw_action,tx)
      FinanceExecute(policy,_) -> settlement_gate_opt3(settlement_hash,SplitSettlementForward { policy,custody,anchor:own_ref,seed,agreement_hash },i,tx)
      FinanceFollow(policy,anchor) -> anchor != own_ref && settlement_gate_opt3(settlement_hash,SplitSettlementForward { policy,custody,anchor,seed,agreement_hash },i,tx)
    }
  }
  else(_) { fail }
}
