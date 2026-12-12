use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Transaction}
use grantflow/identity.{project_token_name, registry_token_name}
use grantflow/registry_state.{valid_empty_registry}
use grantflow/order_registry.{order_registry_token_name, valid_empty_order_registry}
use grantflow/types.{Open, ProjectPhase, ProjectState}

pub fn valid_root(
  root: Output,
  state: ProjectState,
  policy_id: PolicyId,
  agreement_hash: ByteArray,
) -> Bool {
  valid_root_in_phase(root, state, policy_id, agreement_hash, Open)
}

// La autenticación es común; cada operación exige su fase explícita.
pub fn valid_root_in_phase(
  root: Output,
  state: ProjectState,
  policy_id: PolicyId,
  agreement_hash: ByteArray,
  phase: ProjectPhase,
) -> Bool {
  let datum: Data = state
  and {
    root.address == address.from_script(policy_id),
    assets.has_nft_strict(root.value, policy_id, project_token_name),
    state.profile_version == 1,
    state.agreement_hash == agreement_hash,
    state.phase == phase,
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

  // La raíz y ambos centinelas nacen juntos, una unidad de cada uno.
  // No se permite ninguna otra emisión o quema bajo esta política.
  let expected_mint = assets.from_asset(policy_id, project_token_name, 1)
    |> assets.add(policy_id, registry_token_name, 1)
    |> assets.add(policy_id, order_registry_token_name, 1)
  expect True = assets.tokens(tx.mint, policy_id) == assets.tokens(expected_mint, policy_id)

  // Una sola salida puede contener el token de identidad de este proyecto.
  expect [root] =
    list.filter(
      tx.outputs,
      fn(out) {
        assets.quantity_of(out.value, policy_id, project_token_name) != 0
      },
    )

  expect [sentinel] = list.filter(
    tx.outputs,
    fn(out) {
      assets.quantity_of(out.value, policy_id, registry_token_name) != 0
    },
  )
  expect True = valid_empty_registry(sentinel, policy_id)

  expect [order_sentinel] = list.filter(tx.outputs, fn(out) {
    assets.quantity_of(out.value, policy_id, order_registry_token_name) != 0
  })
  expect True = valid_empty_order_registry(order_sentinel, policy_id)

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
