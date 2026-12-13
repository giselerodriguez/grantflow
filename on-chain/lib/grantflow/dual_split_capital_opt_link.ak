// B4B1: local gate only; not a standalone transaction authorization.
// The fixed Issuance withdraw still performs the entire capital_link and L04.
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction, Withdraw}
use grantflow/dual_split_identity.{distinct_triple}
use grantflow/dual_split_capital_link.{SplitCapitalForward}

pub fn capital_forward_gate(policy: PolicyId, custody: ScriptHash, specialist: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, target: OutputReference, tx: Transaction) -> Bool {
  let account = Script(specialist)
  let f: Data = SplitCapitalForward { policy, custody, seed, agreement_hash, manifest_hash, target }
  distinct_triple(policy,custody,specialist) &&
    tx.withdrawals == [Pair(account,0)] &&
    pairs.get_first(tx.redeemers,Withdraw(account)) == Some(f)
}
