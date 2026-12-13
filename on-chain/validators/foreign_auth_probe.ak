// Deliberately adversarial experiment. Never publish or use for real funds.
use cardano/assets.{PolicyId}
use cardano/transaction.{Transaction}
validator foreign_auth_probe {
  mint(_action: Data, _policy: PolicyId, _tx: Transaction) { True }
  else(_) { fail }
}
