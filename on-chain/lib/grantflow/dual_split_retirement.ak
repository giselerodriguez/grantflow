// B4B4A: L13 representative complete economic effects. No specialist required.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Mint, Spend}
use grantflow/dual_lifecycle_genesis.{GenesisPlan}
use grantflow/dual_lifecycle_issue.{IssuePlan}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_commitment_maintenance.{MaintenanceAction}
use grantflow/dual_split_capital_link.{CommitmentPlan}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_lifecycle_identity.{valid_lifecycle_seed}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_custody.{DualFinancialDatum, DualCommitmentDatum, dual_commitment_token_name, dual_financial_output, unique_refs}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, owned_root_output, owned_financial_output, valid_deposit_owner, owner_accepts_creation}
use grantflow/dual_split_identity.{at_custody, distinct_pair, positive, split_protected, key_funding, holders, no_other_effects}
use grantflow/dual_split_financial_link.{actual_policy}
use grantflow/dual_time.{ledger_window, ledger_expiry_time_reached, within_window, valid_window}
use grantflow/types.{Open, Closing}

pub type RetirementPlan {
  root: OutputReference,
  commitment: OutputReference,
  sponsor: ByteArray,
  root_increase: Int,
  principal_supplement: Int,
  technical_supplement: Int,
  grouped_supplement: Int,
  grouped: Bool,
}
pub type FinanceMint {
  FinanceGenesis(GenesisPlan)
  FinanceIssue(IssuePlan)
  FinanceExtinguish
  FinanceRecord(OutputReference)
  FinanceCapital(CommitmentPlan)
  FinanceWithdrawCommitment(RetirementPlan)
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
}

pub type RetirementPayment {
  domain: ByteArray,
  policy: PolicyId,
  commitment_ref: OutputReference,
  commitment_id: ByteArray,
  owner: ByteArray,
  principal: Int,
  technical: Int,
  supplement: Int,
}
fn uint(n: Int) -> Bool { n >= 0 && n <= max_u64 }
pub fn retirement_payment(policy: PolicyId, source: OutputReference, id: ByteArray, owner: ByteArray, principal: Int, technical: Int, supplement: Int) -> Output {
  let raw: Data = RetirementPayment { domain: "GRANTFLOW/DUAL/RETIRE/V1", policy, commitment_ref: source, commitment_id: id, owner, principal, technical, supplement }
  Output { address: address.from_verification_key(owner), value: assets.from_lovelace(principal + technical + supplement), datum: InlineDatum(raw), reference_script: None }
}
pub fn ordinary_payment(owner: ByteArray, coin: Int) -> Output {
  Output { address: address.from_verification_key(owner), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None }
}
// Local gate is not a standalone authorization. The negative mint forces P;
// P validates both actual inputs, exact redeemers, NFT burn and all effects.
pub fn retirement_gate(policy: PolicyId, custody: ScriptHash, i: Input, tx: Transaction) -> Bool {
  expect Some(raw) = pairs.get_first(tx.redeemers,Mint(policy))
  expect a: FinanceMint = raw
  expect FinanceWithdrawCommitment(p) = a
  expect [Pair(_,quantity)] = dict.to_pairs(assets.tokens(tx.mint,policy))
  actual_policy(policy,custody,i) && quantity == -1 && p.root != p.commitment && (i.output_reference == p.root || i.output_reference == p.commitment)
}
pub fn validate_retirement(policy: PolicyId, custody: ScriptHash, agreement_hash: ByteArray, p: RetirementPlan, tx: Transaction) -> Bool {
  expect True = and {
    distinct_pair(policy,custody), valid_lifecycle_seed(p.root), valid_lifecycle_seed(p.commitment), p.root != p.commitment,
    ledger_window(tx.validity_range) != None, tx.withdrawals == [], no_other_effects(tx), unique_refs(tx.inputs),
    owner_accepts_creation(p.sponsor,tx.extra_signatories), uint(tx.fee),
    uint(p.root_increase), uint(p.principal_supplement), uint(p.technical_supplement), uint(p.grouped_supplement),
  }
  let states = list.filter(tx.inputs,fn(i) { split_protected(policy,custody,i.output) })
  expect True = list.length(states) == 2
  expect [r] = list.filter(states,fn(i) { i.output_reference == p.root })
  expect [c] = list.filter(states,fn(i) { i.output_reference == p.commitment })
  expect InlineDatum(rr) = r.output.datum
  expect ro: OwnedDatum = rr
  expect OwnedRoot { payload: rp, deposit_owner: root_owner } = ro
  expect root: DualProjectContext = rp
  expect InlineDatum(cr) = c.output.datum
  expect co: OwnedDatum = cr
  expect OwnedFinancial { payload: cp, deposit_owner } = co
  expect financial: DualFinancialDatum = cp
  expect DualCommitmentDatum { seed, commitment: before } = financial
  let id = dual_commitment_token_name(seed)
  let ma: Data = FinanceWithdrawCommitment(p)
  let sa: Data = FinanceWithdrawInput(policy)
  expect True = and {
    root.project_policy == policy, root.agreement_hash == agreement_hash,
    positive(root.version), positive(root.live_commitments), positive(root.technical_deposit), valid_window(root.project_window),
    valid_deposit_owner(root_owner), valid_deposit_owner(deposit_owner), valid_deposit_owner(before.funder),
    valid_lifecycle_seed(seed), length_of_bytearray(before.agreement_id) == 32, before.project_policy == policy, before.commitment_id == id,
    positive(before.contributed), uint(before.disbursed), uint(before.refunded), uint(before.balance),
    positive(before.technical_deposit), positive(before.balance + before.technical_deposit),
    before.contributed == before.disbursed + before.refunded + before.balance,
    within_window(before.window,root.project_window),
    r.output == at_custody(custody,owned_root_output(dual_project_output(root),root_owner)),
    c.output == at_custody(custody,owned_financial_output(dual_financial_output(policy,financial),deposit_owner)),
    root.phase == Closing || (root.phase == Open && (ledger_expiry_time_reached(tx.validity_range,before.window) || (before.balance == 0 && list.has(tx.extra_signatories,before.funder)))),
    positive(root.technical_deposit + p.root_increase),
    tx.mint == assets.from_asset(policy,id,-1), list.length(tx.redeemers) == 3,
    pairs.get_first(tx.redeemers,Mint(policy)) == Some(ma),
    pairs.get_first(tx.redeemers,Spend(p.root)) == Some(sa), pairs.get_first(tx.redeemers,Spend(p.commitment)) == Some(sa),
    holders(policy,custody,[policy,custody],tx.reference_inputs,tx),
  }
  let next = DualProjectContext { ..root, live_commitments: root.live_commitments - 1, technical_deposit: root.technical_deposit + p.root_increase }
  let successor = at_custody(custody,owned_root_output(dual_project_output(next),root_owner))
  let payments = if p.grouped {
    expect True = before.balance > 0 && before.funder == deposit_owner && p.principal_supplement == 0 && p.technical_supplement == 0 && positive(before.balance + before.technical_deposit + p.grouped_supplement)
    [retirement_payment(policy,p.commitment,id,deposit_owner,before.balance,before.technical_deposit,p.grouped_supplement)]
  } else {
    expect True = p.grouped_supplement == 0 && positive(before.technical_deposit + p.technical_supplement)
    let technical = retirement_payment(policy,p.commitment,id,deposit_owner,0,before.technical_deposit,p.technical_supplement)
    if before.balance == 0 {
      expect True = p.principal_supplement == 0
      [technical]
    } else {
      expect True = positive(before.balance + p.principal_supplement)
      [retirement_payment(policy,p.commitment,id,before.funder,before.balance,0,p.principal_supplement),technical]
    }
  }
  let funding = list.filter(tx.inputs,fn(i) { i != r && i != c })
  expect True = funding != [] && list.all(funding,fn(i) { key_funding(i,tx) && i.output.address == address.from_verification_key(p.sponsor) })
  let change = list.foldl(funding,0,fn(i,acc) { acc + assets.lovelace_of(i.output.value) }) - p.root_increase - p.principal_supplement - p.technical_supplement - p.grouped_supplement - tx.fee
  expect True = uint(change)
  let expected = if change == 0 { [successor,..payments] } else { [ordinary_payment(p.sponsor,change),successor,..payments] }
  list.length(tx.outputs) == list.length(expected) && list.all(expected,fn(o) { list.has(tx.outputs,o) })
}
