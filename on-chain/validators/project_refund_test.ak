use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, NoDatum, Output, OutputReference, Spend, Transaction, placeholder}
use grantflow/identity.{project_token_name}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy, test_seed}
use grantflow/types.{BeginClosing, Closed, Closing, ClosurePayment, CommitmentState, Open, ProjectPhase, ProjectState, Refund}
use project

const commitment_ref = OutputReference {
  transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  output_index: 0,
}
const root_ref = OutputReference {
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

fn commitment() -> CommitmentState {
  CommitmentState {
    project_policy: test_policy,
    commitment_id,
    funder,
    commitment_agreement_hash: test_agreement,
    category: "EQUIPMENT",
    contributed: 100_000_000,
    disbursed: 70_000_000,
    refunded: 0,
    balance: 30_000_000,
    technical_deposit: test_deposit,
  }
}

fn root_input(phase: ProjectPhase, count: Int) -> Input {
  let original = root_output()
  let initial = initial_state()
  let raw: Data = ProjectState { ..initial, phase, live_commitments: count }
  Input {
    output_reference: root_ref,
    output: Output { ..original, datum: InlineDatum(raw) },
  }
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

fn after_refund(before: CommitmentState) -> CommitmentState {
  CommitmentState { ..before, refunded: before.refunded + before.balance, balance: 0 }
}

fn payment_tag(before: CommitmentState) -> ClosurePayment {
  ClosurePayment {
    domain: "GRANTFLOW/REFUND/V1",
    project_policy: before.project_policy,
    commitment_ref,
    commitment_id: before.commitment_id,
    amount: before.balance,
  }
}

fn payment_output(before: CommitmentState, supplement: Int) -> Output {
  let tag: Data = payment_tag(before)
  Output {
    address: address.from_verification_key(before.funder),
    value: assets.from_lovelace(before.balance + supplement),
    datum: InlineDatum(tag),
    reference_script: None,
  }
}

fn funding_output(amount: Int) -> Output {
  Output {
    address: address.from_verification_key(sponsor),
    value: assets.from_lovelace(amount),
    datum: NoDatum,
    reference_script: None,
  }
}

// Contexto conservativo: el tercero paga suplemento y fee; no se firma
// con el financiador ni con la autoridad de cierre.
fn valid_tx(before: CommitmentState, supplement: Int) -> Transaction {
  let action: Data = Refund(supplement)
  Transaction {
    ..placeholder,
    inputs: [
      Input { output_reference: commitment_ref, output: commitment_output(before) },
      Input { output_reference: funding_ref, output: funding_output(10_000_000) },
    ],
    reference_inputs: [root_input(Closing, 1)],
    outputs: [
      commitment_output(after_refund(before)),
      payment_output(before, supplement),
      funding_output(9_000_000 - supplement),
    ],
    extra_signatories: [sponsor],
    redeemers: [Pair(Spend(commitment_ref), action)],
    fee: 1_000_000,
  }
}

fn run_refund(tx: Transaction, before: CommitmentState, supplement: Int) -> Bool {
  let raw: Data = before
  let action: Data = Refund(supplement)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, commitment_ref, tx)
}

test accepts_refund_by_third_party() {
  let before = commitment()
  run_refund(valid_tx(before, 0), before, 0)
}

test accepts_full_undisbursed_principal() {
  let initial = commitment()
  let before = CommitmentState { ..initial, disbursed: 0, balance: initial.contributed }
  run_refund(valid_tx(before, 0), before, 0)
}

test accepts_small_balance_with_external_supplement() {
  let initial = commitment()
  let before = CommitmentState { ..initial, disbursed: initial.contributed - 1, balance: 1 }
  run_refund(valid_tx(before, 2_000_000), before, 2_000_000)
}

test accepts_reordered_outputs_and_multiple_live_commitments() {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  run_refund(Transaction { ..tx, outputs: [change, payment, successor], reference_inputs: [root_input(Closing, 7)] }, before, 0)
}

test rejects_open_root() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  run_refund(Transaction { ..tx, reference_inputs: [root_input(Open, 1)] }, before, 0)
}

test rejects_closed_root() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  run_refund(Transaction { ..tx, reference_inputs: [root_input(Closed, 0)] }, before, 0)
}

test rejects_zero_live_counter() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  run_refund(Transaction { ..tx, reference_inputs: [root_input(Closing, 0)] }, before, 0)
}

test rejects_missing_root() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  run_refund(Transaction { ..tx, reference_inputs: [] }, before, 0)
}

test rejects_duplicate_root() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  let root = root_input(Closing, 1)
  run_refund(Transaction { ..tx, reference_inputs: [root, Input { ..root, output_reference: other_ref }] }, before, 0)
}

test rejects_foreign_root() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  let root = root_input(Closing, 1)
  let original = root.output
  let foreign = Output { ..original, address: address.from_script(sponsor), value: assets.from_lovelace(test_deposit) |> assets.add(sponsor, project_token_name, 1) }
  run_refund(Transaction { ..tx, reference_inputs: [Input { ..root, output: foreign }] }, before, 0)
}

test rejects_root_with_wrong_agreement() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  let root = root_input(Closing, 1)
  let original = root.output
  let initial = initial_state()
  let raw: Data = ProjectState { ..initial, phase: Closing, live_commitments: 1, agreement_hash: "OTHER" }
  let changed = Output { ..original, datum: InlineDatum(raw) }
  run_refund(Transaction { ..tx, reference_inputs: [Input { ..root, output: changed }] }, before, 0)
}

test rejects_fake_commitment_without_token() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [input, funding] = tx.inputs
  let original = input.output
  let fake = Output { ..original, value: assets.from_lovelace(before.balance + before.technical_deposit) }
  run_refund(Transaction { ..tx, inputs: [Input { ..input, output: fake }, funding] }, before, 0)
}

test rejects_exhausted_commitment_replay() fail {
  let before = after_refund(commitment())
  run_refund(valid_tx(before, 2_000_000), before, 2_000_000)
}

test rejects_negative_supplement() fail {
  let before = commitment()
  run_refund(valid_tx(before, -1), before, -1)
}

test rejects_underpayment() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let changed = Output { ..payment, value: assets.from_lovelace(before.balance - 1) }
  run_refund(Transaction { ..tx, outputs: [successor, changed, change] }, before, 0)
}

test rejects_missing_supplement() fail {
  let before = commitment()
  let tx = valid_tx(before, 2_000_000)
  expect [successor, _, change] = tx.outputs
  run_refund(Transaction { ..tx, outputs: [successor, payment_output(before, 0), change] }, before, 2_000_000)
}

test rejects_wrong_recipient() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let changed = Output { ..payment, address: address.from_verification_key(sponsor) }
  run_refund(Transaction { ..tx, outputs: [successor, changed, change] }, before, 0)
}

test rejects_changed_stake_credential() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let changed = Output { ..payment, address: address.with_delegation_key(payment.address, sponsor) }
  run_refund(Transaction { ..tx, outputs: [successor, changed, change] }, before, 0)
}

test rejects_payment_reference_script() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let changed = Output { ..payment, reference_script: Some(sponsor) }
  run_refund(Transaction { ..tx, outputs: [successor, changed, change] }, before, 0)
}

test rejects_payment_with_extra_asset() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let changed = Output { ..payment, value: assets.add(payment.value, sponsor, "EXTRA", 1) }
  run_refund(Transaction { ..tx, outputs: [successor, changed, change] }, before, 0)
}

test rejects_duplicate_payment() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  run_refund(Transaction { ..tx, outputs: [successor, payment, payment, change] }, before, 0)
}

test rejects_wrong_payment_ref() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let tag = payment_tag(before)
  let raw: Data = ClosurePayment { ..tag, commitment_ref: other_ref }
  run_refund(Transaction { ..tx, outputs: [successor, Output { ..payment, datum: InlineDatum(raw) }, change] }, before, 0)
}

test rejects_wrong_tag_amount() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let tag = payment_tag(before)
  let raw: Data = ClosurePayment { ..tag, amount: before.balance - 1 }
  run_refund(Transaction { ..tx, outputs: [successor, Output { ..payment, datum: InlineDatum(raw) }, change] }, before, 0)
}

test rejects_second_tag_for_same_input() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let tag = payment_tag(before)
  let raw: Data = ClosurePayment { ..tag, domain: "GRANTFLOW/DEPOSIT/V1" }
  run_refund(Transaction { ..tx, outputs: [successor, payment, Output { ..change, datum: InlineDatum(raw) }] }, before, 0)
}

test rejects_modified_successor_funder() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [_, payment, change] = tx.outputs
  let after = after_refund(before)
  let changed = commitment_output(CommitmentState { ..after, funder: sponsor })
  run_refund(Transaction { ..tx, outputs: [changed, payment, change] }, before, 0)
}

test rejects_modified_successor_accounting() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [_, payment, change] = tx.outputs
  let after = after_refund(before)
  let changed = commitment_output(CommitmentState { ..after, refunded: after.refunded - 1, disbursed: after.disbursed + 1 })
  run_refund(Transaction { ..tx, outputs: [changed, payment, change] }, before, 0)
}

test rejects_reduced_technical_deposit() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [_, payment, change] = tx.outputs
  let after = after_refund(before)
  let changed = commitment_output(CommitmentState { ..after, technical_deposit: test_deposit - 1 })
  run_refund(Transaction { ..tx, outputs: [changed, payment, change] }, before, 0)
}

test rejects_missing_successor() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [_, payment, change] = tx.outputs
  run_refund(Transaction { ..tx, outputs: [payment, change] }, before, 0)
}

test rejects_extra_protected_input() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [input, funding] = tx.inputs
  run_refund(Transaction { ..tx, inputs: [input, funding, Input { ..input, output_reference: other_ref }] }, before, 0)
}

test rejects_extra_policy_output() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let changed = Output { ..change, value: assets.add(change.value, test_policy, "EXTRA", 1) }
  run_refund(Transaction { ..tx, outputs: [successor, payment, changed] }, before, 0)
}

test rejects_mint_or_burn() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  run_refund(Transaction { ..tx, mint: assets.from_asset(test_policy, commitment_id, -1) }, before, 0)
}

test rejects_wrong_redeemer() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  let action: Data = BeginClosing
  run_refund(Transaction { ..tx, redeemers: [Pair(Spend(commitment_ref), action)] }, before, 0)
}

test rejects_consumed_root_instead_of_reference() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [input, funding] = tx.inputs
  run_refund(Transaction {
    ..tx,
    inputs: [input, funding, root_input(Closing, 1)],
    reference_inputs: [],
  }, before, 0)
}

test rejects_payment_without_inline_tag() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let changed = Output { ..payment, datum: NoDatum }
  run_refund(Transaction { ..tx, outputs: [successor, changed, change] }, before, 0)
}

test rejects_wrong_payment_policy() fail {
  let before = commitment()
  let tx = valid_tx(before, 0)
  expect [successor, payment, change] = tx.outputs
  let tag = payment_tag(before)
  let raw: Data = ClosurePayment { ..tag, project_policy: sponsor }
  let changed = Output { ..payment, datum: InlineDatum(raw) }
  run_refund(Transaction { ..tx, outputs: [successor, changed, change] }, before, 0)
}
