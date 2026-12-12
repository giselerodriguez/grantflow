use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Script, VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Output, OutputReference, Spend, Transaction}
use grantflow/identity.{project_token_name}
use grantflow/project_state.{valid_root, valid_root_in_phase}
use grantflow/settlement_outputs.{valid_commitment_output}
use grantflow/settlement_state.{valid_commitment_refund}
use grantflow/types.{BeginClosing, Closed, Closing, ClosurePayment, CommitmentState, FinishClosing, ProjectPhase, ProjectState, Refund}

// Perfil experimental: el opener es autoridad de inicio de cierre.
// No libera principal ni modifica el contador autenticado.
pub fn validate_begin_closing(
  raw: Data,
  own_input: Input,
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
  tx: Transaction,
) -> Bool {
  expect state: ProjectState = raw
  let root = own_input.output
  expect Script(policy_id) = root.address.payment_credential
  expect True = valid_root(root, state, policy_id, agreement_hash)
  expect True = list.has(tx.extra_signatories, opener)

  let action: Data = BeginClosing
  expect True = isolated_spend(own_input, policy_id, action, tx)

  validate_phase_successor(root, state, policy_id, Closing, tx)
}

// La ausencia de compromisos se prueba mediante el contador autenticado,
// no mediante una lista de UTxOs suministrada por el operador.
pub fn validate_finish_closing(
  raw: Data,
  own_input: Input,
  agreement_hash: ByteArray,
  tx: Transaction,
) -> Bool {
  expect state: ProjectState = raw
  let root = own_input.output
  expect Script(policy_id) = root.address.payment_credential
  expect True = valid_root_in_phase(root, state, policy_id, agreement_hash, Closing)
  expect True = state.live_commitments == 0

  let action: Data = FinishClosing
  expect True = isolated_spend(own_input, policy_id, action, tx)
  validate_phase_successor(root, state, policy_id, Closed, tx)
}

// Ambas transiciones conservan la raíz completa salvo su fase.
fn validate_phase_successor(
  root: Output,
  state: ProjectState,
  policy_id: PolicyId,
  phase: ProjectPhase,
  tx: Transaction,
) -> Bool {
  expect [successor] = list.filter(
    tx.outputs,
    fn(output) { dict.to_pairs(assets.tokens(output.value, policy_id)) != [] },
  )
  let next_state: Data = ProjectState { ..state, phase: phase }
  and {
    successor.address == root.address,
    successor.value == root.value,
    successor.datum == InlineDatum(next_state),
    successor.reference_script == None,
  }
}

pub fn is_protected_input(input: Input, policy_id: PolicyId) -> Bool {
  when input.output.address.payment_credential is {
    Script(_) -> True
    VerificationKey(_) ->
      dict.to_pairs(assets.tokens(input.output.value, policy_id)) != []
  }
}

// Una sola entrada protegida y una sola acción de script. Fondeo ordinario
// permitido; ninguna emisión, quema ni acción de gobernanza adicional.
fn isolated_spend(
  own_input: Input,
  policy_id: PolicyId,
  action: Data,
  tx: Transaction,
) -> Bool {
  expect [protocol_input] = list.filter(
    tx.inputs,
    fn(input) { is_protected_input(input, policy_id) },
  )
  and {
    protocol_input == own_input,
    tx.redeemers == [Pair(Spend(own_input.output_reference), action)],
    tx.mint == assets.zero,
    tx.certificates == [],
    tx.withdrawals == [],
    tx.votes == [],
    tx.proposal_procedures == [],
  }
}

// El datum de pago vincula el derecho exacto con la entrada consumida.
// Las demás salidas pueden tener datums arbitrarios; el soft cast no falla
// cuando no corresponden a una etiqueta de cierre.
fn is_closure_payment_for(
  output: Output,
  policy_id: PolicyId,
  commitment_ref: OutputReference,
) -> Bool {
  when output.datum is {
    InlineDatum(raw) ->
      if raw is ClosurePayment {
        raw.project_policy == policy_id && raw.commitment_ref == commitment_ref
      } else {
        False
      }
    _ -> False
  }
}

pub fn validate_closure_payment(
  tx: Transaction,
  before: CommitmentState,
  commitment_ref: OutputReference,
  domain: ByteArray,
  amount: Int,
  supplement: Int,
) -> Bool {
  expect True = amount > 0 && supplement >= 0
  expect [payment] = list.filter(
    tx.outputs,
    fn(output) {
      is_closure_payment_for(output, before.project_policy, commitment_ref)
    },
  )
  let tag: Data = ClosurePayment {
    domain,
    project_policy: before.project_policy,
    commitment_ref,
    commitment_id: before.commitment_id,
    amount,
  }
  and {
    payment.datum == InlineDatum(tag),
    payment.address == address.from_verification_key(before.funder),
    payment.value == assets.from_lovelace(amount + supplement),
    payment.reference_script == None,
  }
}

pub fn validate_refund(
  raw: Data,
  own_input: Input,
  agreement_hash: ByteArray,
  supplement: Int,
  tx: Transaction,
) -> Bool {
  expect before: CommitmentState = raw
  expect Script(policy_id) = own_input.output.address.payment_credential
  expect True = valid_commitment_output(own_input.output, before, policy_id)

  // La raíz Closing se referencia, nunca se consume para devolver capital.
  expect [root] = list.filter(
    tx.reference_inputs,
    fn(input) {
      assets.quantity_of(input.output.value, policy_id, project_token_name) != 0
    },
  )
  expect InlineDatum(root_raw) = root.output.datum
  expect state: ProjectState = root_raw
  expect True = valid_root_in_phase(root.output, state, policy_id, agreement_hash, Closing)
  expect True = state.live_commitments > 0

  let action: Data = Refund(supplement)
  expect True = isolated_spend(own_input, policy_id, action, tx)

  // El compromiso sigue vivo, con su STT y depósito íntegros.
  expect [successor] = list.filter(
    tx.outputs,
    fn(output) { dict.to_pairs(assets.tokens(output.value, policy_id)) != [] },
  )
  expect InlineDatum(next_raw) = successor.datum
  expect after: CommitmentState = next_raw
  and {
    valid_commitment_refund(before, after),
    valid_commitment_output(successor, after, policy_id),
    validate_closure_payment(
      tx,
      before,
      own_input.output_reference,
      "GRANTFLOW/REFUND/V1",
      before.balance,
      supplement,
    ),
  }
}
