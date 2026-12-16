use cardano/transaction.{OutputReference, Transaction}
use grantflow/core11b_auth.{ActionEnvelope, validate_custody}
// Aplicar True para C y False para F. No depende del hash de P.
validator core11b_custody_candidate(capital_role: Bool) {
  spend(datum: Option<Data>, action: ActionEnvelope, own_ref: OutputReference, tx: Transaction) {
    validate_custody(capital_role,datum,action,own_ref,tx)
  }
  else(_) { fail }
}
