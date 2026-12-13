// L04: authentic new commitment; no debit or reset of the agreement budget.
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, NoDatum, OutputReference, Output, Transaction}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_agreement.{valid_dual_agreement}
use grantflow/dual_custody.{DualFinancialDatum, DualAgreementDatum, DualCommitmentDatum, dual_commitment_token_name, dual_financial_output}
use grantflow/dual_lifecycle_identity.{valid_lifecycle_seed}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, owned_root_output, owned_financial_output, valid_deposit_owner, owner_accepts_creation}
use grantflow/dual_settlement.{DualCommitment}
use grantflow/dual_split_identity.{at_custody, split_protected, key_funding, holders, positive, no_other_effects}
use grantflow/dual_split_capital_link.{CommitmentPlan, capital_link}
use grantflow/dual_time.{TimeWindow, ledger_window, within_window}
use grantflow/types.{Open}

pub fn validate_capital_issue(hash: ScriptHash, policy: PolicyId, custody: ScriptHash, seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, p: CommitmentPlan, tx: Transaction) -> Bool {
  expect True = and {
    capital_link(policy,custody,hash,seed,agreement_hash,manifest_hash,p,tx), no_other_effects(tx),
    valid_lifecycle_seed(p.root), valid_lifecycle_seed(p.agreement), valid_lifecycle_seed(p.commitment_seed),
    p.root != p.agreement, p.root != p.commitment_seed, p.agreement != p.commitment_seed, p.commitment_seed != seed,
    positive(p.principal), positive(p.technical_deposit), positive(p.principal + p.technical_deposit), p.root_increase >= 0,
    owner_accepts_creation(p.funder,tx.extra_signatories), owner_accepts_creation(p.deposit_owner,tx.extra_signatories),
  }
  expect [root_input] = list.filter(tx.inputs,fn(i) { split_protected(policy,custody,i.output) })
  expect [agreement_input] = list.filter(tx.reference_inputs,fn(i) { split_protected(policy,custody,i.output) })
  expect InlineDatum(root_raw) = root_input.output.datum
  expect root_owned: OwnedDatum = root_raw
  expect OwnedRoot { payload: root_payload, deposit_owner: root_owner } = root_owned
  expect root: DualProjectContext = root_payload
  expect InlineDatum(agreement_raw) = agreement_input.output.datum
  expect agreement_owned: OwnedDatum = agreement_raw
  expect OwnedFinancial { payload: agreement_payload, deposit_owner: agreement_owner } = agreement_owned
  expect financial: DualFinancialDatum = agreement_payload
  expect DualAgreementDatum { agreement } = financial
  let a = agreement.state
  expect Some(window) = ledger_window(tx.validity_range)
  expect True = and {
    root_input.output_reference == p.root, agreement_input.output_reference == p.agreement,
    root.project_policy == policy, root.agreement_hash == agreement_hash, root.phase == Open,
    positive(root.version), positive(root.technical_deposit), root.live_commitments >= 0, root.live_commitments < max_u64,
    valid_deposit_owner(root_owner), valid_deposit_owner(agreement_owner),
    root_input.output == at_custody(custody,owned_root_output(dual_project_output(root),root_owner)),
    agreement_input.output == at_custody(custody,owned_financial_output(dual_financial_output(policy,financial),agreement_owner)),
    positive(agreement.technical_deposit), valid_dual_agreement(a),
    a.identity.project_policy == policy, a.identity.agreement_id == p.agreement_id, a.identity.funder == p.funder,
    a.terms.version == p.agreement_version, a.terms.evidence_hash == p.agreement_evidence,
    within_window(window,TimeWindow { valid_from: a.terms.valid_from, valid_until: a.terms.valid_until }),
    within_window(p.window,root.project_window), within_window(window,p.window),
    positive(root.technical_deposit + p.root_increase),
    !list.any(tx.inputs,fn(i) { i.output_reference == p.agreement }),
    list.length(list.filter(tx.reference_inputs,fn(i) { i.output_reference == p.agreement })) == 1,
    holders(policy,custody,[policy,custody,hash],list.filter(tx.reference_inputs,fn(i) { i != agreement_input }),tx),
  }
  let funding = list.filter(tx.inputs,fn(i) { i != root_input })
  expect [_] = list.filter(funding,fn(i) { i.output_reference == p.commitment_seed })
  expect True = list.all(funding,fn(i) { key_funding(i,tx) && i.output.address == address.from_verification_key(p.funder) })
  let change = list.foldl(funding,0,fn(i,acc) { acc + assets.lovelace_of(i.output.value) }) - p.principal - p.technical_deposit - p.root_increase - tx.fee
  expect True = tx.fee >= 0 && change >= 0 && change <= max_u64
  let token = dual_commitment_token_name(p.commitment_seed)
  let commitment = DualCommitment { commitment_id: token, project_policy: policy, agreement_id: p.agreement_id, funder: p.funder, contributed: p.principal, disbursed: 0, refunded: 0, balance: p.principal, technical_deposit: p.technical_deposit, window: p.window }
  let next = DualProjectContext { ..root, live_commitments: root.live_commitments + 1, technical_deposit: root.technical_deposit + p.root_increase }
  let wanted_root = at_custody(custody,owned_root_output(dual_project_output(next),root_owner))
  let wanted_commitment = at_custody(custody,owned_financial_output(dual_financial_output(policy,DualCommitmentDatum { seed: p.commitment_seed, commitment }),p.deposit_owner))
  let actual = list.filter(tx.outputs,fn(o) { split_protected(policy,custody,o) })
  let ordinary = list.filter(tx.outputs,fn(o) { !split_protected(policy,custody,o) })
  let change_ok = if change == 0 { ordinary == [] } else {
    ordinary == [Output { address: address.from_verification_key(p.funder), value: assets.from_lovelace(change), datum: NoDatum, reference_script: None }]
  }
  tx.mint == assets.from_asset(policy,token,1) && list.length(actual) == 2 && list.has(actual,wanted_root) && list.has(actual,wanted_commitment) && wanted_root != wanted_commitment && change_ok
}
