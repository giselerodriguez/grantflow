// FIX-005B2R: especialista compartido de mantenimiento/genesis.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/dual_lifecycle_forward.{LifecycleForward, validate_lifecycle_withdraw}
validator maintenance_dual_lifecycle_probe {
  withdraw(forward: LifecycleForward, account: Credential, tx: Transaction) {
    validate_lifecycle_withdraw(forward, account, tx)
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
