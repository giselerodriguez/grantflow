// FIX-004B2: candidato sintético con titularidad técnica explícita.
// No ofrece alta, cambio de titular, top-up de estado ni retiro terminal.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Spend, Mint, Transaction}
use grantflow/closure.{is_protected_input}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_authorization.{compose_authorized_states_resolved}
use grantflow/dual_custody.{DualFinancialDatum, DualCommitmentDatum, ExpectedOutput, dual_commitment_token_name, dual_financial_output, expected_outputs, protected, unique_refs}
use grantflow/dual_forwarding.{DualForward, DualOrder, ExecuteDualOrder, FollowDualOrder, RecordDualOrder, require_dual_forward}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output, valid_context, dual_receipted_order_hash, exact_payment}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, valid_deposit_owner, owned_root_output, owned_financial_output}
use grantflow/dual_receipt.{CheckedDualReceipt, DualReceiptContent, checked_dual_receipt_io, locate_asset_receipt_io}
use grantflow/dual_recovery.{DualRefundPayment, refund_successor, refund_payment}
use grantflow/dual_settlement.{batch_nominal_payments, max_order_lines}
use grantflow/dual_split_forwarding.{validate_split_spend}
use grantflow/dual_time.{ledger_window, ledger_expiry_time_reached, valid_window}
use grantflow/identity.{project_token_name}
use grantflow/types.{Open, Closing}

// Orden de titulares: compromisos, acuerdos, necesidades, exactamente en
// el orden canónico del lote. No es una lista de nuevos acreedores.
pub type OwnedOrder {
  order: DualOrder,
  root_owner: ByteArray,
  owners: List<ByteArray>,
}
pub type OwnedSpendAction {
  OwnedExecute(OwnedOrder)
  OwnedFollow(OutputReference)
  OwnedRefund(Int)
}
fn uint64(n: Int) -> Bool { n >= 0 && n <= max_u64 }
fn positive64(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_ref(r: OutputReference) -> Bool {
  length_of_bytearray(r.transaction_id) == 32 && uint64(r.output_index)
}
// Misma conjunción de propósitos C5E, decodificación del ancla versionada.
fn anchored(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Option<OwnedOrder> {
  let mint_action: Data = RecordDualOrder(f.anchor)
  if !require_dual_forward(specialist, f, tx) || pairs.get_first(tx.redeemers, Mint(f.policy)) != Some(mint_action) {
    None
  } else {
    expect Some(raw) = pairs.get_first(tx.redeemers, Spend(f.anchor))
    expect action: OwnedSpendAction = raw
    expect OwnedExecute(order) = action
    Some(order)
  }
}
fn owned_root_ref(policy: PolicyId, o: OwnedOrder, tx: Transaction) -> Option<OutputReference> {
  let r = o.order.root
  if !valid_deposit_owner(o.root_owner) || !valid_context(policy, r, o.order.batch.context) { None } else {
    when list.filter(tx.reference_inputs, fn(i) { assets.quantity_of(i.output.value, policy, project_token_name) != 0 }) is {
      [input] -> if input.output == owned_root_output(dual_project_output(r), o.root_owner) && valid_ref(input.output_reference) && !list.any(tx.inputs, fn(i) { i.output_reference == input.output_reference }) {
        Some(input.output_reference)
      } else { None }
      _ -> None
    }
  }
}
pub fn validate_owned_mint(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Bool {
  expect Some(o) = anchored(specialist, f, tx)
  let order = o.order
  let b = order.batch
  expect Some(anchor) = list.find(tx.inputs, fn(i) { i.output_reference == f.anchor })
  expect Some(first) = list.head(b.lines)
  let follower: Data = OwnedFollow(f.anchor)
  expect True = and {
    order.root.agreement_hash == f.agreement_hash,
    assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
    list.all(tx.inputs, fn(i) {
      if protected(f.policy, i.output) && i.output_reference != f.anchor {
        pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
      } else { True }
    }),
    list.length(b.lines) <= max_order_lines,
    list.length(b.commitments) <= max_order_lines,
    list.has(tx.extra_signatories, order.root.order_authority),
  }
  expect Some(root) = owned_root_ref(f.policy, o, tx)
  let refs = list.filter(tx.inputs, fn(i) { protected(f.policy, i.output) && i.output_reference != order.receipt.predecessor }) |> list.map(fn(i) { i.output_reference })
  let hash = dual_receipted_order_hash(f.policy, root, b, order.common, refs, order.receipt.order_id)
  let content = DualReceiptContent { content_hash: hash, nominal_total: b.nominal_total, recognized_total: b.recognized_total }
  and {
    checked_dual_receipt_io(f.policy, order.receipt, content, tx) != None,
    list.all(b.commitments, fn(c) { list.has(tx.extra_signatories, c.funder) }),
    list.all(batch_nominal_payments(b.lines), fn(p) { exact_payment(f.policy, hash, p, tx.outputs) }),
  }
}
// Igualdad completa de cada extremo, cardinalidad y unicidad de token.
// El mismo owner se usa en ambos extremos; no se exige su firma futura.
fn owned_membership(before: List<ExpectedOutput>, after: List<ExpectedOutput>, owners: List<ByteArray>, actual_before: List<Output>, actual_after: List<Output>) -> Bool {
  when (before, after, owners) is {
    ([], [], []) -> True
    ([b, ..bt], [a, ..at], [owner, ..ot]) -> b.token == a.token && valid_deposit_owner(owner) &&
      !list.any(bt, fn(x) { x.token == b.token }) &&
      list.has(actual_before, owned_financial_output(b.output, owner)) &&
      list.has(actual_after, owned_financial_output(a.output, owner)) &&
      owned_membership(bt, at, ot, actual_before, actual_after)
    _ -> False
  }
}
pub fn validate_owned_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  expect Some(o) = anchored(specialist, f, tx)
  let order = o.order
  let b = order.batch
  expect True = f.policy == b.context.project_policy && ledger_window(tx.validity_range) == Some(b.context.tx_window)
  expect Some(CheckedDualReceipt { predecessor, successor, receipt }) = locate_asset_receipt_io(f.policy, order.receipt, tx)
  let inputs = list.filter(tx.inputs, fn(i) { protected(f.policy, i.output) && i.output_reference != predecessor.output_reference })
  let outputs = list.filter(tx.outputs, fn(out) { protected(f.policy, out) && out != successor && out != receipt })
  expect Some(result) = compose_authorized_states_resolved(b, order.common, order.needs)
  expect Some(before) = expected_outputs(f.policy, b.commitments, order.seeds, b.agreements, order.needs)
  expect Some(after) = expected_outputs(f.policy, result.effects.commitments, order.seeds, result.effects.agreements, result.needs)
  let count = list.length(before)
  count == list.length(inputs) && count == list.length(outputs) && unique_refs(inputs) &&
    owned_membership(before, after, o.owners, list.map(inputs, fn(i) { i.output }), outputs)
}
fn tagged_for(out: Output, policy: PolicyId, ref: OutputReference) -> Bool {
  when out.datum is {
    InlineDatum(raw) -> if raw is DualRefundPayment { raw.project_policy == policy && raw.commitment_ref == ref } else { False }
    _ -> False
  }
}
pub fn validate_owned_refund(agreement_hash: ByteArray, datum: Option<Data>, own_ref: OutputReference, supplement: Int, tx: Transaction) -> Bool {
  expect Some(raw) = datum
  expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == own_ref })
  expect Script(policy) = input.output.address.payment_credential
  expect owned: OwnedDatum = raw
  expect OwnedFinancial { payload, deposit_owner } = owned
  expect financial: DualFinancialDatum = payload
  expect DualCommitmentDatum { seed, commitment: before } = financial
  expect Some(after) = refund_successor(before)
  expect True = and {
    valid_deposit_owner(deposit_owner), valid_ref(own_ref), valid_ref(seed),
    before.project_policy == policy, before.commitment_id == dual_commitment_token_name(seed),
    input.output == owned_financial_output(dual_financial_output(policy, financial), deposit_owner),
    uint64(supplement), uint64(before.balance + supplement),
  }
  expect [only] = list.filter(tx.inputs, fn(i) { is_protected_input(i, policy) })
  let action: Data = OwnedRefund(supplement)
  expect True = and {
    only == input, tx.redeemers == [Pair(Spend(own_ref), action)],
    tx.mint == assets.zero, tx.withdrawals == [], tx.certificates == [],
    tx.votes == [], tx.proposal_procedures == [], tx.current_treasury_amount == None, tx.treasury_donation == None,
  }
  expect [root_input] = list.filter(tx.reference_inputs, fn(i) { protected(policy, i.output) })
  expect InlineDatum(root_raw) = root_input.output.datum
  expect owned_root: OwnedDatum = root_raw
  expect OwnedRoot { payload: root_payload, deposit_owner: root_owner } = owned_root
  expect root: DualProjectContext = root_payload
  expect True = and {
    valid_deposit_owner(root_owner), valid_ref(root_input.output_reference), root_input.output_reference != own_ref,
    root.project_policy == policy, length_of_bytearray(agreement_hash) == 32, root.agreement_hash == agreement_hash,
    positive64(root.version), positive64(root.live_commitments), positive64(root.technical_deposit), valid_window(root.project_window),
    assets.quantity_of(root_input.output.value, policy, project_token_name) == 1,
    root_input.output == owned_root_output(dual_project_output(root), root_owner),
    root.phase == Open || root.phase == Closing, ledger_window(tx.validity_range) != None,
    root.phase == Closing || ledger_expiry_time_reached(tx.validity_range, before.window),
  }
  expect [successor] = list.filter(tx.outputs, fn(o) { protected(policy, o) })
  expect [payment] = list.filter(tx.outputs, fn(o) { tagged_for(o, policy, own_ref) })
  and {
    successor == owned_financial_output(dual_financial_output(policy, DualCommitmentDatum { seed, commitment: after }), deposit_owner),
    payment == refund_payment(policy, own_ref, before, supplement),
  }
}
pub fn validate_owned_spend(seed: OutputReference, agreement_hash: ByteArray, specialist: ScriptHash, datum: Option<Data>, action: OwnedSpendAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  when action is {
    OwnedExecute(o) -> validate_split_spend(seed, agreement_hash, specialist, datum, ExecuteDualOrder(o.order), own_ref, tx)
    OwnedFollow(anchor) -> validate_split_spend(seed, agreement_hash, specialist, datum, FollowDualOrder(anchor), own_ref, tx)
    OwnedRefund(supplement) -> validate_owned_refund(agreement_hash, datum, own_ref, supplement, tx)
  }
}
