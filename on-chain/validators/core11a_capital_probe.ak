use aiken/collection/pairs
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Mint, Spend, Transaction}
use grantflow/core11a_capital_link.{CapitalForward, CapitalMint, CapitalSpend, CapitalCreate, CapitalExpand}
use grantflow/core11a_capital.{validate_create, validate_expand}
validator core11a_capital_probe {
  withdraw(f: CapitalForward, account: Credential, tx: Transaction) {
    expect Script(hash) = account
    if f.kind == 0 {
      expect Some(raw) = pairs.get_first(tx.redeemers,Mint(f.policy))
      expect m: CapitalMint = raw
      expect CapitalCreate(p) = m
      validate_create(f,hash,p,tx)
    } else {
      expect True = f.kind == 1
      expect Some(raw) = pairs.get_first(tx.redeemers,Spend(f.target))
      expect s: CapitalSpend = raw
      expect CapitalExpand(policy,p) = s
      policy == f.policy && validate_expand(f,hash,p,tx)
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
