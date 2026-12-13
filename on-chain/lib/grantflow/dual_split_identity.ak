// ARCH-B1: P identifies tokens, C identifies custody. No implicit P=C.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script, VerificationKey}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, InlineDatum, NoDatum, Output, OutputReference, Transaction, Mint, Spend, Withdraw}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, LifecycleNode, genesis_outputs, lifecycle_node_output}
use grantflow/dual_lifecycle_issue.{IssuePlan}
use grantflow/dual_ownership.{owner_accepts_creation}

pub type SplitMint {
  SplitGenesis(GenesisPlan)
  SplitIssue(IssuePlan)
  SplitExtinguish
}
pub type SplitSpend {
  SplitPredecessor
  SplitBeginClosing(Int)
  SplitCloseFinancial(Int)
  SplitRetire(PolicyId)
}
pub type SplitForward {
  SplitGenesisForward { policy: PolicyId, custody: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray }
  SplitIssueForward { policy: PolicyId, custody: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, target: OutputReference }
}
pub fn positive(n: Int) -> Bool { n > 0 && n <= max_u64 }
pub fn distinct_pair(policy: PolicyId, custody: ScriptHash) -> Bool {
  length_of_bytearray(policy) == 28 && length_of_bytearray(custody) == 28 && policy != custody
}
pub fn distinct_triple(policy: PolicyId, custody: ScriptHash, specialist: ScriptHash) -> Bool {
  distinct_pair(policy,custody) && length_of_bytearray(specialist) == 28 && specialist != policy && specialist != custody
}
// OR, not AND: every output at C OR carrying P must be accounted for.
pub fn split_protected(policy: PolicyId, custody: ScriptHash, out: Output) -> Bool {
  out.address.payment_credential == Script(custody) || dict.to_pairs(assets.tokens(out.value, policy)) != []
}
// Relocate only locally constructed expected outputs, never actual Transaction.
pub fn at_custody(custody: ScriptHash, out: Output) -> Output {
  Output { ..out, address: address.from_script(custody) }
}
pub fn split_node_output(custody: ScriptHash, node: LifecycleNode) -> Output {
  at_custody(custody, lifecycle_node_output(node))
}
pub fn split_genesis_outputs(policy: PolicyId, custody: ScriptHash, plan: GenesisPlan) -> List<Output> {
  list.map(genesis_outputs(policy,plan),fn(o) { at_custody(custody,o) })
}
pub fn key_funding(i: Input, tx: Transaction) -> Bool {
  let o = i.output
  when o.address.payment_credential is {
    VerificationKey(k) -> o.address == address.from_verification_key(k) && owner_accepts_creation(k,tx.extra_signatories) && positive(assets.lovelace_of(o.value)) && o.value == assets.from_lovelace(assets.lovelace_of(o.value)) && o.datum == NoDatum && o.reference_script == None
    _ -> False
  }
}
pub fn no_other_effects(tx: Transaction) -> Bool {
  tx.certificates == [] && tx.votes == [] && tx.proposal_procedures == [] && tx.current_treasury_amount == None && tx.treasury_donation == None
}
// Optional, at most one holder per allowed script. Never protected states.
pub fn holders(policy: PolicyId, custody: ScriptHash, allowed: List<ScriptHash>, refs: List<Input>, tx: Transaction) -> Bool {
  list.length(refs) <= list.length(allowed) && list.all(refs,fn(i) {
    !split_protected(policy,custody,i.output) &&
    list.any(allowed,fn(h) { i.output.reference_script == Some(h) }) &&
    list.length(list.filter(refs,fn(j) { j.output.reference_script == i.output.reference_script })) == 1 &&
    !list.any(tx.inputs,fn(j) { j.output_reference == i.output_reference }) &&
    list.length(list.filter(tx.reference_inputs,fn(j) { j.output_reference == i.output_reference })) == 1
  })
}
pub fn genesis_link(policy: PolicyId, custody: ScriptHash, specialist: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, p: GenesisPlan, tx: Transaction) -> Bool {
  let m: Data = SplitGenesis(p)
  let f: Data = SplitGenesisForward { policy, custody, seed, agreement_hash, manifest_hash }
  let account = Script(specialist)
  distinct_triple(policy,custody,specialist) && tx.withdrawals == [Pair(account,0)] && list.length(tx.redeemers) == 2 && pairs.get_first(tx.redeemers,Mint(policy)) == Some(m) && pairs.get_first(tx.redeemers,Withdraw(account)) == Some(f)
}
pub fn issue_link(policy: PolicyId, custody: ScriptHash, specialist: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, p: IssuePlan, tx: Transaction) -> Bool {
  let m: Data = SplitIssue(p)
  let s: Data = SplitPredecessor
  let f: Data = SplitIssueForward { policy, custody, seed, agreement_hash, manifest_hash, target: p.predecessor }
  let account = Script(specialist)
  distinct_triple(policy,custody,specialist) && tx.withdrawals == [Pair(account,0)] && list.length(tx.redeemers) == 3 && pairs.get_first(tx.redeemers,Mint(policy)) == Some(m) && pairs.get_first(tx.redeemers,Spend(p.predecessor)) == Some(s) && pairs.get_first(tx.redeemers,Withdraw(account)) == Some(f)
}
// Own input, never a reference or a redeemer-selected foreign policy.
pub fn own_input(own_ref: OutputReference, datum: Option<Data>, tx: Transaction) -> Input {
  expect [i] = list.filter(tx.inputs,fn(i) { i.output_reference == own_ref })
  expect Some(raw) = datum
  expect True = i.output.datum == InlineDatum(raw)
  i
}
