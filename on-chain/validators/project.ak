use aiken/builtin.{blake2b_256, length_of_bytearray}
use aiken/cbor
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}

// Experimento 02: apertura y registro autenticado de compromisos.
// NO desplegar: no existe liquidación, cierre ni recuperación de fondos.
// Perfil experimental 1: principal en ADA y una categoría por compromiso.
pub const project_token_name = "PROJECT"

pub type ProjectPhase {
  Open
  Closing
  Closed
}

pub type ProjectState {
  profile_version: Int,
  agreement_hash: ByteArray,
  phase: ProjectPhase,
  live_commitments: Int,
  technical_deposit: Int,
}

// El financiador firma el registro y es el titular de la devolución futura.
// La autoridad de apertura también aprueba la admisión en este experimento.
// El hash es una referencia al acuerdo, no una prueba de sus cláusulas.
pub type CommitmentTerms {
  funder: VerificationKeyHash,
  commitment_agreement_hash: ByteArray,
  category: ByteArray,
  principal: Int,
  technical_deposit: Int,
}

pub type CommitmentState {
  project_policy: PolicyId,
  commitment_id: ByteArray,
  funder: VerificationKeyHash,
  commitment_agreement_hash: ByteArray,
  category: ByteArray,
  contributed: Int,
  disbursed: Int,
  refunded: Int,
  balance: Int,
  technical_deposit: Int,
}

pub type ProjectMintAction {
  OpenProject
  RegisterCommitment(CommitmentTerms)
}

pub type ProjectSpendAction {
  RegisterCommitmentState
}

pub type CommitmentSeed {
  domain: ByteArray,
  root_ref: OutputReference,
}

// La raíz se consume exactamente una vez por registro. Separar dominios
// evita reutilizar este esquema como identidad de otros tipos de estados.
pub fn commitment_token_name(root_ref: OutputReference) -> ByteArray {
  CommitmentSeed { domain: "GRANTFLOW/COMMITMENT/V1", root_ref }
    |> cbor.serialise
    |> blake2b_256
}

fn valid_root(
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

fn initial_commitment(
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
fn validate_registration(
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

// La identidad efectiva del proyecto es la política aplicada + PROJECT.
// El hash del acuerdo vincula bytes acordados; no demuestra su legitimidad.
validator project(
  seed: OutputReference,
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
) {
  mint(action: ProjectMintAction, policy_id: PolicyId, tx: Transaction) {
    when action is {
      OpenProject -> {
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
      RegisterCommitment(terms) ->
        validate_registration(opener, agreement_hash, terms, policy_id, tx)
    }
  }

  // Solo la raíz auténtica puede gastarse, y únicamente para registrar.
  // El mint de la MISMA política valida toda la transición y sus términos.
  // No basta con una afirmación del cliente ni con un token ajeno.
  spend(datum: Option<ProjectState>, action: Data, own_ref: OutputReference, tx: Transaction) {
    let expected_action: Data = RegisterCommitmentState
    expect True = action == expected_action
    expect Some(state) = datum
    expect Some(own_input) = list.find(
      tx.inputs,
      fn(input) { input.output_reference == own_ref },
    )
    expect Script(policy_id) = own_input.output.address.payment_credential
    expect True = valid_root(own_input.output, state, policy_id, agreement_hash)
    expect [Pair(name, quantity)] =
      tx.mint |> assets.tokens(policy_id) |> dict.to_pairs()
    name == commitment_token_name(own_ref) && quantity == 1
  }

  else(_) {
    fail
  }
}

// Datos sintéticos: las pruebas de handlers no sustituyen las del ledger.
const test_seed = OutputReference {
  transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
  output_index: 0,
}

const test_opener = #"11111111111111111111111111111111111111111111111111111111"
const test_policy = #"22222222222222222222222222222222222222222222222222222222"
const test_agreement = #"3333333333333333333333333333333333333333333333333333333333333333"
const test_deposit = 2_000_000

fn initial_state() -> ProjectState {
  ProjectState {
    profile_version: 1,
    agreement_hash: test_agreement,
    phase: Open,
    live_commitments: 0,
    technical_deposit: test_deposit,
  }
}

fn root_output() -> Output {
  let datum: Data = initial_state()
  Output {
    address: address.from_script(test_policy),
    value: assets.from_lovelace(test_deposit)
      |> assets.add(test_policy, project_token_name, 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn valid_tx() -> Transaction {
  Transaction {
    ..placeholder,
    inputs: [
      Input {
        output_reference: test_seed,
        output: Output {
          address: address.from_verification_key(test_opener),
          value: assets.from_lovelace(10_000_000),
          datum: NoDatum,
          reference_script: None,
        },
      },
    ],
    extra_signatories: [test_opener],
    mint: assets.from_asset(test_policy, project_token_name, 1),
    outputs: [root_output()],
  }
}

fn run_open(tx: Transaction) -> Bool {
  project.mint(test_seed, test_opener, test_agreement, OpenProject, test_policy, tx)
}

// Apertura válida.
test accepts_valid_opening() {
  run_open(valid_tx())
}

// No se acepta una semilla ausente ni una semilla solo referenciada.
test rejects_missing_seed() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, inputs: [] })
}

test rejects_reference_only_seed() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, inputs: [], reference_inputs: tx.inputs })
}

// El consentimiento de apertura no puede omitirse.
test rejects_missing_opener() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, extra_signatories: [] })
}

test rejects_wrong_opener() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, extra_signatories: [test_policy] })
}

// Control de emisión bajo la política propia.
test rejects_wrong_quantity() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, mint: assets.from_asset(test_policy, project_token_name, 2) })
}

test rejects_wrong_token_name() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, mint: assets.from_asset(test_policy, "OTHER", 1) })
}

test rejects_additional_mint() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "OTHER", 1) })
}

// El token no puede enviarse a una dirección controlada por una clave.
test rejects_wrong_address() fail {
  let tx = valid_tx()
  let root = root_output()
  let wrong = Output { ..root, address: address.from_verification_key(test_opener) }
  run_open(Transaction { ..tx, outputs: [wrong] })
}

test rejects_missing_root() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, outputs: [] })
}

// Este contexto es sintético e imposible bajo conservación del ledger;
// comprueba defensivamente la cardinalidad de las salidas del handler.
test rejects_duplicate_root() fail {
  let tx = valid_tx()
  run_open(Transaction { ..tx, outputs: [root_output(), root_output()] })
}

// Los estados iniciales no se pueden fabricar mediante un datum arbitrario.
test rejects_nonzero_commitment_count() fail {
  let tx = valid_tx()
  let root = root_output()
  let state = initial_state()
  let wrong_data: Data = ProjectState { ..state, live_commitments: 1 }
  run_open(Transaction { ..tx, outputs: [Output { ..root, datum: InlineDatum(wrong_data) }] })
}

test rejects_wrong_phase() fail {
  let tx = valid_tx()
  let root = root_output()
  let state = initial_state()
  let wrong_data: Data = ProjectState { ..state, phase: Closing }
  run_open(Transaction { ..tx, outputs: [Output { ..root, datum: InlineDatum(wrong_data) }] })
}

test rejects_wrong_agreement() fail {
  let tx = valid_tx()
  let root = root_output()
  let state = initial_state()
  let wrong_data: Data = ProjectState { ..state, agreement_hash: "OTHER" }
  run_open(Transaction { ..tx, outputs: [Output { ..root, datum: InlineDatum(wrong_data) }] })
}

test rejects_missing_datum() fail {
  let tx = valid_tx()
  let root = root_output()
  run_open(Transaction { ..tx, outputs: [Output { ..root, datum: NoDatum }] })
}

test rejects_wrong_deposit() fail {
  let tx = valid_tx()
  let root = root_output()
  let state = initial_state()
  let wrong_data: Data = ProjectState { ..state, technical_deposit: test_deposit + 1 }
  run_open(Transaction { ..tx, outputs: [Output { ..root, datum: InlineDatum(wrong_data) }] })
}

test rejects_extra_asset_in_root() fail {
  let tx = valid_tx()
  let root = root_output()
  let wrong = Output { ..root, value: assets.add(root.value, test_policy, "OTHER", 1) }
  run_open(Transaction { ..tx, outputs: [wrong] })
}

// Un redeemer no reconocido debe fallar incluso tras habilitar el registro.
test rejects_unknown_spend_action() fail {
  project.spend(test_seed, test_opener, test_agreement, Some(initial_state()), "", test_seed, valid_tx())
}


// --- Pruebas de registro: contextos sintéticos de ambos handlers ---
const test_root_ref = OutputReference {
  transaction_id: #"4444444444444444444444444444444444444444444444444444444444444444",
  output_index: 0,
}

const test_funder = #"55555555555555555555555555555555555555555555555555555555"
const test_principal = 100_000_000

fn test_terms() -> CommitmentTerms {
  CommitmentTerms {
    funder: test_funder,
    commitment_agreement_hash: test_agreement,
    category: "EQUIPMENT",
    principal: test_principal,
    technical_deposit: test_deposit,
  }
}

fn registration_root_input() -> Input {
  Input { output_reference: test_root_ref, output: root_output() }
}

fn registration_successor() -> Output {
  let state = initial_state()
  let data: Data = ProjectState { ..state, live_commitments: 1 }
  let root = root_output()
  Output { ..root, datum: InlineDatum(data) }
}

fn registration_commitment(terms: CommitmentTerms) -> Output {
  let name = commitment_token_name(test_root_ref)
  let datum: Data = initial_commitment(test_policy, name, terms)
  Output {
    address: address.from_script(test_policy),
    value: assets.from_lovelace(terms.principal + terms.technical_deposit)
      |> assets.add(test_policy, name, 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn registration_tx(terms: CommitmentTerms) -> Transaction {
  let name = commitment_token_name(test_root_ref)
  Transaction {
    ..placeholder,
    inputs: [
      registration_root_input(),
      Input {
        output_reference: OutputReference { ..test_root_ref, output_index: 1 },
        output: Output {
          address: address.from_verification_key(test_funder),
          value: assets.from_lovelace(test_principal + test_deposit),
          datum: NoDatum,
          reference_script: None,
        },
      },
    ],
    extra_signatories: [test_opener, test_funder],
    mint: assets.from_asset(test_policy, name, 1),
    outputs: [registration_successor(), registration_commitment(terms)],
  }
}

fn run_registration(tx: Transaction, terms: CommitmentTerms) -> Bool {
  project.mint(test_seed, test_opener, test_agreement, RegisterCommitment(terms), test_policy, tx)
}

fn run_registration_spend(tx: Transaction) -> Bool {
  let action: Data = RegisterCommitmentState
  project.spend(test_seed, test_opener, test_agreement, Some(initial_state()), action, test_root_ref, tx)
}

// Se evalúan los dos propósitos por separado. El ledger debe exigir ambos.
test accepts_registration_mint() {
  let terms = test_terms()
  run_registration(registration_tx(terms), terms)
}

test accepts_registration_spend() {
  run_registration_spend(registration_tx(test_terms()))
}

test rejects_registration_without_admission() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  run_registration(Transaction { ..tx, extra_signatories: [test_funder] }, terms)
}

test rejects_registration_without_funder() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  run_registration(Transaction { ..tx, extra_signatories: [test_opener] }, terms)
}

test rejects_registration_zero_principal() fail {
  let terms = test_terms()
  let invalid = CommitmentTerms { ..terms, principal: 0 }
  run_registration(registration_tx(invalid), invalid)
}

test rejects_registration_zero_deposit() fail {
  let terms = test_terms()
  let invalid = CommitmentTerms { ..terms, technical_deposit: 0 }
  run_registration(registration_tx(invalid), invalid)
}

test rejects_registration_empty_category() fail {
  let terms = test_terms()
  let invalid = CommitmentTerms { ..terms, category: "" }
  run_registration(registration_tx(invalid), invalid)
}

test rejects_registration_invalid_agreement_hash() fail {
  let terms = test_terms()
  let invalid = CommitmentTerms { ..terms, commitment_agreement_hash: "OTHER" }
  run_registration(registration_tx(invalid), invalid)
}

test rejects_registration_reference_only_root() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  run_registration(Transaction { ..tx, inputs: [], reference_inputs: tx.inputs }, terms)
}

test rejects_registration_fake_root() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let root = registration_root_input()
  let output = root.output
  let fake = Output { ..output, value: assets.from_lovelace(test_deposit) }
  run_registration(Transaction { ..tx, inputs: [Input { ..root, output: fake }] }, terms)
}

test rejects_registration_root_in_closing() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let root = registration_root_input()
  let output = root.output
  let state = initial_state()
  let data: Data = ProjectState { ..state, phase: Closing }
  let changed = Output { ..output, datum: InlineDatum(data) }
  run_registration(Transaction { ..tx, inputs: [Input { ..root, output: changed }] }, terms)
}

test rejects_registration_wrong_token_identity() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let name = commitment_token_name(test_seed)
  run_registration(Transaction { ..tx, mint: assets.from_asset(test_policy, name, 1) }, terms)
}

test rejects_registration_extra_mint() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  run_registration(Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "OTHER", 1) }, terms)
}

test rejects_registration_missing_successor() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  run_registration(Transaction { ..tx, outputs: [registration_commitment(terms)] }, terms)
}

test rejects_registration_unchanged_counter() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  run_registration(Transaction { ..tx, outputs: [root_output(), registration_commitment(terms)] }, terms)
}

test rejects_registration_double_increment() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let root = registration_successor()
  let state = initial_state()
  let data: Data = ProjectState { ..state, live_commitments: 2 }
  run_registration(Transaction { ..tx, outputs: [Output { ..root, datum: InlineDatum(data) }, registration_commitment(terms)] }, terms)
}

test rejects_registration_root_deposit_changed() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let root = registration_successor()
  let changed = Output { ..root, value: assets.add(root.value, "", "", 1) }
  run_registration(Transaction { ..tx, outputs: [changed, registration_commitment(terms)] }, terms)
}

test rejects_registration_missing_commitment() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  run_registration(Transaction { ..tx, outputs: [registration_successor()] }, terms)
}

test rejects_registration_wrong_custody() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let commitment = registration_commitment(terms)
  let changed = Output { ..commitment, value: assets.add(commitment.value, "", "", -1) }
  run_registration(Transaction { ..tx, outputs: [registration_successor(), changed] }, terms)
}

test rejects_registration_wrong_refund_owner() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let changed = CommitmentTerms { ..terms, funder: test_opener }
  run_registration(Transaction { ..tx, outputs: [registration_successor(), registration_commitment(changed)] }, terms)
}

test rejects_registration_wrong_initial_balance() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let commitment = registration_commitment(terms)
  let state = initial_commitment(test_policy, commitment_token_name(test_root_ref), terms)
  let data: Data = CommitmentState { ..state, balance: test_principal + 1 }
  let changed = Output { ..commitment, datum: InlineDatum(data) }
  run_registration(Transaction { ..tx, outputs: [registration_successor(), changed] }, terms)
}

test rejects_registration_wrong_commitment_address() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let commitment = registration_commitment(terms)
  let changed = Output { ..commitment, address: address.from_verification_key(test_funder) }
  run_registration(Transaction { ..tx, outputs: [registration_successor(), changed] }, terms)
}

test rejects_registration_duplicate_commitment() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let commitment = registration_commitment(terms)
  run_registration(Transaction { ..tx, outputs: [registration_successor(), commitment, commitment] }, terms)
}

test rejects_registration_spend_without_mint() fail {
  let tx = registration_tx(test_terms())
  run_registration_spend(Transaction { ..tx, mint: assets.zero })
}

test rejects_registration_spend_with_foreign_policy() fail {
  let tx = registration_tx(test_terms())
  let name = commitment_token_name(test_root_ref)
  run_registration_spend(Transaction { ..tx, mint: assets.from_asset(test_opener, name, 1) })
}

test rejects_registration_spend_fake_root() fail {
  let tx = registration_tx(test_terms())
  let root = registration_root_input()
  let fake = registration_commitment(test_terms())
  run_registration_spend(Transaction { ..tx, inputs: [Input { ..root, output: fake }] })
}

test rejects_registration_spend_wrong_identity() fail {
  let tx = registration_tx(test_terms())
  run_registration_spend(Transaction { ..tx, mint: assets.from_asset(test_policy, commitment_token_name(test_seed), 1) })
}

// El contador no depende de que el registro sea el primero.
// El siguiente UTxO raíz genera otro identificador de compromiso.
test accepts_second_registration_mint() {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let root = root_output()
  let state = initial_state()
  let before: Data = ProjectState { ..state, live_commitments: 1 }
  let after: Data = ProjectState { ..state, live_commitments: 2 }
  let next_ref = OutputReference { ..test_root_ref, output_index: 2 }
  let name = commitment_token_name(next_ref)
  let old_name = commitment_token_name(test_root_ref)
  let commitment = registration_commitment(terms)
  let new_datum: Data = initial_commitment(test_policy, name, terms)
  let new_commitment = Output {
    ..commitment,
    value: assets.from_lovelace(terms.principal + terms.technical_deposit)
      |> assets.add(test_policy, name, 1),
    datum: InlineDatum(new_datum),
  }
  and {
    name != old_name,
    run_registration(Transaction {
      ..tx,
      inputs: [Input { output_reference: next_ref, output: Output { ..root, datum: InlineDatum(before) } }],
      mint: assets.from_asset(test_policy, name, 1),
      outputs: [Output { ..root, datum: InlineDatum(after) }, new_commitment],
    }, terms),
  }
}

test rejects_registration_wrong_root_address() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let root = registration_root_input()
  let output = root.output
  let changed = Output { ..output, address: address.from_verification_key(test_opener) }
  run_registration(Transaction { ..tx, inputs: [Input { ..root, output: changed }] }, terms)
}

test rejects_registration_extra_asset_in_commitment() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let commitment = registration_commitment(terms)
  let changed = Output { ..commitment, value: assets.add(commitment.value, test_opener, "OTHER", 1) }
  run_registration(Transaction { ..tx, outputs: [registration_successor(), changed] }, terms)
}

test rejects_registration_nonzero_disbursement() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let commitment = registration_commitment(terms)
  let state = initial_commitment(test_policy, commitment_token_name(test_root_ref), terms)
  let data: Data = CommitmentState { ..state, disbursed: 1, balance: test_principal - 1 }
  let changed = Output { ..commitment, datum: InlineDatum(data) }
  run_registration(Transaction { ..tx, outputs: [registration_successor(), changed] }, terms)
}

test rejects_registration_nonzero_refund() fail {
  let terms = test_terms()
  let tx = registration_tx(terms)
  let commitment = registration_commitment(terms)
  let state = initial_commitment(test_policy, commitment_token_name(test_root_ref), terms)
  let data: Data = CommitmentState { ..state, refunded: 1, balance: test_principal - 1 }
  let changed = Output { ..commitment, datum: InlineDatum(data) }
  run_registration(Transaction { ..tx, outputs: [registration_successor(), changed] }, terms)
}
