// ARCH-B1: mandatory exact Mint/Spend/Withdraw composition; no projection.
use aiken/collection/pairs
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Mint, Transaction}
use grantflow/dual_split_identity.{SplitMint, SplitGenesis, SplitIssue}
use grantflow/dual_split_issuance.{validate_split_genesis, validate_split_issue}
use grantflow/dual_split_capital_link.{CapitalForward, SplitGenesisForward, SplitIssueForward, SplitCapitalForward, FinanceMint, FinanceCapital}
use grantflow/dual_split_capital.{validate_capital_issue}
validator issuance_dual_capital_probe {
  withdraw(forward: CapitalForward, account: Credential, tx: Transaction) {
    expect Script(hash) = account
    when forward is {
      SplitCapitalForward { policy, custody, seed, agreement_hash, manifest_hash, target } -> {
        expect Some(raw) = pairs.get_first(tx.redeemers,Mint(policy))
        expect action: FinanceMint = raw
        expect FinanceCapital(p) = action
        p.root == target && validate_capital_issue(hash,policy,custody,seed,agreement_hash,manifest_hash,p,tx)
      }
      SplitGenesisForward { policy, custody, seed, agreement_hash, manifest_hash } -> {
        expect Some(raw) = pairs.get_first(tx.redeemers,Mint(policy))
        expect action: SplitMint = raw
        expect SplitGenesis(p) = action
        validate_split_genesis(seed,agreement_hash,manifest_hash,policy,custody,hash,p,tx)
      }
      SplitIssueForward { policy, custody, seed, agreement_hash, manifest_hash, target } -> {
        expect Some(raw) = pairs.get_first(tx.redeemers,Mint(policy))
        expect action: SplitMint = raw
        expect SplitIssue(p) = action
        p.predecessor == target && validate_split_issue(hash,policy,custody,seed,agreement_hash,manifest_hash,p,tx)
      }
    }
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is { Script(_) -> True _ -> False }
      _ -> False
    }
  }
  else(_) { fail }
}
