use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, OutputReference, Spend, Transaction}
use grantflow/identity.{need_token_name}
use grantflow/order_identity.{EconomicLine}
use grantflow/policy.{category_eligible}
use grantflow/settlement_outputs.{valid_commitment_output, valid_need_output}
use grantflow/settlement_state.{valid_commitment_debit, valid_need_credit}
use grantflow/types.{BatchSettlement, CommitmentState, FollowSettlement, NeedState, OrderTerms, SettlementLine, SettlementPayment}

// Datos internos derivados exclusivamente de entradas autenticadas.
// No forman parte de los datums, redeemers ni del formato económico público.
pub type Participant {
  DebitParticipant(OutputReference, CommitmentState, Int)
  CreditParticipant(OutputReference, NeedState, Int)
}

type Totals { debit: Int, credit: Int }

// El llamador ya comprobó que todas las líneas son positivas. Por tanto,
// un total cero equivale a ausencia de líneas de ese rol.
pub fn authenticate_participant(input: Input, lines: List<SettlementLine>, policy: PolicyId) -> Participant {
  let ref = input.output_reference
  let totals = list.foldl(lines, Totals { debit: 0, credit: 0 }, fn(line, acc) {
    Totals {
      debit: if line.commitment_ref == ref { acc.debit + line.amount } else { acc.debit },
      credit: if line.need_ref == ref { acc.credit + line.amount } else { acc.credit },
    }
  })
  expect InlineDatum(raw) = input.output.datum
  if totals.debit > 0 && totals.credit == 0 {
    expect state: CommitmentState = raw
    expect True = valid_commitment_output(input.output, state, policy)
    DebitParticipant(ref, state, totals.debit)
  } else {
    expect True = totals.credit > 0 && totals.debit == 0
    expect state: NeedState = raw
    expect True = valid_need_output(input.output, state, policy)
    CreditParticipant(ref, state, totals.credit)
  }
}

fn participant_ref(p: Participant) -> OutputReference {
  when p is {
    DebitParticipant(ref, _, _) -> ref
    CreditParticipant(ref, _, _) -> ref
  }
}

// La proyección canónica reutiliza los estados ya autenticados en vez de
// volver a decodificar y comprobar su custodia por cada arista.
pub fn economic_line(line: SettlementLine, participants: List<Participant>) -> EconomicLine {
  expect Some(c_part) = list.find(participants, fn(p) { participant_ref(p) == line.commitment_ref })
  expect Some(n_part) = list.find(participants, fn(p) { participant_ref(p) == line.need_ref })
  expect DebitParticipant(_, c, _) = c_part
  expect CreditParticipant(_, n, _) = n_part
  expect True = category_eligible(c, n)
  EconomicLine { commitment_id: c.commitment_id, obligation_key: n.obligation_key,
    amount: line.amount, funder: c.funder, commitment_agreement_hash: c.commitment_agreement_hash,
    category: n.category, recipient: n.recipient, evidence_hash: n.evidence_hash,
    approved_amount: n.approved_amount }
}

fn debit(before: CommitmentState, delta: Int, policy: PolicyId, tx: Transaction) -> Bool {
  expect [successor] = list.filter(tx.outputs, fn(out) {
    assets.quantity_of(out.value, policy, before.commitment_id) != 0
  })
  expect InlineDatum(next_raw) = successor.datum
  expect after: CommitmentState = next_raw
  and {
    list.has(tx.extra_signatories, before.funder),
    valid_commitment_debit(before, after, delta),
    valid_commitment_output(successor, after, policy),
  }
}

pub fn credit(before: NeedState, delta: Int, policy: PolicyId, anchor: OutputReference, id: ByteArray, tx: Transaction) -> Bool {
  let name = need_token_name(before.obligation_key)
  expect [successor] = list.filter(tx.outputs, fn(out) {
    assets.quantity_of(out.value, policy, name) != 0
  })
  expect InlineDatum(next_raw) = successor.datum
  expect after: NeedState = next_raw
  // Un pago por necesidad, identificado por proyecto y orden. No puede
  // satisfacer otro crédito aunque ambos tengan el mismo destinatario.
  let tag: Data = SettlementPayment {
    domain: "GRANTFLOW/PAYMENT/V1",
    project_policy: policy,
    order_ref: anchor,
    order_id: id,
    obligation_key: before.obligation_key,
  }
  expect [payment] = list.filter(tx.outputs, fn(out) { out.datum == InlineDatum(tag) })
  and {
    valid_need_credit(before, after, delta),
    valid_need_output(successor, after, policy),
    payment.address == address.from_verification_key(before.recipient),
    payment.value == assets.from_lovelace(delta),
    payment.reference_script == None,
  }
}

pub fn validate_participant(p: Participant, terms: OrderTerms, lines: List<SettlementLine>, policy: PolicyId, anchor: OutputReference, id: ByteArray, tx: Transaction) -> Bool {
  let ref = participant_ref(p)
  let expected: Data = if ref == anchor { BatchSettlement(terms, lines) } else { FollowSettlement(anchor) }
  expect True = pairs.get_first(tx.redeemers, Spend(ref)) == Some(expected)
  when p is {
    DebitParticipant(_, state, delta) -> debit(state, delta, policy, tx)
    CreditParticipant(_, state, delta) -> credit(state, delta, policy, anchor, id, tx)
  }
}
