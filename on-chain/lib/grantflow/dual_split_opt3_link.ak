// OPT-03: C authenticates its actual input and the fixed S withdrawal.
// S still authenticates the actual P mint and exact FinanceRecord(anchor),
// the actual FinanceExecute anchor, and the full financial state transition.
// This predicate alone is not sufficient to authorize a transaction.
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/transaction.{Input, Transaction, Withdraw}
use grantflow/dual_split_identity.{distinct_pair}
use grantflow/dual_split_opt_link.{actual_policy_opt}
use grantflow/dual_split_financial_link.{SplitSettlementForward}
pub fn settlement_gate_opt3(hash: ScriptHash, f: SplitSettlementForward, i: Input, tx: Transaction) -> Bool {
  let account = Script(hash)
  let forward: Data = f
  actual_policy_opt(f.policy,f.custody,i) &&
    distinct_pair(f.policy,hash) && distinct_pair(f.custody,hash) &&
    tx.withdrawals == [Pair(account,0)] &&
    pairs.get_first(tx.redeemers,Withdraw(account)) == Some(forward)
}
