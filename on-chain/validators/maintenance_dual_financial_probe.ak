// ARCH-B2: fixed specialist, registration only; no deregistration route.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/dual_split_financial_link.{SplitMaintenanceForward}
use grantflow/dual_split_state_maintenance.{validate_split_topup}
validator maintenance_dual_financial_probe {
  withdraw(forward: SplitMaintenanceForward, account: Credential, tx: Transaction) {
    expect Script(hash) = account
    validate_split_topup(hash,forward,tx)
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is { Script(_) -> True _ -> False }
      _ -> False
    }
  }
  else(_) { fail }
}
