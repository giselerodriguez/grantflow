use aiken/builtin.{blake2b_256}
use aiken/cbor
use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, OutputReference, Mint, Spend, Transaction}
use grantflow/agreement.{valid_agreement_output}
use grantflow/agreement_budget.{valid_agreement_debit}
use grantflow/identity.{agreement_token_name, project_token_name}
use grantflow/linked_commitment.{valid_linked_commitment_output}
use grantflow/order_identity.{EconomicLine, canonical_lines, order_id, valid_order_identity}
use grantflow/order_registry.{validate_receipt}
use grantflow/policy.{linked_category_eligible}
use grantflow/project_state.{valid_root}
use grantflow/settlement.{max_lines}
use grantflow/settlement_outputs.{valid_need_output}
use grantflow/settlement_participants.{credit}
use grantflow/types.{AgreementCharge, AgreementState, FollowSettlement, LinkedBatchSettlement, LinkedCommitmentState, NeedState, OrderTerms, ProjectState, RecordSettlement, SettlementLine}

// Identidad económica del acuerdo incluida explícitamente; mismo registro
// antirreplay de órdenes, dominio de contenido distinto del perfil histórico.
pub type LinkedEconomicLine {
  agreement_id: ByteArray,
  economic: EconomicLine,
}

type LinkedContent {
  domain: ByteArray,
  policy: PolicyId,
  project_agreement_hash: ByteArray,
  asset: ByteArray,
  order_id: ByteArray,
  lines: List<LinkedEconomicLine>,
}

pub fn linked_content_hash(policy: PolicyId, project_agreement_hash: ByteArray, id: ByteArray, lines: List<LinkedEconomicLine>) -> ByteArray {
  LinkedContent { domain: "GRANTFLOW/ORDER-CONTENT/LINKED/V1", policy, project_agreement_hash, asset: "ADA", order_id: id, lines }
    |> cbor.serialise |> blake2b_256
}

type Participant {
  LinkedDebit(OutputReference, LinkedCommitmentState, Int)
  LinkedCredit(OutputReference, NeedState, Int)
  AgreementDebit(OutputReference, AgreementState)
}

type Totals { debit: Int, credit: Int }

fn participant_ref(p: Participant) -> OutputReference {
  when p is {
    LinkedDebit(ref, _, _) -> ref
    LinkedCredit(ref, _, _) -> ref
    AgreementDebit(ref, _) -> ref
  }
}

fn authenticate(input: Input, lines: List<SettlementLine>, policy: PolicyId) -> Participant {
  let ref = input.output_reference
  let totals = list.foldl(lines, Totals { debit: 0, credit: 0 }, fn(line, acc) {
    Totals {
      debit: if line.commitment_ref == ref { acc.debit + line.amount } else { acc.debit },
      credit: if line.need_ref == ref { acc.credit + line.amount } else { acc.credit },
    }
  })
  expect InlineDatum(raw) = input.output.datum
  if totals.debit > 0 {
    expect True = totals.credit == 0
    expect state: LinkedCommitmentState = raw
    expect True = valid_linked_commitment_output(input.output, state, policy)
    LinkedDebit(ref, state, totals.debit)
  } else if totals.credit > 0 {
    expect state: NeedState = raw
    expect True = valid_need_output(input.output, state, policy)
    LinkedCredit(ref, state, totals.credit)
  } else {
    expect state: AgreementState = raw
    expect True = valid_agreement_output(input.output, state, policy)
    AgreementDebit(ref, state)
  }
}

fn matches_agreement(p: Participant, id: ByteArray) -> Bool {
  when p is {
    AgreementDebit(_, state) -> state.agreement_id == id
    _ -> False
  }
}

fn project_line(line: SettlementLine, participants: List<Participant>) -> LinkedEconomicLine {
  expect Some(c) = list.find(participants, fn(p) { participant_ref(p) == line.commitment_ref })
  expect Some(n) = list.find(participants, fn(p) { participant_ref(p) == line.need_ref })
  expect LinkedDebit(_, commitment, _) = c
  expect LinkedCredit(_, need, _) = n
  // Sólo acuerdos consumidos y autenticados; una referencia de lectura no basta.
  expect [a] = list.filter(participants, fn(p) { matches_agreement(p, commitment.agreement_id) })
  expect AgreementDebit(_, agreement) = a
  expect True = linked_category_eligible(commitment, agreement, need)
  LinkedEconomicLine { agreement_id: agreement.agreement_id,
    economic: EconomicLine { commitment_id: commitment.commitment_id, obligation_key: need.obligation_key,
      amount: line.amount, funder: commitment.funder, commitment_agreement_hash: agreement.terms_hash,
      category: need.category, recipient: need.recipient, evidence_hash: need.evidence_hash,
      approved_amount: need.approved_amount } }
}

fn debit_commitment(before: LinkedCommitmentState, delta: Int, policy: PolicyId, tx: Transaction) -> Bool {
  expect True = delta > 0 && delta <= before.balance && before.refunded == 0
  expect [successor] = list.filter(tx.outputs, fn(out) {
    assets.quantity_of(out.value, policy, before.commitment_id) != 0
  })
  let after = LinkedCommitmentState { ..before, disbursed: before.disbursed + delta, balance: before.balance - delta }
  and {
    list.has(tx.extra_signatories, before.funder),
    valid_linked_commitment_output(successor, after, policy),
  }
}

fn debit_agreement(before: AgreementState, economic: List<LinkedEconomicLine>, policy: PolicyId, tx: Transaction) -> Bool {
  let charges = list.filter(economic, fn(line) { line.agreement_id == before.agreement_id })
    |> list.map(fn(line) {
      AgreementCharge { obligation_key: line.economic.obligation_key, category: line.economic.category, amount: line.economic.amount }
    })
  expect [successor] = list.filter(tx.outputs, fn(out) {
    assets.quantity_of(out.value, policy, agreement_token_name(before.agreement_id)) != 0
  })
  expect InlineDatum(raw) = successor.datum
  expect after: AgreementState = raw
  and {
    // debit_budget rechaza cargos vacíos: no se admite un acuerdo ajeno.
    valid_agreement_debit(before, after, charges),
    valid_agreement_output(successor, after, policy),
  }
}

// Un ancla valida la orden completa; todos los inputs de la política o del
// script se clasifican exactamente una vez, salvo el predecesor del recibo.
// No habilita la emisión de compromisos vinculados (FIX-002D3).
pub fn validate_linked_batch(own_input: Input, terms: OrderTerms, lines: List<SettlementLine>, agreement_hash: ByteArray, tx: Transaction) -> Bool {
  expect Script(policy) = own_input.output.address.payment_credential
  let anchor = own_input.output_reference
  expect Some(first) = list.head(lines)
  expect True = first.commitment_ref == anchor && list.length(lines) <= max_lines
  expect True = valid_order_identity(terms.identity)
  let id = order_id(terms.identity)
  let mint_action: Data = RecordSettlement(anchor)
  expect True = pairs.get_first(tx.redeemers, Mint(policy)) == Some(mint_action)
  expect True = terms.predecessor_ref != anchor
  expect Some(predecessor) = list.find(tx.inputs, fn(i) { i.output_reference == terms.predecessor_ref })
  expect [root] = list.filter(tx.reference_inputs, fn(i) {
    assets.quantity_of(i.output.value, policy, project_token_name) != 0
  })
  expect InlineDatum(root_raw) = root.output.datum
  expect root_state: ProjectState = root_raw
  expect True = valid_root(root.output, root_state, policy, agreement_hash)
  expect True = list.all(lines, fn(line) { line.amount > 0 && line.commitment_ref != line.need_ref })
  let inputs = list.filter(tx.inputs, fn(i) {
    i.output_reference != terms.predecessor_ref &&
      (i.output.address.payment_credential == Script(policy) || dict.to_pairs(assets.tokens(i.output.value, policy)) != [])
  })
  let participants = list.map(inputs, fn(input) { authenticate(input, lines, policy) })
  let economic = list.map(lines, fn(line) { project_line(line, participants) })
  expect True = canonical_lines(list.map(economic, fn(line) { line.economic }))
  let hash = linked_content_hash(policy, agreement_hash, id, economic)
  expect True = validate_receipt(predecessor, id, hash, terms.technical_deposit, policy, tx)
  let follow: Data = FollowSettlement(anchor)
  expect True = pairs.get_first(tx.redeemers, Spend(terms.predecessor_ref)) == Some(follow)
  list.all(participants, fn(p) {
    let ref = participant_ref(p)
    let expected: Data = if ref == anchor { LinkedBatchSettlement(terms, lines) } else { FollowSettlement(anchor) }
    expect True = pairs.get_first(tx.redeemers, Spend(ref)) == Some(expected)
    when p is {
      LinkedDebit(_, state, delta) -> debit_commitment(state, delta, policy, tx)
      LinkedCredit(_, state, delta) -> credit(state, delta, policy, anchor, id, tx)
      AgreementDebit(_, state) -> debit_agreement(state, economic, policy, tx)
    }
  })
}
