use aiken/builtin.{length_of_bytearray, less_than_bytearray}
use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{VerificationKeyHash}
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Mint, Output, Spend, Transaction}
use grantflow/agreement_budget.{valid_budget, zero_budget}
use grantflow/identity.{agreement_key, agreement_token_name, project_token_name, registry_node_token_name}
use grantflow/project_state.{valid_root}
use grantflow/registry_state.{RegistryState, valid_registry_state, validate_insertion_outputs}
use grantflow/types.{AgreementState, AgreementTerms, InsertAgreementNode, ProjectMintAction, ProjectState, RegisterAgreement}

// Cota provisional del perfil: medir ExUnits antes de desplegar.
pub const max_agreement_categories = 16

fn valid_category(category: ByteArray) -> Bool {
  length_of_bytearray(category) > 0 && length_of_bytearray(category) <= 32
}

// Orden estricto de bytes: una sola representación, sin duplicados.
// La recursión se detiene al superar la cota, incluso para una lista hostil.
fn valid_category_tail(previous: ByteArray, rest: List<ByteArray>, remaining: Int) -> Bool {
  when rest is {
    [] -> True
    [next, ..tail] -> remaining > 0 && valid_category(next) &&
      less_than_bytearray(previous, next) && valid_category_tail(next, tail, remaining - 1)
  }
}

pub fn valid_allowed_categories(categories: List<ByteArray>) -> Bool {
  when categories is {
    [] -> False
    [first, ..rest] -> valid_category(first) &&
      valid_category_tail(first, rest, max_agreement_categories - 1)
  }
}

// El hash documental no se interpreta como una autorización de gasto.
pub fn valid_agreement_terms(terms: AgreementTerms) -> Bool {
  and {
    length_of_bytearray(terms.funder) == 28,
    length_of_bytearray(terms.agreement_reference) > 0,
    length_of_bytearray(terms.agreement_reference) <= 128,
    length_of_bytearray(terms.terms_hash) == 32,
    valid_allowed_categories(terms.allowed_categories),
    valid_budget(terms.budget, terms.allowed_categories),
    zero_budget(terms.budget),
    terms.registry_deposit > 0,
    terms.technical_deposit > 0,
  }
}

pub fn initial_agreement(policy: PolicyId, terms: AgreementTerms) -> AgreementState {
  AgreementState {
    profile_version: 3,
    project_policy: policy,
    agreement_id: agreement_key(terms.funder, terms.agreement_reference),
    funder: terms.funder,
    agreement_reference: terms.agreement_reference,
    terms_hash: terms.terms_hash,
    allowed_categories: terms.allowed_categories,
    budget: terms.budget,
    technical_deposit: terms.technical_deposit,
  }
}

// No basta que un dato se encuentre en la dirección del validador.
// La identidad se deriva de los campos económicos y del NFT auténtico.
pub fn valid_agreement_output(output: Output, state: AgreementState, policy: PolicyId) -> Bool {
  let datum: Data = state
  and {
    state.profile_version == 3,
    state.project_policy == policy,
    length_of_bytearray(state.funder) == 28,
    length_of_bytearray(state.agreement_reference) > 0,
    length_of_bytearray(state.agreement_reference) <= 128,
    length_of_bytearray(state.terms_hash) == 32,
    valid_allowed_categories(state.allowed_categories),
    valid_budget(state.budget, state.allowed_categories),
    state.agreement_id == agreement_key(state.funder, state.agreement_reference),
    state.technical_deposit > 0,
    output.address == address.from_script(policy),
    output.value == (assets.from_lovelace(state.technical_deposit)
      |> assets.add(policy, agreement_token_name(state.agreement_id), 1)),
    output.datum == InlineDatum(datum),
    output.reference_script == None,
  }
}

pub fn valid_agreement_mint(policy: PolicyId, key: ByteArray, tx: Transaction) -> Bool {
  let expected = assets.from_asset(policy, registry_node_token_name(key), 1)
    |> assets.add(policy, agreement_token_name(key), 1)
  assets.tokens(tx.mint, policy) == assets.tokens(expected, policy)
}

// Registro en el mismo espacio ordenado que las necesidades, con dominio
// criptográfico separado. Se consume únicamente el predecesor auténtico.
pub fn validate_agreement_registration(
  opener: VerificationKeyHash,
  project_agreement_hash: ByteArray,
  terms: AgreementTerms,
  policy: PolicyId,
  tx: Transaction,
) -> Bool {
  expect True = valid_agreement_terms(terms)
  expect True = list.has(tx.extra_signatories, opener)
  expect True = list.has(tx.extra_signatories, terms.funder)
  let state = initial_agreement(policy, terms)
  let key = state.agreement_id
  expect True = valid_agreement_mint(policy, key, tx)

  expect [root] = list.filter(tx.reference_inputs, fn(input) {
    assets.quantity_of(input.output.value, policy, project_token_name) != 0
  })
  expect InlineDatum(root_raw) = root.output.datum
  expect root_state: ProjectState = root_raw
  expect True = valid_root(root.output, root_state, policy, project_agreement_hash)

  expect [predecessor] = list.filter(tx.inputs, fn(input) {
    input.output.address.payment_credential == Script(policy) ||
      dict.to_pairs(assets.tokens(input.output.value, policy)) != []
  })
  expect InlineDatum(raw) = predecessor.output.datum
  expect before: RegistryState = raw
  expect True = valid_registry_state(predecessor.output, before, policy)
  let insertion: Data = InsertAgreementNode(key)
  expect True = pairs.get_first(tx.redeemers, Spend(predecessor.output_reference)) == Some(insertion)
  expect True = validate_insertion_outputs(before, key, terms.registry_deposit, policy, tx)

  let name = agreement_token_name(key)
  expect [output] = list.filter(tx.outputs, fn(out) {
    assets.quantity_of(out.value, policy, name) != 0
  })
  valid_agreement_output(output, state, policy)
}

// El spend sólo delega a la rama mint específica, con la misma identidad.
// No permite consumir un estado de acuerdo ni un compromiso financiero.
pub fn validate_agreement_registry_spend(raw: Data, own_input: Input, key: ByteArray, tx: Transaction) -> Bool {
  expect before: RegistryState = raw
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = valid_registry_state(own_input.output, before, policy)
  expect Some(mint_raw) = pairs.get_first(tx.redeemers, Mint(policy))
  expect action: ProjectMintAction = mint_raw
  expect RegisterAgreement(terms) = action
  and {
    valid_agreement_terms(terms),
    key == agreement_key(terms.funder, terms.agreement_reference),
    valid_agreement_mint(policy, key, tx),
  }
}
