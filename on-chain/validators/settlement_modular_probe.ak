use aiken/collection/pairs
use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Spend, Transaction, Withdraw}
use grantflow/linked_settlement.{validate_linked_batch}
use grantflow/settlement_forwarding.{SettlementForward, linked_anchor}
use grantflow/types.{LinkedBatchSettlement, ProjectSpendAction}

// Sonda de arquitectura, NO candidato desplegable. Sin parámetros: no
// depende del hash del núcleo. El núcleo sí fija este hash al instanciarse.
validator settlement_modular_probe {
  withdraw(forward: SettlementForward, account: Credential, tx: Transaction) {
    expect Script(_) = account
    let raw: Data = forward
    expect True = pairs.get_first(tx.withdrawals, account) == Some(0)
    expect True = pairs.get_first(tx.redeemers, Withdraw(account)) == Some(raw)
    let anchor = linked_anchor(forward, tx)
    expect Some(action_raw) = pairs.get_first(tx.redeemers, Spend(forward.anchor))
    expect action: ProjectSpendAction = action_raw
    expect LinkedBatchSettlement(terms, lines) = action
    validate_linked_batch(anchor, terms, lines, forward.agreement_hash, tx)
  }

  // Sólo registro de una credencial de script. No delegación, desregistro,
  // voto ni gasto. La gestión del depósito de infraestructura queda abierta.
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
