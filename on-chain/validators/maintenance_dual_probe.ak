// FIX-004C2R: especialista sin parámetros específicos por proyecto.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/dual_maintenance_forward.{MaintenanceForward, validate_maintenance_withdraw}
validator maintenance_dual_probe {
  withdraw(forward: MaintenanceForward, account: Credential, tx: Transaction) {
    validate_maintenance_withdraw(forward, account, tx)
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
