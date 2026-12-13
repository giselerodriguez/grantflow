// ARCH-B2: exact real Withdraw; no projected transaction.
use aiken/builtin.{length_of_bytearray, less_than_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Spend, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_commitment_maintenance.{sponsor_funding}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/dual_authorization.{AuthorizedNeed}
use grantflow/dual_custody.{DualFinancialDatum, DualAgreementDatum, DualNeedDatum, dual_financial_output}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, valid_deposit_owner, owned_root_output, owned_financial_output}
use grantflow/dual_receipt.{DualOrderNode, dual_order_node_output, valid_node}
use grantflow/dual_time.{ledger_window, valid_window}
use grantflow/types.{Open, Closing, Closed}
use grantflow/dual_split_identity.{at_custody, split_protected, split_node_output, holders}
use grantflow/dual_split_financial_link.{FinanceSpend, FinanceTopup, SplitMaintenanceForward, maintenance_link, actual_policy}
use grantflow/dual_lifecycle_genesis.{LifecycleNode}
use grantflow/dual_lifecycle_identity.{AgreementRegistry, NeedRegistry}
use grantflow/obligation_registry.{RegistryNode}
fn valid_registry_node(n: RegistryNode) -> Bool {
  let key_ok = when n.key is { None -> True Some(k) -> length_of_bytearray(k) == 32 }
  let next_ok = when n.next_key is {
    None -> True
    Some(k) -> {
      let ordered = when n.key is { None -> True Some(prev) -> less_than_bytearray(prev,k) }
      length_of_bytearray(k) == 32 && ordered
    }
  }
  key_ok && next_ok
}
fn positive(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_ref(r: OutputReference) -> Bool {
  length_of_bytearray(r.transaction_id) == 32 && r.output_index >= 0 && r.output_index <= max_u64
}
fn root_state(policy: PolicyId, custody: ScriptHash, agreement_hash: ByteArray, out: Output) -> (DualProjectContext, ByteArray) {
  expect InlineDatum(raw) = out.datum
  expect owned: OwnedDatum = raw
  expect OwnedRoot { payload, deposit_owner } = owned
  expect r: DualProjectContext = payload
  expect True = and {
    valid_deposit_owner(deposit_owner), r.project_policy == policy,
    length_of_bytearray(agreement_hash) == 32, r.agreement_hash == agreement_hash,
    positive(r.version), r.live_commitments >= 0, r.live_commitments <= max_u64,
    positive(r.technical_deposit), valid_window(r.project_window),
    r.phase == Open || r.phase == Closing || r.phase == Closed,
    out == at_custody(custody,owned_root_output(dual_project_output(r), deposit_owner)),
  }
  (r, deposit_owner)
}
fn increased(n: Int, i: Int) -> Int {
  expect True = positive(n) && positive(i) && positive(n + i)
  n + i
}
fn financial_successor(policy: PolicyId, custody: ScriptHash, raw: Data, before: Output, kind: Int, increase: Int) -> Output {
  expect owned: OwnedDatum = raw
  expect OwnedFinancial { payload, deposit_owner } = owned
  expect d: DualFinancialDatum = payload
  expect True = valid_deposit_owner(deposit_owner) && before == at_custody(custody,owned_financial_output(dual_financial_output(policy, d), deposit_owner))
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
  at_custody(custody,owned_financial_output(dual_financial_output(policy, next), deposit_owner))
}
pub fn validate_split_topup(hash: ScriptHash, f: SplitMaintenanceForward, tx: Transaction) -> Bool {
  let policy = f.policy
  let custody = f.custody
  let own_ref = f.target
  expect [input] = list.filter(tx.inputs,fn(i) { i.output_reference == own_ref })
  expect InlineDatum(raw) = input.output.datum
  expect Some(raw_action) = pairs.get_first(tx.redeemers,Spend(own_ref))
  expect a: FinanceSpend = raw_action
  expect FinanceTopup { policy: declared, sponsor, increase, kind } = a
  expect [only] = list.filter(tx.inputs,fn(i) { split_protected(policy,custody,i.output) })
  expect True = and {
    declared == policy, actual_policy(policy,custody,input), valid_ref(own_ref), positive(increase),
    only == input, maintenance_link(hash,f,raw_action,tx), ledger_window(tx.validity_range) != None,
  }
  let roots = list.filter(tx.reference_inputs, fn(i) { split_protected(policy,custody,i.output) })
  expect True = holders(policy,custody,[custody,hash],list.filter(tx.reference_inputs,fn(i) { !split_protected(policy,custody,i.output) }),tx)
  let expected = if kind == 0 {
    expect True = roots == []
    let (r, owner) = root_state(policy,custody,f.agreement_hash, input.output)
    at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..r, technical_deposit: increased(r.technical_deposit, increase) }), owner))
  } else {
    expect [root_input] = roots
    expect True = valid_ref(root_input.output_reference) && !list.any(tx.inputs,fn(i) { i.output_reference == root_input.output_reference }) && list.length(list.filter(tx.reference_inputs,fn(i) { i.output_reference == root_input.output_reference })) == 1
    let (r, _) = root_state(policy,custody,f.agreement_hash, root_input.output)
    // Mantener explícita la evaluación del predicado de raíz.
    expect True = r.project_policy == policy
    if kind == 1 || kind == 2 {
      financial_successor(policy,custody,raw, input.output, kind, increase)
    } else if kind == 5 || kind == 6 {
      expect n: LifecycleNode = raw
      expect True = n.project_policy == policy && valid_deposit_owner(n.deposit_owner) && valid_registry_node(n.node) && ((kind == 5 && n.kind == AgreementRegistry) || (kind == 6 && n.kind == NeedRegistry)) && input.output == split_node_output(custody,n)
      split_node_output(custody,LifecycleNode { ..n,technical_deposit: increased(n.technical_deposit,increase) })
    } else {
      expect node: DualOrderNode = raw
      expect True = and {
        (kind == 3 && node.node.key == None) || (kind == 4 && node.node.key != None),
        valid_node(node, policy), input.output == at_custody(custody,dual_order_node_output(node)),
      }
      at_custody(custody,dual_order_node_output(DualOrderNode { ..node, technical_deposit: increased(node.technical_deposit, increase) }))
    }
  }
  expect [successor] = list.filter(tx.outputs, fn(o) { split_protected(policy,custody,o) })
  expect True = successor == expected
  sponsor_funding(sponsor, own_ref, successor, None, increase, 0, tx)
}
