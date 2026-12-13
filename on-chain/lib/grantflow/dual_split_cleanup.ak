// B4B4B: objective head removal after Closed. Cumulative L13 control preserved.
use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, OutputReference, Transaction, InlineDatum, Mint, Spend}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, LifecycleNode}
use grantflow/dual_lifecycle_issue.{IssuePlan}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_commitment_maintenance.{MaintenanceAction}
use grantflow/dual_split_capital_link.{CommitmentPlan}
use grantflow/dual_split_retirement.{RetirementPlan, ordinary_payment}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_lifecycle_identity.{AgreementRegistry, NeedRegistry, lifecycle_registry_token, valid_lifecycle_seed}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_custody.{DualFinancialDatum, DualAgreementDatum, DualNeedDatum, dual_agreement_token_name, dual_need_token_name, dual_financial_output, unique_refs}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, owned_root_output, owned_financial_output, valid_deposit_owner, owner_accepts_creation}
use grantflow/dual_split_identity.{at_custody, distinct_pair, positive, split_protected, split_node_output, key_funding, holders, no_other_effects}
use grantflow/dual_split_financial_link.{actual_policy}
use grantflow/dual_split_terminal.{terminal_payment}
use grantflow/dual_receipt.{DualOrderNode, dual_order_node_output, dual_order_node_token, valid_node}
use grantflow/obligation_registry.{RegistryNode, valid_insertion}
use grantflow/dual_time.{ledger_window, valid_window}
use grantflow/types.{Closed}

pub type CleanupPlan {
  root: OutputReference,
  sentinel: OutputReference,
  head: OutputReference,
  financial: Option<OutputReference>,
  sponsor: ByteArray,
  sentinel_increase: Int,
  head_supplement: Int,
  financial_supplement: Int,
}
pub type FinanceMint {
  FinanceGenesis(GenesisPlan)
  FinanceIssue(IssuePlan)
  FinanceExtinguish
  FinanceRecord(OutputReference)
  FinanceCapital(CommitmentPlan)
  FinanceWithdrawCommitment(RetirementPlan)
  FinanceCleanup(CleanupPlan)
}
pub type FinanceSpend {
  FinancePredecessor
  FinanceBeginClosing(Int)
  FinanceCloseFinancial(Int)
  FinanceRetire(PolicyId)
  FinanceCommitmentMaintenance(PolicyId, MaintenanceAction)
  FinanceTopup { policy: PolicyId, sponsor: ByteArray, increase: Int, kind: Int }
  FinanceExecute(PolicyId, OwnedOrder)
  FinanceFollow(PolicyId, OutputReference)
  FinanceCapitalRoot(PolicyId)
  FinanceWithdrawInput(PolicyId)
  FinanceCleanupInput(PolicyId)
}


fn uint(n: Int) -> Bool { n >= 0 && n <= max_u64 }
fn member(p: CleanupPlan, ref: OutputReference) -> Bool {
  ref == p.sentinel || ref == p.head || p.financial == Some(ref)
}
pub fn cleanup_gate(policy: PolicyId, custody: ScriptHash, i: Input, tx: Transaction) -> Bool {
  expect Some(raw) = pairs.get_first(tx.redeemers,Mint(policy))
  expect a: FinanceMint = raw
  expect FinanceCleanup(p) = a
  let burns = dict.to_pairs(assets.tokens(tx.mint,policy))
  actual_policy(policy,custody,i) && member(p,i.output_reference) && burns != [] && list.all(burns,fn(pair) { pair.2nd == -1 })
}
// Reverse exactly the local insertion of a head, preserving its successor.
fn next_sentinel(s: RegistryNode, h: RegistryNode) -> RegistryNode {
  expect Some(key) = h.key
  let next = RegistryNode { key: None, next_key: h.next_key }
  expect True = s.key == None && s.next_key == Some(key) && valid_insertion(next,s,h)
  next
}
pub fn validate_cleanup(policy: PolicyId, custody: ScriptHash, agreement_hash: ByteArray, p: CleanupPlan, tx: Transaction) -> Bool {
  expect True = and {
    distinct_pair(policy,custody), valid_lifecycle_seed(p.root), valid_lifecycle_seed(p.sentinel), valid_lifecycle_seed(p.head),
    unique_refs(tx.inputs), ledger_window(tx.validity_range) != None, tx.withdrawals == [], no_other_effects(tx),
    owner_accepts_creation(p.sponsor,tx.extra_signatories), uint(tx.fee),
    uint(p.sentinel_increase), uint(p.head_supplement), uint(p.financial_supplement),
    !list.any(tx.inputs,fn(i) { i.output_reference == p.root }),
  }
  expect [r] = list.filter(tx.reference_inputs,fn(i) { split_protected(policy,custody,i.output) })
  expect InlineDatum(rr) = r.output.datum
  expect ro: OwnedDatum = rr
  expect OwnedRoot { payload: rp, deposit_owner: root_owner } = ro
  expect root: DualProjectContext = rp
  expect True = and {
    r.output_reference == p.root, root.project_policy == policy, root.agreement_hash == agreement_hash,
    root.phase == Closed, root.live_commitments == 0, positive(root.version), positive(root.technical_deposit),
    valid_window(root.project_window), valid_deposit_owner(root_owner),
    r.output == at_custody(custody,owned_root_output(dual_project_output(root),root_owner)),
    list.length(list.filter(tx.reference_inputs,fn(i) { i.output_reference == p.root })) == 1,
    holders(policy,custody,[policy,custody],list.filter(tx.reference_inputs,fn(i) { i != r }),tx),
  }
  let states = list.filter(tx.inputs,fn(i) { split_protected(policy,custody,i.output) })
  expect [s] = list.filter(states,fn(i) { i.output_reference == p.sentinel })
  expect [h] = list.filter(states,fn(i) { i.output_reference == p.head })
  expect True = p.sentinel != p.head
  expect InlineDatum(sr) = s.output.datum
  expect InlineDatum(hr) = h.output.datum
  let (successor,burn,rights) = when p.financial is {
    None -> {
      expect True = list.length(states) == 2 && p.financial_supplement == 0
      expect sn: DualOrderNode = sr
      expect hn: DualOrderNode = hr
      let next = next_sentinel(sn.node,hn.node)
      expect True = and {
        valid_node(sn,policy), valid_node(hn,policy),
        s.output == at_custody(custody,dual_order_node_output(sn)), h.output == at_custody(custody,dual_order_node_output(hn)),
        positive(sn.technical_deposit+p.sentinel_increase), positive(hn.technical_deposit+p.head_supplement),
      }
      (at_custody(custody,dual_order_node_output(DualOrderNode { ..sn,node:next,technical_deposit:sn.technical_deposit+p.sentinel_increase })),
       assets.from_asset(policy,dual_order_node_token(hn.node),-1),
       [terminal_payment(policy,custody,p.head,hn.deposit_owner,hn.technical_deposit+p.head_supplement)])
    }
    Some(fref) -> {
      expect True = list.length(states) == 3 && fref != p.sentinel && fref != p.head && valid_lifecycle_seed(fref)
      expect [f] = list.filter(states,fn(i) { i.output_reference == fref })
      expect sn: LifecycleNode = sr
      expect hn: LifecycleNode = hr
      expect Some(key) = hn.node.key
      let next = next_sentinel(sn.node,hn.node)
      expect Some(node_token) = lifecycle_registry_token(hn.kind,Some(key))
      expect InlineDatum(fr) = f.output.datum
      expect fo: OwnedDatum = fr
      expect OwnedFinancial { payload, deposit_owner } = fo
      expect financial: DualFinancialDatum = payload
      let (token,deposit) = when financial is {
        DualAgreementDatum { agreement } -> {
          expect True = sn.kind == AgreementRegistry && agreement.state.identity.project_policy == policy && agreement.state.identity.agreement_id == key
          (dual_agreement_token_name(key),agreement.technical_deposit)
        }
        DualNeedDatum { need } -> {
          expect True = sn.kind == NeedRegistry && need.state.identity.project_policy == policy && need.state.identity.obligation_key == key
          (dual_need_token_name(key),need.technical_deposit)
        }
        _ -> fail
      }
      expect True = and {
        sn.project_policy == policy, hn.project_policy == policy, sn.kind == hn.kind, token != node_token,
        positive(sn.technical_deposit), positive(hn.technical_deposit), positive(deposit),
        valid_deposit_owner(sn.deposit_owner), valid_deposit_owner(hn.deposit_owner), valid_deposit_owner(deposit_owner),
        positive(sn.technical_deposit+p.sentinel_increase), positive(hn.technical_deposit+p.head_supplement), positive(deposit+p.financial_supplement),
        s.output == split_node_output(custody,sn), h.output == split_node_output(custody,hn),
        f.output == at_custody(custody,owned_financial_output(dual_financial_output(policy,financial),deposit_owner)),
      }
      (split_node_output(custody,LifecycleNode { ..sn,node:next,technical_deposit:sn.technical_deposit+p.sentinel_increase }),
       assets.from_asset(policy,node_token,-1) |> assets.add(policy,token,-1),
       [terminal_payment(policy,custody,p.head,hn.deposit_owner,hn.technical_deposit+p.head_supplement),terminal_payment(policy,custody,fref,deposit_owner,deposit+p.financial_supplement)])
    }
  }
  let ma: Data = FinanceCleanup(p)
  let sa: Data = FinanceCleanupInput(policy)
  expect True = and {
    tx.mint == burn, list.length(tx.redeemers) == list.length(states)+1,
    pairs.get_first(tx.redeemers,Mint(policy)) == Some(ma),
    list.all(states,fn(i) { member(p,i.output_reference) && pairs.get_first(tx.redeemers,Spend(i.output_reference)) == Some(sa) }),
  }
  let funding = list.filter(tx.inputs,fn(i) { !list.has(states,i) })
  expect True = funding != [] && list.all(funding,fn(i) { key_funding(i,tx) && i.output.address == address.from_verification_key(p.sponsor) })
  let total = list.foldl(funding,0,fn(i,acc) { acc+assets.lovelace_of(i.output.value) })
  let change = total-p.sentinel_increase-p.head_supplement-p.financial_supplement-tx.fee
  expect True = uint(change)
  let wanted = if change == 0 { [successor,..rights] } else { [successor,ordinary_payment(p.sponsor,change),..rights] }
  list.length(tx.outputs) == list.length(wanted) && list.all(wanted,fn(o) { list.length(list.filter(tx.outputs,fn(a) { a == o })) == 1 })
}
