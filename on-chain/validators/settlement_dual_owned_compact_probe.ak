// FIX-004B2R: especialista candidato. Registro igual al perfil anterior.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/dual_forwarding.{DualForward}
use grantflow/dual_owned_compact.{validate_compact_withdraw}
validator settlement_dual_owned_compact_probe {
  withdraw(forward: DualForward, account: Credential, tx: Transaction) {
    validate_compact_withdraw(forward, account, tx)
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
