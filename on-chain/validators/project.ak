use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/agreement.{validate_agreement_registration, validate_agreement_registry_spend}
use grantflow/closure.{validate_begin_closing, validate_finish_closing, validate_refund}
use grantflow/commitment.{validate_registration, validate_registration_spend}
use grantflow/linked_lifecycle.{validate_linked_registration, validate_linked_registration_spend, validate_linked_retirement, validate_linked_retirement_burn, validate_linked_retirement_follower}
use grantflow/linked_settlement.{validate_linked_batch}
use grantflow/need.{valid_need_mint, validate_need_registration}
use grantflow/project_state.{validate_opening}
use grantflow/registry_state.{RegistryState, valid_registry_state}
use grantflow/retirement.{validate_retirement, validate_retirement_burn, validate_retirement_follower}
use grantflow/settlement.{validate_batch, validate_follower, validate_settlement_anchor}
use grantflow/types.{
  BatchSettlement, LinkedBatchSettlement, BeginClosing, BurnCommitment, FinishClosing, FollowRetirement, FollowSettlement, InsertRegistryNode, OpenProject, ProjectMintAction, ProjectSpendAction,
  RegisterCommitment, RegisterCommitmentState, RegisterNeed, RecordSettlement, Refund, RetireCommitment, RegisterAgreement, InsertAgreementNode, RegisterLinkedCommitment, RegisterLinkedCommitmentState, RetireLinkedCommitment, FollowLinkedRetirement, BurnLinkedCommitment,
}

// Experimento 04-C: liquidación conjunta con validación delegada al ancla.
// NO desplegar con capital real: cierre experimental pendiente de validación integral.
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
      RecordSettlement(anchor) -> validate_settlement_anchor(policy_id, anchor, tx)
      BurnCommitment(anchor) -> validate_retirement_burn(policy_id, anchor, agreement_hash, tx)
      RegisterLinkedCommitment(terms) -> validate_linked_registration(opener, agreement_hash, terms, policy_id, tx)
      BurnLinkedCommitment(anchor) -> validate_linked_retirement_burn(policy_id, anchor, agreement_hash, tx)
      RegisterAgreement(terms) ->
        validate_agreement_registration(opener, agreement_hash, terms, policy_id, tx)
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
      BeginClosing -> validate_begin_closing(raw, own_input, opener, agreement_hash, tx)
      FinishClosing -> validate_finish_closing(raw, own_input, agreement_hash, tx)
      Refund(supplement) -> validate_refund(raw, own_input, agreement_hash, supplement, tx)
      RetireCommitment(commitment_ref, supplement) ->
        validate_retirement(raw, own_input, agreement_hash, commitment_ref, supplement, tx)
      FollowRetirement(anchor) ->
        validate_retirement_follower(raw, own_input, anchor, agreement_hash, tx)
      RegisterLinkedCommitmentState -> validate_linked_registration_spend(raw, own_input, agreement_hash, tx)
      RetireLinkedCommitment(target, supplement) -> validate_linked_retirement(raw, own_input, agreement_hash, target, supplement, tx)
      FollowLinkedRetirement(anchor) -> validate_linked_retirement_follower(raw, own_input, anchor, agreement_hash, tx)
      RegisterCommitmentState -> validate_registration_spend(raw, own_input, agreement_hash, tx)
      BatchSettlement(terms, lines) -> validate_batch(own_input, terms, lines, agreement_hash, tx)
      LinkedBatchSettlement(terms, lines) -> validate_linked_batch(own_input, terms, lines, agreement_hash, tx)
      FollowSettlement(anchor) -> validate_follower(own_input, anchor, tx)
      InsertAgreementNode(key) -> validate_agreement_registry_spend(raw, own_input, key, tx)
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
