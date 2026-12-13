// B4B2: original B4A composition; fixed, separate Capital credential.
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/dual_split_identity.{genesis_link, issue_link, distinct_pair}
use grantflow/dual_split_terminal.{extinguish}
use grantflow/dual_split_financial_link.{SplitSettlementForward, distinct_family}
use grantflow/dual_split_opt3_record.{validate_split_record_opt3}
use grantflow/dual_split_capital_link.{FinanceMint, FinanceGenesis, FinanceIssue, FinanceExtinguish, FinanceRecord, FinanceCapital, capital_link}
validator identity_dual_capital_split_probe(custody: ScriptHash, issuance_hash: ScriptHash, capital_hash: ScriptHash, settlement_hash: ScriptHash, maintenance_hash: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray) {
  mint(action: FinanceMint, policy: PolicyId, tx: Transaction) {
    expect True = distinct_family(policy,custody,issuance_hash,settlement_hash,maintenance_hash) &&
      distinct_pair(policy,capital_hash) && distinct_pair(custody,capital_hash) &&
      distinct_pair(issuance_hash,capital_hash) && distinct_pair(settlement_hash,capital_hash) && distinct_pair(maintenance_hash,capital_hash)
    when action is {
      FinanceGenesis(p) -> genesis_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      FinanceIssue(p) -> issue_link(policy,custody,issuance_hash,seed,agreement_hash,manifest_hash,p,tx)
      FinanceExtinguish -> extinguish(policy,custody,agreement_hash,tx)
      FinanceCapital(plan) -> capital_link(policy,custody,capital_hash,seed,agreement_hash,manifest_hash,plan,tx)
      FinanceRecord(anchor) -> validate_split_record_opt3(settlement_hash,SplitSettlementForward { policy,custody,anchor,seed,agreement_hash },tx)
    }
  }
  else(_) { fail }
}
