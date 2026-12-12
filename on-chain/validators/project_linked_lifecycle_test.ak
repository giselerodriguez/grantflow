use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Mint, NoDatum, Output, OutputReference, Spend, Transaction, placeholder}
use grantflow/agreement.{initial_agreement}
use grantflow/identity.{agreement_token_name, linked_commitment_token_name}
use grantflow/linked_commitment.{initial_linked_commitment}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy, test_seed}
use grantflow/types.{AgreementBudget, AgreementState, AgreementTerms, BurnLinkedCommitment, CategoryBudget, Closed, Closing, FinishClosing, FollowLinkedRetirement, LinkedCommitmentState, LinkedCommitmentTerms, LinkedRetirementPayment, NeedBudget, ProjectState, RegisterCommitmentState, RegisterLinkedCommitment, RegisterLinkedCommitmentState, RetireLinkedCommitment}
use project

const root_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 0 }
const agreement_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 1 }
const commitment_ref = OutputReference { transaction_id: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", output_index: 0 }
const next_root_ref = OutputReference { transaction_id: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", output_index: 1 }
const funding_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 2 }
const funder = #"55555555555555555555555555555555555555555555555555555555"
const sponsor = #"66666666666666666666666666666666666666666666666666666666"
const need_key = #"1111111111111111111111111111111111111111111111111111111111111111"

fn agreement() -> AgreementState {
  initial_agreement(test_policy, AgreementTerms { funder, agreement_reference: "COOP-001", terms_hash: test_agreement,
    allowed_categories: ["EQUIP"], budget: AgreementBudget { total_limit: 100_000_000, spent: 0,
      categories: [CategoryBudget { category: "EQUIP", limit: 100_000_000, spent: 0 }],
      needs: [NeedBudget { obligation_key: need_key, category: "EQUIP", limit: 100_000_000, spent: 0 }] },
    registry_deposit: test_deposit, technical_deposit: test_deposit })
}

fn spent_agreement() -> AgreementState {
  let a = agreement()
  let b = a.budget
  expect [c] = b.categories
  expect [n] = b.needs
  AgreementState { ..a, budget: AgreementBudget { ..b, spent: 70_000_000,
    categories: [CategoryBudget { ..c, spent: 70_000_000 }], needs: [NeedBudget { ..n, spent: 70_000_000 }] } }
}

fn terms() -> LinkedCommitmentTerms {
  LinkedCommitmentTerms { agreement_ref, principal: 100_000_000, technical_deposit: test_deposit }
}

fn root(state: ProjectState) -> Output {
  let original = root_output()
  let raw: Data = state
  Output { ..original, datum: InlineDatum(raw) }
}

fn state_output(raw: Data, name: ByteArray, ada: Int) -> Output {
  Output { address: address.from_script(test_policy), value: assets.from_lovelace(ada) |> assets.add(test_policy, name, 1), datum: InlineDatum(raw), reference_script: None }
}

fn a_output(a: AgreementState) -> Output {
  let raw: Data = a
  state_output(raw, agreement_token_name(a.agreement_id), a.technical_deposit)
}

fn c_output(c: LinkedCommitmentState) -> Output {
  let raw: Data = c
  state_output(raw, c.commitment_id, c.balance + c.technical_deposit)
}

fn funding(amount: Int) -> Output {
  Output { address: address.from_verification_key(sponsor), value: assets.from_lovelace(amount), datum: NoDatum, reference_script: None }
}

fn registration(state: ProjectState, a: AgreementState, t: LinkedCommitmentTerms, ref: OutputReference) -> Transaction {
  let mint: Data = RegisterLinkedCommitment(t)
  let spend: Data = RegisterLinkedCommitmentState
  Transaction { ..placeholder,
    inputs: [Input { output_reference: ref, output: root(state) }, Input { output_reference: funding_ref, output: funding(t.principal + t.technical_deposit + 1_000_000) }],
    reference_inputs: [Input { output_reference: agreement_ref, output: a_output(a) }],
    outputs: [root(ProjectState { ..state, live_commitments: state.live_commitments + 1 }), c_output(initial_linked_commitment(a, ref, t.principal, t.technical_deposit))],
    extra_signatories: [test_opener, a.funder, sponsor],
    mint: assets.from_asset(test_policy, linked_commitment_token_name(ref), 1),
    redeemers: [Pair(Spend(ref), spend), Pair(Mint(test_policy), mint)], fee: 1_000_000 }
}

fn mint_registration(tx: Transaction, t: LinkedCommitmentTerms) -> Bool {
  project.project.mint(test_seed, test_opener, test_agreement, RegisterLinkedCommitment(t), test_policy, tx)
}
fn spend_registration(tx: Transaction, state: ProjectState, ref: OutputReference) -> Bool {
  let raw: Data = state
  let action: Data = RegisterLinkedCommitmentState
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, ref, tx)
}

fn closing(count: Int) -> ProjectState {
  let state = initial_state()
  ProjectState { ..state, phase: Closing, live_commitments: count }
}
fn partial() -> LinkedCommitmentState {
  let before = initial_linked_commitment(agreement(), root_ref, 100_000_000, test_deposit)
  LinkedCommitmentState { ..before, disbursed: 70_000_000, balance: 30_000_000 }
}
fn payment(c: LinkedCommitmentState, supplement: Int) -> Output {
  let raw: Data = LinkedRetirementPayment { domain: "GRANTFLOW/LINKED-RETIREMENT/V1", project_policy: test_policy,
    commitment_ref, commitment_id: c.commitment_id, principal: c.balance, technical_deposit: c.technical_deposit }
  Output { address: address.from_verification_key(c.funder), value: assets.from_lovelace(c.balance + c.technical_deposit + supplement), datum: InlineDatum(raw), reference_script: None }
}
fn retirement(state: ProjectState, c: LinkedCommitmentState, supplement: Int) -> Transaction {
  let anchor: Data = RetireLinkedCommitment(commitment_ref, supplement)
  let follower: Data = FollowLinkedRetirement(next_root_ref)
  let burn: Data = BurnLinkedCommitment(next_root_ref)
  Transaction { ..placeholder,
    inputs: [Input { output_reference: next_root_ref, output: root(state) }, Input { output_reference: commitment_ref, output: c_output(c) }, Input { output_reference: funding_ref, output: funding(10_000_000) }],
    outputs: [root(ProjectState { ..state, live_commitments: state.live_commitments - 1 }), payment(c, supplement), funding(9_000_000 - supplement)],
    mint: assets.from_asset(test_policy, c.commitment_id, -1), extra_signatories: [sponsor],
    redeemers: [Pair(Spend(next_root_ref), anchor), Pair(Spend(commitment_ref), follower), Pair(Mint(test_policy), burn)], fee: 1_000_000 }
}
fn retire_anchor(tx: Transaction, state: ProjectState, supplement: Int) -> Bool {
  let raw: Data = state
  let action: Data = RetireLinkedCommitment(commitment_ref, supplement)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, next_root_ref, tx)
}
fn retire_follower(tx: Transaction, c: LinkedCommitmentState) -> Bool {
  let raw: Data = c
  let action: Data = FollowLinkedRetirement(next_root_ref)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, commitment_ref, tx)
}
fn retire_burn(tx: Transaction) -> Bool {
  project.project.mint(test_seed, test_opener, test_agreement, BurnLinkedCommitment(next_root_ref), test_policy, tx)
}
fn retire_all(tx: Transaction, state: ProjectState, c: LinkedCommitmentState, supplement: Int) -> Bool {
  retire_anchor(tx, state, supplement) && retire_follower(tx, c) && retire_burn(tx)
}

test accepts_registration() {
  let state = initial_state()
  let t = terms()
  let tx = registration(state, agreement(), t, root_ref)
  mint_registration(tx, t) && spend_registration(tx, state, root_ref)
}
test accepts_new_deposit_without_resetting_spent_agreement() {
  let original = initial_state()
  let state = ProjectState { ..original, live_commitments: 1 }
  let t = terms()
  let a = spent_agreement()
  let tx = registration(state, a, t, next_root_ref)
  let before = initial_linked_commitment(a, root_ref, t.principal, t.technical_deposit)
  let after = initial_linked_commitment(a, next_root_ref, t.principal, t.technical_deposit)
  mint_registration(tx, t) && spend_registration(tx, state, next_root_ref) && before.commitment_id != after.commitment_id && before.agreement_id == after.agreement_id && a.budget.spent == 70_000_000
}
test rejects_registration_without_funder() fail {
  let t = terms()
  let tx = registration(initial_state(), agreement(), t, root_ref)
  mint_registration(Transaction { ..tx, extra_signatories: [test_opener] }, t)
}
test rejects_registration_without_opener() fail {
  let t = terms()
  let tx = registration(initial_state(), agreement(), t, root_ref)
  mint_registration(Transaction { ..tx, extra_signatories: [funder] }, t)
}
test rejects_registration_in_closing() fail {
  let t = terms()
  mint_registration(registration(closing(1), agreement(), t, root_ref), t)
}
test rejects_missing_agreement_reference() fail {
  let t = terms()
  let tx = registration(initial_state(), agreement(), t, root_ref)
  mint_registration(Transaction { ..tx, reference_inputs: [] }, t)
}
test rejects_forged_agreement_token() fail {
  let t = terms()
  let tx = registration(initial_state(), agreement(), t, root_ref)
  let a = a_output(agreement())
  let forged = Output { ..a, value: assets.from_lovelace(test_deposit) }
  mint_registration(Transaction { ..tx, reference_inputs: [Input { output_reference: agreement_ref, output: forged }] }, t)
}
test rejects_wrong_counter_at_registration() fail {
  let state = initial_state()
  let t = terms()
  let tx = registration(state, agreement(), t, root_ref)
  expect [_, c] = tx.outputs
  mint_registration(Transaction { ..tx, outputs: [root(state), c] }, t)
}
test rejects_registration_underfunded_principal() fail {
  let t = terms()
  let tx = registration(initial_state(), agreement(), t, root_ref)
  expect [r, c] = tx.outputs
  mint_registration(Transaction { ..tx, outputs: [r, Output { ..c, value: assets.from_lovelace(t.technical_deposit) |> assets.add(test_policy, linked_commitment_token_name(root_ref), 1) }] }, t)
}
test rejects_historical_spend_for_linked_mint() fail {
  let state = initial_state()
  let tx = registration(state, agreement(), terms(), root_ref)
  let raw: Data = state
  let action: Data = RegisterCommitmentState
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, root_ref, tx)
}
test accepts_combined_retirement_without_funder_or_opener() {
  let state = closing(1)
  let c = partial()
  retire_all(retirement(state, c, 0), state, c, 0)
}
test accepts_fully_disbursed_retirement() {
  let state = closing(2)
  let before = partial()
  let c = LinkedCommitmentState { ..before, balance: 0, disbursed: before.contributed }
  retire_all(retirement(state, c, 0), state, c, 0)
}
test accepts_retirement_with_supplement() {
  let state = closing(1)
  let c = partial()
  retire_all(retirement(state, c, 2_000_000), state, c, 2_000_000)
}
test rejects_retirement_in_open() fail {
  let state = initial_state()
  let before = ProjectState { ..state, live_commitments: 1 }
  retire_anchor(retirement(before, partial(), 0), before, 0)
}
test rejects_retirement_in_closed() fail {
  let state = closing(1)
  let before = ProjectState { ..state, phase: Closed }
  retire_anchor(retirement(before, partial(), 0), before, 0)
}
test rejects_retirement_with_zero_counter() fail {
  let state = closing(0)
  retire_anchor(retirement(state, partial(), 0), state, 0)
}
test rejects_retirement_wrong_recipient() fail {
  let state = closing(1)
  let tx = retirement(state, partial(), 0)
  expect [r, p, f] = tx.outputs
  retire_anchor(Transaction { ..tx, outputs: [r, Output { ..p, address: address.from_verification_key(sponsor) }, f] }, state, 0)
}
test rejects_retirement_without_principal() fail {
  let state = closing(1)
  let tx = retirement(state, partial(), 0)
  expect [r, p, f] = tx.outputs
  retire_anchor(Transaction { ..tx, outputs: [r, Output { ..p, value: assets.from_lovelace(test_deposit) }, f] }, state, 0)
}
test rejects_retirement_wrong_counter() fail {
  let state = closing(2)
  let tx = retirement(state, partial(), 0)
  expect [_, p, f] = tx.outputs
  retire_anchor(Transaction { ..tx, outputs: [root(state), p, f] }, state, 0)
}
test rejects_retirement_without_burn() fail {
  let state = closing(1)
  let tx = retirement(state, partial(), 0)
  retire_anchor(Transaction { ..tx, mint: assets.zero }, state, 0)
}
test rejects_retirement_duplicate_payment() fail {
  let state = closing(1)
  let tx = retirement(state, partial(), 0)
  expect [r, p, f] = tx.outputs
  retire_anchor(Transaction { ..tx, outputs: [r, p, p, f] }, state, 0)
}
test rejects_retirement_spending_agreement() fail {
  let state = closing(1)
  let tx = retirement(state, partial(), 0)
  expect [r, c, f] = tx.inputs
  retire_anchor(Transaction { ..tx, inputs: [r, c, f, Input { output_reference: agreement_ref, output: a_output(spent_agreement()) }] }, state, 0)
}
test rejects_follower_without_anchor() fail {
  let state = closing(1)
  let c = partial()
  let tx = retirement(state, c, 0)
  expect [_, ci, f] = tx.inputs
  retire_follower(Transaction { ..tx, inputs: [ci, f] }, c)
}
test rejects_burn_without_anchor() fail {
  let state = closing(1)
  let tx = retirement(state, partial(), 0)
  expect [_, ci, f] = tx.inputs
  retire_burn(Transaction { ..tx, inputs: [ci, f] })
}


test rejects_registration_extra_mint() fail {
  let t = terms()
  let tx = registration(initial_state(), agreement(), t, root_ref)
  mint_registration(Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "EXTRA", 1) }, t)
}
test rejects_retirement_negative_supplement() fail {
  let state = closing(1)
  retire_anchor(retirement(state, partial(), -1), state, -1)
}
test rejects_retirement_altered_payment_label() fail {
  let state = closing(1)
  let tx = retirement(state, partial(), 0)
  expect [r, p, f] = tx.outputs
  retire_anchor(Transaction { ..tx, outputs: [r, Output { ..p, datum: NoDatum }, f] }, state, 0)
}
test accepts_finish_after_terminal_linked_retirement() {
  let state = closing(1)
  let c = partial()
  let tx = retirement(state, c, 0)
  expect [r, _, _] = tx.outputs
  let after = closing(0)
  let raw: Data = after
  let action: Data = FinishClosing
  let finish = Transaction { ..placeholder,
    inputs: [Input { output_reference: next_root_ref, output: r }],
    outputs: [root(ProjectState { ..after, phase: Closed })],
    redeemers: [Pair(Spend(next_root_ref), action)] }
  retire_all(tx, state, c, 0) && project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, next_root_ref, finish)
}
