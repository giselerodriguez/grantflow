// K candidato; P/C/F/I incorporados, autenticación integral todavía pendiente.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/core11b_capital.{CapitalWithdraw, ExecuteCapital, validate_capital}
validator core11b_capital_candidate {
  withdraw(action: CapitalWithdraw, account: Credential, tx: Transaction) {
    let ExecuteCapital(p) = action
    expect Script(hash) = account
    hash == p.family.capital && validate_capital(p,tx)
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is { Script(_) -> True _ -> False }
      _ -> False
    }
  }
  else(_) { fail }
}
