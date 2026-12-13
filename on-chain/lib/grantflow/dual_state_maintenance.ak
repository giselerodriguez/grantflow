// FIX-004C2: top-up unitario de estados técnicos no compromiso.
// No crea derechos, no revisa economía ni retira estados.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Spend, Transaction}
use grantflow/closure.{is_protected_input}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_commitment_maintenance.{MaintenanceExecute, MaintenanceFollow, MaintenanceRefund, SponsoredTopup, SponsoredRefund, validate_maintenance_spend, sponsor_funding}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/dual_authorization.{AuthorizedNeed}
use grantflow/dual_custody.{DualFinancialDatum, DualAgreementDatum, DualNeedDatum, dual_financial_output, protected}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, valid_deposit_owner, owned_root_output, owned_financial_output}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_receipt.{DualOrderNode, dual_order_node_output, valid_node}
use grantflow/dual_time.{ledger_window, valid_window}
use grantflow/types.{Open, Closing}

// ABI histórico 0..4 intacto; 5 selecciona el tipo técnico, nunca el titular.
// kind: 0 raíz, 1 acuerdo, 2 necesidad, 3 centinela, 4 recibo.
pub type StateMaintenanceAction {
  StateExecute(OwnedOrder)
  StateFollow(OutputReference)
  StateRefund(Int)
  StateCommitmentTopup { sponsor: ByteArray, increase: Int }
  StateSponsoredRefund { sponsor: ByteArray, increase: Int, payment_supplement: Int }
  StateTopup { sponsor: ByteArray, increase: Int, kind: Int }
}
fn positive(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_ref(r: OutputReference) -> Bool {
  length_of_bytearray(r.transaction_id) == 32 && r.output_index >= 0 && r.output_index <= max_u64
}
fn root_state(policy: PolicyId, agreement_hash: ByteArray, out: Output) -> (DualProjectContext, ByteArray) {
  expect InlineDatum(raw) = out.datum
  expect owned: OwnedDatum = raw
  expect OwnedRoot { payload, deposit_owner } = owned
  expect r: DualProjectContext = payload
  expect True = and {
    valid_deposit_owner(deposit_owner), r.project_policy == policy,
    length_of_bytearray(agreement_hash) == 32, r.agreement_hash == agreement_hash,
    positive(r.version), r.live_commitments >= 0, r.live_commitments <= max_u64,
    positive(r.technical_deposit), valid_window(r.project_window),
    r.phase == Open || r.phase == Closing,
    out == owned_root_output(dual_project_output(r), deposit_owner),
  }
  (r, deposit_owner)
}
fn increased(n: Int, i: Int) -> Int {
  expect True = positive(n) && positive(i) && positive(n + i)
  n + i
}
fn financial_successor(policy: PolicyId, raw: Data, before: Output, kind: Int, increase: Int) -> Output {
  expect owned: OwnedDatum = raw
  expect OwnedFinancial { payload, deposit_owner } = owned
  expect d: DualFinancialDatum = payload
  expect True = valid_deposit_owner(deposit_owner) && before == owned_financial_output(dual_financial_output(policy, d), deposit_owner)
  // No reevaluar vencimientos, límites ni autorizaciones económicas: se conserva
  // el payload íntegro. La legitimidad del alta sigue siendo precondición.
  let next = when d is {
    DualAgreementDatum { agreement } -> {
      expect True = kind == 1 && agreement.state.identity.project_policy == policy && length_of_bytearray(agreement.state.identity.agreement_id) == 32
      DualAgreementDatum { agreement: AgreementPosition { ..agreement, technical_deposit: increased(agreement.technical_deposit, increase) } }
    }
    DualNeedDatum { need } -> {
      expect True = kind == 2 && need.state.identity.project_policy == policy && length_of_bytearray(need.state.identity.obligation_key) == 32 && need.authorization.project_policy == policy && need.authorization.obligation_key == need.state.identity.obligation_key
      DualNeedDatum { need: AuthorizedNeed { ..need, technical_deposit: increased(need.technical_deposit, increase) } }
    }
    _ -> fail
  }
  owned_financial_output(dual_financial_output(policy, next), deposit_owner)
}
pub fn validate_state_topup(agreement_hash: ByteArray, datum: Option<Data>, own_ref: OutputReference, action: StateMaintenanceAction, tx: Transaction) -> Bool {
  expect StateTopup { sponsor, increase, kind } = action
  expect Some(raw) = datum
  expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == own_ref })
  expect Script(policy) = input.output.address.payment_credential
  expect [only] = list.filter(tx.inputs, fn(i) { is_protected_input(i, policy) })
  let raw_action: Data = action
  expect True = and {
    length_of_bytearray(policy) == 28, valid_ref(own_ref), positive(increase),
    only == input, input.output.datum == InlineDatum(raw),
    tx.redeemers == [Pair(Spend(own_ref), raw_action)], tx.mint == assets.zero,
    tx.withdrawals == [], tx.certificates == [], tx.votes == [], tx.proposal_procedures == [],
    tx.current_treasury_amount == None, tx.treasury_donation == None,
    ledger_window(tx.validity_range) != None,
  }
  let roots = list.filter(tx.reference_inputs, fn(i) { protected(policy, i.output) })
  let expected = if kind == 0 {
    expect True = roots == []
    let (r, owner) = root_state(policy, agreement_hash, input.output)
    owned_root_output(dual_project_output(DualProjectContext { ..r, technical_deposit: increased(r.technical_deposit, increase) }), owner)
  } else {
    expect [root_input] = roots
    expect True = valid_ref(root_input.output_reference) && root_input.output_reference != own_ref
    let (r, _) = root_state(policy, agreement_hash, root_input.output)
    // Mantener explícita la evaluación del predicado de raíz.
    expect True = r.project_policy == policy
    if kind == 1 || kind == 2 {
      financial_successor(policy, raw, input.output, kind, increase)
    } else {
      expect node: DualOrderNode = raw
      expect True = and {
        (kind == 3 && node.node.key == None) || (kind == 4 && node.node.key != None),
        valid_node(node, policy), input.output == dual_order_node_output(node),
      }
      dual_order_node_output(DualOrderNode { ..node, technical_deposit: increased(node.technical_deposit, increase) })
    }
  }
  expect [successor] = list.filter(tx.outputs, fn(o) { protected(policy, o) })
  expect True = successor == expected
  sponsor_funding(sponsor, own_ref, successor, None, increase, 0, tx)
}
pub fn validate_state_maintenance_spend(seed: OutputReference, agreement_hash: ByteArray, specialist: ScriptHash, datum: Option<Data>, action: StateMaintenanceAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  when action is {
    StateTopup { .. } -> validate_state_topup(agreement_hash, datum, own_ref, action, tx)
    _ -> {
      let legacy = when action is {
        StateExecute(o) -> MaintenanceExecute(o)
        StateFollow(r) -> MaintenanceFollow(r)
        StateRefund(s) -> MaintenanceRefund(s)
        StateCommitmentTopup { sponsor, increase } -> SponsoredTopup { sponsor, increase }
        StateSponsoredRefund { sponsor, increase, payment_supplement } -> SponsoredRefund { sponsor, increase, payment_supplement }
        _ -> fail
      }
      validate_maintenance_spend(seed, agreement_hash, specialist, datum, legacy, own_ref, tx)
    }
  }
}
