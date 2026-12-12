use cardano/address
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, Mint, NoDatum, Output, OutputReference, Spend, Transaction,
  placeholder,
}
use grantflow/identity.{project_token_name, registry_token_name}
use grantflow/tests/fixtures.{
  initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy,
  test_seed,
}
use grantflow/types.{BeginClosing, Closed, Closing, FinishClosing, Open, ProjectState, RegisterCommitmentState}
use project

const root_ref = OutputReference {
  transaction_id: #"4444444444444444444444444444444444444444444444444444444444444444",
  output_index: 0,
}

const funding_ref = OutputReference {
  transaction_id: #"4444444444444444444444444444444444444444444444444444444444444444",
  output_index: 1,
}

const other_key = #"55555555555555555555555555555555555555555555555555555555"

fn closing_state() -> ProjectState {
  let state = initial_state()
  ProjectState { ..state, phase: Closing }
}

fn root_with_state(state: ProjectState) -> Output {
  let root = root_output()
  let raw: Data = state
  Output { ..root, datum: InlineDatum(raw) }
}

fn root_input(state: ProjectState) -> Input {
  Input { output_reference: root_ref, output: root_with_state(state) }
}

fn funding_input() -> Input {
  Input {
    output_reference: funding_ref,
    output: Output {
      address: address.from_verification_key(other_key),
      value: assets.from_lovelace(10_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }
}

fn closed_output(state: ProjectState) -> Output {
  root_with_state(ProjectState { ..state, phase: Closed })
}

fn valid_tx(state: ProjectState) -> Transaction {
  let action: Data = FinishClosing
  let funding = funding_input()
  let funding_output = funding.output
  let change = Output { ..funding_output, value: assets.from_lovelace(9_000_000) }
  Transaction {
    ..placeholder,
    inputs: [root_input(state), funding],
    outputs: [closed_output(state), change],
    extra_signatories: [other_key],
    redeemers: [Pair(Spend(root_ref), action)],
    fee: 1_000_000,
  }
}

fn run_finish(tx: Transaction, state: ProjectState) -> Bool {
  let raw: Data = state
  let action: Data = FinishClosing
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, root_ref, tx)
}

test accepts_empty_project_with_opener() {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, extra_signatories: [test_opener, other_key] }, state)
}

test rejects_live_commitments() fail {
  let initial = closing_state()
  let state = ProjectState { ..initial, live_commitments: 7 }
  run_finish(valid_tx(state), state)
}

test accepts_reordered_outputs() {
  let state = closing_state()
  let tx = valid_tx(state)
  expect [root, change] = tx.outputs
  run_finish(Transaction { ..tx, outputs: [change, root] }, state)
}

test accepts_without_opener() {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, extra_signatories: [other_key] }, state)
}

test rejects_open_project() fail {
  let initial = closing_state()
  let state = ProjectState { ..initial, phase: Open }
  run_finish(valid_tx(state), state)
}

test rejects_closed_project() fail {
  let initial = closing_state()
  let state = ProjectState { ..initial, phase: Closed }
  run_finish(valid_tx(state), state)
}

test rejects_negative_counter() fail {
  let initial = closing_state()
  let state = ProjectState { ..initial, live_commitments: -1 }
  run_finish(valid_tx(state), state)
}

test rejects_wrong_agreement() fail {
  let initial = closing_state()
  let state = ProjectState { ..initial, agreement_hash: "OTHER" }
  run_finish(valid_tx(state), state)
}

test rejects_wrong_profile() fail {
  let initial = closing_state()
  let state = ProjectState { ..initial, profile_version: 2 }
  run_finish(valid_tx(state), state)
}

test rejects_fake_root_token() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let root = root_input(state)
  let original = root.output
  let fake = Output { ..original, value: assets.from_lovelace(test_deposit) }
  run_finish(Transaction { ..tx, inputs: [Input { ..root, output: fake }, funding_input()] }, state)
}

test rejects_mismatched_input_datum() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let other = ProjectState { ..state, live_commitments: 1 }
  run_finish(Transaction { ..tx, inputs: [root_input(other), funding_input()] }, state)
}

test rejects_root_only_as_reference() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, inputs: [funding_input()], reference_inputs: [root_input(state)] }, state)
}

test rejects_extra_script_input() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let funding = funding_input()
  let original = funding.output
  let extra = Output { ..original, address: address.from_script(other_key) }
  run_finish(Transaction { ..tx, inputs: [root_input(state), Input { ..funding, output: extra }] }, state)
}

test rejects_extra_policy_input() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let funding = funding_input()
  let original = funding.output
  let extra = Output { ..original, value: assets.add(original.value, test_policy, registry_token_name, 1) }
  run_finish(Transaction { ..tx, inputs: [root_input(state), Input { ..funding, output: extra }] }, state)
}

test rejects_mint_under_other_policy() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, mint: assets.from_asset(other_key, "OTHER", 1) }, state)
}

test rejects_burn_under_own_policy() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, mint: assets.from_asset(test_policy, project_token_name, -1) }, state)
}

test rejects_missing_redeemer() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, redeemers: [] }, state)
}

test rejects_wrong_redeemer() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let wrong: Data = RegisterCommitmentState
  run_finish(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), wrong)] }, state)
}

test rejects_extra_redeemer() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let action: Data = FinishClosing
  run_finish(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), action), Pair(Mint(other_key), action)] }, state)
}

test rejects_missing_successor() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, outputs: [] }, state)
}

test rejects_duplicate_successor() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let root = closed_output(state)
  run_finish(Transaction { ..tx, outputs: [root, root] }, state)
}

test rejects_unchanged_phase() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, outputs: [root_with_state(state)] }, state)
}

test rejects_reopening() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, outputs: [root_with_state(ProjectState { ..state, phase: Open })] }, state)
}

test rejects_changed_counter() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, outputs: [closed_output(ProjectState { ..state, live_commitments: 1 })] }, state)
}

test rejects_changed_agreement() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  run_finish(Transaction { ..tx, outputs: [closed_output(ProjectState { ..state, agreement_hash: "OTHER" })] }, state)
}

test rejects_reduced_deposit() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let root = closed_output(state)
  let changed = Output { ..root, value: assets.from_lovelace(test_deposit - 1)
    |> assets.add(test_policy, project_token_name, 1) }
  run_finish(Transaction { ..tx, outputs: [changed] }, state)
}

test rejects_changed_address() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let root = closed_output(state)
  let changed = Output { ..root, address: address.from_verification_key(test_opener) }
  run_finish(Transaction { ..tx, outputs: [changed] }, state)
}

test rejects_changed_stake_credential() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let root = closed_output(state)
  let changed = Output { ..root, address: address.with_delegation_key(root.address, other_key) }
  run_finish(Transaction { ..tx, outputs: [changed] }, state)
}

test rejects_successor_reference_script() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let root = closed_output(state)
  let changed = Output { ..root, reference_script: Some(other_key) }
  run_finish(Transaction { ..tx, outputs: [changed] }, state)
}

test rejects_extra_policy_output() fail {
  let state = closing_state()
  let tx = valid_tx(state)
  let funding = funding_input()
  let original = funding.output
  let extra = Output { ..original, value: assets.add(original.value, test_policy, registry_token_name, 1) }
  run_finish(Transaction { ..tx, outputs: [closed_output(state), extra] }, state)
}

test accepts_begin_then_finish_on_actual_successor() {
  let state = initial_state()
  let raw: Data = state
  let begin: Data = BeginClosing
  let tx = valid_tx(state)
  expect [_, change] = tx.outputs
  let closing = closing_state()
  let begin_tx = Transaction {
    ..tx,
    outputs: [root_with_state(closing), change],
    extra_signatories: [test_opener, other_key],
    redeemers: [Pair(Spend(root_ref), begin)],
  }
  expect True = project.project.spend(test_seed, test_opener, test_agreement, Some(raw), begin, root_ref, begin_tx)
  expect [successor, next_funding] = begin_tx.outputs
  let next_ref = OutputReference { transaction_id: #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", output_index: 0 }
  let next_funding_ref = OutputReference { ..next_ref, output_index: 1 }
  let finish: Data = FinishClosing
  let closing_raw: Data = closing
  let finish_tx = Transaction {
    ..placeholder,
    inputs: [Input { output_reference: next_ref, output: successor }, Input { output_reference: next_funding_ref, output: next_funding }],
    outputs: [closed_output(closing), Output { ..next_funding, value: assets.from_lovelace(8_000_000) }],
    extra_signatories: [other_key],
    redeemers: [Pair(Spend(next_ref), finish)],
    fee: 1_000_000,
  }
  project.project.spend(test_seed, test_opener, test_agreement, Some(closing_raw), finish, next_ref, finish_tx)
}
