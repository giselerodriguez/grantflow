use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/address.{Script}
use cardano/assets.{Assets, PolicyId}
use cardano/transaction.{InlineDatum, Input, Output, OutputReference, Spend, Transaction}
use grantflow/identity.{need_token_name, project_token_name}
use grantflow/policy.{category_eligible}
use grantflow/project_state.{valid_root}
use grantflow/settlement_state.{valid_commitment, valid_commitment_debit, valid_need, valid_need_credit}
use grantflow/types.{BatchSettlement, CommitmentState, FollowSettlement, NeedState, ProjectSpendAction, ProjectState, SettlementLine, SettlementPayment}

// Límite experimental de complejidad, no límite definitivo del protocolo.
pub const max_lines = 16

fn commitment_value(c: CommitmentState) -> Assets {
  assets.from_lovelace(c.balance + c.technical_deposit)
    |> assets.add(c.project_policy, c.commitment_id, 1)
}

fn need_value(n: NeedState) -> Assets {
  assets.from_lovelace(n.technical_deposit)
    |> assets.add(n.project_policy, need_token_name(n.obligation_key), 1)
}

fn valid_commitment_output(out: Output, c: CommitmentState, policy: PolicyId) -> Bool {
  let raw: Data = c
  and {
    valid_commitment(c),
    c.project_policy == policy,
    out.address == address.from_script(policy),
    out.value == commitment_value(c),
    out.datum == InlineDatum(raw),
    out.reference_script == None,
  }
}

fn valid_need_output(out: Output, n: NeedState, policy: PolicyId) -> Bool {
  let raw: Data = n
  and {
    valid_need(n),
    n.project_policy == policy,
    out.address == address.from_script(policy),
    out.value == need_value(n),
    out.datum == InlineDatum(raw),
    out.reference_script == None,
  }
}

fn unique_positive_lines(lines: List<SettlementLine>) -> Bool {
  when lines is {
    [] -> True
    [line, ..rest] -> and {
      line.amount > 0,
      line.commitment_ref != line.need_ref,
      list.any(rest, fn(other) {
        other.commitment_ref == line.commitment_ref && other.need_ref == line.need_ref
      }) == False,
      unique_positive_lines(rest),
    }
  }
}

// Cada línea refiere entradas efectivamente consumidas y estados auténticos.
fn eligible_line(line: SettlementLine, policy: PolicyId, tx: Transaction) -> Bool {
  expect Some(c_input) = list.find(tx.inputs, fn(i) { i.output_reference == line.commitment_ref })
  expect Some(n_input) = list.find(tx.inputs, fn(i) { i.output_reference == line.need_ref })
  expect InlineDatum(c_raw) = c_input.output.datum
  expect InlineDatum(n_raw) = n_input.output.datum
  expect c: CommitmentState = c_raw
  expect n: NeedState = n_raw
  and {
    valid_commitment_output(c_input.output, c, policy),
    valid_need_output(n_input.output, n, policy),
    category_eligible(c, n),
  }
}

fn sum_amounts(lines: List<SettlementLine>) -> Int {
  list.foldl(lines, 0, fn(line, total) { total + line.amount })
}

fn debit(input: Input, lines: List<SettlementLine>, policy: PolicyId, tx: Transaction) -> Bool {
  expect InlineDatum(raw) = input.output.datum
  expect before: CommitmentState = raw
  let delta = sum_amounts(lines)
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

fn credit(input: Input, lines: List<SettlementLine>, policy: PolicyId, anchor: OutputReference, tx: Transaction) -> Bool {
  expect InlineDatum(raw) = input.output.datum
  expect before: NeedState = raw
  let delta = sum_amounts(lines)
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

fn validate_participant(input: Input, lines: List<SettlementLine>, policy: PolicyId, anchor: OutputReference, tx: Transaction) -> Bool {
  let ref = input.output_reference
  let debits = list.filter(lines, fn(line) { line.commitment_ref == ref })
  let credits = list.filter(lines, fn(line) { line.need_ref == ref })
  let expected: Data = if ref == anchor { BatchSettlement(lines) } else { FollowSettlement(anchor) }
  expect True = pairs.get_first(tx.redeemers, Spend(ref)) == Some(expected)
  if debits != [] && credits == [] {
    debit(input, debits, policy, tx)
  } else if credits != [] && debits == [] {
    credit(input, credits, policy, anchor, tx)
  } else {
    False
  }
}

// Valida una única vez la orden global. El ancla es la primera entrada
// de compromiso de la orden, no un UTxO global ni un token adicional.
pub fn validate_batch(own_input: Input, lines: List<SettlementLine>, agreement_hash: ByteArray, tx: Transaction) -> Bool {
  expect Script(policy) = own_input.output.address.payment_credential
  let anchor = own_input.output_reference
  expect Some(first) = list.head(lines)
  expect True = first.commitment_ref == anchor && list.length(lines) <= max_lines
  expect True = dict.to_pairs(assets.tokens(tx.mint, policy)) == []
  expect [root] = list.filter(tx.reference_inputs, fn(i) {
    assets.quantity_of(i.output.value, policy, project_token_name) != 0
  })
  expect InlineDatum(root_raw) = root.output.datum
  expect root_state: ProjectState = root_raw
  expect True = valid_root(root.output, root_state, policy, agreement_hash)
  expect True = unique_positive_lines(lines)
  expect True = list.all(lines, fn(line) { eligible_line(line, policy, tx) })
  // Se comprueban TODAS las entradas de este script/política; ninguna
  // raíz, nodo de registro o estado financiero no declarado puede gastarse.
  let participants = list.filter(tx.inputs, fn(i) {
    i.output.address.payment_credential == Script(policy) ||
      dict.to_pairs(assets.tokens(i.output.value, policy)) != []
  })
  list.all(participants, fn(input) { validate_participant(input, lines, policy, anchor, tx) })
}

// El ledger ejecuta el spend del ancla real. Exigir ese redeemer concreto
// evita delegar en un script ajeno o en otro seguidor que no valida nada.
pub fn validate_follower(own_input: Input, anchor: OutputReference, tx: Transaction) -> Bool {
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = own_input.output_reference != anchor
  expect Some(anchor_input) = list.find(tx.inputs, fn(i) { i.output_reference == anchor })
  expect True = anchor_input.output.address == address.from_script(policy)
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(anchor))
  expect action: ProjectSpendAction = raw
  when action is {
    BatchSettlement(lines) -> {
      expect Some(first) = list.head(lines)
      first.commitment_ref == anchor
    }
    _ -> False
  }
}
