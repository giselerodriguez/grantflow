use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output}
use grantflow/identity.{registry_token_name}
use grantflow/obligation_registry.{RegistryNode, empty_registry}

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
