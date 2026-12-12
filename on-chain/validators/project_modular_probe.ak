use aiken/collection/list
use aiken/crypto.{ScriptHash, VerificationKeyHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use grantflow/agreement.{validate_agreement_registration, validate_agreement_registry_spend}
use grantflow/closure.{validate_begin_closing, validate_finish_closing}
use grantflow/linked_lifecycle.{validate_linked_registration, validate_linked_registration_spend, validate_linked_retirement, validate_linked_retirement_burn, validate_linked_retirement_follower}
use grantflow/need.{valid_need_mint, validate_need_registration}
use grantflow/project_state.{validate_opening}
use grantflow/registry_state.{RegistryState, valid_registry_state}
use grantflow/settlement_forwarding.{require_settlement}
use grantflow/types.{
  BatchSettlement, LinkedBatchSettlement, BeginClosing, BurnCommitment, FinishClosing, FollowRetirement, FollowSettlement, InsertRegistryNode, OpenProject, ProjectMintAction, ProjectSpendAction,
  RegisterCommitment, RegisterCommitmentState, RegisterNeed, RecordSettlement, Refund, RetireCommitment, RegisterAgreement, InsertAgreementNode, RegisterLinkedCommitment, RegisterLinkedCommitmentState, RetireLinkedCommitment, FollowLinkedRetirement, BurnLinkedCommitment,
}

// Sonda FIX-002F4A. NO desplegar ni depositar fondos.
// Mantiene política y dirección únicas; sólo delega la liquidación.
validator project_modular_probe(
  seed: OutputReference,
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
  settlement_hash: ScriptHash,
) {
  mint(action: ProjectMintAction, policy_id: PolicyId, tx: Transaction) {
    when action is {
      OpenProject -> validate_opening(seed, opener, agreement_hash, policy_id, tx)
      RegisterCommitment(_) -> fail
      RegisterNeed(terms) -> validate_need_registration(opener, agreement_hash, terms, policy_id, tx)
      RecordSettlement(anchor) -> require_settlement(settlement_hash, policy_id, anchor, agreement_hash, tx)
      BurnCommitment(_) -> fail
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
      Refund(_) -> fail
      RetireCommitment(_, _) -> fail
      FollowRetirement(_) -> fail
      RegisterLinkedCommitmentState -> validate_linked_registration_spend(raw, own_input, agreement_hash, tx)
      RetireLinkedCommitment(target, supplement) -> validate_linked_retirement(raw, own_input, agreement_hash, target, supplement, tx)
      FollowLinkedRetirement(anchor) -> validate_linked_retirement_follower(raw, own_input, anchor, agreement_hash, tx)
      RegisterCommitmentState -> fail
      BatchSettlement(_, _) -> fail
      LinkedBatchSettlement(_, _) -> {
        expect Script(policy_id) = own_input.output.address.payment_credential
        require_settlement(settlement_hash, policy_id, own_ref, agreement_hash, tx)
      }
      FollowSettlement(anchor) -> {
        expect Script(policy_id) = own_input.output.address.payment_credential
        expect True = own_ref != anchor
        require_settlement(settlement_hash, policy_id, anchor, agreement_hash, tx)
      }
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
