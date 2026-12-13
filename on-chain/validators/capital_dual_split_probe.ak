// B4B2: independent L04 specialist. Same full predicate and forward encoding as B4A.
use aiken/collection/pairs
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Mint, Transaction}
use grantflow/dual_split_capital_link.{CapitalForward, SplitCapitalForward, FinanceMint, FinanceCapital}
use grantflow/dual_split_capital.{validate_capital_issue}
validator capital_dual_split_probe {
  withdraw(forward: CapitalForward, account: Credential, tx: Transaction) {
    expect Script(hash) = account
    when forward is {
      SplitCapitalForward { policy, custody, seed, agreement_hash, manifest_hash, target } -> {
        expect Some(raw) = pairs.get_first(tx.redeemers,Mint(policy))
        expect action: FinanceMint = raw
        expect FinanceCapital(p) = action
        p.root == target && validate_capital_issue(hash,policy,custody,seed,agreement_hash,manifest_hash,p,tx)
      }
      _ -> False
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
