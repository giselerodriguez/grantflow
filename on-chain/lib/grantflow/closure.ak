use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Script, VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Spend, Transaction}
use grantflow/project_state.{valid_root}
use grantflow/types.{BeginClosing, Closing, ProjectState}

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

  // Ningún otro gasto de script ni entrada con activos de esta política.
  expect [protocol_input] = list.filter(
    tx.inputs,
    fn(input) { is_protected_input(input, policy_id) },
  )
  expect True = protocol_input == own_input

  // Una única acción de script; las comisiones se financian externamente.
  let action: Data = BeginClosing
  expect True = and {
    tx.redeemers == [Pair(Spend(own_input.output_reference), action)],
    tx.mint == assets.zero,
    tx.certificates == [],
    tx.withdrawals == [],
    tx.votes == [],
    tx.proposal_procedures == [],
  }

  // Exactamente una salida de esta política: la raíz en Closing.
  expect [successor] = list.filter(
    tx.outputs,
    fn(output) { dict.to_pairs(assets.tokens(output.value, policy_id)) != [] },
  )
  let next_state: Data = ProjectState { ..state, phase: Closing }
  and {
    successor.address == root.address,
    successor.value == root.value,
    successor.datum == InlineDatum(next_state),
    successor.reference_script == None,
  }
}

fn is_protected_input(input: Input, policy_id: PolicyId) -> Bool {
  when input.output.address.payment_credential is {
    Script(_) -> True
    VerificationKey(_) ->
      dict.to_pairs(assets.tokens(input.output.value, policy_id)) != []
  }
}
