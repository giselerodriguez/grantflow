// Sonda experimental sin parámetros; el Core fija su hash. NO desplegar.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/dual_forwarding.{DualForward}
use grantflow/dual_split_forwarding.{validate_context_split_withdraw}

validator settlement_dual_context_probe {
  withdraw(forward: DualForward, account: Credential, tx: Transaction) {
    validate_context_split_withdraw(forward, account, tx)
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is {
        Script(_) -> True
        _ -> False
      }
      _ -> False
    }
  }
  else(_) { fail }
}
