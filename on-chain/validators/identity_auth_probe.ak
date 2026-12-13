use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/auth_probe.{MintAction, validate_mint}
validator identity_auth_probe(root_hash: ScriptHash, capital_hash: ScriptHash, seed: OutputReference) {
  mint(action: MintAction, policy: PolicyId, tx: Transaction) { validate_mint(root_hash,capital_hash,seed,action,policy,tx) }
  else(_) { fail }
}
