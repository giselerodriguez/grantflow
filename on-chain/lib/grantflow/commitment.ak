use aiken/builtin.{length_of_bytearray}
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Transaction}
use grantflow/identity.{commitment_token_name, project_token_name}
use grantflow/project_state.{valid_root}
use grantflow/types.{CommitmentState, CommitmentTerms, ProjectState}

pub fn initial_commitment(
  policy_id: PolicyId,
  name: ByteArray,
  terms: CommitmentTerms,
) -> CommitmentState {
  CommitmentState {
    project_policy: policy_id,
    commitment_id: name,
    funder: terms.funder,
    commitment_agreement_hash: terms.commitment_agreement_hash,
    category: terms.category,
    contributed: terms.principal,
    disbursed: 0,
    refunded: 0,
    balance: terms.principal,
    technical_deposit: terms.technical_deposit,
  }
}

// Validación central del registro. El handler spend de la raíz exige
// la emisión exacta que obliga al ledger a ejecutar este handler mint.
pub fn validate_registration(
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
  terms: CommitmentTerms,
  policy_id: PolicyId,
  tx: Transaction,
) -> Bool {
  expect True = list.has(tx.extra_signatories, opener)
  expect True = list.has(tx.extra_signatories, terms.funder)
  expect True = and {
    terms.principal > 0,
    terms.technical_deposit > 0,
    length_of_bytearray(terms.funder) == 28,
    length_of_bytearray(terms.commitment_agreement_hash) == 32,
    length_of_bytearray(terms.category) > 0,
    length_of_bytearray(terms.category) <= 32,
  }

  // Solo una raíz auténtica consumida, no una entrada de referencia.
  expect [root_input] = list.filter(
    tx.inputs,
    fn(input) {
      assets.quantity_of(input.output.value, policy_id, project_token_name) != 0
    },
  )
  let root = root_input.output
  expect InlineDatum(root_data) = root.datum
  expect state: ProjectState = root_data
  expect True = valid_root(root, state, policy_id, agreement_hash)

  let name = commitment_token_name(root_input.output_reference)
  expect [Pair(minted_name, quantity)] =
    tx.mint |> assets.tokens(policy_id) |> dict.to_pairs()
  expect True = minted_name == name && quantity == 1

  // El depósito técnico y todos los campos de la raíz se preservan,
  // salvo el incremento unitario del contador de compromisos vivos.
  expect [successor] = list.filter(
    tx.outputs,
    fn(out) {
      assets.quantity_of(out.value, policy_id, project_token_name) != 0
    },
  )
  let next_state: Data = ProjectState {
    ..state,
    live_commitments: state.live_commitments + 1,
  }
  expect True = and {
    successor.address == root.address,
    successor.value == root.value,
    successor.datum == InlineDatum(next_state),
    successor.reference_script == None,
  }

  // El compromiso tiene un token propio, capital efectivamente custodiado
  // y un datum inicial exacto. No se admiten activos adicionales.
  expect [commitment] = list.filter(
    tx.outputs,
    fn(out) { assets.quantity_of(out.value, policy_id, name) != 0 },
  )
  let expected_state: Data = initial_commitment(policy_id, name, terms)
  let expected_value = assets.from_lovelace(
    terms.principal + terms.technical_deposit,
  ) |> assets.add(policy_id, name, 1)
  and {
    commitment.address == root.address,
    commitment.value == expected_value,
    commitment.datum == InlineDatum(expected_state),
    commitment.reference_script == None,
  }
}

// Autenticación local de la raíz y delegación obligatoria al mint.
pub fn validate_registration_spend(
  raw: Data,
  own_input: Input,
  agreement_hash: ByteArray,
  tx: Transaction,
) -> Bool {
  expect state: ProjectState = raw
  expect Script(policy_id) = own_input.output.address.payment_credential
  expect True = valid_root(own_input.output, state, policy_id, agreement_hash)
  expect [Pair(name, quantity)] =
    tx.mint |> assets.tokens(policy_id) |> dict.to_pairs()
  name == commitment_token_name(own_input.output_reference) && quantity == 1
}
