use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Mint, NoDatum, Output, OutputReference, Spend, Transaction, placeholder}
use grantflow/identity.{project_token_name}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy, test_seed}
use grantflow/types.{BeginClosing, BurnCommitment, Closed, Closing, ClosurePayment, CommitmentState, FinishClosing, FollowRetirement, Open, ProjectState, RetireCommitment}
use project

const root_ref = OutputReference {
  transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  output_index: 0,
}
const commitment_ref = OutputReference {
  transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  output_index: 1,
}
const funding_ref = OutputReference {
  transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  output_index: 2,
}
const other_ref = OutputReference {
  transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  output_index: 3,
}
const commitment_id = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const funder = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const sponsor = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"

fn closing_state(count: Int) -> ProjectState {
  let state = initial_state()
  ProjectState { ..state, phase: Closing, live_commitments: count }
}

fn exhausted() -> CommitmentState {
  CommitmentState {
    project_policy: test_policy,
    commitment_id,
    funder,
    commitment_agreement_hash: test_agreement,
    category: "EQUIPMENT",
    contributed: 100_000_000,
    disbursed: 70_000_000,
    refunded: 30_000_000,
    balance: 0,
    technical_deposit: test_deposit,
  }
}

fn root(state: ProjectState) -> Output {
  let original = root_output()
  let raw: Data = state
  Output { ..original, datum: InlineDatum(raw) }
}

fn commitment_output(state: CommitmentState) -> Output {
  let raw: Data = state
  Output {
    address: address.from_script(state.project_policy),
    value: assets.from_lovelace(state.balance + state.technical_deposit)
      |> assets.add(state.project_policy, state.commitment_id, 1),
    datum: InlineDatum(raw),
    reference_script: None,
  }
}

fn tag(state: CommitmentState) -> ClosurePayment {
  ClosurePayment {
    domain: "GRANTFLOW/DEPOSIT/V1",
    project_policy: state.project_policy,
    commitment_ref,
    commitment_id: state.commitment_id,
    amount: state.technical_deposit,
  }
}

fn payment(state: CommitmentState, supplement: Int) -> Output {
  let raw: Data = tag(state)
  Output {
    address: address.from_verification_key(state.funder),
    value: assets.from_lovelace(state.technical_deposit + supplement),
    datum: InlineDatum(raw),
    reference_script: None,
  }
}

fn funding(amount: Int) -> Output {
  Output {
    address: address.from_verification_key(sponsor),
    value: assets.from_lovelace(amount),
    datum: NoDatum,
    reference_script: None,
  }
}

fn valid_tx(state: ProjectState, before: CommitmentState, supplement: Int) -> Transaction {
  let action: Data = RetireCommitment(commitment_ref, supplement)
  let follower: Data = FollowRetirement(root_ref)
  let burn: Data = BurnCommitment(root_ref)
  Transaction {
    ..placeholder,
    inputs: [
      Input { output_reference: root_ref, output: root(state) },
      Input { output_reference: commitment_ref, output: commitment_output(before) },
      Input { output_reference: funding_ref, output: funding(10_000_000) },
    ],
    outputs: [
      root(ProjectState { ..state, live_commitments: state.live_commitments - 1 }),
      payment(before, supplement),
      funding(9_000_000 - supplement),
    ],
    mint: assets.from_asset(test_policy, before.commitment_id, -1),
    extra_signatories: [sponsor],
    redeemers: [Pair(Spend(root_ref), action), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)],
    fee: 1_000_000,
  }
}

fn run_anchor(tx: Transaction, state: ProjectState, supplement: Int) -> Bool {
  let raw: Data = state
  let action: Data = RetireCommitment(commitment_ref, supplement)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, root_ref, tx)
}

fn run_follower(tx: Transaction, before: CommitmentState, anchor: OutputReference) -> Bool {
  let raw: Data = before
  let action: Data = FollowRetirement(anchor)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, commitment_ref, tx)
}

fn run_burn(tx: Transaction, anchor: OutputReference) -> Bool {
  project.project.mint(test_seed, test_opener, test_agreement, BurnCommitment(anchor), test_policy, tx)
}

fn run_all(tx: Transaction, state: ProjectState, before: CommitmentState, supplement: Int) -> Bool {
  and {
    run_anchor(tx, state, supplement),
    run_follower(tx, before, root_ref),
    run_burn(tx, root_ref),
  }
}

test accepts_retirement_after_refund() {
  let state = closing_state(1)
  let before = exhausted()
  run_all(valid_tx(state, before, 0), state, before, 0)
}

test accepts_fully_disbursed_commitment() {
  let state = closing_state(3)
  let original = exhausted()
  let before = CommitmentState { ..original, disbursed: original.contributed, refunded: 0 }
  run_all(valid_tx(state, before, 0), state, before, 0)
}

test accepts_external_supplement() {
  let state = closing_state(1)
  let before = exhausted()
  run_all(valid_tx(state, before, 2_000_000), state, before, 2_000_000)
}

test accepts_reordered_outputs() {
  let state = closing_state(2)
  let before = exhausted()
  let tx = valid_tx(state, before, 0)
  expect [successor, paid, change] = tx.outputs
  run_all(Transaction { ..tx, outputs: [change, paid, successor] }, state, before, 0)
}

test rejects_open_root() fail {
  let closing = closing_state(1)
  let state = ProjectState { ..closing, phase: Open }
  run_anchor(valid_tx(state, exhausted(), 0), state, 0)
}

test rejects_closed_root() fail {
  let closing = closing_state(1)
  let state = ProjectState { ..closing, phase: Closed }
  run_anchor(valid_tx(state, exhausted(), 0), state, 0)
}

test rejects_zero_counter() fail {
  let state = closing_state(0)
  run_anchor(valid_tx(state, exhausted(), 0), state, 0)
}

test rejects_positive_balance() fail {
  let state = closing_state(1)
  let original = exhausted()
  let before = CommitmentState { ..original, refunded: 0, balance: original.refunded }
  run_anchor(valid_tx(state, before, 0), state, 0)
}

test rejects_invalid_accounting() fail {
  let state = closing_state(1)
  let original = exhausted()
  let before = CommitmentState { ..original, refunded: 0 }
  run_anchor(valid_tx(state, before, 0), state, 0)
}

test rejects_unchanged_counter() fail {
  let state = closing_state(2)
  let tx = valid_tx(state, exhausted(), 0)
  expect [_, paid, change] = tx.outputs
  run_anchor(Transaction { ..tx, outputs: [root(state), paid, change] }, state, 0)
}

test rejects_double_decrement() fail {
  let state = closing_state(2)
  let tx = valid_tx(state, exhausted(), 0)
  expect [_, paid, change] = tx.outputs
  run_anchor(Transaction { ..tx, outputs: [root(closing_state(0)), paid, change] }, state, 0)
}

test rejects_changed_root_agreement() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  let next = closing_state(0)
  expect [_, paid, change] = tx.outputs
  run_anchor(Transaction { ..tx, outputs: [root(ProjectState { ..next, agreement_hash: "OTHER" }), paid, change] }, state, 0)
}

test rejects_reduced_root_deposit() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  expect [successor, paid, change] = tx.outputs
  let altered = Output { ..successor, value: assets.from_lovelace(test_deposit - 1) |> assets.add(test_policy, project_token_name, 1) }
  run_anchor(Transaction { ..tx, outputs: [altered, paid, change] }, state, 0)
}

test rejects_missing_burn() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  run_anchor(Transaction { ..tx, mint: assets.zero }, state, 0)
}

test rejects_burn_of_root() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  run_anchor(Transaction { ..tx, mint: assets.from_asset(test_policy, project_token_name, -1) }, state, 0)
}

test rejects_extra_mint() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  run_anchor(Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "OTHER", 1) }, state, 0)
}

test rejects_commitment_successor() fail {
  let state = closing_state(1)
  let before = exhausted()
  let tx = valid_tx(state, before, 0)
  run_anchor(Transaction { ..tx, outputs: [commitment_output(before), ..tx.outputs] }, state, 0)
}

test rejects_missing_payment() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  expect [successor, _, change] = tx.outputs
  run_anchor(Transaction { ..tx, outputs: [successor, change] }, state, 0)
}

test rejects_wrong_payee() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  expect [successor, paid, change] = tx.outputs
  let altered = Output { ..paid, address: address.from_verification_key(sponsor) }
  run_anchor(Transaction { ..tx, outputs: [successor, altered, change] }, state, 0)
}

test rejects_deposit_underpayment() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  expect [successor, paid, change] = tx.outputs
  let altered = Output { ..paid, value: assets.from_lovelace(test_deposit - 1) }
  run_anchor(Transaction { ..tx, outputs: [successor, altered, change] }, state, 0)
}

test rejects_refund_tag_instead_of_deposit() fail {
  let state = closing_state(1)
  let before = exhausted()
  let tx = valid_tx(state, before, 0)
  expect [successor, paid, change] = tx.outputs
  let original = tag(before)
  let raw: Data = ClosurePayment { ..original, domain: "GRANTFLOW/REFUND/V1" }
  let altered = Output { ..paid, datum: InlineDatum(raw) }
  run_anchor(Transaction { ..tx, outputs: [successor, altered, change] }, state, 0)
}

test rejects_duplicate_payment_tag() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  expect [successor, paid, change] = tx.outputs
  run_anchor(Transaction { ..tx, outputs: [successor, paid, paid, change] }, state, 0)
}

test rejects_negative_supplement() fail {
  let state = closing_state(1)
  run_anchor(valid_tx(state, exhausted(), -1), state, -1)
}

test rejects_extra_protected_input() fail {
  let state = closing_state(1)
  let before = exhausted()
  let tx = valid_tx(state, before, 0)
  let extra = Input { output_reference: other_ref, output: commitment_output(before) }
  run_anchor(Transaction { ..tx, inputs: [extra, ..tx.inputs] }, state, 0)
}

test rejects_commitment_reference_only() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  expect [r, c, f] = tx.inputs
  run_anchor(Transaction { ..tx, inputs: [r, f], reference_inputs: [c] }, state, 0)
}

test rejects_wrong_follower_redeemer() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  let action: Data = RetireCommitment(commitment_ref, 0)
  let follower: Data = FollowRetirement(other_ref)
  let burn: Data = BurnCommitment(root_ref)
  run_anchor(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), action), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)] }, state, 0)
}

test rejects_wrong_mint_redeemer() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  let action: Data = RetireCommitment(commitment_ref, 0)
  let follower: Data = FollowRetirement(root_ref)
  let burn: Data = BurnCommitment(other_ref)
  run_anchor(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), action), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)] }, state, 0)
}

test rejects_follower_self_anchor() fail {
  let before = exhausted()
  run_follower(valid_tx(closing_state(1), before, 0), before, commitment_ref)
}

test rejects_follower_delegation_to_begin_closing() fail {
  let before = exhausted()
  let tx = valid_tx(closing_state(1), before, 0)
  let wrong: Data = BeginClosing
  let follower: Data = FollowRetirement(root_ref)
  let burn: Data = BurnCommitment(root_ref)
  run_follower(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), wrong), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)] }, before, root_ref)
}

test rejects_mint_without_consumed_anchor() fail {
  let tx = valid_tx(closing_state(1), exhausted(), 0)
  expect [r, c, f] = tx.inputs
  run_burn(Transaction { ..tx, inputs: [c, f], reference_inputs: [r] }, root_ref)
}

test rejects_mint_delegation_to_follower() fail {
  let tx = valid_tx(closing_state(1), exhausted(), 0)
  let wrong: Data = FollowRetirement(commitment_ref)
  let follower: Data = FollowRetirement(root_ref)
  let burn: Data = BurnCommitment(root_ref)
  run_burn(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), wrong), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)] }, root_ref)
}

test rejects_mint_for_wrong_token() fail {
  let tx = valid_tx(closing_state(1), exhausted(), 0)
  run_burn(Transaction { ..tx, mint: assets.from_asset(test_policy, project_token_name, -1) }, root_ref)
}

test rejects_mint_when_anchor_targets_other_input() fail {
  let tx = valid_tx(closing_state(1), exhausted(), 0)
  let action: Data = RetireCommitment(funding_ref, 0)
  let follower: Data = FollowRetirement(root_ref)
  let burn: Data = BurnCommitment(root_ref)
  run_burn(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), action), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)] }, root_ref)
}

test rejects_fake_root_for_mint() fail {
  let tx = valid_tx(closing_state(1), exhausted(), 0)
  expect [r, c, f] = tx.inputs
  let fake = Output { ..r.output, value: assets.from_lovelace(test_deposit) }
  run_burn(Transaction { ..tx, inputs: [Input { ..r, output: fake }, c, f] }, root_ref)
}

test rejects_fake_commitment_for_follower() fail {
  let before = exhausted()
  let tx = valid_tx(closing_state(1), before, 0)
  expect [r, c, f] = tx.inputs
  let fake = Output { ..c.output, value: assets.from_lovelace(test_deposit) }
  run_follower(Transaction { ..tx, inputs: [r, Input { ..c, output: fake }, f] }, before, root_ref)
}

test rejects_follower_not_named_by_anchor() fail {
  let before = exhausted()
  let tx = valid_tx(closing_state(1), before, 0)
  let action: Data = RetireCommitment(other_ref, 0)
  let follower: Data = FollowRetirement(root_ref)
  let burn: Data = BurnCommitment(root_ref)
  run_follower(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), action), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)] }, before, root_ref)
}

test rejects_missing_mint_purpose() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  let action: Data = RetireCommitment(commitment_ref, 0)
  let follower: Data = FollowRetirement(root_ref)
  run_anchor(Transaction { ..tx, redeemers: [Pair(Spend(root_ref), action), Pair(Spend(commitment_ref), follower)] }, state, 0)
}

test rejects_foreign_policy_mint() fail {
  let state = closing_state(1)
  let tx = valid_tx(state, exhausted(), 0)
  run_anchor(Transaction { ..tx, mint: assets.add(tx.mint, sponsor, "OTHER", 1) }, state, 0)
}

test accepts_finish_after_last_actual_retirement() {
  let state = closing_state(1)
  let before = exhausted()
  let retirement_tx = valid_tx(state, before, 0)
  expect True = run_all(retirement_tx, state, before, 0)
  expect [successor, _, change] = retirement_tx.outputs
  expect InlineDatum(raw) = successor.datum
  expect next: ProjectState = raw
  expect True = next.live_commitments == 0
  // Referencias de una transacción sintética distinta de la anterior.
  let next_ref = OutputReference { transaction_id: #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", output_index: 0 }
  let next_funding_ref = OutputReference { ..next_ref, output_index: 2 }
  let action: Data = FinishClosing
  let tx = Transaction {
    ..placeholder,
    inputs: [Input { output_reference: next_ref, output: successor }, Input { output_reference: next_funding_ref, output: change }],
    outputs: [root(ProjectState { ..next, phase: Closed }), funding(8_000_000)],
    extra_signatories: [sponsor],
    redeemers: [Pair(Spend(next_ref), action)],
    fee: 1_000_000,
  }
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, next_ref, tx)
}
