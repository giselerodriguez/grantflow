use cardano/transaction.{OutputReference, Transaction}
use grantflow/auth_probe.{SpendAction, validate_capital}
validator capital_auth_probe {
  spend(datum: Option<Data>, action: SpendAction, own_ref: OutputReference, tx: Transaction) { validate_capital(datum,action,own_ref,tx) }
  else(_) { fail }
}
