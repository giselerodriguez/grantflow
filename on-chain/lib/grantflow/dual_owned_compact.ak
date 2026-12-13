// FIX-004B2R: mismo ABI V2, camino estricto de Withdraw.
// Los rechazos por expect son fallo de fase 2, no nuevas autorizaciones.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Spend, Mint, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_authorization.{AuthorizedNeed, compose_authorized_states_resolved}
use grantflow/dual_custody.{DualCommitmentDatum, DualAgreementDatum, DualNeedDatum, ExpectedOutput, dual_commitment_token_name, dual_agreement_token_name, dual_need_token_name, protected, unique_refs}
use grantflow/dual_forwarding.{DualForward, RecordDualOrder, require_dual_forward}
use grantflow/dual_owned_profile.{OwnedOrder, OwnedSpendAction, OwnedExecute}
use grantflow/dual_ownership.{valid_deposit_owner, owned_financial_output}
use grantflow/dual_receipt.{CheckedDualReceipt, DualReceiptRequest, dual_receipt_token}
use grantflow/dual_settlement.{DualCommitment, AgreementPosition}
use grantflow/dual_time.{ledger_window}

// Mismas condiciones que anchored de B2, sin construir Some/None intermedio.
fn require_order(f: DualForward, account: Credential, tx: Transaction) -> OwnedOrder {
  expect Script(specialist) = account
  let mint_action: Data = RecordDualOrder(f.anchor)
  expect True = require_dual_forward(specialist, f, tx) && pairs.get_first(tx.redeemers, Mint(f.policy)) == Some(mint_action)
  expect Some(raw) = pairs.get_first(tx.redeemers, Spend(f.anchor))
  expect action: OwnedSpendAction = raw
  expect OwnedExecute(order) = action
  order
}
// Equivalente a locate_asset_receipt_io; mantiene cardinalidades exactas,
// mint +1 exclusivo de la política, token único y objetos distintos.
fn require_receipt(policy: PolicyId, request: DualReceiptRequest, tx: Transaction) -> CheckedDualReceipt {
  let receipt_name = dual_receipt_token(request.order_id)
  expect True = assets.tokens(tx.mint, policy) == assets.tokens(assets.from_asset(policy, receipt_name, 1), policy)
  expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == request.predecessor })
  expect [Pair(name, quantity)] = dict.to_pairs(assets.tokens(input.output.value, policy))
  expect True = quantity == 1 && name != receipt_name
  expect [successor] = list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, name) != 0 })
  expect [receipt] = list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, receipt_name) != 0 })
  expect True = successor != receipt
  CheckedDualReceipt { predecessor: input, successor, receipt }
}
// Constructor especializado de la representación exacta de dual_custody:
// no recalcula ni despacha por variante el nombre del NFT o los lovelace.
// Los importes provienen de estados ya compuestos/validados; no asigna fondos.
fn expected_with_token(policy: PolicyId, name: ByteArray, raw: Data, coin: Int) -> ExpectedOutput {
  ExpectedOutput { token: name, output: Output { address: address.from_script(policy),
    value: assets.from_lovelace(coin) |> assets.add(policy, name, 1),
    datum: InlineDatum(raw), reference_script: None } }
}
// Evita recalcular el hash de semilla al construir el Output esperado.
// Conserva validación de semilla e identidad tanto antes como después.
fn require_commitments(policy: PolicyId, cs: List<DualCommitment>, seeds: List<OutputReference>) -> List<ExpectedOutput> {
  when cs is {
    [] -> {
      expect True = seeds == []
      []
    }
    [c, ..ct] -> {
      expect [seed, ..st] = seeds
      let name = dual_commitment_token_name(seed)
      expect True = length_of_bytearray(seed.transaction_id) == 32 && seed.output_index >= 0 && seed.output_index <= max_u64 && c.commitment_id == name
      let raw: Data = DualCommitmentDatum { seed, commitment: c }
      [expected_with_token(policy, name, raw, c.balance + c.technical_deposit), ..require_commitments(policy, ct, st)]
    }
  }
}
fn require_outputs(policy: PolicyId, cs: List<DualCommitment>, seeds: List<OutputReference>, agreements: List<AgreementPosition>, needs: List<AuthorizedNeed>) -> List<ExpectedOutput> {
  list.concat(require_commitments(policy, cs, seeds), list.concat(
    list.map(agreements, fn(a) {
      let raw: Data = DualAgreementDatum { agreement: a }
      expected_with_token(policy, dual_agreement_token_name(a.state.identity.agreement_id), raw, a.technical_deposit)
    }),
    list.map(needs, fn(n) {
      let raw: Data = DualNeedDatum { need: n }
      expected_with_token(policy, dual_need_token_name(n.state.identity.obligation_key), raw, n.technical_deposit)
    }),
  ))
}
// Igualdad de Output COMPLETO, ambos extremos, sin asumir orden físico.
// La lista de owners debe agotarse exactamente junto con before y after.
fn require_membership(before: List<ExpectedOutput>, after: List<ExpectedOutput>, owners: List<ByteArray>, actual_before: List<Output>, actual_after: List<Output>) -> Bool {
  when before is {
    [] -> after == [] && owners == []
    [b, ..bt] -> {
      expect [a, ..at] = after
      expect [owner, ..ot] = owners
      expect True = b.token == a.token && valid_deposit_owner(owner) &&
        !list.any(bt, fn(x) { x.token == b.token }) &&
        list.has(actual_before, owned_financial_output(b.output, owner)) &&
        list.has(actual_after, owned_financial_output(a.output, owner))
      require_membership(bt, at, ot, actual_before, actual_after)
    }
  }
}
pub fn validate_compact_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  let o = require_order(f, account, tx)
  let order = o.order
  let b = order.batch
  expect True = f.policy == b.context.project_policy && ledger_window(tx.validity_range) == Some(b.context.tx_window)
  let CheckedDualReceipt { predecessor, successor, receipt } = require_receipt(f.policy, order.receipt, tx)
  let inputs = list.filter(tx.inputs, fn(i) { protected(f.policy, i.output) && i.output_reference != predecessor.output_reference })
  let outputs = list.filter(tx.outputs, fn(out) { protected(f.policy, out) && out != successor && out != receipt })
  expect Some(result) = compose_authorized_states_resolved(b, order.common, order.needs)
  let before = require_outputs(f.policy, b.commitments, order.seeds, b.agreements, order.needs)
  let after = require_outputs(f.policy, result.effects.commitments, order.seeds, result.effects.agreements, result.needs)
  let count = list.length(before)
  count == list.length(inputs) && count == list.length(outputs) && unique_refs(inputs) &&
    require_membership(before, after, o.owners, list.map(inputs, fn(i) { i.output }), outputs)
}
