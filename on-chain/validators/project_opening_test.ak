use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, NoDatum, Output, Transaction, placeholder}
use grantflow/identity.{project_token_name}
use grantflow/tests/fixtures.{
  initial_state, root_output, test_agreement, test_deposit, test_opener,
  test_policy, test_seed,
}
use grantflow/types.{Closing, OpenProject, ProjectState}
use project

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
  project.project.mint(test_seed, test_opener, test_agreement, OpenProject, test_policy, tx)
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
  project.project.spend(test_seed, test_opener, test_agreement, Some(initial_state()), "", test_seed, valid_tx())
}
