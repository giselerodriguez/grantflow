// FIX-005B2R: especialista compartido de mantenimiento/genesis.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/dual_lifecycle_issue.{IssueForward, validate_issue_withdraw}
validator maintenance_dual_issue_probe {
  withdraw(forward: IssueForward, account: Credential, tx: Transaction) {
    validate_issue_withdraw(forward, account, tx)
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
