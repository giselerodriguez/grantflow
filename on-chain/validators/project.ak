use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}

// Experimento 01: apertura autenticada de un proyecto.
// NO desplegar: todavía no existen transiciones de gasto ni recuperación.
// Perfil experimental 1: principal en ADA, sin compromisos al abrir.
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

pub type ProjectMintAction {
  OpenProject
}

// La identidad efectiva del proyecto es la política aplicada + PROJECT.
// El hash del acuerdo vincula bytes acordados; no demuestra su legitimidad.
validator project(
  seed: OutputReference,
  opener: VerificationKeyHash,
  agreement_hash: ByteArray,
) {
  mint(action: ProjectMintAction, policy_id: PolicyId, tx: Transaction) {
    let OpenProject = action
    // La semilla debe consumirse, no basta con referenciarla.
    expect list.any(tx.inputs, fn(input) { input.output_reference == seed })
    expect list.has(tx.extra_signatories, opener)

    // Únicamente se permite emitir una unidad de PROJECT bajo esta política.
    expect [Pair(name, amount)] = tx.mint
      |> assets.tokens(policy_id)
      |> dict.to_pairs()
    expect name == project_token_name && amount == 1

    // Una sola salida puede contener el token de identidad de este proyecto.
    expect [root] = list.filter(
      tx.outputs,
      fn(out) {
        assets.quantity_of(out.value, policy_id, project_token_name) != 0
      },
    )

    let deposit = assets.lovelace_of(root.value)
    let initial_state: Data = ProjectState {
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

  // Fallo cerrado hasta implementar las transiciones y recuperación.
  spend(
    _datum: Option<ProjectState>,
    _action: Data,
    _ref: OutputReference,
    _tx: Transaction,
  ) {
    fail
  }

  else(_) {
    fail
  }
}

// Datos sintéticos: las pruebas de handlers no sustituyen las del ledger.
const test_seed =
  OutputReference {
    transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
    output_index: 0,
  }

const test_opener = #"11111111111111111111111111111111111111111111111111111111"

const test_policy = #"22222222222222222222222222222222222222222222222222222222"

const test_agreement =
  #"3333333333333333333333333333333333333333333333333333333333333333"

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
  project.mint(
    test_seed,
    test_opener,
    test_agreement,
    OpenProject,
    test_policy,
    tx,
  )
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
  run_open(
    Transaction {
      ..tx,
      mint: assets.from_asset(test_policy, project_token_name, 2),
    },
  )
}

test rejects_wrong_token_name() fail {
  let tx = valid_tx()
  run_open(
    Transaction { ..tx, mint: assets.from_asset(test_policy, "OTHER", 1) },
  )
}

test rejects_additional_mint() fail {
  let tx = valid_tx()
  run_open(
    Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "OTHER", 1) },
  )
}

// El token no puede enviarse a una dirección controlada por una clave.
test rejects_wrong_address() fail {
  let tx = valid_tx()
  let root = root_output()
  let wrong = Output {
    ..root,
    address: address.from_verification_key(test_opener),
  }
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
  run_open(
    Transaction {
      ..tx,
      outputs: [Output { ..root, datum: InlineDatum(wrong_data) }],
    },
  )
}

test rejects_wrong_phase() fail {
  let tx = valid_tx()
  let root = root_output()
  let state = initial_state()
  let wrong_data: Data = ProjectState { ..state, phase: Closing }
  run_open(
    Transaction {
      ..tx,
      outputs: [Output { ..root, datum: InlineDatum(wrong_data) }],
    },
  )
}

test rejects_wrong_agreement() fail {
  let tx = valid_tx()
  let root = root_output()
  let state = initial_state()
  let wrong_data: Data = ProjectState { ..state, agreement_hash: "OTHER" }
  run_open(
    Transaction {
      ..tx,
      outputs: [Output { ..root, datum: InlineDatum(wrong_data) }],
    },
  )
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
  let wrong_data: Data = ProjectState {
    ..state,
    technical_deposit: test_deposit + 1,
  }
  run_open(
    Transaction {
      ..tx,
      outputs: [Output { ..root, datum: InlineDatum(wrong_data) }],
    },
  )
}

test rejects_extra_asset_in_root() fail {
  let tx = valid_tx()
  let root = root_output()
  let wrong = Output {
    ..root,
    value: assets.add(root.value, test_policy, "OTHER", 1),
  }
  run_open(Transaction { ..tx, outputs: [wrong] })
}

// Hasta implementar las transiciones, todo gasto debe fallar.
test rejects_spending_in_experiment() fail {
  project.spend(
    test_seed,
    test_opener,
    test_agreement,
    Some(initial_state()),
    "",
    test_seed,
    valid_tx(),
  )
}
