use aiken/builtin.{cons_bytearray, less_than_bytearray}
use aiken/collection/list
use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Mint, NoDatum, Output, OutputReference, ScriptPurpose, Spend, Transaction, placeholder}
use grantflow/identity.{need_token_name}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/order_identity.{EconomicLine, OrderIdentity, content_hash, order_id}
use grantflow/order_registry.{OrderRegistryState, initial_order_registry, order_node_token_name, receipt_token_name}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_policy}
use grantflow/types.{BatchSettlement, CommitmentState, FollowSettlement, NeedState, OrderTerms, ProjectState, RecordSettlement, SettlementLine, SettlementPayment}

// Exclusivo de pruebas. Los identificadores y firmas son sintéticos.
const deposit = 5_000_000
const unit = 3_000_000
const limit = 1_000_000_000
const fee = 1_000_000
const zero31 = #"00000000000000000000000000000000000000000000000000000000000000"
const zero27 = #"000000000000000000000000000000000000000000000000000000"

pub type Edge { c: Int, n: Int }
pub type Scenario { tx: Transaction, anchor: OutputReference }

fn key(i: Int) -> ByteArray { cons_bytearray(i, zero31) }
fn funder(i: Int) -> ByteArray { cons_bytearray(i + 1, zero27) }
fn recipient() -> ByteArray { funder(80) }
fn ref(epoch: Int, index: Int) -> OutputReference {
  OutputReference { transaction_id: key(epoch + 1), output_index: index }
}

pub fn matrix(c: Int, n: Int) -> List<Edge> {
  list.flat_map(list.range(0, c - 1), fn(i) {
    list.map(list.range(0, n - 1), fn(j) { Edge { c: i, n: j } })
  })
}

pub fn disjoint(n: Int) -> List<Edge> {
  list.map(list.range(0, n - 1), fn(i) { Edge { c: i, n: i } })
}

fn debit(edges: List<Edge>, i: Int) -> Int {
  unit * list.length(list.filter(edges, fn(e) { e.c == i }))
}
fn credit(edges: List<Edge>, i: Int) -> Int {
  unit * list.length(list.filter(edges, fn(e) { e.n == i }))
}

fn commitment(i: Int, paid: Int) -> CommitmentState {
  CommitmentState { project_policy: test_policy, commitment_id: key(i + 1),
    funder: funder(i), commitment_agreement_hash: test_agreement, category: "EQUIPMENT",
    contributed: limit, disbursed: paid, refunded: 0, balance: limit - paid,
    technical_deposit: deposit }
}
fn need(i: Int, paid: Int) -> NeedState {
  NeedState { project_policy: test_policy, obligation_key: key(i + 40),
    category: "EQUIPMENT", approved_amount: limit, paid, recipient: recipient(),
    evidence_hash: test_agreement, technical_deposit: deposit }
}
fn c_output(c: CommitmentState) -> Output {
  let raw: Data = c
  Output { address: address.from_script(test_policy),
    value: assets.from_lovelace(c.balance + c.technical_deposit) |> assets.add(test_policy, c.commitment_id, 1),
    datum: InlineDatum(raw), reference_script: None }
}
fn n_output(n: NeedState) -> Output {
  let raw: Data = n
  Output { address: address.from_script(test_policy),
    value: assets.from_lovelace(n.technical_deposit) |> assets.add(test_policy, need_token_name(n.obligation_key), 1),
    datum: InlineDatum(raw), reference_script: None }
}
fn o_output(o: OrderRegistryState) -> Output {
  let raw: Data = o
  Output { address: address.from_script(test_policy),
    value: assets.from_lovelace(o.technical_deposit) |> assets.add(test_policy, order_node_token_name(o.node), 1),
    datum: InlineDatum(raw), reference_script: None }
}
fn payment(i: Int, delta: Int, anchor: OutputReference, id: ByteArray) -> Output {
  let tag: Data = SettlementPayment { domain: "GRANTFLOW/PAYMENT/V1", project_policy: test_policy,
    order_ref: anchor, order_id: id, obligation_key: key(i + 40) }
  Output { address: address.from_verification_key(recipient()), value: assets.from_lovelace(delta),
    datum: InlineDatum(tag), reference_script: None }
}
fn identity(reference: ByteArray) -> OrderIdentity {
  OrderIdentity { authority_namespace: "TEST", order_reference: reference }
}
fn economic(edges: List<Edge>) -> List<EconomicLine> {
  list.map(edges, fn(e) {
    let c = commitment(e.c, 0)
    let n = need(e.n, 0)
    EconomicLine { commitment_id: c.commitment_id, obligation_key: n.obligation_key,
      amount: unit, funder: c.funder, commitment_agreement_hash: c.commitment_agreement_hash,
      category: n.category, recipient: n.recipient, evidence_hash: n.evidence_hash, approved_amount: n.approved_amount }
  })
}
fn build(c_count: Int, n_count: Int, edges: List<Edge>, epoch: Int, order: OrderIdentity, before: OrderRegistryState, pred_index: Int) -> Scenario {
  let cs = list.range(0, c_count - 1)
  let ns = list.range(0, n_count - 1)
  let anchor = ref(epoch, 0)
  let predecessor_ref = ref(epoch, pred_index)
  let id = order_id(order)
  let hash = content_hash(test_policy, test_agreement, id, economic(edges))
  let terms = OrderTerms { identity: order, predecessor_ref, technical_deposit: deposit }
  let lines = list.map(edges, fn(e) { SettlementLine { commitment_ref: ref(epoch, e.c), need_ref: ref(epoch, c_count + e.n), amount: unit } })
  let ci = list.map(cs, fn(i) { Input { output_reference: ref(epoch, i), output: c_output(commitment(i, epoch * debit(edges, i))) } })
  let ni = list.map(ns, fn(i) { Input { output_reference: ref(epoch, c_count + i), output: n_output(need(i, epoch * credit(edges, i))) } })
  let co = list.map(cs, fn(i) { c_output(commitment(i, (epoch + 1) * debit(edges, i))) })
  let no = list.map(ns, fn(i) { n_output(need(i, (epoch + 1) * credit(edges, i))) })
  let po = list.map(ns, fn(i) { payment(i, credit(edges, i), anchor, id) })
  let after = OrderRegistryState { ..before, node: RegistryNode { key: before.node.key, next_key: Some(id) } }
  let receipt = OrderRegistryState { project_policy: test_policy, node: RegistryNode { key: Some(id), next_key: before.node.next_key },
    content_hash: Some(hash), technical_deposit: deposit }
  let funding = Input { output_reference: OutputReference { transaction_id: key(100 + epoch), output_index: 0 },
    output: Output { address: address.from_verification_key(funder(0)), value: assets.from_lovelace(deposit + fee), datum: NoDatum, reference_script: None } }
  let rs = initial_state()
  let root: Data = ProjectState { ..rs, live_commitments: c_count }
  let r = root_output()
  let states = list.concat(ci, list.concat(ni, [Input { output_reference: predecessor_ref, output: o_output(before) }]))
  let lead: Data = BatchSettlement(terms, lines)
  let follow: Data = FollowSettlement(anchor)
  let mint: Data = RecordSettlement(anchor)
  let spends = list.map(states, fn(i) {
    let action = if i.output_reference == anchor { lead } else { follow }
    Pair(Spend(i.output_reference), action)
  })
  let redeemers: Pairs<ScriptPurpose, Data> = list.concat(spends, [Pair(Mint(test_policy), mint)])
  Scenario { anchor, tx: Transaction { ..placeholder,
    id: key(epoch + 2), fee,
    inputs: list.concat(states, [funding]),
    reference_inputs: [Input { output_reference: OutputReference { transaction_id: key(90), output_index: 0 }, output: Output { ..r, datum: InlineDatum(root) } }],
    outputs: list.concat(co, list.concat(no, list.concat(po, [o_output(after), o_output(receipt)]))),
    mint: assets.from_asset(test_policy, receipt_token_name(id), 1),
    extra_signatories: list.map(cs, funder), redeemers } }
}

pub fn initial(c: Int, n: Int, edges: List<Edge>) -> Scenario {
  build(c, n, edges, 0, identity("ORDER-1"), initial_order_registry(test_policy, deposit), c + 2 * n)
}

// Segundo pago: se conservan los saldos e identidades del primero.
// Con el mismo OrderId se intenta insertar otra vez el comprobante.
pub fn second(replay: Bool) -> Scenario {
  let first = initial(1, 1, matrix(1, 1))
  let old_id = order_id(identity("ORDER-1"))
  let order = if replay { identity("ORDER-1") } else { identity("ORDER-2") }
  let sentinel = replay || less_than_bytearray(order_id(order), old_id)
  let pred_index = if sentinel { 3 } else { 4 }
  expect Some(out) = list.at(first.tx.outputs, pred_index)
  expect InlineDatum(raw) = out.datum
  expect before: OrderRegistryState = raw
  build(1, 1, matrix(1, 1), 1, order, before, pred_index)
}

// Verifica el balance de TODOS los activos, no solo el principal.
// No verifica firmas, comisiones mínimas, colateral ni reglas del ledger.
pub fn conserved(tx: Transaction) -> Bool {
  let consumed = list.foldl(tx.inputs, tx.mint, fn(i, total) { assets.merge(total, i.output.value) })
  let produced = list.foldl(tx.outputs, assets.from_lovelace(tx.fee), fn(o, total) { assets.merge(total, o.value) })
  consumed == produced
}

// Cada entrada de protocolo de la segunda operación es una salida real
// del primer contexto, incluida la referencia y su datum actualizado.
pub fn matches_previous(first: Transaction, next: Transaction) -> Bool {
  let protocol_inputs = list.filter(next.inputs, fn(i) { i.output.address == address.from_script(test_policy) })
  list.length(protocol_inputs) == 3 && list.all(protocol_inputs, fn(i) {
    i.output_reference.transaction_id == first.id && list.at(first.outputs, i.output_reference.output_index) == Some(i.output)
  })
}
