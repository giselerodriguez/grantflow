// B4A: append ABI alternatives; old constructors retain their encoding.
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction, Mint, Spend, Withdraw}
use grantflow/dual_lifecycle_genesis.{GenesisPlan}
use grantflow/dual_lifecycle_issue.{IssuePlan}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_commitment_maintenance.{MaintenanceAction}
use grantflow/dual_split_identity.{distinct_triple}
use grantflow/dual_time.{TimeWindow}

pub type CommitmentPlan {
  root: OutputReference,
  agreement: OutputReference,
  commitment_seed: OutputReference,
  agreement_id: ByteArray,
  agreement_version: Int,
  agreement_evidence: ByteArray,
  funder: ByteArray,
  principal: Int,
  technical_deposit: Int,
  deposit_owner: ByteArray,
  window: TimeWindow,
  root_increase: Int,
}

pub type FinanceMint {
  FinanceGenesis(GenesisPlan)
  FinanceIssue(IssuePlan)
  FinanceExtinguish
  FinanceRecord(OutputReference)
  FinanceCapital(CommitmentPlan)
}
pub type FinanceSpend {
  FinancePredecessor
  FinanceBeginClosing(Int)
  FinanceCloseFinancial(Int)
  FinanceRetire(PolicyId)
  FinanceCommitmentMaintenance(PolicyId, MaintenanceAction)
  FinanceTopup { policy: PolicyId, sponsor: ByteArray, increase: Int, kind: Int }
  FinanceExecute(PolicyId, OwnedOrder)
  FinanceFollow(PolicyId, OutputReference)
  FinanceCapitalRoot(PolicyId)
}
pub type CapitalForward {
  SplitGenesisForward { policy: PolicyId, custody: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray }
  SplitIssueForward { policy: PolicyId, custody: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, target: OutputReference }
  SplitCapitalForward { policy: PolicyId, custody: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, target: OutputReference }
}
pub fn capital_link(policy: PolicyId, custody: ScriptHash, specialist: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, p: CommitmentPlan, tx: Transaction) -> Bool {
  let account = Script(specialist)
  let m: Data = FinanceCapital(p)
  let s: Data = FinanceCapitalRoot(policy)
  let f: Data = SplitCapitalForward { policy, custody, seed, agreement_hash, manifest_hash, target: p.root }
  distinct_triple(policy,custody,specialist) && tx.withdrawals == [Pair(account,0)] && list.length(tx.redeemers) == 3 &&
    pairs.get_first(tx.redeemers,Mint(policy)) == Some(m) && pairs.get_first(tx.redeemers,Spend(p.root)) == Some(s) && pairs.get_first(tx.redeemers,Withdraw(account)) == Some(f)
}
