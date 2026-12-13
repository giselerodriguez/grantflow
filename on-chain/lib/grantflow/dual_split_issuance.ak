// ARCH-B1: B2R/B3 economic predicates retained, address/asset identity split.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address.{VerificationKey}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, NoDatum, OutputReference, Transaction}
use grantflow/dual_arithmetic.{derive_rate}
use grantflow/dual_agreement.{initial_dual_agreement}
use grantflow/dual_valuation.{initial_dual_need}
use grantflow/dual_authorization.{authorization_residual}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_agreement_token_name, dual_need_token_name}
use grantflow/dual_lifecycle_identity.{AgreementRegistry, NeedRegistry, checked_agreement_key, checked_obligation_key, lifecycle_manifest_matches, lifecycle_registry_token, valid_lifecycle_seed}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit, LifecycleNode, genesis_mint}
use grantflow/dual_lifecycle_issue.{IssuePlan, IssueAgreement, IssueNeed}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, valid_deposit_owner, owner_accepts_creation, owned_root_output, owned_financial_output}
use grantflow/dual_time.{TimeWindow, ledger_window, within_window, valid_window}
use grantflow/obligation_registry.{RegistryNode, valid_insertion}
use grantflow/types.{Open}
use grantflow/dual_split_identity.{positive, holders, genesis_link, issue_link, split_protected, split_genesis_outputs, split_node_output, at_custody}
fn accepted(d: GenesisDeposit, signers: List<ByteArray>) -> Bool { positive(d.coin) && owner_accepts_creation(d.owner,signers) }
pub fn validate_split_genesis(seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, policy: PolicyId, custody: ScriptHash, hash: ScriptHash, p: GenesisPlan, tx: Transaction) -> Bool {
  let r = p.root
  let signers = tx.extra_signatories
  expect Some(window) = ledger_window(tx.validity_range)
  expect [_] = list.filter(tx.inputs, fn(i) { i.output_reference == seed })
  expect True = and {
    length_of_bytearray(policy) == 28,
    lifecycle_manifest_matches(p.manifest, seed, agreement_hash, manifest_hash),
    owner_accepts_creation(p.manifest.opener, signers),
    owner_accepts_creation(r.order_authority, signers),
    owner_accepts_creation(p.root_owner, signers),
    accepted(p.agreements, signers), accepted(p.needs, signers), accepted(p.orders, signers),
    r.project_policy == policy, r.agreement_hash == agreement_hash,
    r.phase == Open, r.version == 1, r.rate_version == 1, r.live_commitments == 0,
    positive(r.technical_deposit), length_of_bytearray(r.currency) == 3,
    length_of_bytearray(r.rate_evidence) == 32, length_of_bytearray(r.authority_evidence) == 32, length_of_bytearray(r.rules_evidence) == 32,
    derive_rate(r.quantum, r.p, r.q) != None,
    within_window(window, r.project_window), valid_window(r.rate_window), valid_window(r.authority_window), valid_window(r.rules_window),
    tx.mint == genesis_mint(policy),
    genesis_link(policy,custody,hash,seed,agreement_hash,manifest_hash,p,tx),
    tx.certificates == [], tx.votes == [], tx.proposal_procedures == [],
    tx.current_treasury_amount == None, tx.treasury_donation == None,
    list.all(tx.inputs, fn(i) {
      let out = i.output
      when out.address.payment_credential is {
        VerificationKey(key) -> out.address == address.from_verification_key(key) &&
          owner_accepts_creation(key, signers) && out.value == assets.from_lovelace(assets.lovelace_of(out.value)) &&
          positive(assets.lovelace_of(out.value)) && out.datum == NoDatum && out.reference_script == None
        _ -> False
      }
    }),
    holders(policy,custody,[policy,hash],tx.reference_inputs,tx),
  }
  let actual = list.filter(tx.outputs, fn(o) { split_protected(policy,custody, o) })
  let expected = split_genesis_outputs(policy,custody,p)
  list.length(actual) == 4 && list.all(expected, fn(o) { list.has(actual, o) })
}

pub fn validate_split_issue(hash: ScriptHash, policy: PolicyId, custody: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, p: IssuePlan, tx: Transaction) -> Bool {
  let signers = tx.extra_signatories
  expect Some(window) = ledger_window(tx.validity_range)
  expect [previous] = list.filter(tx.inputs, fn(i) { split_protected(policy, custody, i.output) })
  expect InlineDatum(raw) = previous.output.datum
  expect before: LifecycleNode = raw
  expect [root_input] = list.filter(tx.reference_inputs, fn(i) { split_protected(policy, custody, i.output) })
  expect InlineDatum(root_raw) = root_input.output.datum
  expect owned: OwnedDatum = root_raw
  expect OwnedRoot { payload, deposit_owner } = owned
  expect root: DualProjectContext = payload
  expect True = and {
    issue_link(policy, custody, hash, seed, agreement_hash, manifest_hash, p, tx),
    lifecycle_manifest_matches(p.manifest, seed, agreement_hash, manifest_hash),
    length_of_bytearray(policy) == 28,
    previous.output_reference == p.predecessor, valid_lifecycle_seed(p.predecessor),
    before.project_policy == policy, positive(before.technical_deposit), valid_deposit_owner(before.deposit_owner),
    previous.output == split_node_output(custody, before),
    root.project_policy == policy, root.agreement_hash == agreement_hash, root.phase == Open,
    positive(root.version), positive(root.technical_deposit), valid_deposit_owner(deposit_owner),
    root_input.output == at_custody(custody, owned_root_output(dual_project_output(root), deposit_owner)),
    valid_lifecycle_seed(root_input.output_reference), within_window(window, root.project_window),
    p.predecessor_increase >= 0, positive(before.technical_deposit + p.predecessor_increase),
    positive(p.node_deposit.coin), owner_accepts_creation(p.node_deposit.owner, signers), owner_accepts_creation(p.financial_owner, signers),
    tx.certificates == [], tx.votes == [], tx.proposal_procedures == [], tx.current_treasury_amount == None, tx.treasury_donation == None,
    list.all(tx.inputs, fn(i) {
      if i.output_reference == p.predecessor { True } else {
        let o = i.output
        when o.address.payment_credential is {
          VerificationKey(k) -> o.address == address.from_verification_key(k) && owner_accepts_creation(k, signers) && positive(assets.lovelace_of(o.value)) && o.value == assets.from_lovelace(assets.lovelace_of(o.value)) && o.datum == NoDatum && o.reference_script == None
          _ -> False
        }
      }
    }),
    list.length(tx.inputs) >= 2,
    !list.any(tx.inputs,fn(i) { i.output_reference == root_input.output_reference }),
    list.length(list.filter(tx.reference_inputs,fn(i) { i.output_reference == root_input.output_reference })) == 1,
    holders(policy,custody,[policy,custody,hash],list.filter(tx.reference_inputs,fn(i) { i != root_input }),tx),
  }
  let (kind, key, token, financial) = when p.economic is {
    IssueAgreement { reference, agreement } -> {
      let s = agreement.state
      expect Some(key) = checked_agreement_key(s.identity.funder, reference)
      expect True = and {
        s.identity.project_policy == policy, s.identity.agreement_id == key,
        initial_dual_agreement(s.identity, s.terms, s.budget) == Some(s),
        within_window(window, TimeWindow { valid_from: s.terms.valid_from, valid_until: s.terms.valid_until }),
        positive(agreement.technical_deposit), owner_accepts_creation(s.identity.funder, signers), owner_accepts_creation(p.manifest.agreement_issuer, signers),
      }
      (AgreementRegistry, key, dual_agreement_token_name(key), DualAgreementDatum { agreement })
    }
    IssueNeed { namespace, reference, need } -> {
      let s = need.state
      expect Some(key) = checked_obligation_key(namespace, reference)
      expect True = and {
        s.identity.project_policy == policy, s.identity.obligation_key == key,
        initial_dual_need(s.identity, s.valuation) == Some(s),
        need.authorization.version == 1, authorization_residual(s, need.authorization) != None,
        within_window(window, TimeWindow { valid_from: s.valuation.valid_from, valid_until: s.valuation.valid_until }), within_window(window, need.authorization.window),
        positive(need.technical_deposit), owner_accepts_creation(s.identity.valuation_authority, signers), owner_accepts_creation(p.manifest.need_issuer, signers), owner_accepts_creation(p.manifest.authorization_authority, signers),
      }
      (NeedRegistry, key, dual_need_token_name(key), DualNeedDatum { need })
    }
  }
  let next = RegistryNode { key: before.node.key, next_key: Some(key) }
  let inserted = RegistryNode { key: Some(key), next_key: before.node.next_key }
  expect Some(node_token) = lifecycle_registry_token(kind, Some(key))
  let expected = [
    split_node_output(custody, LifecycleNode { ..before, node: next, technical_deposit: before.technical_deposit + p.predecessor_increase }),
    split_node_output(custody, LifecycleNode { project_policy: policy, kind, node: inserted, technical_deposit: p.node_deposit.coin, deposit_owner: p.node_deposit.owner }),
    at_custody(custody, owned_financial_output(dual_financial_output(policy, financial), p.financial_owner)),
  ]
  let actual = list.filter(tx.outputs, fn(o) { split_protected(policy, custody, o) })
  and {
    before.kind == kind, valid_insertion(before.node, next, inserted),
    node_token != token,
    tx.mint == (assets.from_asset(policy, node_token, 1) |> assets.add(policy, token, 1)),
    list.length(actual) == 3, list.all(expected, fn(o) { list.has(actual, o) }),
  }
}
