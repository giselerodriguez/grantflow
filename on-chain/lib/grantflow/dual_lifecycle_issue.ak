// FIX-005B3: alta de un par nodo/estado, composición S+M+W real.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Credential, Script, VerificationKey}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, NoDatum, Mint, Spend, Withdraw, OutputReference, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_agreement.{initial_dual_agreement}
use grantflow/dual_valuation.{initial_dual_need}
use grantflow/dual_authorization.{AuthorizedNeed, authorization_residual}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_agreement_token_name, dual_need_token_name, protected}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, AgreementRegistry, NeedRegistry, checked_agreement_key, checked_obligation_key, lifecycle_manifest_matches, lifecycle_registry_token, valid_lifecycle_seed}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit, LifecycleNode, lifecycle_node_output}
use grantflow/dual_lifecycle_forward.{LifecycleForward, validate_lifecycle_withdraw}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, valid_deposit_owner, owner_accepts_creation, owned_root_output, owned_financial_output}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_time.{TimeWindow, ledger_window, within_window}
use grantflow/obligation_registry.{RegistryNode, valid_insertion}
use grantflow/types.{Open}

pub type IssueEconomic {
  IssueAgreement { reference: ByteArray, agreement: AgreementPosition }
  IssueNeed { namespace: ByteArray, reference: ByteArray, need: AuthorizedNeed }
}
pub type IssuePlan {
  manifest: LifecycleManifest,
  predecessor: OutputReference,
  economic: IssueEconomic,
  node_deposit: GenesisDeposit,
  financial_owner: ByteArray,
  predecessor_increase: Int,
}
// ABI anterior 0..1 y 0..5 preservado; las nuevas rutas son 2 y 6.
pub type IssueMintAction {
  IssueRecordOrder(OutputReference)
  IssueGenesis(GenesisPlan)
  IssueEconomicState(IssuePlan)
}
pub type IssueSpendAction {
  IssueExecute(OwnedOrder)
  IssueFollow(OutputReference)
  IssueRefund(Int)
  IssueCommitmentTopup { sponsor: ByteArray, increase: Int }
  IssueSponsoredRefund { sponsor: ByteArray, increase: Int, payment_supplement: Int }
  IssueStateTopup { sponsor: ByteArray, increase: Int, kind: Int }
  IssuePredecessor
}
pub type IssueForward {
  IssueForwardMaintenance { policy: ByteArray, target: OutputReference, agreement_hash: ByteArray }
  IssueForwardGenesis { policy: ByteArray, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray }
  ForwardIssue { policy: ByteArray, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, target: OutputReference }
}
pub fn require_issue_forward(hash: ScriptHash, policy: PolicyId, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, p: IssuePlan, tx: Transaction) -> Bool {
  let account = Script(hash)
  let mint: Data = IssueEconomicState(p)
  let spend: Data = IssuePredecessor
  let forward: Data = ForwardIssue { policy, seed, agreement_hash, manifest_hash, target: p.predecessor }
  and {
    policy != hash,
    tx.withdrawals == [Pair(account, 0)],
    list.length(tx.redeemers) == 3,
    pairs.get_first(tx.redeemers, Mint(policy)) == Some(mint),
    pairs.get_first(tx.redeemers, Spend(p.predecessor)) == Some(spend),
    pairs.get_first(tx.redeemers, Withdraw(account)) == Some(forward),
  }
}
fn positive(n: Int) -> Bool { n > 0 && n <= max_u64 }
pub fn validate_issue_effects(hash: ScriptHash, policy: PolicyId, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, p: IssuePlan, tx: Transaction) -> Bool {
  let signers = tx.extra_signatories
  expect Some(window) = ledger_window(tx.validity_range)
  expect [previous] = list.filter(tx.inputs, fn(i) { protected(policy, i.output) })
  expect InlineDatum(raw) = previous.output.datum
  expect before: LifecycleNode = raw
  expect [root_input] = list.filter(tx.reference_inputs, fn(i) { protected(policy, i.output) })
  expect InlineDatum(root_raw) = root_input.output.datum
  expect owned: OwnedDatum = root_raw
  expect OwnedRoot { payload, deposit_owner } = owned
  expect root: DualProjectContext = payload
  expect True = and {
    require_issue_forward(hash, policy, seed, agreement_hash, manifest_hash, p, tx),
    lifecycle_manifest_matches(p.manifest, seed, agreement_hash, manifest_hash),
    length_of_bytearray(policy) == 28,
    previous.output_reference == p.predecessor, valid_lifecycle_seed(p.predecessor),
    before.project_policy == policy, positive(before.technical_deposit), valid_deposit_owner(before.deposit_owner),
    previous.output == lifecycle_node_output(before),
    root.project_policy == policy, root.agreement_hash == agreement_hash, root.phase == Open,
    positive(root.version), positive(root.technical_deposit), valid_deposit_owner(deposit_owner),
    root_input.output == owned_root_output(dual_project_output(root), deposit_owner),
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
    list.length(tx.reference_inputs) <= 3,
    list.length(list.filter(tx.reference_inputs, fn(i) { i.output.reference_script == Some(policy) })) <= 1,
    list.length(list.filter(tx.reference_inputs, fn(i) { i.output.reference_script == Some(hash) })) <= 1,
    list.all(tx.reference_inputs, fn(i) {
      (i == root_input || (!protected(policy, i.output) && (i.output.reference_script == Some(policy) || i.output.reference_script == Some(hash)))) &&
      !list.any(tx.inputs, fn(j) { j.output_reference == i.output_reference }) &&
      list.length(list.filter(tx.reference_inputs, fn(j) { j.output_reference == i.output_reference })) == 1
    }),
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
    lifecycle_node_output(LifecycleNode { ..before, node: next, technical_deposit: before.technical_deposit + p.predecessor_increase }),
    lifecycle_node_output(LifecycleNode { project_policy: policy, kind, node: inserted, technical_deposit: p.node_deposit.coin, deposit_owner: p.node_deposit.owner }),
    owned_financial_output(dual_financial_output(policy, financial), p.financial_owner),
  ]
  let actual = list.filter(tx.outputs, fn(o) { protected(policy, o) })
  and {
    before.kind == kind, valid_insertion(before.node, next, inserted),
    node_token != token,
    tx.mint == (assets.from_asset(policy, node_token, 1) |> assets.add(policy, token, 1)),
    list.length(actual) == 3, list.all(expected, fn(o) { list.has(actual, o) }),
  }
}
pub fn validate_issue_withdraw(f: IssueForward, account: Credential, tx: Transaction) -> Bool {
  when f is {
    ForwardIssue { policy, seed, agreement_hash, manifest_hash, target } -> {
      expect Script(hash) = account
      expect Some(raw) = pairs.get_first(tx.redeemers, Mint(policy))
      expect action: IssueMintAction = raw
      expect IssueEconomicState(p) = action
      p.predecessor == target && validate_issue_effects(hash, policy, seed, agreement_hash, manifest_hash, p, tx)
    }
    _ -> {
      let raw: Data = f
      expect legacy: LifecycleForward = raw
      validate_lifecycle_withdraw(legacy, account, tx)
    }
  }
}
