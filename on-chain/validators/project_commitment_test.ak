use cardano/address
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}
use grantflow/commitment.{initial_commitment}
use grantflow/identity.{commitment_token_name}
use grantflow/tests/fixtures.{
  initial_state, root_output, test_agreement, test_deposit, test_opener,
  test_policy, test_seed,
}
use grantflow/types.{
  Closing, CommitmentState, CommitmentTerms, ProjectState, RegisterCommitment,
  RegisterCommitmentState,
}
use project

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
  project.project.mint(test_seed, test_opener, test_agreement, RegisterCommitment(terms), test_policy, tx)
}

fn run_registration_spend(tx: Transaction) -> Bool {
  let action: Data = RegisterCommitmentState
  let raw: Data = initial_state()
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, test_root_ref, tx)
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
