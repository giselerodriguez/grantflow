use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Output, OutputReference}
use grantflow/identity.{project_token_name}
use grantflow/types.{Open, ProjectState}

// Datos sintéticos: las pruebas de handlers no sustituyen las del ledger.
pub const test_seed = OutputReference {
  transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
  output_index: 0,
}

pub const test_opener = #"11111111111111111111111111111111111111111111111111111111"
pub const test_policy = #"22222222222222222222222222222222222222222222222222222222"
pub const test_agreement = #"3333333333333333333333333333333333333333333333333333333333333333"
pub const test_deposit = 2_000_000

pub fn initial_state() -> ProjectState {
  ProjectState {
    profile_version: 1,
    agreement_hash: test_agreement,
    phase: Open,
    live_commitments: 0,
    technical_deposit: test_deposit,
  }
}

pub fn root_output() -> Output {
  let datum: Data = initial_state()
  Output {
    address: address.from_script(test_policy),
    value: assets.from_lovelace(test_deposit)
      |> assets.add(test_policy, project_token_name, 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}
