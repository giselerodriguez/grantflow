use cardano/transaction.{OutputReference, Transaction}
use grantflow/auth_probe.{SpendAction, validate_root}
validator root_auth_probe {
  spend(datum: Option<Data>, action: SpendAction, own_ref: OutputReference, tx: Transaction) { validate_root(datum,action,own_ref,tx) }
  else(_) { fail }
}
