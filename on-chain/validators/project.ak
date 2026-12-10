use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/commitment.{validate_registration}
use grantflow/identity.{commitment_token_name}
use grantflow/project_state.{valid_root, validate_opening}
use grantflow/types.{
  OpenProject, ProjectMintAction, ProjectState, RegisterCommitment,
  RegisterCommitmentState,
}

// Experimento 02: apertura y registro autenticado de compromisos.
// NO desplegar: no existe liquidación, cierre ni recuperación de fondos.
// Perfil experimental 1: principal en ADA y una categoría por compromiso.
// La identidad efectiva del proyecto es la política aplicada + PROJECT.
// El hash del acuerdo vincula bytes acordados; no demuestra su legitimidad.
validator project(
  seed: OutputReference,
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
) {
  mint(action: ProjectMintAction, policy_id: PolicyId, tx: Transaction) {
    when action is {
      OpenProject -> validate_opening(seed, opener, agreement_hash, policy_id, tx)
      RegisterCommitment(terms) ->
        validate_registration(opener, agreement_hash, terms, policy_id, tx)
    }
  }

  // Solo la raíz auténtica puede gastarse, y únicamente para registrar.
  // El mint de la MISMA política valida toda la transición y sus términos.
  // No basta con una afirmación del cliente ni con un token ajeno.
  spend(datum: Option<ProjectState>, action: Data, own_ref: OutputReference, tx: Transaction) {
    let expected_action: Data = RegisterCommitmentState
    expect True = action == expected_action
    expect Some(state) = datum
    expect Some(own_input) = list.find(
      tx.inputs,
      fn(input) { input.output_reference == own_ref },
    )
    expect Script(policy_id) = own_input.output.address.payment_credential
    expect True = valid_root(own_input.output, state, policy_id, agreement_hash)
    expect [Pair(name, quantity)] =
      tx.mint |> assets.tokens(policy_id) |> dict.to_pairs()
    name == commitment_token_name(own_ref) && quantity == 1
  }

  else(_) {
    fail
  }
}
