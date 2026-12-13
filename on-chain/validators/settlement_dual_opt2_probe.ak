// ARCH-B2: fixed specialist, registration only; no deregistration route.
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/dual_split_financial_link.{SplitSettlementForward}
use grantflow/dual_split_opt2_settlement.{validate_split_settlement_opt2}
validator settlement_dual_opt2_probe {
  withdraw(forward: SplitSettlementForward, account: Credential, tx: Transaction) {
    validate_split_settlement_opt2(forward,account,tx)
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is { Script(_) -> True _ -> False }
      _ -> False
    }
  }
  else(_) { fail }
}
