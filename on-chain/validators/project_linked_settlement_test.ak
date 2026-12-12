use aiken/builtin.{less_than_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/address.{Credential, Script, VerificationKey}
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Mint, NoDatum, Output, OutputReference, Spend, Transaction, Withdraw, placeholder}
use grantflow/agreement.{initial_agreement}
use grantflow/identity.{agreement_key, agreement_token_name, need_token_name}
use grantflow/linked_commitment.{initial_linked_commitment}
use grantflow/linked_settlement.{LinkedEconomicLine, linked_content_hash}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/order_identity.{EconomicLine, OrderIdentity, order_id}
use grantflow/order_registry.{OrderRegistryState, initial_order_registry, order_node_token_name, receipt_token_name}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy, test_seed}
use grantflow/settlement_forwarding.{SettlementForward}
use grantflow/types.{AgreementBudget, AgreementState, AgreementTerms, BatchSettlement, CategoryBudget, Closing, FollowSettlement, LinkedBatchSettlement, LinkedCommitmentState, NeedBudget, NeedState, OrderTerms, ProjectSpendAction, ProjectState, RecordSettlement, SettlementLine, SettlementPayment}
use project
use project_modular_probe
use settlement_modular_probe

const c1_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 0 }
const c2_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 1 }
const n1_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 2 }
const n2_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 3 }
const a_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 4 }
const root_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 5 }
const predecessor_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 6 }
const fee_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 7 }
const a2_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 8 }
const seed1 = OutputReference { transaction_id: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", output_index: 0 }
const seed2 = OutputReference { transaction_id: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", output_index: 1 }
const n1_key = #"1111111111111111111111111111111111111111111111111111111111111111"
const n2_key = #"2222222222222222222222222222222222222222222222222222222222222222"
const funder = #"55555555555555555555555555555555555555555555555555555555"
const recipient = #"77777777777777777777777777777777777777777777777777777777"

fn budget(equip_spent: Int, software_spent: Int) -> AgreementBudget {
  AgreementBudget { total_limit: 130_000_000, spent: equip_spent + software_spent,
    categories: [CategoryBudget { category: "EQUIP", limit: 100_000_000, spent: equip_spent }, CategoryBudget { category: "SOFTWARE", limit: 30_000_000, spent: software_spent }],
    needs: [NeedBudget { obligation_key: n1_key, category: "EQUIP", limit: 100_000_000, spent: equip_spent }, NeedBudget { obligation_key: n2_key, category: "SOFTWARE", limit: 30_000_000, spent: software_spent }] }
}

fn agreement() -> AgreementState {
  initial_agreement(test_policy, AgreementTerms { funder, agreement_reference: "COOP-001", terms_hash: test_agreement,
    allowed_categories: ["EQUIP", "SOFTWARE"], budget: budget(0, 0), registry_deposit: test_deposit, technical_deposit: test_deposit })
}

// Las referencias de las dos semillas son distintas. Se ordenan por la
// identidad económica derivada, nunca por el orden de inputs del ledger.
fn c1() -> LinkedCommitmentState {
  let a = initial_linked_commitment(agreement(), seed1, 70_000_000, test_deposit)
  let b = initial_linked_commitment(agreement(), seed2, 70_000_000, test_deposit)
  if less_than_bytearray(a.commitment_id, b.commitment_id) { a } else { b }
}
fn c2() -> LinkedCommitmentState {
  let a = initial_linked_commitment(agreement(), seed1, 60_000_000, test_deposit)
  let b = initial_linked_commitment(agreement(), seed2, 60_000_000, test_deposit)
  if less_than_bytearray(a.commitment_id, b.commitment_id) { b } else { a }
}
fn n1() -> NeedState {
  NeedState { project_policy: test_policy, obligation_key: n1_key, category: "EQUIP", approved_amount: 100_000_000,
    paid: 0, recipient, evidence_hash: test_agreement, technical_deposit: test_deposit }
}
fn n2() -> NeedState {
  let before = n1()
  NeedState { ..before, obligation_key: n2_key, category: "SOFTWARE", approved_amount: 30_000_000 }
}
fn state_output(raw: Data, name: ByteArray, ada: Int) -> Output {
  Output { address: address.from_script(test_policy), value: assets.from_lovelace(ada) |> assets.add(test_policy, name, 1), datum: InlineDatum(raw), reference_script: None }
}
fn c_output(c: LinkedCommitmentState) -> Output {
  let raw: Data = c
  state_output(raw, c.commitment_id, c.balance + c.technical_deposit)
}
fn n_output(n: NeedState) -> Output {
  let raw: Data = n
  state_output(raw, need_token_name(n.obligation_key), n.technical_deposit)
}
fn a_output(a: AgreementState) -> Output {
  let raw: Data = a
  state_output(raw, agreement_token_name(a.agreement_id), a.technical_deposit)
}
fn order_output(o: OrderRegistryState) -> Output {
  let raw: Data = o
  state_output(raw, order_node_token_name(o.node), o.technical_deposit)
}
fn terms() -> OrderTerms {
  OrderTerms { identity: OrderIdentity { authority_namespace: "COOP", order_reference: "ORDER-001" }, predecessor_ref, technical_deposit: test_deposit }
}
fn id() -> ByteArray { order_id(terms().identity) }
fn economic(c: LinkedCommitmentState, n: NeedState, amount: Int) -> LinkedEconomicLine {
  LinkedEconomicLine { agreement_id: c.agreement_id, economic: EconomicLine {
    commitment_id: c.commitment_id, obligation_key: n.obligation_key, amount, funder: c.funder,
    commitment_agreement_hash: agreement().terms_hash, category: n.category, recipient: n.recipient,
    evidence_hash: n.evidence_hash, approved_amount: n.approved_amount } }
}
fn lines() -> List<SettlementLine> {
  [SettlementLine { commitment_ref: c1_ref, need_ref: n1_ref, amount: 40_000_000 },
    SettlementLine { commitment_ref: c1_ref, need_ref: n2_ref, amount: 30_000_000 },
    SettlementLine { commitment_ref: c2_ref, need_ref: n1_ref, amount: 60_000_000 }]
}
fn payment(key: ByteArray, amount: Int) -> Output {
  let tag: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: test_policy, order_ref: c1_ref, order_id: id(), obligation_key: key }
  Output { address: address.from_verification_key(recipient), value: assets.from_lovelace(amount), datum: InlineDatum(tag), reference_script: None }
}
fn valid_tx() -> Transaction {
  let a = agreement()
  let c = c1()
  let d = c2()
  let x = n1()
  let y = n2()
  let before = initial_order_registry(test_policy, test_deposit)
  let hash = linked_content_hash(test_policy, test_agreement, id(), [economic(c, x, 40_000_000), economic(c, y, 30_000_000), economic(d, x, 60_000_000)])
  let receipt = OrderRegistryState { project_policy: test_policy, node: RegistryNode { key: Some(id()), next_key: None }, content_hash: Some(hash), technical_deposit: test_deposit }
  let lead: Data = LinkedBatchSettlement(terms(), lines())
  let follow: Data = FollowSettlement(c1_ref)
  let record: Data = RecordSettlement(c1_ref)
  let initial = initial_state()
  let root: Data = ProjectState { ..initial, live_commitments: 2 }
  let r = root_output()
  Transaction { ..placeholder,
    inputs: [Input { output_reference: c1_ref, output: c_output(c) }, Input { output_reference: c2_ref, output: c_output(d) },
      Input { output_reference: n1_ref, output: n_output(x) }, Input { output_reference: n2_ref, output: n_output(y) },
      Input { output_reference: a_ref, output: a_output(a) }, Input { output_reference: predecessor_ref, output: order_output(before) },
      Input { output_reference: fee_ref, output: Output { address: address.from_verification_key(funder), value: assets.from_lovelace(test_deposit), datum: NoDatum, reference_script: None } }],
    reference_inputs: [Input { output_reference: root_ref, output: Output { ..r, datum: InlineDatum(root) } }],
    outputs: [c_output(LinkedCommitmentState { ..c, disbursed: 70_000_000, balance: 0 }), c_output(LinkedCommitmentState { ..d, disbursed: 60_000_000, balance: 0 }),
      n_output(NeedState { ..x, paid: 100_000_000 }), n_output(NeedState { ..y, paid: 30_000_000 }),
      a_output(AgreementState { ..a, budget: budget(100_000_000, 30_000_000) }), payment(n1_key, 100_000_000), payment(n2_key, 30_000_000),
      order_output(OrderRegistryState { ..before, node: RegistryNode { key: None, next_key: Some(id()) } }), order_output(receipt)],
    mint: assets.from_asset(test_policy, receipt_token_name(id()), 1), extra_signatories: [funder],
    redeemers: [Pair(Spend(c1_ref), lead), Pair(Spend(c2_ref), follow), Pair(Spend(n1_ref), follow), Pair(Spend(n2_ref), follow), Pair(Spend(a_ref), follow), Pair(Spend(predecessor_ref), follow), Pair(Mint(test_policy), record)] }
}
fn run(tx: Transaction) -> Bool {
  let action: Data = LinkedBatchSettlement(terms(), lines())
  let raw: Data = c1()
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, c1_ref, tx)
}
fn follower(tx: Transaction, ref: OutputReference, raw: Data) -> Bool {
  let action: Data = FollowSettlement(c1_ref)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, ref, tx)
}
fn replace_agreement_input(tx: Transaction, out: Output) -> Transaction {
  Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) { if i.output_reference == a_ref { Input { ..i, output: out } } else { i } }) }
}
fn replace_agreement_output(tx: Transaction, out: Output) -> Transaction {
  let name = agreement_token_name(agreement().agreement_id)
  Transaction { ..tx, outputs: list.map(tx.outputs, fn(o) { if assets.quantity_of(o.value, test_policy, name) != 0 { out } else { o } }) }
}

test accepts_shared_agreement_multicategory() { run(valid_tx()) }
test accepts_followers_and_mint() {
  let tx = valid_tx()
  let a: Data = agreement()
  let c: Data = c2()
  let x: Data = n1()
  let y: Data = n2()
  let o: Data = initial_order_registry(test_policy, test_deposit)
  and { run(tx), follower(tx, a_ref, a), follower(tx, c2_ref, c), follower(tx, n1_ref, x), follower(tx, n2_ref, y), follower(tx, predecessor_ref, o),
    project.project.mint(test_seed, test_opener, test_agreement, RecordSettlement(c1_ref), test_policy, tx) }
}
test rejects_missing_agreement() fail {
  let tx = valid_tx()
  run(Transaction { ..tx, inputs: list.filter(tx.inputs, fn(i) { i.output_reference != a_ref }) })
}
test rejects_reference_only_agreement() fail {
  let tx = valid_tx()
  expect Some(a) = list.find(tx.inputs, fn(i) { i.output_reference == a_ref })
  run(Transaction { ..tx, inputs: list.filter(tx.inputs, fn(i) { i.output_reference != a_ref }), reference_inputs: [a, ..tx.reference_inputs] })
}
test rejects_agreement_counter_reset() fail { run(replace_agreement_output(valid_tx(), a_output(agreement()))) }
test rejects_total_limit() fail {
  let a = agreement()
  let b = a.budget
  run(replace_agreement_input(valid_tx(), a_output(AgreementState { ..a, budget: AgreementBudget { ..b, total_limit: 129_000_000 } })))
}
test rejects_category_limit() fail {
  let a = agreement()
  let b = a.budget
  expect [e, s] = b.categories
  run(replace_agreement_input(valid_tx(), a_output(AgreementState { ..a, budget: AgreementBudget { ..b, categories: [CategoryBudget { ..e, limit: 99_000_000 }, s] } })))
}
test rejects_need_limit() fail {
  let a = agreement()
  let b = a.budget
  expect [e, s] = b.needs
  run(replace_agreement_input(valid_tx(), a_output(AgreementState { ..a, budget: AgreementBudget { ..b, needs: [NeedBudget { ..e, limit: 99_000_000 }, s] } })))
}
test rejects_historical_consumption() fail {
  let a = agreement()
  run(replace_agreement_input(valid_tx(), a_output(AgreementState { ..a, budget: budget(1, 0) })))
}
test rejects_changed_terms_on_successor() fail {
  let a = agreement()
  run(replace_agreement_output(valid_tx(), a_output(AgreementState { ..a, budget: budget(100_000_000, 30_000_000), terms_hash: n1_key })))
}
test rejects_missing_agreement_nft() fail {
  let a = a_output(agreement())
  run(replace_agreement_input(valid_tx(), Output { ..a, value: assets.from_lovelace(test_deposit) }))
}
test rejects_duplicate_successor() fail {
  let tx = valid_tx()
  let a = agreement()
  let out = a_output(AgreementState { ..a, budget: budget(100_000_000, 30_000_000) })
  run(Transaction { ..tx, outputs: [out, ..tx.outputs] })
}
test rejects_missing_funder_signature() fail {
  let tx = valid_tx()
  run(Transaction { ..tx, extra_signatories: [test_opener] })
}
test rejects_missing_payment() fail {
  let tx = valid_tx()
  run(Transaction { ..tx, outputs: list.filter(tx.outputs, fn(o) { o != payment(n1_key, 100_000_000) }) })
}
test rejects_closing_root() fail {
  let tx = valid_tx()
  let r = root_output()
  let initial = initial_state()
  let raw: Data = ProjectState { ..initial, phase: Closing, live_commitments: 2 }
  run(Transaction { ..tx, reference_inputs: [Input { output_reference: root_ref, output: Output { ..r, datum: InlineDatum(raw) } }] })
}
test rejects_missing_agreement_redeemer() fail {
  let tx = valid_tx()
  run(Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(pair) { pair.1st != Spend(a_ref) }) })
}
test rejects_legacy_anchor_for_linked_inputs() fail {
  let tx = valid_tx()
  let action: Data = BatchSettlement(terms(), lines())
  let raw: Data = c1()
  let changed = Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(pair) { if pair.1st == Spend(c1_ref) { Pair(Spend(c1_ref), action) } else { pair } }) }
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, c1_ref, changed)
}
test rejects_wrong_mint() fail {
  let tx = valid_tx()
  run(Transaction { ..tx, mint: assets.from_asset(test_policy, receipt_token_name(id()), 2) })
}
test rejects_old_receipt_content() fail {
  let tx = valid_tx()
  let receipt = OrderRegistryState { project_policy: test_policy, node: RegistryNode { key: Some(id()), next_key: None }, content_hash: Some(test_agreement), technical_deposit: test_deposit }
  run(Transaction { ..tx, outputs: list.map(tx.outputs, fn(o) { if assets.quantity_of(o.value, test_policy, receipt_token_name(id())) != 0 { order_output(receipt) } else { o } }) })
}


// Un segundo acuerdo conserva su identidad y contador propios, aunque el
// mismo participante firme ambos. No se requiere consumir la raíz.
fn second_agreement() -> AgreementState {
  let a = agreement()
  AgreementState { ..a, agreement_reference: "COOP-002", agreement_id: agreement_key(funder, "COOP-002") }
}
fn independent_agreements_tx() -> Transaction {
  let tx = valid_tx()
  let a = agreement()
  let b = second_agreement()
  let c = c2()
  let linked = LinkedCommitmentState { ..c, agreement_id: b.agreement_id }
  let hash = linked_content_hash(test_policy, test_agreement, id(), [economic(c1(), n1(), 40_000_000), economic(c1(), n2(), 30_000_000), economic(linked, n1(), 60_000_000)])
  let receipt = OrderRegistryState { project_policy: test_policy, node: RegistryNode { key: Some(id()), next_key: None }, content_hash: Some(hash), technical_deposit: test_deposit }
  let follow: Data = FollowSettlement(c1_ref)
  let inputs = list.map(tx.inputs, fn(i) { if i.output_reference == c2_ref { Input { ..i, output: c_output(linked) } } else { i } })
  let outputs = list.map(tx.outputs, fn(o) {
    if assets.quantity_of(o.value, test_policy, linked.commitment_id) != 0 {
      c_output(LinkedCommitmentState { ..linked, disbursed: 60_000_000, balance: 0 })
    } else if assets.quantity_of(o.value, test_policy, agreement_token_name(a.agreement_id)) != 0 {
      a_output(AgreementState { ..a, budget: budget(40_000_000, 30_000_000) })
    } else if assets.quantity_of(o.value, test_policy, receipt_token_name(id())) != 0 {
      order_output(receipt)
    } else { o }
  })
  Transaction { ..tx, inputs: [Input { output_reference: a2_ref, output: a_output(b) }, ..inputs],
    outputs: [a_output(AgreementState { ..b, budget: budget(60_000_000, 0) }), ..outputs],
    redeemers: [Pair(Spend(a2_ref), follow), ..tx.redeemers] }
}
test accepts_two_independent_agreements() { run(independent_agreements_tx()) }
test rejects_unused_agreement() fail {
  let tx = valid_tx()
  let b = second_agreement()
  let follow: Data = FollowSettlement(c1_ref)
  run(Transaction { ..tx, inputs: [Input { output_reference: a2_ref, output: a_output(b) }, ..tx.inputs],
    outputs: [a_output(b), ..tx.outputs], redeemers: [Pair(Spend(a2_ref), follow), ..tx.redeemers] })
}
test rejects_cross_agreement_debit() fail {
  let tx = independent_agreements_tx()
  let a = agreement()
  run(replace_agreement_output(tx, a_output(AgreementState { ..a, budget: budget(100_000_000, 30_000_000) })))
}


// FIX-002F4A: misma fixture financiera y contrato de delegación nuevo.
const specialist_hash = #"88888888888888888888888888888888888888888888888888888888"
const foreign_hash = #"99999999999999999999999999999999999999999999999999999999"
const anchor = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 0 }
const probe_follower_ref = OutputReference { transaction_id: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", output_index: 1 }

fn probe_request() -> SettlementForward {
  SettlementForward { policy: test_policy, anchor, agreement_hash: test_agreement }
}

fn probe_forward_as(tx: Transaction, account: Credential, amount: Int, forward: SettlementForward) -> Transaction {
  let raw: Data = forward
  Transaction { ..tx, withdrawals: [Pair(account, amount)], redeemers: list.concat(tx.redeemers, [Pair(Withdraw(account), raw)]) }
}

fn probe_forwarded() -> Transaction {
  probe_forward_as(valid_tx(), Script(specialist_hash), 0, probe_request())
}

fn probe_spend(tx: Transaction, ref: OutputReference) -> Bool {
  expect Some(input) = list.find(tx.inputs, fn(i) { i.output_reference == ref })
  expect InlineDatum(raw) = input.output.datum
  expect Some(action) = pairs.get_first(tx.redeemers, Spend(ref))
  project_modular_probe.project_modular_probe.spend(test_seed, test_opener, test_agreement, specialist_hash, Some(raw), action, ref, tx)
}

fn probe_mint(tx: Transaction) -> Bool {
  project_modular_probe.project_modular_probe.mint(test_seed, test_opener, test_agreement, specialist_hash, RecordSettlement(anchor), test_policy, tx)
}

fn probe_settle(tx: Transaction) -> Bool {
  settlement_modular_probe.settlement_modular_probe.withdraw(probe_request(), Script(specialist_hash), tx)
}

fn probe_replace_action(tx: Transaction, ref: OutputReference, action: Data) -> Transaction {
  Transaction { ..tx, redeemers: list.map(tx.redeemers, fn(p) { if p.1st == Spend(ref) { Pair(Spend(ref), action) } else { p } }) }
}

test modular_accepts_complete_delegation() {
  let tx = probe_forwarded()
  and {
    probe_mint(tx),
    list.all(tx.inputs, fn(i) {
      if i.output.address == address.from_script(test_policy) { probe_spend(tx, i.output_reference) } else { True }
    }),
    probe_settle(tx),
  }
}

test modular_rejects_missing_withdrawal_anchor() fail { probe_spend(valid_tx(), anchor) }
test modular_rejects_missing_withdrawal_follower() fail { probe_spend(valid_tx(), probe_follower_ref) }
test modular_rejects_missing_withdrawal_mint() fail { probe_mint(valid_tx()) }
test modular_rejects_redeemer_without_withdrawal() fail {
  let tx = probe_forwarded()
  probe_spend(Transaction { ..tx, withdrawals: [] }, anchor)
}
test modular_rejects_withdrawal_without_redeemer() fail {
  let tx = valid_tx()
  probe_mint(Transaction { ..tx, withdrawals: [Pair(Script(specialist_hash), 0)] })
}
test modular_rejects_nonzero_withdrawal() fail { probe_mint(probe_forward_as(valid_tx(), Script(specialist_hash), 1, probe_request())) }
test modular_rejects_wrong_specialist() fail { probe_spend(probe_forward_as(valid_tx(), Script(foreign_hash), 0, probe_request()), anchor) }
test modular_rejects_key_instead_of_script() fail { probe_mint(probe_forward_as(valid_tx(), VerificationKey(specialist_hash), 0, probe_request())) }
test modular_rejects_other_project() fail {
  let f = probe_request()
  probe_mint(probe_forward_as(valid_tx(), Script(specialist_hash), 0, SettlementForward { ..f, policy: foreign_hash }))
}
test modular_rejects_other_anchor() fail {
  let f = probe_request()
  probe_spend(probe_forward_as(valid_tx(), Script(specialist_hash), 0, SettlementForward { ..f, anchor: probe_follower_ref }), anchor)
}
test modular_rejects_other_agreement() fail {
  let f = probe_request()
  probe_spend(probe_forward_as(valid_tx(), Script(specialist_hash), 0, SettlementForward { ..f, agreement_hash: #"0000000000000000000000000000000000000000000000000000000000000000" }), probe_follower_ref)
}
test modular_rejects_anchor_missing_from_inputs() fail {
  let tx = probe_forwarded()
  probe_mint(Transaction { ..tx, inputs: list.filter(tx.inputs, fn(i) { i.output_reference != anchor }) })
}
test modular_rejects_foreign_anchor_address() fail {
  let tx = probe_forwarded()
  probe_mint(Transaction { ..tx, inputs: list.map(tx.inputs, fn(i) {
    if i.output_reference == anchor { Input { ..i, output: Output { ..i.output, address: address.from_script(foreign_hash) } } } else { i }
  }) })
}
test modular_rejects_historical_anchor() fail {
  let tx = probe_forwarded()
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(anchor))
  expect action: ProjectSpendAction = raw
  expect LinkedBatchSettlement(terms, lines) = action
  let legacy: Data = BatchSettlement(terms, lines)
  probe_mint(probe_replace_action(tx, anchor, legacy))
}
test modular_rejects_historical_spend() fail {
  let tx = probe_forwarded()
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(anchor))
  expect action: ProjectSpendAction = raw
  expect LinkedBatchSettlement(terms, lines) = action
  let legacy: Data = BatchSettlement(terms, lines)
  probe_spend(probe_replace_action(tx, anchor, legacy), anchor)
}
test modular_rejects_self_follow() fail {
  let action: Data = FollowSettlement(probe_follower_ref)
  probe_spend(probe_replace_action(probe_forwarded(), probe_follower_ref, action), probe_follower_ref)
}
test modular_specialist_rejects_missing_withdrawal() fail { probe_settle(valid_tx()) }
test modular_specialist_rejects_nonzero_withdrawal() fail { probe_settle(probe_forward_as(valid_tx(), Script(specialist_hash), 1, probe_request())) }
test modular_specialist_rejects_missing_signature() fail {
  let tx = probe_forwarded()
  probe_settle(Transaction { ..tx, extra_signatories: [] })
}
test modular_specialist_rejects_missing_root() fail {
  let tx = probe_forwarded()
  probe_settle(Transaction { ..tx, reference_inputs: [] })
}
test modular_specialist_rejects_missing_payment_or_successor() fail {
  let tx = probe_forwarded()
  probe_settle(Transaction { ..tx, outputs: [] })
}
test modular_specialist_rejects_missing_mint_redeemer() fail {
  let tx = probe_forwarded()
  probe_settle(Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Mint(test_policy) }) })
}
test modular_specialist_rejects_missing_follower_redeemer() fail {
  let tx = probe_forwarded()
  probe_settle(Transaction { ..tx, redeemers: list.filter(tx.redeemers, fn(p) { p.1st != Spend(probe_follower_ref) }) })
}


test modular_accepts_two_independent_agreements() {
  let tx = probe_forward_as(independent_agreements_tx(), Script(specialist_hash), 0, probe_request())
  and {
    probe_mint(tx),
    list.all(tx.inputs, fn(i) {
      if i.output.address == address.from_script(test_policy) { probe_spend(tx, i.output_reference) } else { True }
    }),
    probe_settle(tx),
  }
}

test modular_specialist_rejects_agreement_reset() fail {
  probe_settle(replace_agreement_output(probe_forwarded(), a_output(agreement())))
}

test modular_specialist_rejects_wrong_payment() fail {
  let tx = probe_forwarded()
  probe_settle(Transaction { ..tx, outputs: list.filter(tx.outputs, fn(o) { o != payment(n1_key, 100_000_000) }) })
}
