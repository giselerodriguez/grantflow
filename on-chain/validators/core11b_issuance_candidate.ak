use cardano/address.{Credential, Script}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use grantflow/core11b_genesis.{GenesisWithdraw, ExecuteGenesis, validate_genesis}
validator core11b_issuance_candidate {
  withdraw(action: GenesisWithdraw, account: Credential, tx: Transaction) {
    let ExecuteGenesis(p) = action
    expect Script(hash) = account
    hash == p.family.issuance && validate_genesis(p,tx)
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is { Script(_) -> True _ -> False }
      _ -> False
    }
  }
  else(_) { fail }
}
