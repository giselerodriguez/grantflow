use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Transaction}
use grantflow/identity.{project_token_name}
use grantflow/types.{Open, ProjectState}

pub fn valid_root(
  root: Output,
  state: ProjectState,
  policy_id: PolicyId,
  agreement_hash: ByteArray,
) -> Bool {
  let datum: Data = state
  and {
    root.address == address.from_script(policy_id),
    assets.has_nft_strict(root.value, policy_id, project_token_name),
    state.profile_version == 1,
    state.agreement_hash == agreement_hash,
    state.phase == Open,
    state.live_commitments >= 0,
    state.technical_deposit > 0,
    assets.lovelace_of(root.value) == state.technical_deposit,
    root.datum == InlineDatum(datum),
    root.reference_script == None,
  }
}

// Comprueba la creación de la raíz autenticada del proyecto.
pub fn validate_opening(
  seed: OutputReference,
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
  policy_id: PolicyId,
  tx: Transaction,
) -> Bool {
  // La semilla debe consumirse, no basta con referenciarla.
  expect True =
    list.any(tx.inputs, fn(input) { input.output_reference == seed })
  expect True = list.has(tx.extra_signatories, opener)

  // Únicamente se permite emitir una unidad de PROJECT bajo esta política.
  expect [Pair(name, amount)] =
    tx.mint |> assets.tokens(policy_id) |> dict.to_pairs()
  expect True = name == project_token_name && amount == 1

  // Una sola salida puede contener el token de identidad de este proyecto.
  expect [root] =
    list.filter(
      tx.outputs,
      fn(out) {
        assets.quantity_of(out.value, policy_id, project_token_name) != 0
      },
    )

  let deposit = assets.lovelace_of(root.value)
  let initial_state: Data =
    ProjectState {
      profile_version: 1,
      agreement_hash,
      phase: Open,
      live_commitments: 0,
      technical_deposit: deposit,
    }

  // El ledger impone el mínimo ADA de la salida; aquí se comprueba
  // consistencia exacta entre el depósito declarado y el valor real.
  and {
    root.address == address.from_script(policy_id),
    deposit > 0,
    assets.has_nft_strict(root.value, policy_id, project_token_name),
    root.datum == InlineDatum(initial_state),
    root.reference_script == None,
  }
}
