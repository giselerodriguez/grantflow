use aiken/builtin.{length_of_bytearray}
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Transaction}
use grantflow/identity.{need_token_name, obligation_key, project_token_name, registry_node_token_name}
use grantflow/project_state.{valid_root}
use grantflow/registry_state.{RegistryState, valid_registry_state, validate_insertion_outputs}
use grantflow/types.{NeedState, NeedTerms, ProjectState}

pub fn initial_need(policy_id: PolicyId, key: ByteArray, terms: NeedTerms) -> NeedState {
  NeedState {
    project_policy: policy_id,
    obligation_key: key,
    category: terms.category,
    approved_amount: terms.approved_amount,
    paid: 0,
    recipient: terms.recipient,
    evidence_hash: terms.evidence_hash,
    technical_deposit: terms.technical_deposit,
  }
}

pub fn valid_need_mint(policy_id: PolicyId, key: ByteArray, tx: Transaction) -> Bool {
  let expected = assets.from_asset(policy_id, registry_node_token_name(key), 1)
    |> assets.add(policy_id, need_token_name(key), 1)
  assets.tokens(tx.mint, policy_id) == assets.tokens(expected, policy_id)
}

// Una aprobación registra un límite económico, no autoriza desembolsos.
// El perfil inicial usa al opener como autoridad de aprobación.
pub fn validate_need_registration(
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
  terms: NeedTerms,
  policy_id: PolicyId,
  tx: Transaction,
) -> Bool {
  expect True = list.has(tx.extra_signatories, opener)
  expect True = and {
    length_of_bytearray(terms.authority_namespace) > 0,
    length_of_bytearray(terms.authority_namespace) <= 64,
    length_of_bytearray(terms.obligation_reference) > 0,
    length_of_bytearray(terms.obligation_reference) <= 128,
    length_of_bytearray(terms.category) > 0,
    length_of_bytearray(terms.category) <= 32,
    terms.approved_amount > 0,
    length_of_bytearray(terms.recipient) == 28,
    length_of_bytearray(terms.evidence_hash) == 32,
    terms.registry_deposit > 0,
    terms.technical_deposit > 0,
  }
  let key = obligation_key(terms.authority_namespace, terms.obligation_reference)
  expect True = valid_need_mint(policy_id, key, tx)

  // La raíz se lee; nunca se consume para dar de alta una necesidad.
  expect [root_input] = list.filter(
    tx.reference_inputs,
    fn(input) {
      assets.quantity_of(input.output.value, policy_id, project_token_name) != 0
    },
  )
  expect InlineDatum(root_data) = root_input.output.datum
  expect root_state: ProjectState = root_data
  expect True = valid_root(root_input.output, root_state, policy_id, agreement_hash)

  // Exactamente una entrada de esta política: el predecesor. No se permite
  // usar la misma emisión para gastar dos nodos ni consumir capital propio.
  expect [predecessor] = list.filter(
    tx.inputs,
    fn(input) { dict.to_pairs(assets.tokens(input.output.value, policy_id)) != [] },
  )
  expect InlineDatum(raw) = predecessor.output.datum
  expect before: RegistryState = raw
  expect True = valid_registry_state(predecessor.output, before, policy_id)
  expect True = validate_insertion_outputs(before, key, terms.registry_deposit, policy_id, tx)

  // La necesidad se custodia separadamente del registro, sin principal.
  let name = need_token_name(key)
  expect [output] = list.filter(
    tx.outputs,
    fn(out) { assets.quantity_of(out.value, policy_id, name) != 0 },
  )
  let expected: Data = initial_need(policy_id, key, terms)
  and {
    output.address == address.from_script(policy_id),
    output.value == (assets.from_lovelace(terms.technical_deposit)
      |> assets.add(policy_id, name, 1)),
    output.datum == InlineDatum(expected),
    output.reference_script == None,
  }
}
