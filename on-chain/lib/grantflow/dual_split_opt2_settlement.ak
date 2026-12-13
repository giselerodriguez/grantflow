// OPT-02: compact paired state descriptors, exact output matching; economic composition unchanged.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_authorization.{AuthorizedNeed, compose_authorized_states_resolved}
use grantflow/dual_custody.{DualCommitmentDatum, DualAgreementDatum, DualNeedDatum, dual_commitment_token_name, dual_agreement_token_name, dual_need_token_name, unique_refs}
use grantflow/dual_ownership.{valid_deposit_owner, OwnedFinancial}
use grantflow/dual_receipt.{CheckedDualReceipt, DualReceiptRequest, dual_receipt_token}
use grantflow/dual_settlement.{DualCommitment, AgreementPosition}
use grantflow/dual_time.{ledger_window}
use grantflow/dual_split_identity.{split_protected}
use grantflow/dual_split_financial_link.{SplitSettlementForward, settlement_order}
fn require_receipt(policy: PolicyId, request: DualReceiptRequest, tx: Transaction) -> CheckedDualReceipt {
  let receipt_name = dual_receipt_token(request.order_id)
  expect True = tx.mint == assets.from_asset(policy, receipt_name, 1)
  expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == request.predecessor })
  expect [Pair(name, quantity)] = dict.to_pairs(assets.tokens(input.output.value, policy))
  expect True = quantity == 1 && name != receipt_name
  expect [successor] = list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, name) != 0 })
  expect [receipt] = list.filter(tx.outputs, fn(o) { assets.quantity_of(o.value, policy, receipt_name) != 0 })
  expect True = successor != receipt
  CheckedDualReceipt { predecessor: input, successor, receipt }
}
// One descriptor per authenticated transition. Both ends share the same NFT.
// No reconstructed Value or intermediate Output lists.
type StateTransition {
  token: ByteArray,
  before: Data,
  after: Data,
  before_coin: Int,
  after_coin: Int,
}
fn commitment_transitions(cs: List<DualCommitment>, ns: List<DualCommitment>, seeds: List<OutputReference>) -> List<StateTransition> {
  when (cs, ns, seeds) is {
    ([], [], []) -> []
    ([c, ..ct], [n, ..nt], [seed, ..st]) -> {
      let token = dual_commitment_token_name(seed)
      expect True = length_of_bytearray(seed.transaction_id) == 32 && seed.output_index >= 0 && seed.output_index <= max_u64 && c.commitment_id == token && n.commitment_id == token
      let before: Data = DualCommitmentDatum { seed, commitment: c }
      let after: Data = DualCommitmentDatum { seed, commitment: n }
      [StateTransition { token, before, after, before_coin: c.balance + c.technical_deposit, after_coin: n.balance + n.technical_deposit }, ..commitment_transitions(ct, nt, st)]
    }
    _ -> fail
  }
}
fn agreement_transitions(bs: List<AgreementPosition>, ns: List<AgreementPosition>) -> List<StateTransition> {
  when (bs, ns) is {
    ([], []) -> []
    ([b, ..bt], [n, ..nt]) -> {
      let key = b.state.identity.agreement_id
      expect True = n.state.identity.agreement_id == key
      let before: Data = DualAgreementDatum { agreement: b }
      let after: Data = DualAgreementDatum { agreement: n }
      [StateTransition { token: dual_agreement_token_name(key), before, after, before_coin: b.technical_deposit, after_coin: n.technical_deposit }, ..agreement_transitions(bt, nt)]
    }
    _ -> fail
  }
}
fn need_transitions(bs: List<AuthorizedNeed>, ns: List<AuthorizedNeed>) -> List<StateTransition> {
  when (bs, ns) is {
    ([], []) -> []
    ([b, ..bt], [n, ..nt]) -> {
      let key = b.state.identity.obligation_key
      expect True = n.state.identity.obligation_key == key
      let before: Data = DualNeedDatum { need: b }
      let after: Data = DualNeedDatum { need: n }
      [StateTransition { token: dual_need_token_name(key), before, after, before_coin: b.technical_deposit, after_coin: n.technical_deposit }, ..need_transitions(bt, nt)]
    }
    _ -> fail
  }
}
// Exact equality with the canonical Output, not just its payment credential.
// Only called for valid positive financial amounts. Mismatch is False so
// unordered outputs can be searched without failing on unrelated datums.
pub fn exact_state(policy: PolicyId, custody: ScriptHash, token: ByteArray, coin: Int, payload: Data, owner: ByteArray, out: Output) -> Bool {
  let raw: Data = OwnedFinancial { payload, deposit_owner: owner }
  exact_owned_state(policy, custody, token, coin, raw, out)
}
fn exact_owned_state(policy: PolicyId, custody: ScriptHash, token: ByteArray, coin: Int, raw: Data, out: Output) -> Bool {
  if out.datum != InlineDatum(raw) || out.address != address.from_script(custody) || out.reference_script != None || coin <= 0 {
    False
  } else {
    when assets.to_pairs(out.value) is {
      [Pair("", ada), Pair(p, tokens)] -> p == policy && dict.to_pairs(ada) == [Pair("", coin)] && dict.to_pairs(tokens) == [Pair(token, 1)]
      _ -> False
    }
  }
}
fn contains_state(policy: PolicyId, custody: ScriptHash, token: ByteArray, coin: Int, payload: Data, owner: ByteArray, actual: List<Output>) -> Bool {
  let raw: Data = OwnedFinancial { payload, deposit_owner: owner }
  list.any(actual, fn(out) { exact_owned_state(policy, custody, token, coin, raw, out) })
}
// Distinct expected NFTs, exact counts and full equality imply a bijection
// in each direction, regardless of the order of real inputs and outputs.
fn require_membership(policy: PolicyId, custody: ScriptHash, transitions: List<StateTransition>, owners: List<ByteArray>, actual_before: List<Output>, actual_after: List<Output>) -> Bool {
  when transitions is {
    [] -> owners == []
    [t, ..tail] -> {
      expect [owner, ..ot] = owners
      expect True = valid_deposit_owner(owner) &&
        !list.any(tail, fn(x) { x.token == t.token }) &&
        contains_state(policy, custody, t.token, t.before_coin, t.before, owner, actual_before) &&
        contains_state(policy, custody, t.token, t.after_coin, t.after, owner, actual_after)
      require_membership(policy, custody, tail, ot, actual_before, actual_after)
    }
  }
}
pub fn validate_split_settlement_opt2(f: SplitSettlementForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(hash) = account
  let o = settlement_order(hash,f,tx)
  let order = o.order
  let b = order.batch
  expect True = f.policy == b.context.project_policy && ledger_window(tx.validity_range) == Some(b.context.tx_window)
  let CheckedDualReceipt { predecessor, successor, receipt } = require_receipt(f.policy, order.receipt, tx)
  let inputs = list.filter(tx.inputs, fn(i) { split_protected(f.policy,f.custody,i.output) && i.output_reference != predecessor.output_reference })
  let outputs = list.filter(tx.outputs, fn(out) { split_protected(f.policy,f.custody,out) && out != successor && out != receipt })
  expect Some(result) = compose_authorized_states_resolved(b, order.common, order.needs)
  let transitions = list.concat(commitment_transitions(b.commitments, result.effects.commitments, order.seeds), list.concat(
    agreement_transitions(b.agreements, result.effects.agreements),
    need_transitions(order.needs, result.needs),
  ))
  let count = list.length(transitions)
  count == list.length(inputs) && count == list.length(outputs) && unique_refs(inputs) &&
    require_membership(f.policy, f.custody, transitions, o.owners, list.map(inputs, fn(i) { i.output }), outputs)
}
