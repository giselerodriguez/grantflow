use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, Transaction}
use grantflow/identity.{registry_node_token_name, registry_token_name}
use grantflow/obligation_registry.{RegistryNode, empty_registry, valid_insertion}

// Estado autenticado del registro. El depósito es técnico, no principal.
pub type RegistryState {
  project_policy: PolicyId,
  node: RegistryNode,
  technical_deposit: Int,
}

pub fn initial_registry(policy_id: PolicyId, deposit: Int) -> RegistryState {
  RegistryState {
    project_policy: policy_id,
    node: empty_registry,
    technical_deposit: deposit,
  }
}

// La política de apertura acredita la emisión única del centinela.
// Esta función verifica solamente la salida inicial esperada.
pub fn valid_empty_registry(output: Output, policy_id: PolicyId) -> Bool {
  let deposit = assets.lovelace_of(output.value)
  let datum: Data = initial_registry(policy_id, deposit)
  and {
    output.address == address.from_script(policy_id),
    deposit > 0,
    assets.has_nft_strict(output.value, policy_id, registry_token_name),
    output.datum == InlineDatum(datum),
    output.reference_script == None,
  }
}

// La identidad del predecesor se deriva de su clave autenticada.
pub fn node_token_name(node: RegistryNode) -> ByteArray {
  when node.key is {
    None -> registry_token_name
    Some(key) -> registry_node_token_name(key)
  }
}

pub fn valid_registry_state(
  output: Output,
  state: RegistryState,
  policy_id: PolicyId,
) -> Bool {
  let datum: Data = state
  let key_valid = when state.node.key is {
    None -> True
    Some(key) -> length_of_bytearray(key) == 32
  }
  and {
    key_valid,
    state.project_policy == policy_id,
    state.technical_deposit > 0,
    output.address == address.from_script(policy_id),
    output.value == (assets.from_lovelace(state.technical_deposit)
      |> assets.add(policy_id, node_token_name(state.node), 1)),
    output.datum == InlineDatum(datum),
    output.reference_script == None,
  }
}

// La autenticidad histórica depende de la emisión inicial y de que
// todos los consumos preserven esta transición. No se recorre la lista.
pub fn validate_insertion_outputs(
  before: RegistryState,
  key: ByteArray,
  deposit: Int,
  policy_id: PolicyId,
  tx: Transaction,
) -> Bool {
  let predecessor_name = node_token_name(before.node)
  let inserted_name = registry_node_token_name(key)
  expect [successor] = list.filter(
    tx.outputs,
    fn(out) { assets.quantity_of(out.value, policy_id, predecessor_name) != 0 },
  )
  expect [inserted_output] = list.filter(
    tx.outputs,
    fn(out) { assets.quantity_of(out.value, policy_id, inserted_name) != 0 },
  )
  let after = RegistryNode { key: before.node.key, next_key: Some(key) }
  let inserted = RegistryNode { key: Some(key), next_key: before.node.next_key }
  and {
    valid_insertion(before.node, after, inserted),
    valid_registry_state(successor, RegistryState { ..before, node: after }, policy_id),
    valid_registry_state(inserted_output, RegistryState {
      project_policy: policy_id,
      node: inserted,
      technical_deposit: deposit,
    }, policy_id),
  }
}
