use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Mint, OutputReference, Spend, Transaction}
use grantflow/closure.{is_protected_input, validate_closure_payment}
use grantflow/project_state.{valid_root_in_phase}
use grantflow/settlement_outputs.{valid_commitment_output}
use grantflow/types.{BurnCommitment, Closing, CommitmentState, FollowRetirement, ProjectSpendAction, ProjectState, RetireCommitment}

// El retiro es unitario. El spend de PROJECT es el único ancla global.
pub fn validate_retirement(
  raw: Data,
  own_input: Input,
  agreement_hash: ByteArray,
  commitment_ref: OutputReference,
  supplement: Int,
  tx: Transaction,
) -> Bool {
  expect state: ProjectState = raw
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = valid_root_in_phase(own_input.output, state, policy, agreement_hash, Closing)
  expect True = state.live_commitments > 0
  let anchor = own_input.output_reference
  expect True = commitment_ref != anchor
  expect [commitment] = list.filter(tx.inputs, fn(input) {
    input.output_reference == commitment_ref
  })
  expect InlineDatum(commitment_raw) = commitment.output.datum
  expect before: CommitmentState = commitment_raw
  expect True = valid_commitment_output(commitment.output, before, policy)
  expect True = before.balance == 0

  // No se admite composición con otros estados, scripts ni acciones.
  expect True = list.length(list.filter(tx.inputs, fn(input) {
    is_protected_input(input, policy)
  })) == 2
  let action: Data = RetireCommitment(commitment_ref, supplement)
  let follower: Data = FollowRetirement(anchor)
  let burn: Data = BurnCommitment(anchor)
  expect True = and {
    list.length(tx.redeemers) == 3,
    pairs.get_first(tx.redeemers, Spend(anchor)) == Some(action),
    pairs.get_first(tx.redeemers, Spend(commitment_ref)) == Some(follower),
    pairs.get_first(tx.redeemers, Mint(policy)) == Some(burn),
    tx.mint == assets.from_asset(policy, before.commitment_id, -1),
    tx.certificates == [],
    tx.withdrawals == [],
    tx.votes == [],
    tx.proposal_procedures == [],
  }

  // Única salida con activos de esta política: el sucesor de PROJECT.
  expect [successor] = list.filter(tx.outputs, fn(output) {
    dict.to_pairs(assets.tokens(output.value, policy)) != []
  })
  let next_state: Data = ProjectState {
    ..state,
    live_commitments: state.live_commitments - 1,
  }
  and {
    successor.address == own_input.output.address,
    successor.value == own_input.output.value,
    successor.datum == InlineDatum(next_state),
    successor.reference_script == None,
    validate_closure_payment(
      tx,
      before,
      commitment_ref,
      "GRANTFLOW/DEPOSIT/V1",
      before.technical_deposit,
      supplement,
    ),
  }
}

// Sólo se delega a una raíz auténtica consumida, cuyo redeemer activa
// específicamente la validación global anterior. Nunca a otro seguidor.
fn retirement_target(
  policy: PolicyId,
  anchor: OutputReference,
  agreement_hash: ByteArray,
  tx: Transaction,
) -> OutputReference {
  expect [root] = list.filter(tx.inputs, fn(input) {
    input.output_reference == anchor
  })
  expect InlineDatum(root_raw) = root.output.datum
  expect state: ProjectState = root_raw
  expect True = valid_root_in_phase(root.output, state, policy, agreement_hash, Closing)
  expect True = state.live_commitments > 0
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(anchor))
  expect action: ProjectSpendAction = raw
  expect RetireCommitment(commitment_ref, _) = action
  expect True = commitment_ref != anchor
  commitment_ref
}

pub fn validate_retirement_follower(
  raw: Data,
  own_input: Input,
  anchor: OutputReference,
  agreement_hash: ByteArray,
  tx: Transaction,
) -> Bool {
  expect before: CommitmentState = raw
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = valid_commitment_output(own_input.output, before, policy)
  let target = retirement_target(policy, anchor, agreement_hash, tx)
  let action: Data = FollowRetirement(anchor)
  and {
    target == own_input.output_reference,
    before.balance == 0,
    pairs.get_first(tx.redeemers, Spend(target)) == Some(action),
    tx.mint == assets.from_asset(policy, before.commitment_id, -1),
  }
}

pub fn validate_retirement_burn(
  policy: PolicyId,
  anchor: OutputReference,
  agreement_hash: ByteArray,
  tx: Transaction,
) -> Bool {
  let target = retirement_target(policy, anchor, agreement_hash, tx)
  expect [commitment] = list.filter(tx.inputs, fn(input) {
    input.output_reference == target
  })
  expect InlineDatum(raw) = commitment.output.datum
  expect before: CommitmentState = raw
  expect True = valid_commitment_output(commitment.output, before, policy)
  let follower: Data = FollowRetirement(anchor)
  let burn: Data = BurnCommitment(anchor)
  and {
    before.balance == 0,
    pairs.get_first(tx.redeemers, Spend(target)) == Some(follower),
    pairs.get_first(tx.redeemers, Mint(policy)) == Some(burn),
    tx.mint == assets.from_asset(policy, before.commitment_id, -1),
  }
}
