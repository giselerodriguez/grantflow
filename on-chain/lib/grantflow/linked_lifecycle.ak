use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{VerificationKeyHash}
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Mint, Output, OutputReference, Spend, Transaction}
use grantflow/agreement.{valid_agreement_output}
use grantflow/closure.{is_protected_input}
use grantflow/identity.{linked_commitment_token_name, project_token_name}
use grantflow/linked_commitment.{initial_linked_commitment, valid_linked_commitment_output}
use grantflow/project_state.{valid_root, valid_root_in_phase}
use grantflow/types.{AgreementState, BurnLinkedCommitment, Closing, FollowLinkedRetirement, LinkedCommitmentState, LinkedCommitmentTerms, LinkedRetirementPayment, ProjectMintAction, ProjectSpendAction, ProjectState, RegisterLinkedCommitment, RegisterLinkedCommitmentState, RetireLinkedCommitment}

fn isolated(tx: Transaction, policy: PolicyId, inputs: Int, redeemers: Int) -> Bool {
  and {
    list.length(list.filter(tx.inputs, fn(i) { is_protected_input(i, policy) })) == inputs,
    list.length(tx.redeemers) == redeemers,
    tx.certificates == [],
    tx.withdrawals == [],
    tx.votes == [],
    tx.proposal_procedures == [],
  }
}

fn root_successor(out: Output, root: Input, state: ProjectState, delta: Int) -> Bool {
  let next: Data = ProjectState { ..state, live_commitments: state.live_commitments + delta }
  and {
    out.address == root.output.address,
    out.value == root.output.value,
    out.datum == InlineDatum(next),
    out.reference_script == None,
  }
}

// El acuerdo sólo se referencia: depositar no consume presupuesto de gasto.
// La raíz incrementa el mismo contador autenticado del perfil histórico.
pub fn validate_linked_registration(opener: VerificationKeyHash, agreement_hash: ByteArray, terms: LinkedCommitmentTerms, policy: PolicyId, tx: Transaction) -> Bool {
  expect [root] = list.filter(tx.inputs, fn(i) {
    assets.quantity_of(i.output.value, policy, project_token_name) != 0
  })
  expect InlineDatum(raw) = root.output.datum
  expect state: ProjectState = raw
  expect True = valid_root(root.output, state, policy, agreement_hash)
  expect [agreement_input] = list.filter(tx.reference_inputs, fn(i) {
    i.output_reference == terms.agreement_ref
  })
  expect InlineDatum(agreement_raw) = agreement_input.output.datum
  expect agreement: AgreementState = agreement_raw
  expect True = valid_agreement_output(agreement_input.output, agreement, policy)
  expect True = and {
    list.has(tx.extra_signatories, opener),
    list.has(tx.extra_signatories, agreement.funder),
    terms.principal > 0,
    terms.technical_deposit > 0,
    isolated(tx, policy, 1, 2),
  }
  let ref = root.output_reference
  let name = linked_commitment_token_name(ref)
  let action: Data = RegisterLinkedCommitmentState
  let mint: Data = RegisterLinkedCommitment(terms)
  expect True = and {
    pairs.get_first(tx.redeemers, Spend(ref)) == Some(action),
    pairs.get_first(tx.redeemers, Mint(policy)) == Some(mint),
    tx.mint == assets.from_asset(policy, name, 1),
  }
  expect [successor] = list.filter(tx.outputs, fn(o) {
    assets.quantity_of(o.value, policy, project_token_name) != 0
  })
  expect [commitment] = list.filter(tx.outputs, fn(o) {
    assets.quantity_of(o.value, policy, name) != 0
  })
  and {
    root_successor(successor, root, state, 1),
    valid_linked_commitment_output(commitment, initial_linked_commitment(agreement, ref, terms.principal, terms.technical_deposit), policy),
    list.length(list.filter(tx.outputs, fn(o) { dict.to_pairs(assets.tokens(o.value, policy)) != [] })) == 2,
  }
}

// El mint exacto obliga al ledger a ejecutar la rama de alta anterior.
pub fn validate_linked_registration_spend(raw: Data, own_input: Input, agreement_hash: ByteArray, tx: Transaction) -> Bool {
  expect state: ProjectState = raw
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = valid_root(own_input.output, state, policy, agreement_hash)
  expect Some(mint_raw) = pairs.get_first(tx.redeemers, Mint(policy))
  expect mint_action: ProjectMintAction = mint_raw
  expect RegisterLinkedCommitment(_) = mint_action
  tx.mint == assets.from_asset(policy, linked_commitment_token_name(own_input.output_reference), 1)
}

fn payment_matches(out: Output, policy: PolicyId, ref: OutputReference) -> Bool {
  when out.datum is {
    InlineDatum(raw) -> if raw is LinkedRetirementPayment {
      raw.project_policy == policy && raw.commitment_ref == ref
    } else { False }
    _ -> False
  }
}

// Una sola salida de pago: principal residual y depósito identificados por
// separado. El suplemento es externo y no reduce ninguno de los derechos.
pub fn validate_linked_retirement(raw: Data, own_input: Input, agreement_hash: ByteArray, target: OutputReference, supplement: Int, tx: Transaction) -> Bool {
  expect state: ProjectState = raw
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = valid_root_in_phase(own_input.output, state, policy, agreement_hash, Closing)
  let anchor = own_input.output_reference
  expect True = state.live_commitments > 0 && target != anchor && supplement >= 0
  expect [commitment] = list.filter(tx.inputs, fn(i) { i.output_reference == target })
  expect InlineDatum(commitment_raw) = commitment.output.datum
  expect before: LinkedCommitmentState = commitment_raw
  expect True = valid_linked_commitment_output(commitment.output, before, policy)
  let action: Data = RetireLinkedCommitment(target, supplement)
  let follower: Data = FollowLinkedRetirement(anchor)
  let burn: Data = BurnLinkedCommitment(anchor)
  expect True = and {
    isolated(tx, policy, 2, 3),
    pairs.get_first(tx.redeemers, Spend(anchor)) == Some(action),
    pairs.get_first(tx.redeemers, Spend(target)) == Some(follower),
    pairs.get_first(tx.redeemers, Mint(policy)) == Some(burn),
    tx.mint == assets.from_asset(policy, before.commitment_id, -1),
  }
  expect [successor] = list.filter(tx.outputs, fn(o) { dict.to_pairs(assets.tokens(o.value, policy)) != [] })
  expect [payment] = list.filter(tx.outputs, fn(o) { payment_matches(o, policy, target) })
  let tag: Data = LinkedRetirementPayment { domain: "GRANTFLOW/LINKED-RETIREMENT/V1", project_policy: policy,
    commitment_ref: target, commitment_id: before.commitment_id, principal: before.balance, technical_deposit: before.technical_deposit }
  and {
    root_successor(successor, own_input, state, -1),
    payment.address == address.from_verification_key(before.funder),
    payment.value == assets.from_lovelace(before.balance + before.technical_deposit + supplement),
    payment.datum == InlineDatum(tag),
    payment.reference_script == None,
  }
}

// Los seguidores y el mint delegan exclusivamente en una raíz Closing
// auténtica consumida y en el redeemer terminal del nuevo perfil.
fn retirement_target(policy: PolicyId, anchor: OutputReference, agreement_hash: ByteArray, tx: Transaction) -> OutputReference {
  expect [root] = list.filter(tx.inputs, fn(i) { i.output_reference == anchor })
  expect InlineDatum(raw) = root.output.datum
  expect state: ProjectState = raw
  expect True = valid_root_in_phase(root.output, state, policy, agreement_hash, Closing)
  expect True = state.live_commitments > 0
  expect Some(action_raw) = pairs.get_first(tx.redeemers, Spend(anchor))
  expect action: ProjectSpendAction = action_raw
  expect RetireLinkedCommitment(target, _) = action
  expect True = target != anchor
  target
}

pub fn validate_linked_retirement_follower(raw: Data, own_input: Input, anchor: OutputReference, agreement_hash: ByteArray, tx: Transaction) -> Bool {
  expect before: LinkedCommitmentState = raw
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = valid_linked_commitment_output(own_input.output, before, policy)
  let target = retirement_target(policy, anchor, agreement_hash, tx)
  let action: Data = FollowLinkedRetirement(anchor)
  and {
    target == own_input.output_reference,
    pairs.get_first(tx.redeemers, Spend(target)) == Some(action),
    tx.mint == assets.from_asset(policy, before.commitment_id, -1),
  }
}

pub fn validate_linked_retirement_burn(policy: PolicyId, anchor: OutputReference, agreement_hash: ByteArray, tx: Transaction) -> Bool {
  let target = retirement_target(policy, anchor, agreement_hash, tx)
  expect [commitment] = list.filter(tx.inputs, fn(i) { i.output_reference == target })
  expect InlineDatum(raw) = commitment.output.datum
  expect before: LinkedCommitmentState = raw
  expect True = valid_linked_commitment_output(commitment.output, before, policy)
  let follower: Data = FollowLinkedRetirement(anchor)
  let burn: Data = BurnLinkedCommitment(anchor)
  and {
    pairs.get_first(tx.redeemers, Spend(target)) == Some(follower),
    pairs.get_first(tx.redeemers, Mint(policy)) == Some(burn),
    tx.mint == assets.from_asset(policy, before.commitment_id, -1),
  }
}
