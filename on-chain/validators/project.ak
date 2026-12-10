use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/commitment.{validate_registration, validate_registration_spend}
use grantflow/need.{valid_need_mint, validate_need_registration}
use grantflow/project_state.{validate_opening}
use grantflow/registry_state.{RegistryState, valid_registry_state}
use grantflow/types.{
  InsertRegistryNode, OpenProject, ProjectMintAction, ProjectSpendAction,
  RegisterCommitment, RegisterCommitmentState, RegisterNeed,
}

// Experimento 03-C: apertura, compromisos y necesidades autenticadas.
// NO desplegar con capital real: no existe recuperación ni liquidación.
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
      RegisterNeed(terms) -> validate_need_registration(opener, agreement_hash, terms, policy_id, tx)
    }
  }

  // El datum puede corresponder a diferentes estados. Cada rama comprueba
  // su tipo y su token; ninguna confía únicamente en el redeemer.
  spend(datum: Option<Data>, action: Data, own_ref: OutputReference, tx: Transaction) {
    expect spend_action: ProjectSpendAction = action
    expect Some(raw) = datum
    expect Some(own_input) = list.find(
      tx.inputs,
      fn(input) { input.output_reference == own_ref },
    )
    when spend_action is {
      RegisterCommitmentState -> validate_registration_spend(raw, own_input, agreement_hash, tx)
      InsertRegistryNode(key) -> {
        expect state: RegistryState = raw
        expect Script(policy_id) = own_input.output.address.payment_credential
        expect True = valid_registry_state(own_input.output, state, policy_id)
        valid_need_mint(policy_id, key, tx)
      }
    }
  }

  else(_) {
    fail
  }
}
