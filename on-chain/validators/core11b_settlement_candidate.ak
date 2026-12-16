// S candidato; P/C/F/I/K incorporados, autenticación integral todavía pendiente.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/core11b_order_link.{SettlementWithdraw, ExecuteOrder}
use grantflow/core11b_settlement.{validate_settlement}
validator core11b_settlement_candidate {
  withdraw(action: SettlementWithdraw, account: Credential, tx: Transaction) {
    let ExecuteOrder(b) = action
    expect Script(hash) = account
    hash == b.family.settlement && validate_settlement(b,tx)
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is { Script(_) -> True _ -> False }
      _ -> False
    }
  }
  else(_) { fail }
}
