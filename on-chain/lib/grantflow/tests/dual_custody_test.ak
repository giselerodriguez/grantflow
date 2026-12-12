use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/address.{Address, Script, Inline}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, DatumHash, placeholder}
use grantflow/identity.{linked_commitment_token_name, agreement_token_name, need_token_name}
use grantflow/dual_custody.{DualCommitmentDatum, DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_commitment_token_name, dual_agreement_token_name, dual_need_token_name, valid_dual_financial_io}
// FIX-003F3B. Fixture de IO sintética, sin emisión ni pagos de ledger.
use grantflow/dual_settlement.{DualCommitment, AgreementPosition, NeedPosition, DualLine, DualContext, DualBatch}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement}
use grantflow/dual_valuation.{DualNeedIdentity, NeedValuation, DualNeed, PartialAllowed}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_authorization.{NeedAuthorization, AuthorizationContext, AuthorizedNeed, compose_authorized_effects}

fn fixture_time_window_0() -> TimeWindow {
  TimeWindow {
    valid_from: 20,
    valid_until: 30,
  }
}

fn fixture_time_window_1() -> TimeWindow {
  TimeWindow {
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_context_2() -> DualContext {
  DualContext {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    quantum: 10,
    p: 7,
    q: 10,
    tx_window: fixture_time_window_0(),
    project_window: fixture_time_window_1(),
    rate_window: fixture_time_window_1(),
    authorization_window: fixture_time_window_1(),
    authority_window: fixture_time_window_1(),
    rules_window: fixture_time_window_1(),
  }
}

fn fixture_dual_commitment_3() -> DualCommitment {
  DualCommitment {
    commitment_id: dual_commitment_token_name(seed()),
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    contributed: 20,
    disbursed: 0,
    refunded: 0,
    balance: 20,
    technical_deposit: 5,
    window: fixture_time_window_1(),
  }
}

fn fixture_dual_agreement_identity_4() -> DualAgreementIdentity {
  DualAgreementIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    funder: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  }
}

fn fixture_dual_agreement_terms_5() -> DualAgreementTerms {
  DualAgreementTerms {
    version: 1,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000006",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_category_budget_6() -> CategoryBudget {
  CategoryBudget {
    category: #"01",
    limit: 100,
    spent: 0,
  }
}

fn fixture_need_budget_7() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    limit: 100,
    spent: 0,
  }
}

fn fixture_need_budget_8() -> NeedBudget {
  NeedBudget {
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001f",
    category: #"01",
    limit: 100,
    spent: 0,
  }
}

fn fixture_agreement_budget_9() -> AgreementBudget {
  AgreementBudget {
    total_limit: 100,
    spent: 0,
    categories: [fixture_category_budget_6()],
    needs: [fixture_need_budget_7(), fixture_need_budget_8()],
  }
}

fn fixture_dual_agreement_10() -> DualAgreement {
  DualAgreement {
    identity: fixture_dual_agreement_identity_4(),
    terms: fixture_dual_agreement_terms_5(),
    budget: fixture_agreement_budget_9(),
  }
}

fn fixture_agreement_position_11() -> AgreementPosition {
  AgreementPosition {
    state: fixture_dual_agreement_10(),
    technical_deposit: 5,
  }
}

fn fixture_dual_need_identity_12() -> DualNeedIdentity {
  DualNeedIdentity {
    project_policy: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    category: #"01",
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    valuation_authority: #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
    mode: PartialAllowed,
  }
}

fn fixture_need_valuation_13() -> NeedValuation {
  NeedValuation {
    version: 1,
    amount: 100,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000005",
    valid_from: 0,
    valid_until: 100,
  }
}

fn fixture_dual_need_14() -> DualNeed {
  DualNeed {
    identity: fixture_dual_need_identity_12(),
    valuation: fixture_need_valuation_13(),
    paid: 0,
  }
}

fn fixture_need_position_15() -> NeedPosition {
  NeedPosition {
    state: fixture_dual_need_14(),
    technical_deposit: 5,
    authorized_residual: 100,
  }
}

fn fixture_dual_line_16() -> DualLine {
  DualLine {
    commitment_id: dual_commitment_token_name(seed()),
    agreement_id: #"000000000000000000000000000000000000000000000000000000000000000a",
    agreement_version: 1,
    obligation_key: #"000000000000000000000000000000000000000000000000000000000000001e",
    valuation_version: 1,
    recipient: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    lovelace: 2,
    quanta: 14,
  }
}

fn fixture_dual_batch_17() -> DualBatch {
  DualBatch {
    context: fixture_dual_context_2(),
    commitments: [fixture_dual_commitment_3()],
    agreements: [fixture_agreement_position_11()],
    needs: [fixture_need_position_15()],
    selected_full: [],
    lines: [fixture_dual_line_16()],
    nominal_total: 2,
    recognized_total: 14,
  }
}

fn grant() -> NeedAuthorization {
  let n = fixture_dual_need_14()
  NeedAuthorization {
    project_policy: n.identity.project_policy,
    obligation_key: n.identity.obligation_key,
    version: 1,
    limit: 100,
    evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000007",
    window: fixture_time_window_1(),
  }
}
fn common() -> AuthorizationContext {
  let a = grant()
  AuthorizationContext { version: a.version, evidence_hash: a.evidence_hash, window: a.window }
}
fn position() -> AuthorizedNeed {
  AuthorizedNeed { state: fixture_dual_need_14(), technical_deposit: 5, authorization: grant() }
}


fn seed() -> OutputReference {
  OutputReference { transaction_id: #"abababababababababababababababababababababababababababababababab", output_index: 0 }
}
fn ref(index: Int) -> OutputReference {
  OutputReference { transaction_id: #"cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd", output_index: index }
}
fn range(lo: Int, hi: Int) -> Interval {
  Interval { lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: True },
    upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: False } }
}
fn policy() -> ByteArray { fixture_dual_context_2().project_policy }
fn before_c() -> Output { dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: fixture_dual_commitment_3() }) }
fn before_a() -> Output { dual_financial_output(policy(), DualAgreementDatum { agreement: fixture_agreement_position_11() }) }
fn before_n() -> Output { dual_financial_output(policy(), DualNeedDatum { need: position() }) }
fn tx_fixture() -> Transaction {
  expect Some(e) = compose_authorized_effects(fixture_dual_batch_17(), common(), [position()])
  expect [c] = e.effects.commitments
  expect [a] = e.effects.agreements
  expect [n] = e.needs
  Transaction { ..placeholder,
    inputs: [Input { output_reference: ref(0), output: before_c() }, Input { output_reference: ref(1), output: before_a() }, Input { output_reference: ref(2), output: before_n() }],
    outputs: [dual_financial_output(policy(), DualCommitmentDatum { seed: seed(), commitment: c }), dual_financial_output(policy(), DualAgreementDatum { agreement: a }), dual_financial_output(policy(), DualNeedDatum { need: n })],
    validity_range: range(20, 30),
    mint: assets.zero,
  }
}
fn run(tx: Transaction) -> Bool {
  valid_dual_financial_io(policy(), fixture_dual_batch_17(), common(), [position()], [seed()], tx)
}
fn replace_first_output(tx: Transaction, out: Output) -> Transaction {
  expect [_, a, n] = tx.outputs
  Transaction { ..tx, outputs: [out, a, n] }
}
fn replace_first_input(tx: Transaction, out: Output) -> Transaction {
  expect [c, a, n] = tx.inputs
  Transaction { ..tx, inputs: [Input { ..c, output: out }, a, n] }
}
fn ordinary() -> Output {
  Output { address: address.from_verification_key(fixture_dual_commitment_3().funder), value: assets.from_lovelace(100), datum: NoDatum, reference_script: None }
}
test exact_financial_io() { run(tx_fixture()) }
test ordering_independent() {
  let tx = tx_fixture()
  expect [c, a, n] = tx.inputs
  expect [co, ao, no] = tx.outputs
  run(Transaction { ..tx, inputs: [n,c,a], outputs: [no,co,ao] })
}
test unrelated_wallet_io_allowed() {
  let tx = tx_fixture()
  run(Transaction { ..tx, inputs: [Input { output_reference: ref(3), output: ordinary() }, ..tx.inputs], outputs: [ordinary(), ..tx.outputs] })
}
test different_token_domains() {
  let key = fixture_dual_need_identity_12().obligation_key
  and { dual_commitment_token_name(seed()) != linked_commitment_token_name(seed()),
    dual_agreement_token_name(key) != agreement_token_name(key),
    dual_need_token_name(key) != need_token_name(key),
    dual_agreement_token_name(key) != dual_need_token_name(key) }
}
test reject_missing_input() {
  let tx = tx_fixture()
  expect [_, a, n] = tx.inputs
  !run(Transaction { ..tx, inputs: [a,n] })
}
test reject_missing_output() {
  let tx = tx_fixture()
  expect [_, a, n] = tx.outputs
  !run(Transaction { ..tx, outputs: [a,n] })
}
test reject_duplicate_output() {
  let tx = tx_fixture()
  expect [c, a, _] = tx.outputs
  !run(Transaction { ..tx, outputs: [c,a,c] })
}
test reject_duplicate_ref() {
  let tx = tx_fixture()
  expect [c,a,n] = tx.inputs
  !run(Transaction { ..tx, inputs: [c, Input { ..a, output_reference: c.output_reference }, n] })
}
test reject_wrong_seed() {
  !valid_dual_financial_io(policy(), fixture_dual_batch_17(), common(), [position()], [ref(4)], tx_fixture())
}
test reject_missing_seed() {
  !valid_dual_financial_io(policy(), fixture_dual_batch_17(), common(), [position()], [], tx_fixture())
}
test reject_extra_seed() {
  !valid_dual_financial_io(policy(), fixture_dual_batch_17(), common(), [position()], [seed(),ref(4)], tx_fixture())
}
test reject_wrong_policy() {
  !valid_dual_financial_io(fixture_dual_commitment_3().funder, fixture_dual_batch_17(), common(), [position()], [seed()], tx_fixture())
}
test reject_wrong_time() {
  let tx = tx_fixture()
  !run(Transaction { ..tx, validity_range: range(21,30) })
}
test reject_mint() {
  let tx = tx_fixture()
  !run(Transaction { ..tx, mint: assets.from_asset(policy(), dual_commitment_token_name(seed()), 1) })
}
test reject_burn() {
  let tx = tx_fixture()
  !run(Transaction { ..tx, mint: assets.from_asset(policy(), dual_commitment_token_name(seed()), -1) })
}
test reject_extra_protected_input() {
  let tx = tx_fixture()
  !run(Transaction { ..tx, inputs: [Input { output_reference: ref(4), output: before_n() }, ..tx.inputs] })
}
test reject_extra_script_output_no_token() {
  let tx = tx_fixture()
  let out = ordinary()
  !run(Transaction { ..tx, outputs: [Output { ..out, address: address.from_script(policy()) }, ..tx.outputs] })
}
test reject_own_token_at_wallet() {
  let tx = tx_fixture()
  let out = ordinary()
  !run(Transaction { ..tx, outputs: [Output { ..out, value: assets.add(out.value, policy(), "EXTRA", 1) }, ..tx.outputs] })
}
test reject_extra_token_in_commitment() {
  let tx = tx_fixture()
  let out = before_c()
  !run(replace_first_input(tx, Output { ..out, value: assets.add(out.value, fixture_dual_commitment_3().funder, "EXTRA", 1) }))
}
test reject_wrong_nominal_token() {
  let out = before_c()
  !run(replace_first_input(tx_fixture(), Output { ..out, value: assets.from_lovelace(25) |> assets.add(policy(), linked_commitment_token_name(seed()), 1) }))
}
test reject_double_nft() {
  let out = before_c()
  !run(replace_first_input(tx_fixture(), Output { ..out, value: assets.add(out.value, policy(), dual_commitment_token_name(seed()), 1) }))
}
test reject_wrong_input_value() {
  let out = before_c()
  !run(replace_first_input(tx_fixture(), Output { ..out, value: assets.from_lovelace(24) |> assets.add(policy(), dual_commitment_token_name(seed()), 1) }))
}
test reject_datum_hash() {
  let out = before_c()
  !run(replace_first_input(tx_fixture(), Output { ..out, datum: DatumHash(seed().transaction_id) }))
}
test reject_reference_script() {
  let out = before_c()
  !run(replace_first_input(tx_fixture(), Output { ..out, reference_script: Some(policy()) }))
}
test reject_wrong_address() {
  let out = before_c()
  !run(replace_first_input(tx_fixture(), Output { ..out, address: ordinary().address }))
}
test reject_wrong_staking_credential() {
  let out = before_c()
  let addr = out.address
  !run(replace_first_input(tx_fixture(), Output { ..out, address: Address { ..addr, stake_credential: Some(Inline(Script(policy()))) } }))
}
test reject_unchanged_commitment() {
  !run(replace_first_output(tx_fixture(), before_c()))
}
test reject_changed_authorization_successor() {
  let tx = tx_fixture()
  expect [co,ao,_] = tx.outputs
  let n = position()
  let st = n.state
  let auth = n.authorization
  let changed = AuthorizedNeed { ..n, state: DualNeed { ..st, paid: 14 }, authorization: NeedAuthorization { ..auth, limit: 101 } }
  !run(Transaction { ..tx, outputs: [co,ao,dual_financial_output(policy(), DualNeedDatum { need: changed })] })
}
test reject_reset_agreement_history() {
  let tx = tx_fixture()
  expect [co,_,no] = tx.outputs
  !run(Transaction { ..tx, outputs: [co,before_a(),no] })
}
test reject_forged_datum() {
  let out = before_c()
  let raw: Data = 0
  !run(replace_first_input(tx_fixture(), Output { ..out, datum: InlineDatum(raw) }))
}
test commitment_value_and_datum_exact() {
  let c = fixture_dual_commitment_3()
  let d: Data = DualCommitmentDatum { seed: seed(), commitment: c }
  let out = before_c()
  and {
    out.value == (assets.from_lovelace(25) |> assets.add(policy(), c.commitment_id, 1)),
    out.datum == InlineDatum(d),
    out.address == address.from_script(policy()),
    out.reference_script == None,
  }
}
test reject_reference_only_state() {
  let tx = tx_fixture()
  expect [c,a,n] = tx.inputs
  !run(Transaction { ..tx, inputs: [a,n], reference_inputs: [c] })
}
test reject_changed_technical_deposit() {
  let tx = tx_fixture()
  expect [co,ao,_] = tx.outputs
  let n = position()
  let st = n.state
  let changed = AuthorizedNeed { ..n, state: DualNeed { ..st, paid: 14 }, technical_deposit: 6 }
  !run(Transaction { ..tx, outputs: [co,ao,dual_financial_output(policy(), DualNeedDatum { need: changed })] })
}
test reject_wrong_successor_address() {
  let tx = tx_fixture()
  expect [co,_,_] = tx.outputs
  !run(replace_first_output(tx, Output { ..co, address: ordinary().address }))
}
test reject_inconsistent_batch() {
  let b = fixture_dual_batch_17()
  !valid_dual_financial_io(policy(), DualBatch { ..b, recognized_total: 15 }, common(), [position()], [seed()], tx_fixture())
}
