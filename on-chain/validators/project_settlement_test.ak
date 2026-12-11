use aiken/collection/list
use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Mint, NoDatum, Output, OutputReference, ScriptPurpose, Spend, Transaction, placeholder}
use grantflow/identity.{need_token_name, registry_token_name}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/order_identity.{EconomicLine, OrderIdentity, content_hash, order_id}
use grantflow/order_registry.{OrderRegistryState, initial_order_registry, order_node_token_name, receipt_token_name}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy, test_seed}
use grantflow/types.{BatchSettlement, Closing, CommitmentState, FollowSettlement, NeedState, OrderTerms, ProjectState, RecordSettlement, RegisterCommitmentState, SettlementLine, SettlementPayment}
use project

const c1_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 0 }
const c2_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 1 }
const n1_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 2 }
const n2_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 3 }
const root_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 4 }
const predecessor_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 5 }
const fee_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 6 }
const c1_id = #"1111111111111111111111111111111111111111111111111111111111111111"
const c2_id = #"2222222222222222222222222222222222222222222222222222222222222222"
const n1_key = #"3333333333333333333333333333333333333333333333333333333333333333"
const n2_key = #"4444444444444444444444444444444444444444444444444444444444444444"
const funder_a = #"55555555555555555555555555555555555555555555555555555555"
const funder_b = #"66666666666666666666666666666666666666666666666666666666"
const recipient = #"77777777777777777777777777777777777777777777777777777777"
const foreign_policy = #"88888888888888888888888888888888888888888888888888888888"

fn commitment(id: ByteArray, funder: ByteArray, principal: Int) -> CommitmentState {
  CommitmentState {
    project_policy: test_policy, commitment_id: id, funder,
    commitment_agreement_hash: test_agreement, category: "EQUIPMENT",
    contributed: principal, disbursed: 0, refunded: 0, balance: principal,
    technical_deposit: test_deposit,
  }
}

fn need(key: ByteArray, amount: Int) -> NeedState {
  NeedState {
    project_policy: test_policy, obligation_key: key, category: "EQUIPMENT",
    approved_amount: amount, paid: 0, recipient, evidence_hash: test_agreement,
    technical_deposit: test_deposit,
  }
}

fn c1() -> CommitmentState { commitment(c1_id, funder_a, 70_000_000) }
fn c2() -> CommitmentState { commitment(c2_id, funder_b, 60_000_000) }
fn n1() -> NeedState { need(n1_key, 100_000_000) }
fn n2() -> NeedState { need(n2_key, 30_000_000) }

fn c_output(c: CommitmentState) -> Output {
  let raw: Data = c
  Output {
    address: address.from_script(c.project_policy),
    value: assets.from_lovelace(c.balance + c.technical_deposit) |> assets.add(c.project_policy, c.commitment_id, 1),
    datum: InlineDatum(raw), reference_script: None,
  }
}

fn n_output(n: NeedState) -> Output {
  let raw: Data = n
  Output {
    address: address.from_script(n.project_policy),
    value: assets.from_lovelace(n.technical_deposit) |> assets.add(n.project_policy, need_token_name(n.obligation_key), 1),
    datum: InlineDatum(raw), reference_script: None,
  }
}

fn terms() -> OrderTerms {
  OrderTerms { identity: OrderIdentity { authority_namespace: "UNIVERSITY", order_reference: "ORDER-001" },
    predecessor_ref, technical_deposit: test_deposit }
}

fn id() -> ByteArray { order_id(terms().identity) }

fn order_output(state: OrderRegistryState) -> Output {
  let raw: Data = state
  Output { address: address.from_script(state.project_policy),
    value: assets.from_lovelace(state.technical_deposit) |> assets.add(state.project_policy, order_node_token_name(state.node), 1),
    datum: InlineDatum(raw), reference_script: None }
}

fn economic(c: CommitmentState, n: NeedState, amount: Int) -> EconomicLine {
  EconomicLine { commitment_id: c.commitment_id, obligation_key: n.obligation_key,
    amount, funder: c.funder, commitment_agreement_hash: c.commitment_agreement_hash,
    category: n.category, recipient: n.recipient, evidence_hash: n.evidence_hash, approved_amount: n.approved_amount }
}

fn expected_hash() -> ByteArray {
  content_hash(test_policy, test_agreement, id(), [economic(c1(), n1(), 40_000_000), economic(c1(), n2(), 10_000_000), economic(c2(), n1(), 50_000_000), economic(c2(), n2(), 10_000_000)])
}

fn order_before() -> OrderRegistryState { initial_order_registry(test_policy, test_deposit) }
fn order_after() -> OrderRegistryState {
  let before = order_before()
  OrderRegistryState { ..before, node: RegistryNode { key: None, next_key: Some(id()) } }
}
fn receipt_state() -> OrderRegistryState {
  OrderRegistryState { project_policy: test_policy, node: RegistryNode { key: Some(id()), next_key: None },
    content_hash: Some(expected_hash()), technical_deposit: test_deposit }
}

fn payment(key: ByteArray, amount: Int) -> Output {
  let tag: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: test_policy, order_ref: c1_ref, order_id: id(), obligation_key: key }
  Output { address: address.from_verification_key(recipient), value: assets.from_lovelace(amount), datum: InlineDatum(tag), reference_script: None }
}

fn lines() -> List<SettlementLine> {
  [
    SettlementLine { commitment_ref: c1_ref, need_ref: n1_ref, amount: 40_000_000 },
    SettlementLine { commitment_ref: c1_ref, need_ref: n2_ref, amount: 10_000_000 },
    SettlementLine { commitment_ref: c2_ref, need_ref: n1_ref, amount: 50_000_000 },
    SettlementLine { commitment_ref: c2_ref, need_ref: n2_ref, amount: 10_000_000 },
  ]
}

fn redeemers(batch: List<SettlementLine>) -> Pairs<ScriptPurpose, Data> {
  let lead: Data = BatchSettlement(terms(), batch)
  let follow: Data = FollowSettlement(c1_ref)
  let record: Data = RecordSettlement(c1_ref)
  [Pair(Spend(c1_ref), lead), Pair(Spend(c2_ref), follow), Pair(Spend(n1_ref), follow), Pair(Spend(n2_ref), follow), Pair(Spend(predecessor_ref), follow), Pair(Mint(test_policy), record)]
}

// Contexto sintético con conservación de ADA, sin comisiones simuladas.
fn valid_tx() -> Transaction {
  let a = c1()
  let b = c2()
  let x = n1()
  let y = n2()
  let initial = initial_state()
  let root: Data = ProjectState { ..initial, live_commitments: 2 }
  let r = root_output()
  Transaction {
    ..placeholder,
    inputs: [Input { output_reference: c1_ref, output: c_output(a) }, Input { output_reference: c2_ref, output: c_output(b) }, Input { output_reference: n1_ref, output: n_output(x) }, Input { output_reference: n2_ref, output: n_output(y) }, Input { output_reference: predecessor_ref, output: order_output(order_before()) }, Input { output_reference: fee_ref, output: Output { address: address.from_verification_key(funder_a), value: assets.from_lovelace(test_deposit), datum: NoDatum, reference_script: None } }],
    reference_inputs: [Input { output_reference: root_ref, output: Output { ..r, datum: InlineDatum(root) } }],
    outputs: [c_output(CommitmentState { ..a, disbursed: 50_000_000, balance: 20_000_000 }), c_output(CommitmentState { ..b, disbursed: 60_000_000, balance: 0 }), n_output(NeedState { ..x, paid: 90_000_000 }), n_output(NeedState { ..y, paid: 20_000_000 }), payment(n1_key, 90_000_000), payment(n2_key, 20_000_000), order_output(order_after()), order_output(receipt_state())],
    mint: assets.from_asset(test_policy, receipt_token_name(id()), 1),
    extra_signatories: [funder_a, funder_b],
    redeemers: redeemers(lines()),
  }
}

fn run_batch(tx: Transaction, batch: List<SettlementLine>) -> Bool {
  let raw: Data = c1()
  let action: Data = BatchSettlement(terms(), batch)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, c1_ref, tx)
}

fn run_follower(tx: Transaction, ref: OutputReference, raw: Data, anchor: OutputReference) -> Bool {
  let action: Data = FollowSettlement(anchor)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, ref, tx)
}

fn replace_first_payment(tx: Transaction, output: Output) -> Transaction {
  expect [a, b, c, d, _, f, ..rest] = tx.outputs
  Transaction { ..tx, outputs: [a,b,c,d,output,f,..rest] }
}

fn replace_first_commitment(tx: Transaction, output: Output) -> Transaction {
  expect [_, b, c, d, e, f, ..rest] = tx.outputs
  Transaction { ..tx, outputs: [output,b,c,d,e,f,..rest] }
}

fn replace_first_need(tx: Transaction, output: Output) -> Transaction {
  expect [a, b, _, d, e, f, ..rest] = tx.outputs
  Transaction { ..tx, outputs: [a,b,output,d,e,f,..rest] }
}

test accepts_two_funders_two_needs() { run_batch(valid_tx(), lines()) }

test accepts_all_three_followers() {
  let tx = valid_tx()
  let b: Data = c2()
  let x: Data = n1()
  let y: Data = n2()
  and { run_follower(tx, c2_ref, b, c1_ref), run_follower(tx, n1_ref, x, c1_ref), run_follower(tx, n2_ref, y, c1_ref) }
}

test rejects_missing_funder() fail {
  let tx = valid_tx()
  run_batch(Transaction { ..tx, extra_signatories: [funder_a] }, lines())
}

test rejects_empty_batch() fail {
  let tx = valid_tx()
  run_batch(Transaction { ..tx, redeemers: redeemers([]) }, [])
}

test rejects_duplicate_line() fail {
  let tx = valid_tx()
  let original = lines()
  expect Some(first) = list.head(original)
  let batch = [first, ..original]
  run_batch(Transaction { ..tx, redeemers: redeemers(batch) }, batch)
}

test rejects_negative_line() fail {
  let tx = valid_tx()
  expect [first, ..rest] = lines()
  let batch = [SettlementLine { ..first, amount: -1 }, ..rest]
  run_batch(Transaction { ..tx, redeemers: redeemers(batch) }, batch)
}

test rejects_zero_line() fail {
  let tx = valid_tx()
  expect [first, ..rest] = lines()
  let batch = [SettlementLine { ..first, amount: 0 }, ..rest]
  run_batch(Transaction { ..tx, redeemers: redeemers(batch) }, batch)
}

test rejects_missing_reference_root() fail {
  let tx = valid_tx()
  run_batch(Transaction { ..tx, reference_inputs: [] }, lines())
}

test rejects_closing_root() fail {
  let tx = valid_tx()
  let initial = initial_state()
  let raw: Data = ProjectState { ..initial, phase: Closing }
  let root = root_output()
  run_batch(Transaction { ..tx, reference_inputs: [Input { output_reference: root_ref, output: Output { ..root, datum: InlineDatum(raw) } }] }, lines())
}

test rejects_mint_in_same_policy() fail {
  let tx = valid_tx()
  run_batch(Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "OTHER", 1) }, lines())
}

test rejects_missing_commitment_successor() fail {
  let tx = valid_tx()
  expect [_, ..rest] = tx.outputs
  run_batch(Transaction { ..tx, outputs: rest }, lines())
}

test rejects_wrong_debit() fail {
  let a = c1()
  run_batch(replace_first_commitment(valid_tx(), c_output(CommitmentState { ..a, balance: 21_000_000, disbursed: 49_000_000 })), lines())
}

test rejects_changed_funder() fail {
  let a = c1()
  run_batch(replace_first_commitment(valid_tx(), c_output(CommitmentState { ..a, balance: 20_000_000, disbursed: 50_000_000, funder: funder_b })), lines())
}

test rejects_wrong_credit() fail {
  let n = n1()
  run_batch(replace_first_need(valid_tx(), n_output(NeedState { ..n, paid: 89_000_000 })), lines())
}

test rejects_underpayment() fail {
  run_batch(replace_first_payment(valid_tx(), payment(n1_key, 89_000_000)), lines())
}

test rejects_wrong_recipient() fail {
  let p = payment(n1_key, 90_000_000)
  run_batch(replace_first_payment(valid_tx(), Output { ..p, address: address.from_verification_key(funder_a) }), lines())
}

test rejects_double_satisfaction_same_recipient() fail {
  let tx = valid_tx()
  expect [a,b,c,d,_,_,..rest] = tx.outputs
  run_batch(Transaction { ..tx, outputs: [a,b,c,d,payment(n1_key,110_000_000),..rest] }, lines())
}

test rejects_duplicate_payment_tag() fail {
  let tx = valid_tx()
  let outputs = tx.outputs
  run_batch(Transaction { ..tx, outputs: [payment(n1_key,90_000_000), ..outputs] }, lines())
}

test rejects_foreign_project_payment_tag() fail {
  let p = payment(n1_key,90_000_000)
  let tag: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: foreign_policy, order_ref: c1_ref, order_id: id(), obligation_key: n1_key }
  run_batch(replace_first_payment(valid_tx(), Output { ..p, datum: InlineDatum(tag) }), lines())
}

test rejects_extra_protocol_input() fail {
  let tx = valid_tx()
  let inputs = tx.inputs
  run_batch(Transaction { ..tx, inputs: [Input { output_reference: root_ref, output: root_output() }, ..inputs] }, lines())
}

test rejects_missing_follower_redeemer() fail {
  let tx = valid_tx()
  let lead: Data = BatchSettlement(terms(), lines())
  let follow: Data = FollowSettlement(c1_ref)
  let record: Data = RecordSettlement(c1_ref)
  run_batch(Transaction { ..tx, redeemers: [Pair(Spend(c1_ref), lead), Pair(Spend(n1_ref), follow), Pair(Spend(n2_ref), follow), Pair(Spend(predecessor_ref), follow), Pair(Mint(test_policy), record)] }, lines())
}

test rejects_follower_without_anchor() fail {
  let tx = valid_tx()
  expect [_, ..rest] = tx.inputs
  let raw: Data = c2()
  run_follower(Transaction { ..tx, inputs: rest }, c2_ref, raw, c1_ref)
}

test rejects_follower_self_anchor() fail {
  let raw: Data = c2()
  run_follower(valid_tx(), c2_ref, raw, c2_ref)
}

test rejects_follower_delegating_to_follower() fail {
  let raw: Data = n1()
  run_follower(valid_tx(), n1_ref, raw, c2_ref)
}

test rejects_follower_delegating_to_unrelated_action() fail {
  let tx = valid_tx()
  let wrong: Data = RegisterCommitmentState
  let raw: Data = c2()
  run_follower(Transaction { ..tx, redeemers: [Pair(Spend(c1_ref),wrong)] }, c2_ref, raw, c1_ref)
}

fn replace_input(tx: Transaction, ref: OutputReference, output: Output) -> Transaction {
  Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == ref { Input { ..i, output } } else { i }
  }) }
}

test rejects_aggregate_debit_above_balance() fail {
  let a = c1()
  let before = CommitmentState { ..a, contributed: 45_000_000, balance: 45_000_000 }
  run_batch(replace_input(valid_tx(), c1_ref, c_output(before)), lines())
}

test rejects_aggregate_credit_above_limit() fail {
  let n = n1()
  let before = NeedState { ..n, approved_amount: 80_000_000 }
  let tx = replace_input(valid_tx(), n1_ref, n_output(before))
  let hash = content_hash(test_policy, test_agreement, id(), [economic(c1(), before, 40_000_000), economic(c1(), n2(), 10_000_000), economic(c2(), before, 50_000_000), economic(c2(), n2(), 10_000_000)])
  let receipt = receipt_state()
  run_batch(replace_receipt(tx, OrderRegistryState { ..receipt, content_hash: Some(hash) }), lines())
}

test rejects_ineligible_category() fail {
  let n = n1()
  run_batch(replace_input(valid_tx(), n1_ref, n_output(NeedState { ..n, category: "TRAVEL" })), lines())
}

test rejects_foreign_need() fail {
  let n = n1()
  run_batch(replace_input(valid_tx(), n1_ref, n_output(NeedState { ..n, project_policy: foreign_policy })), lines())
}

test rejects_fake_commitment_token() fail {
  let output = c_output(c1())
  run_batch(replace_input(valid_tx(), c1_ref, Output { ..output, value: assets.from_lovelace(72_000_000) }), lines())
}

test rejects_wrong_order_payment_tag() fail {
  let p = payment(n1_key, 90_000_000)
  let tag: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: test_policy, order_ref: c2_ref, order_id: id(), obligation_key: n1_key }
  run_batch(replace_first_payment(valid_tx(), Output { ..p, datum: InlineDatum(tag) }), lines())
}

test rejects_missing_need_input() fail {
  let tx = valid_tx()
  run_batch(Transaction { ..tx, inputs: list.filter(tx.inputs, fn(i) { i.output_reference != n1_ref }) }, lines())
}

test rejects_missing_anchor_redeemer() fail {
  let tx = valid_tx()
  let raw: Data = c2()
  run_follower(Transaction { ..tx, redeemers: [] }, c2_ref, raw, c1_ref)
}


// Pruebas de composición: el ledger debe ejecutar ambas ramas.
test accepts_receipt_mint() {
  project.project.mint(test_seed, test_opener, test_agreement, RecordSettlement(c1_ref), test_policy, valid_tx())
}

test accepts_order_registry_follower() {
  let raw: Data = order_before()
  run_follower(valid_tx(), predecessor_ref, raw, c1_ref)
}

test rejects_receipt_mint_without_anchor() fail {
  let tx = valid_tx()
  expect [_, ..rest] = tx.inputs
  project.project.mint(test_seed, test_opener, test_agreement, RecordSettlement(c1_ref), test_policy, Transaction { ..tx, inputs: rest })
}

test rejects_receipt_mint_with_follower_as_anchor() fail {
  project.project.mint(test_seed, test_opener, test_agreement, RecordSettlement(c2_ref), test_policy, valid_tx())
}

test rejects_receipt_mint_with_foreign_anchor() fail {
  let out = c_output(c1())
  let tx = replace_input(valid_tx(), c1_ref, Output { ..out, address: address.from_script(foreign_policy) })
  project.project.mint(test_seed, test_opener, test_agreement, RecordSettlement(c1_ref), test_policy, tx)
}

test rejects_missing_receipt_mint() fail {
  let tx = valid_tx()
  run_batch(Transaction { ..tx, mint: assets.from_lovelace(0) }, lines())
}

test rejects_missing_receipt_output() fail {
  let tx = valid_tx()
  expect [a,b,c,d,e,f,g,_] = tx.outputs
  run_batch(Transaction { ..tx, outputs: [a,b,c,d,e,f,g] }, lines())
}

fn replace_receipt(tx: Transaction, state: OrderRegistryState) -> Transaction {
  expect [a,b,c,d,e,f,g,_] = tx.outputs
  Transaction { ..tx, outputs: [a,b,c,d,e,f,g,order_output(state)] }
}

test rejects_receipt_wrong_content_hash() fail {
  let receipt = receipt_state()
  run_batch(replace_receipt(valid_tx(), OrderRegistryState { ..receipt, content_hash: Some(test_agreement) }), lines())
}

test rejects_receipt_wrong_project() fail {
  let receipt = receipt_state()
  run_batch(replace_receipt(valid_tx(), OrderRegistryState { ..receipt, project_policy: foreign_policy }), lines())
}

test rejects_replay_at_existing_upper_bound() fail {
  // La misma orden ya es la siguiente clave del centinela. El lote
  // financiero por sí solo sería válido, pero la inserción no lo es.
  run_batch(replace_input(valid_tx(), predecessor_ref, order_output(order_after())), lines())
}

test rejects_replay_at_existing_lower_bound() fail {
  run_batch(replace_input(valid_tx(), predecessor_ref, order_output(receipt_state())), lines())
}

test rejects_obligation_registry_as_order_registry() fail {
  let out = order_output(order_before())
  let wrong = Output { ..out, value: assets.from_lovelace(test_deposit) |> assets.add(test_policy, registry_token_name, 1) }
  run_batch(replace_input(valid_tx(), predecessor_ref, wrong), lines())
}

test rejects_noncanonical_line_order() fail {
  let tx = valid_tx()
  expect [a,b,c,d] = lines()
  let batch = [b,a,c,d]
  run_batch(Transaction { ..tx, redeemers: redeemers(batch) }, batch)
}

test rejects_payment_for_different_economic_order() fail {
  let p = payment(n1_key, 90_000_000)
  let tag: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: test_policy,
    order_ref: c1_ref, order_id: test_agreement, obligation_key: n1_key }
  run_batch(replace_first_payment(valid_tx(), Output { ..p, datum: InlineDatum(tag) }), lines())
}


fn fresh_ref(ref: OutputReference) -> OutputReference {
  OutputReference { ..ref, transaction_id: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" }
}

// Nuevo contexto de ejecución, mismo contenido económico y mismo OrderId.
// Es sintético: no simula el historial completo ni firmas del ledger.
fn run_fresh_batch(before: OrderRegistryState) -> Bool {
  let tx = valid_tx()
  let updated_terms = terms()
  let fresh_terms = OrderTerms { ..updated_terms, predecessor_ref: fresh_ref(predecessor_ref) }
  let batch = list.map(lines(), fn(line) {
    SettlementLine { ..line, commitment_ref: fresh_ref(line.commitment_ref), need_ref: fresh_ref(line.need_ref) }
  })
  let anchor = fresh_ref(c1_ref)
  let lead: Data = BatchSettlement(fresh_terms, batch)
  let follow: Data = FollowSettlement(anchor)
  let record: Data = RecordSettlement(anchor)
  let inputs = list.map(tx.inputs, fn(input) {
    let out = if input.output_reference == predecessor_ref { order_output(before) } else { input.output }
    Input { output_reference: fresh_ref(input.output_reference), output: out }
  })
  expect [a,b,c,d,e,f,g,h] = tx.outputs
  let tag1: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: test_policy,
    order_ref: anchor, order_id: id(), obligation_key: n1_key }
  let tag2: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: test_policy,
    order_ref: anchor, order_id: id(), obligation_key: n2_key }
  let fresh_tx = Transaction { ..tx, inputs,
    outputs: [a,b,c,d,Output { ..e, datum: InlineDatum(tag1) },Output { ..f, datum: InlineDatum(tag2) },g,h],
    redeemers: [Pair(Spend(anchor), lead), Pair(Spend(fresh_ref(c2_ref)), follow),
      Pair(Spend(fresh_ref(n1_ref)), follow), Pair(Spend(fresh_ref(n2_ref)), follow),
      Pair(Spend(fresh_ref(predecessor_ref)), follow), Pair(Mint(test_policy), record)] }
  let raw: Data = c1()
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), lead, anchor, fresh_tx)
}

test accepts_fresh_references_for_unexecuted_order() { run_fresh_batch(order_before()) }

test rejects_same_order_with_fresh_references() fail { run_fresh_batch(order_after()) }

// Una entrada de financiación no puede desempeñar simultáneamente ambos roles.
test rejects_same_input_in_both_financial_roles() fail {
  let tx = valid_tx()
  expect [a, b, c, d] = lines()
  let batch = [a, b, SettlementLine { ..c, need_ref: c1_ref }, d]
  run_batch(Transaction { ..tx, redeemers: redeemers(batch) }, batch)
}

// La caché no puede convertir una referencia a una cartera en un estado auténtico.
test rejects_wallet_reference_as_commitment() fail {
  let tx = valid_tx()
  expect [a, b, c, d] = lines()
  let batch = [a, b, SettlementLine { ..c, commitment_ref: fee_ref }, d]
  run_batch(Transaction { ..tx, redeemers: redeemers(batch) }, batch)
}

// El predecesor del registro no es un participante financiero.
test rejects_order_predecessor_as_need() fail {
  let tx = valid_tx()
  expect [first, ..rest] = lines()
  let batch = [SettlementLine { ..first, need_ref: predecessor_ref }, ..rest]
  run_batch(Transaction { ..tx, redeemers: redeemers(batch) }, batch)
}
