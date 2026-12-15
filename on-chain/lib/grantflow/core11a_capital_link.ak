// CORE-11A candidate, ABI versioned; no terminal or settlement paths.
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction, Mint, Spend, Withdraw}
use grantflow/dual_lifecycle_genesis.{GenesisPlan}
use grantflow/dual_lifecycle_issue.{IssuePlan}
use grantflow/dual_split_identity.{distinct_triple, distinct_pair}
use grantflow/dual_time.{TimeWindow}

pub type Creation {
  root: OutputReference,
  agreement: OutputReference,
  commitment_seed: OutputReference,
  agreement_id: ByteArray,
  agreement_version: Int,
  agreement_evidence: ByteArray,
  funder: ByteArray,
  refund_owner: ByteArray,
  technical_owner: ByteArray,
  fee_payer: ByteArray,
  principal: Int,
  technical_deposit: Int,
  window: TimeWindow,
}
pub type Expansion {
  root: OutputReference,
  agreement: OutputReference,
  agreement_version: Int,
  agreement_evidence: ByteArray,
  expected_version: Int,
  principal: Int,
  technical_increase: Int,
  fee_payer: ByteArray,
}
// Constructors 0/1 preserve the historical SplitGenesis/SplitIssue wire format
// solely for the reused issuance specialist. No historical terminal fallback.
pub type CapitalMint {
  CapitalGenesis(GenesisPlan)
  CapitalIssue(IssuePlan)
  CapitalCreate(Creation)
}
pub type CapitalSpend {
  CapitalPredecessor
  CapitalRoot(PolicyId)
  CapitalExpand(PolicyId, Expansion)
}
pub type CapitalForward {
  policy: PolicyId,
  custody: ScriptHash,
  issuance: ScriptHash,
  seed: OutputReference,
  agreement_hash: ByteArray,
  manifest_hash: ByteArray,
  target: OutputReference,
  kind: Int,
}
pub fn distinct_family(policy: PolicyId, custody: ScriptHash, issuance: ScriptHash, capital: ScriptHash) -> Bool {
  distinct_triple(policy,custody,issuance) && distinct_pair(policy,capital) && distinct_pair(custody,capital) && distinct_pair(issuance,capital)
}
pub fn create_link(f: CapitalForward, capital: ScriptHash, p: Creation, tx: Transaction) -> Bool {
  let m: Data = CapitalCreate(p)
  let s: Data = CapitalRoot(f.policy)
  let raw: Data = f
  let account = Script(capital)
  distinct_family(f.policy,f.custody,f.issuance,capital) && f.kind == 0 && f.target == p.root &&
    tx.withdrawals == [Pair(account,0)] && list.length(tx.redeemers) == 3 &&
    pairs.get_first(tx.redeemers,Mint(f.policy)) == Some(m) &&
    pairs.get_first(tx.redeemers,Spend(f.target)) == Some(s) &&
    pairs.get_first(tx.redeemers,Withdraw(account)) == Some(raw)
}
pub fn expand_link(f: CapitalForward, capital: ScriptHash, p: Expansion, tx: Transaction) -> Bool {
  let s: Data = CapitalExpand(f.policy,p)
  let raw: Data = f
  let account = Script(capital)
  distinct_family(f.policy,f.custody,f.issuance,capital) && f.kind == 1 &&
    tx.mint == assets.zero && tx.withdrawals == [Pair(account,0)] && list.length(tx.redeemers) == 2 &&
    pairs.get_first(tx.redeemers,Spend(f.target)) == Some(s) &&
    pairs.get_first(tx.redeemers,Withdraw(account)) == Some(raw)
}
