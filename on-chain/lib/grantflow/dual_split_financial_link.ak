// ARCH-B2: no P=C assumption, no legacy fallback. First B1 constructors retain wire encoding.
use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, OutputReference, Transaction, Mint, Spend, Withdraw}
use grantflow/dual_lifecycle_genesis.{GenesisPlan}
use grantflow/dual_lifecycle_issue.{IssuePlan}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_commitment_maintenance.{MaintenanceAction}
use grantflow/dual_split_identity.{distinct_pair, positive, no_other_effects}

pub type FinanceMint {
  FinanceGenesis(GenesisPlan)
  FinanceIssue(IssuePlan)
  FinanceExtinguish
  FinanceRecord(OutputReference)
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
}
pub type SplitSettlementForward {
  policy: PolicyId,
  custody: ScriptHash,
  anchor: OutputReference,
  seed: OutputReference,
  agreement_hash: ByteArray,
}
pub type SplitMaintenanceForward {
  policy: PolicyId,
  custody: ScriptHash,
  target: OutputReference,
  agreement_hash: ByteArray,
}
pub fn distinct_family(policy: PolicyId, custody: ScriptHash, issuance: ScriptHash, settlement: ScriptHash, maintenance: ScriptHash) -> Bool {
  distinct_pair(policy,custody) && distinct_pair(policy,issuance) && distinct_pair(policy,settlement) && distinct_pair(policy,maintenance) && distinct_pair(custody,issuance) && distinct_pair(custody,settlement) && distinct_pair(custody,maintenance) && distinct_pair(issuance,settlement) && distinct_pair(issuance,maintenance) && distinct_pair(settlement,maintenance)
}
// Not proof of provenance in isolation: P is the actual NFT policy, not merely a datum field.
// Exact one NFT and ADA; reject Q labels on P inputs, mixed assets, stake addresses and ref scripts.
pub fn actual_policy(policy: PolicyId, custody: ScriptHash, i: Input) -> Bool {
  expect [Pair(name,quantity)] = dict.to_pairs(assets.tokens(i.output.value,policy))
  let coin = assets.lovelace_of(i.output.value)
  distinct_pair(policy,custody) && quantity == 1 && positive(coin) && i.output.address == address.from_script(custody) && i.output.reference_script == None && i.output.value == (assets.from_lovelace(coin) |> assets.add(policy,name,1))
}
pub fn maintenance_link(hash: ScriptHash, f: SplitMaintenanceForward, raw: Data, tx: Transaction) -> Bool {
  let account = Script(hash)
  let forward: Data = f
  distinct_pair(f.policy,hash) && distinct_pair(f.custody,hash) && tx.withdrawals == [Pair(account,0)] && list.length(tx.redeemers) == 2 && pairs.get_first(tx.redeemers,Spend(f.target)) == Some(raw) && pairs.get_first(tx.redeemers,Withdraw(account)) == Some(forward) && tx.mint == assets.zero && no_other_effects(tx)
}
pub fn settlement_link(hash: ScriptHash, f: SplitSettlementForward, tx: Transaction) -> Bool {
  let account = Script(hash)
  let forward: Data = f
  let mint: Data = FinanceRecord(f.anchor)
  distinct_pair(f.policy,hash) && distinct_pair(f.custody,hash) && tx.withdrawals == [Pair(account,0)] && pairs.get_first(tx.redeemers,Withdraw(account)) == Some(forward) && pairs.get_first(tx.redeemers,Mint(f.policy)) == Some(mint) && no_other_effects(tx)
}
pub fn settlement_order(hash: ScriptHash, f: SplitSettlementForward, tx: Transaction) -> OwnedOrder {
  expect True = settlement_link(hash,f,tx)
  expect Some(raw) = pairs.get_first(tx.redeemers,Spend(f.anchor))
  expect a: FinanceSpend = raw
  expect FinanceExecute(policy,o) = a
  expect True = policy == f.policy
  o
}
pub fn settlement_spend(hash: ScriptHash, f: SplitSettlementForward, i: Input, raw: Data, tx: Transaction) -> Bool {
  actual_policy(f.policy,f.custody,i) && pairs.get_first(tx.redeemers,Spend(i.output_reference)) == Some(raw) && settlement_link(hash,f,tx)
}
