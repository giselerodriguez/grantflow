use aiken/builtin.{length_of_bytearray}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference}
use grantflow/agreement.{valid_agreement_output}
use grantflow/identity.{linked_commitment_token_name}
use grantflow/policy.{linked_category_eligible}
use grantflow/settlement_outputs.{valid_need_output}
use grantflow/types.{AgreementState, LinkedCommitmentState, NeedState}

// Predicados preparatorios. No hay handler de emisión/gasto de este estado.
// El llamador futuro debe autenticar el acuerdo y exigir su consentimiento.
pub fn initial_linked_commitment(agreement: AgreementState, root_ref: OutputReference, principal: Int, deposit: Int) -> LinkedCommitmentState {
  LinkedCommitmentState {
    profile_version: 1,
    project_policy: agreement.project_policy,
    commitment_id: linked_commitment_token_name(root_ref),
    root_ref,
    agreement_id: agreement.agreement_id,
    funder: agreement.funder,
    contributed: principal,
    disbursed: 0,
    refunded: 0,
    balance: principal,
    technical_deposit: deposit,
  }
}

pub fn valid_linked_commitment(state: LinkedCommitmentState) -> Bool {
  and {
    state.profile_version == 1,
    length_of_bytearray(state.project_policy) == 28,
    state.commitment_id == linked_commitment_token_name(state.root_ref),
    length_of_bytearray(state.agreement_id) == 32,
    length_of_bytearray(state.funder) == 28,
    state.contributed > 0,
    state.disbursed >= 0,
    state.refunded >= 0,
    state.balance >= 0,
    state.technical_deposit > 0,
    state.contributed == state.disbursed + state.refunded + state.balance,
  }
}

pub fn valid_linked_commitment_output(out: Output, state: LinkedCommitmentState, policy: PolicyId) -> Bool {
  let datum: Data = state
  and {
    valid_linked_commitment(state),
    state.project_policy == policy,
    out.address == address.from_script(policy),
    out.value == (assets.from_lovelace(state.balance + state.technical_deposit)
      |> assets.add(policy, state.commitment_id, 1)),
    out.datum == InlineDatum(datum),
    out.reference_script == None,
  }
}

// Comprueba la forma y custodia de los tres estados y su vínculo. La prueba
// de procedencia de los NFT depende de las futuras ramas de mint auténtico.
// No es un predicado suficiente para liquidar: faltan límites y autorización.
pub fn valid_linked_eligibility(commitment_out: Output, commitment: LinkedCommitmentState, agreement_out: Output, agreement: AgreementState, need_out: Output, need: NeedState, policy: PolicyId) -> Bool {
  and {
    valid_linked_commitment_output(commitment_out, commitment, policy),
    valid_agreement_output(agreement_out, agreement, policy),
    valid_need_output(need_out, need, policy),
    linked_category_eligible(commitment, agreement, need),
  }
}
