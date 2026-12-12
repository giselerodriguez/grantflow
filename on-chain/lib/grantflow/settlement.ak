use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, OutputReference, Mint, Spend, Transaction}
use grantflow/identity.{project_token_name}
use grantflow/order_identity.{canonical_lines, content_hash, order_id, valid_order_identity}
use grantflow/order_registry.{validate_receipt}
use grantflow/project_state.{valid_root}
use grantflow/settlement_participants.{authenticate_participant, economic_line, validate_participant}
use grantflow/types.{BatchSettlement, LinkedBatchSettlement, FollowSettlement, OrderTerms, ProjectSpendAction, ProjectState, RecordSettlement, SettlementLine}

// Límite experimental de complejidad, no límite definitivo del protocolo.
pub const max_lines = 16

// Valida una única vez la orden global. El ancla es la primera entrada
// de compromiso de la orden canónica, no un UTxO global.
pub fn validate_batch(own_input: Input, terms: OrderTerms, lines: List<SettlementLine>, agreement_hash: ByteArray, tx: Transaction) -> Bool {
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
  // Se preserva el universo completo de entradas del protocolo. Solo el
  // predecesor, autenticado por validate_receipt, tiene un rol no financiero.
  expect True = list.all(lines, fn(line) {
    line.amount > 0 && line.commitment_ref != line.need_ref
  })
  let financial_inputs = list.filter(tx.inputs, fn(i) {
    i.output_reference != terms.predecessor_ref &&
      (i.output.address.payment_credential == Script(policy) ||
        dict.to_pairs(assets.tokens(i.output.value, policy)) != [])
  })
  let participants = list.map(financial_inputs, fn(input) {
    authenticate_participant(input, lines, policy)
  })
  let economic = list.map(lines, fn(line) { economic_line(line, participants) })
  expect True = canonical_lines(economic)
  let hash = content_hash(policy, agreement_hash, id, economic)
  expect True = validate_receipt(predecessor, id, hash, terms.technical_deposit, policy, tx)
  let follow: Data = FollowSettlement(anchor)
  expect True = pairs.get_first(tx.redeemers, Spend(terms.predecessor_ref)) == Some(follow)
  // Todas las entradas financieras autenticadas deben tener su transición
  // exacta y el redeemer correspondiente al ancla.
  list.all(participants, fn(p) {
    validate_participant(p, terms, lines, policy, anchor, id, tx)
  })
}

// El ledger ejecuta el spend del ancla real. Exigir ese redeemer concreto
// evita delegar en un script ajeno o en otro seguidor que no valida nada.
pub fn validate_follower(own_input: Input, anchor: OutputReference, tx: Transaction) -> Bool {
  expect Script(policy) = own_input.output.address.payment_credential
  expect True = own_input.output_reference != anchor
  validate_settlement_anchor(policy, anchor, tx)
}

// Mint y seguidores delegan únicamente en el spend de esta misma política.
pub fn validate_settlement_anchor(policy: PolicyId, anchor: OutputReference, tx: Transaction) -> Bool {
  expect Some(anchor_input) = list.find(tx.inputs, fn(i) { i.output_reference == anchor })
  expect True = anchor_input.output.address == address.from_script(policy)
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(anchor))
  expect action: ProjectSpendAction = raw
  when action is {
    BatchSettlement(_, lines) -> {
      expect Some(first) = list.head(lines)
      first.commitment_ref == anchor
    }
    LinkedBatchSettlement(_, lines) -> {
      expect Some(first) = list.head(lines)
      first.commitment_ref == anchor
    }
    _ -> False
  }
}
