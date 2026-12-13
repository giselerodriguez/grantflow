// OPT-01: local exact assets inspection; global effects remain in P and S.
use aiken/collection/dict
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, Transaction, Mint, Withdraw}
use grantflow/dual_split_identity.{distinct_pair, positive}
use grantflow/dual_split_financial_link.{FinanceRecord, SplitSettlementForward}
// Exact same canonical Value as ADA + one P NFT, no reconstruction.
// The nested ADA map must ALSO contain exactly the empty asset name.
pub fn actual_policy_opt(policy: PolicyId, custody: ScriptHash, i: Input) -> Bool {
  expect [Pair("", ada), Pair(p, tokens)] = assets.to_pairs(i.output.value)
  expect [Pair("", coin)] = dict.to_pairs(ada)
  expect [Pair(_, 1)] = dict.to_pairs(tokens)
  p == policy && distinct_pair(policy,custody) && positive(coin) &&
    i.output.address == address.from_script(custody) && i.output.reference_script == None
}
// Not an independent financial authorization. Actual P NFT + exact P Mint
// redeemer + fixed S Withdraw with exact forward. Both P and S enforce
// no_other_effects and exact mint; P enforces every follower's actual redeemer,
// P/S read the actual anchor. Ledger invokes the actual Spend redeemer.
pub fn settlement_gate(hash: ScriptHash, f: SplitSettlementForward, i: Input, tx: Transaction) -> Bool {
  let account = Script(hash)
  let forward: Data = f
  let mint: Data = FinanceRecord(f.anchor)
  actual_policy_opt(f.policy,f.custody,i) &&
    distinct_pair(f.policy,hash) && distinct_pair(f.custody,hash) &&
    tx.withdrawals == [Pair(account,0)] &&
    pairs.get_first(tx.redeemers,Withdraw(account)) == Some(forward) &&
    pairs.get_first(tx.redeemers,Mint(f.policy)) == Some(mint)
}
