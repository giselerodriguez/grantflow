// Base de autenticación: P fija seed y hash de definición SIN incluir su propio
// hash. I comprueba todos los efectos. No es todavía emisión escalonada.
use aiken/builtin.{blake2b_256}
use aiken/cbor
use aiken/collection/list
use aiken/collection/dict
use aiken/collection/pairs
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Output, OutputReference, Transaction, Mint, Withdraw}
use grantflow/core11b_state.{Family, Scope, Root, CapitalControl, OrderCapacity, CommitmentIds, OrderIds, root_output, control_output, lane_output, valid_root, valid_family, valid_id, owner_ok, positive64, uint64}
use grantflow/core11b_financial.{RateDatum, AgreementAccounting, AgreementConditionsState, NeedAccounting, NeedConditionsState, Rule, rate_output, decode_rate, valid_rate, agreement_account_output, agreement_conditions_state_output, need_account_output, need_conditions_state_output, read_agreement, read_need, ordered_ids}
use grantflow/core11b_registry.{IdentityNode, node_output, exact_state_names}
use grantflow/core11b_evidence.{PageDeposit, genesis_evidence_pages, page_output}
use grantflow/core11b_recovery.{cash, only_refs, valid_refs}
use grantflow/dual_split_identity.{key_funding, no_other_effects}
use grantflow/dual_time.{TimeWindow, ledger_window, within_window}
use grantflow/types.{Open}

pub const genesis_tag = "GF11B/G"
pub type GenesisAgreement { account: AgreementAccounting, conditions: AgreementConditionsState }
pub type GenesisNeed { account: NeedAccounting, conditions: NeedConditionsState }
pub type GenesisDefinition {
  scope: Scope,
  window: TimeWindow,
  opener_id: ByteArray,
  opener_key: ByteArray,
  genesis_evidence: ByteArray,
  closing_keys: List<ByteArray>,
  root_deposit: PageDeposit,
  control_deposit: PageDeposit,
  lane_a: PageDeposit,
  lane_b: PageDeposit,
  commitment_registry: PageDeposit,
  order_registry: PageDeposit,
  evidence_registry: PageDeposit,
  evidence_splits: List<PageDeposit>,
  evidence_ids: List<ByteArray>,
  rate: RateDatum,
  agreements: List<GenesisAgreement>,
  needs: List<GenesisNeed>,
  payer: ByteArray,
}
pub type GenesisPlan { family: Family, seed: OutputReference, definition: GenesisDefinition }
pub type GenesisMint { MintGenesis(ByteArray, ByteArray) }
pub type GenesisWithdraw { ExecuteGenesis(GenesisPlan) }
pub fn definition_hash(d: GenesisDefinition) -> ByteArray { d |> cbor.serialise |> blake2b_256 }
pub fn genesis_hash(p: GenesisPlan) -> ByteArray { p |> cbor.serialise |> blake2b_256 }
fn deposit_ok(d: PageDeposit,signers: List<ByteArray>) -> Bool { owner_ok(d.owner) && positive64(d.deposit) && list.has(signers,d.owner) }
fn all_zero(xs: List<Int>) -> Bool { list.all(xs,fn(x) { x == 0 }) }
fn unique_ids(xs: List<ByteArray>) -> Bool {
  when xs is { [] -> True [x,..rest] -> !list.has(rest,x) && unique_ids(rest) }
}
fn bases_consistent(rs: List<Rule>) -> Bool {
  when rs is {
    [] -> True
    [r,..rest] -> list.all(rest,fn(x) { x.base_id != r.base_id || x.base_version != r.base_version || x.base_amount == r.base_amount }) && bases_consistent(rest)
  }
}
pub fn genesis_outputs(p: GenesisPlan,tx: Transaction) -> List<Output> {
  let f = p.family
  let d = p.definition
  let signers = tx.extra_signatories
  expect Some(w) = ledger_window(tx.validity_range)
  let r = Root { family:f,phase:Open,window:d.window,closing_keys:d.closing_keys,version:1,owner:d.root_deposit.owner,deposit:d.root_deposit.deposit }
  expect True = valid_family(f) && f.scope == d.scope && valid_root(r) && within_window(w,d.window) && valid_id(d.opener_id) && valid_id(d.genesis_evidence) && owner_ok(d.opener_key) && list.has(signers,d.opener_key) && list.all([d.root_deposit,d.control_deposit,d.lane_a,d.lane_b,d.commitment_registry,d.order_registry,d.evidence_registry],fn(x) { deposit_ok(x,signers) })
  let raw: Data = d.rate
  let rate = decode_rate(f,raw)
  expect True = valid_rate(rate) && rate.version == 1 && within_window(w,rate.window) && rate.window.valid_until <= d.window.valid_until && list.has(signers,rate.owner)
  expect True = list.length(d.agreements) <= 512 && list.length(d.needs) <= 512 && ordered_ids(list.map(d.agreements,fn(x) { x.account.id })) && ordered_ids(list.map(d.needs,fn(x) { x.account.id }))
  let agreements = list.map(d.agreements,fn(x) {
    let a = read_agreement(f,agreement_account_output(f,x.account),agreement_conditions_state_output(f,x.conditions))
    expect True = a.version == 1 && a.spent == 0 && all_zero(x.account.category_spent) && all_zero(x.account.relation_spent) && within_window(w,a.window) && list.has(signers,a.owner) && list.has(signers,x.conditions.owner)
    a
  })
  let needs = list.map(d.needs,fn(x) {
    let n = read_need(f,need_account_output(f,x.account),need_conditions_state_output(f,x.conditions))
    expect True = n.paid == 0 && n.valuation.version == 1 && n.authorization.version == 1 && n.valuation.amount > 0 && n.authorization.valuation_version == 1 && n.authorization.valuation_evidence == n.valuation.evidence && within_window(w,n.valuation.window) && within_window(w,n.authorization.window) && list.has(signers,n.owner) && list.has(signers,x.conditions.owner)
    n
  })
  let rules = list.flat_map(agreements,fn(a) { a.rules })
  let policies = list.filter_map(agreements,fn(a) { a.revision_policy })
  expect True = unique_ids(list.map(policies,fn(x) { x.id })) && list.all(policies,fn(x) { x.version == 1 }) && list.foldl(policies,0,fn(x,n) { n+list.length(x.grants) }) <= 8192 && list.all(rules,fn(x) { x.version == 1 })
  expect True = list.length(rules) <= 512 && unique_ids(list.map(rules,fn(x) { x.id })) && bases_consistent(rules) && list.foldl(agreements,0,fn(a,n) { n+list.length(a.categories) }) <= 8192 && list.foldl(agreements,0,fn(a,n) { n+list.length(a.needs) }) <= 8192 && list.all(agreements,fn(a) { list.all(a.needs,fn(row) { list.any(needs,fn(n) { n.id == row.id && n.category == row.category }) }) })
  let ids = [d.genesis_evidence,rate.evidence,..list.concat(list.map(agreements,fn(a) { a.evidence }),list.concat(list.flat_map(needs,fn(n) { [n.valuation.evidence,n.authorization.evidence] }),list.map(rules,fn(x) { x.evidence })))]
  expect True = unique_ids(ids) && list.length(ids) == list.length(d.evidence_ids) && list.all(ids,fn(id) { list.has(d.evidence_ids,id) })
  let pages = genesis_evidence_pages(f,d.evidence_ids,d.evidence_registry,d.evidence_splits,signers)
  let ctrl = CapitalControl { family:f,live:0,created:0,incomes:0,owner:d.control_deposit.owner,deposit:d.control_deposit.deposit }
  let a = OrderCapacity { family:f,lane:0,used:0,evidence_left:32768,owner:d.lane_a.owner,deposit:d.lane_a.deposit }
  let b = OrderCapacity { family:f,lane:1,used:0,evidence_left:32768,owner:d.lane_b.owner,deposit:d.lane_b.deposit }
  let c = IdentityNode { family:f,kind:CommitmentIds,id:None,next:None,owner:d.commitment_registry.owner,deposit:d.commitment_registry.deposit }
  let o = IdentityNode { family:f,kind:OrderIds,id:None,next:None,owner:d.order_registry.owner,deposit:d.order_registry.deposit }
  [root_output(r),control_output(ctrl),lane_output(a),lane_output(b),node_output(c),node_output(o),rate_output(rate),..list.concat(list.flat_map(d.agreements,fn(x) { [agreement_account_output(f,x.account),agreement_conditions_state_output(f,x.conditions)] }),list.concat(list.flat_map(d.needs,fn(x) { [need_account_output(f,x.account),need_conditions_state_output(f,x.conditions)] }),list.map(pages,fn(x) { page_output(f,x) })))]
}
pub fn validate_genesis(p: GenesisPlan,tx: Transaction) -> Bool {
  let f = p.family
  let d = p.definition
  let m: Data = MintGenesis(genesis_tag,genesis_hash(p))
  let i: Data = ExecuteGenesis(p)
  expect True = valid_refs(tx) && no_other_effects(tx) && uint64(tx.fee) && owner_ok(d.payer) && list.any(tx.inputs,fn(x) { x.output_reference == p.seed }) && list.all(tx.inputs,fn(x) { key_funding(x,tx) && x.output.address == address.from_verification_key(d.payer) }) && only_refs(f,[],tx) && tx.withdrawals == [Pair(Script(f.issuance),0)] && list.length(tx.redeemers) == 2 && pairs.get_first(tx.redeemers,Mint(f.policy)) == Some(m) && pairs.get_first(tx.redeemers,Withdraw(Script(f.issuance))) == Some(i)
  let states = genesis_outputs(p,tx)
  let names = list.map(states,fn(o) { expect [Pair(name,quantity)] = dict.to_pairs(assets.tokens(o.value,f.policy)) expect True = quantity == 1 name })
  expect True = exact_state_names(f,[],states,names,[]) && tx.mint == list.foldl(names,assets.zero,fn(name,v) { assets.add(v,f.policy,name,1) })
  let change = list.foldl(tx.inputs,0,fn(x,n) { n+assets.lovelace_of(x.output.value) })-list.foldl(states,tx.fee,fn(x,n) { n+assets.lovelace_of(x.value) })
  uint64(change) && tx.outputs == (if change == 0 { states } else { list.concat(states,[cash(d.payer,change)]) })
}
