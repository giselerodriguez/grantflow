// Experimental prefix. Only these transitions are defined; DO NOT publish/fund.
use aiken/builtin.{blake2b_256, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum}
use grantflow/identity.{CommitmentSeed}
use grantflow/dual_arithmetic.{max_u64, max_quanta}
use grantflow/dual_lifecycle_identity.{valid_lifecycle_seed}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_custody.{DualFinancialDatum, DualAgreementDatum, dual_financial_output, unique_refs}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, owned_root_output, owned_financial_output, valid_deposit_owner, owner_accepts_creation}
use grantflow/dual_split_identity.{positive, split_protected, at_custody, key_funding, no_other_effects, holders}
use grantflow/dual_time.{TimeWindow, ledger_window, valid_window, within_window}
use grantflow/dual_agreement.{valid_dual_agreement}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/types.{Open}
use grantflow/core11a_capital_link.{CapitalForward, Creation, Expansion, create_link, expand_link}

pub type CapitalState {
  project_policy: PolicyId,
  seed: OutputReference,
  agreement_id: ByteArray,
  funder: ByteArray,
  refund_owner: ByteArray,
  technical_owner: ByteArray,
  version: Int,
  contributed: Int,
  disbursed: Int,
  refunded: Int,
  balance: Int,
  recognized: Int,
  technical_deposit: Int,
  window: TimeWindow,
}
pub fn token_name(seed: OutputReference) -> ByteArray {
  CommitmentSeed { domain: "GRANTFLOW/DUAL/COMMITMENT/V2", root_ref: seed } |> cbor.serialise |> blake2b_256
}
pub fn state_output(custody: ScriptHash, c: CapitalState) -> Output {
  let raw: Data = c
  Output { address: address.from_script(custody), value: assets.from_lovelace(c.balance + c.technical_deposit) |> assets.add(c.project_policy,token_name(c.seed),1), datum: InlineDatum(raw), reference_script: None }
}
fn nonnegative(n: Int) -> Bool { n >= 0 && n <= max_u64 }
pub fn valid_state(c: CapitalState) -> Bool {
  and {
    length_of_bytearray(c.project_policy) == 28, valid_lifecycle_seed(c.seed), length_of_bytearray(c.agreement_id) == 32,
    valid_deposit_owner(c.funder), valid_deposit_owner(c.refund_owner), valid_deposit_owner(c.technical_owner),
    positive(c.version), positive(c.contributed), nonnegative(c.disbursed), nonnegative(c.refunded), nonnegative(c.balance),
    c.contributed == c.disbursed + c.refunded + c.balance,
    c.recognized >= 0, c.recognized <= max_quanta,
    positive(c.technical_deposit), positive(c.technical_deposit + c.balance), valid_window(c.window),
  }
}
fn root_at(f: CapitalForward, i: Input, window: TimeWindow) -> (DualProjectContext, ByteArray) {
  expect InlineDatum(raw) = i.output.datum
  expect owned: OwnedDatum = raw
  expect OwnedRoot { payload, deposit_owner } = owned
  expect root: DualProjectContext = payload
  expect True = and {
    valid_lifecycle_seed(i.output_reference), root.project_policy == f.policy, root.agreement_hash == f.agreement_hash,
    root.phase == Open, positive(root.version), positive(root.technical_deposit), nonnegative(root.live_commitments),
    valid_deposit_owner(deposit_owner), within_window(window,root.project_window),
    i.output == at_custody(f.custody,owned_root_output(dual_project_output(root),deposit_owner)),
  }
  (root,deposit_owner)
}
fn agreement_at(f: CapitalForward, i: Input, window: TimeWindow, id: ByteArray, funder: ByteArray, version: Int, evidence: ByteArray) -> AgreementPosition {
  expect InlineDatum(raw) = i.output.datum
  expect owned: OwnedDatum = raw
  expect OwnedFinancial { payload, deposit_owner } = owned
  expect financial: DualFinancialDatum = payload
  expect DualAgreementDatum { agreement } = financial
  let a = agreement.state
  expect True = and {
    valid_lifecycle_seed(i.output_reference), valid_deposit_owner(deposit_owner), positive(agreement.technical_deposit), valid_dual_agreement(a),
    a.identity.project_policy == f.policy, a.identity.agreement_id == id, a.identity.funder == funder,
    a.terms.version == version, a.terms.evidence_hash == evidence,
    within_window(window,TimeWindow { valid_from: a.terms.valid_from, valid_until: a.terms.valid_until }),
    i.output == at_custody(f.custody,owned_financial_output(dual_financial_output(f.policy,financial),deposit_owner)),
  }
  agreement
}
fn ordinary(o: Output, owners: List<ByteArray>) -> Bool {
  when o.address.payment_credential is {
    VerificationKey(k) -> list.has(owners,k) && o.address == address.from_verification_key(k) && positive(assets.lovelace_of(o.value)) && o.value == assets.from_lovelace(assets.lovelace_of(o.value)) && o.datum == NoDatum && o.reference_script == None
    _ -> False
  }
}
// Net debit by key, not just global conservation. Supports coincident actors.
fn funding_ok(f: CapitalForward, tx: Transaction, funder: ByteArray, sponsor: ByteArray, payer: ByteArray, principal: Int, technical: Int) -> Bool {
  let owners = [funder,sponsor,payer]
  let ins = list.filter(tx.inputs,fn(i) { !split_protected(f.policy,f.custody,i.output) })
  let outs = list.filter(tx.outputs,fn(o) { !split_protected(f.policy,f.custody,o) })
  and {
    positive(principal), nonnegative(technical), nonnegative(tx.fee),
    owner_accepts_creation(funder,tx.extra_signatories), valid_deposit_owner(sponsor), valid_deposit_owner(payer),
    if technical > 0 { owner_accepts_creation(sponsor,tx.extra_signatories) } else { True },
    if tx.fee > 0 { owner_accepts_creation(payer,tx.extra_signatories) } else { True },
    list.all(ins,fn(i) { key_funding(i,tx) && ordinary(i.output,owners) }),
    list.all(outs,fn(o) { ordinary(o,owners) }),
    list.all(owners,fn(k) {
      let addr = address.from_verification_key(k)
      let debit = list.foldl(ins,0,fn(i,n) { if i.output.address == addr { n + assets.lovelace_of(i.output.value) } else { n } })
      let change = list.foldl(outs,0,fn(o,n) { if o.address == addr { n + assets.lovelace_of(o.value) } else { n } })
      debit-change == (if k == funder { principal } else { 0 }) + (if k == sponsor { technical } else { 0 }) + (if k == payer { tx.fee } else { 0 })
    }),
  }
}
fn envelope(f: CapitalForward, capital: ScriptHash, tx: Transaction, protected_refs: List<Input>) -> Bool {
  no_other_effects(tx) && unique_refs(list.concat(tx.inputs,tx.reference_inputs)) &&
  holders(f.policy,f.custody,[f.policy,f.custody,f.issuance,capital],list.filter(tx.reference_inputs,fn(i) { !list.has(protected_refs,i) }),tx)
}
pub fn validate_create(f: CapitalForward, capital: ScriptHash, p: Creation, tx: Transaction) -> Bool {
  expect True = create_link(f,capital,p,tx)
  expect Some(w) = ledger_window(tx.validity_range)
  expect [ri] = list.filter(tx.inputs,fn(i) { split_protected(f.policy,f.custody,i.output) })
  expect [ai] = list.filter(tx.reference_inputs,fn(i) { split_protected(f.policy,f.custody,i.output) })
  let (root,owner) = root_at(f,ri,w)
  let a = agreement_at(f,ai,w,p.agreement_id,p.funder,p.agreement_version,p.agreement_evidence)
  expect True = and {
    envelope(f,capital,tx,[ai]), ri.output_reference == p.root, ai.output_reference == p.agreement,
    valid_lifecycle_seed(p.commitment_seed), p.commitment_seed != f.seed,
    list.any(tx.inputs,fn(i) { i.output_reference == p.commitment_seed && i.output.address == address.from_verification_key(p.funder) }),
    root.live_commitments < 512, within_window(w,p.window),
    a.state.identity.agreement_id == p.agreement_id,
    funding_ok(f,tx,p.funder,p.technical_owner,p.fee_payer,p.principal,p.technical_deposit),
  }
  let c = CapitalState { project_policy:f.policy, seed:p.commitment_seed, agreement_id:p.agreement_id, funder:p.funder, refund_owner:p.refund_owner, technical_owner:p.technical_owner, version:1, contributed:p.principal, disbursed:0, refunded:0, balance:p.principal, recognized:0, technical_deposit:p.technical_deposit, window:p.window }
  let wanted_root = at_custody(f.custody,owned_root_output(dual_project_output(DualProjectContext { ..root, live_commitments:root.live_commitments+1 }),owner))
  let wanted = state_output(f.custody,c)
  let actual = list.filter(tx.outputs,fn(o) { split_protected(f.policy,f.custody,o) })
  valid_state(c) && tx.mint == assets.from_asset(f.policy,token_name(c.seed),1) && wanted_root != wanted && list.length(actual) == 2 && list.has(actual,wanted_root) && list.has(actual,wanted)
}
pub fn validate_expand(f: CapitalForward, capital: ScriptHash, p: Expansion, tx: Transaction) -> Bool {
  expect True = expand_link(f,capital,p,tx)
  expect Some(w) = ledger_window(tx.validity_range)
  expect [ci] = list.filter(tx.inputs,fn(i) { split_protected(f.policy,f.custody,i.output) })
  let refs = list.filter(tx.reference_inputs,fn(i) { split_protected(f.policy,f.custody,i.output) })
  expect [ri] = list.filter(refs,fn(i) { i.output_reference == p.root })
  expect [ai] = list.filter(refs,fn(i) { i.output_reference == p.agreement })
  expect InlineDatum(raw) = ci.output.datum
  expect c: CapitalState = raw
  let (root,_) = root_at(f,ri,w)
  let a = agreement_at(f,ai,w,c.agreement_id,c.funder,p.agreement_version,p.agreement_evidence)
  expect True = and {
    envelope(f,capital,tx,refs), list.length(refs) == 2, p.root != p.agreement,
    ci.output_reference == f.target, valid_lifecycle_seed(f.target), valid_state(c), c.project_policy == f.policy,
    ci.output == state_output(f.custody,c), c.version == p.expected_version, c.version < max_u64,
    root.live_commitments > 0, within_window(w,c.window), a.state.identity.agreement_id == c.agreement_id,
    funding_ok(f,tx,c.funder,c.technical_owner,p.fee_payer,p.principal,p.technical_increase),
  }
  let next = CapitalState { ..c, version:c.version+1, contributed:c.contributed+p.principal, balance:c.balance+p.principal, technical_deposit:c.technical_deposit+p.technical_increase }
  valid_state(next) && list.filter(tx.outputs,fn(o) { split_protected(f.policy,f.custody,o) }) == [state_output(f.custody,next)]
}
