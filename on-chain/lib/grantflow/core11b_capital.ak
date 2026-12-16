// K: capital con ingresos nativos y registro económico. No confía en AE/GM.
// Familia aún candidata: P/C/F deben ligar estos propósitos a génesis auténtica.
use aiken/builtin.{blake2b_256}
use aiken/cbor
use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, Mint, Spend, Withdraw}
use grantflow/core11b_state.{Family, Capital, RegistryKind, CommitmentIds, Constitute, Expand, valid_id, positive64, uint64, owner_ok, valid_capital, capital_token, capital_output, control_successor, control_output}
use grantflow/core11b_financial.{read_agreement}
use grantflow/core11b_registry.{NewIdentity, IdentityNode, checked_gap, exact_state_names, node_token, node_output}
use grantflow/core11b_evidence.{EvidenceGap, checked_evidence_gap, page_token, page_output}
use grantflow/core11b_recovery.{get_input, root_at, control_at, capital_at, only_refs, valid_refs, protected, cash}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_split_identity.{key_funding, no_other_effects}
use grantflow/dual_time.{ledger_window, within_window}
use grantflow/types.{Open}

pub type CapitalGap { predecessor: OutputReference, entry: NewIdentity, increase: Int }
pub type CapitalPlan {
  family: Family,
  root: OutputReference,
  agreement: OutputReference,
  agreement_conditions: OutputReference,
  control: OutputReference,
  previous: Option<OutputReference>,
  after: Capital,
  amount: Int,
  income_id: ByteArray,
  agreement_version: Int,
  agreement_evidence: ByteArray,
  control_increase: Int,
  commitment_gap: Option<CapitalGap>,
  income_gap: EvidenceGap,
  technical_payer: ByteArray,
}
pub const capital_tag = "GF11B/K"
pub type CapitalMint { ApplyCapital(ByteArray, ByteArray) }
pub type CapitalSpend { FollowCapital(ByteArray, ByteArray) }
pub type CapitalWithdraw { ExecuteCapital(CapitalPlan) }
pub fn capital_plan_hash(p: CapitalPlan) -> ByteArray { p |> cbor.serialise |> blake2b_256 }

fn sum_coins(xs: List<Output>) -> Int { list.foldl(xs,0,fn(o,n) { n+assets.lovelace_of(o.value) }) }
fn coins_at(xs: List<Input>,key: ByteArray) -> Int {
  let addr = address.from_verification_key(key)
  list.foldl(xs,0,fn(i,n) { if i.output.address == addr { n+assets.lovelace_of(i.output.value) } else { n } })
}
fn change(key: ByteArray,amount: Int) -> List<Output> {
  expect True = uint64(amount)
  if amount == 0 { [] } else { [cash(key,amount)] }
}
// La financiación nominal procede del aportante; el pagador técnico no se
// convierte por ello en aportante. Si son la misma clave se contabiliza una vez.
fn funded(p: CapitalPlan,tx: Transaction,wanted: List<Output>) -> Bool {
  let external = list.filter(tx.inputs,fn(i) { !protected(p.family,i.output) })
  let internal = list.filter(tx.inputs,fn(i) { protected(p.family,i.output) })
  let technical = sum_coins(wanted)+tx.fee-sum_coins(list.map(internal,fn(i) { i.output }))-p.amount
  let funder = p.after.funder
  let payer = p.technical_payer
  expect True = owner_ok(payer) && uint64(tx.fee) && technical >= 0 && list.all(external,fn(i) {
    key_funding(i,tx) && (i.output.address == address.from_verification_key(funder) || i.output.address == address.from_verification_key(payer))
  })
  let a = coins_at(external,funder)
  let changes = if funder == payer {
    change(funder,a-p.amount-technical)
  } else {
    list.concat(change(funder,a-p.amount),change(payer,coins_at(external,payer)-technical))
  }
  tx.outputs == list.concat(wanted,changes)
}
fn gap(f: Family,p: CapitalGap,kind: RegistryKind,id: ByteArray,tx: Transaction) -> (IdentityNode, IdentityNode) {
  expect True = p.entry.id == id
  expect Some([before,inserted]) = checked_gap(f,kind,get_input(tx.inputs,p.predecessor),[p.entry],p.increase,tx.extra_signatories)
  (before,inserted)
}
// K valida todos los efectos una sola vez. No permite emitir fondos sin
// ingreso, renovar ventanas, sustituir titular, reiniciar contadores ni IDs.
pub fn validate_capital(p: CapitalPlan,tx: Transaction) -> Bool {
  let f = p.family
  let c = p.after
  expect Some(w) = ledger_window(tx.validity_range)
  expect True = valid_refs(tx) && no_other_effects(tx) && valid_capital(c) && c.family == f && positive64(p.amount) && valid_id(p.income_id) && c.window.valid_until < max_u64
  let ri = get_input(tx.reference_inputs,p.root)
  let ai = get_input(tx.reference_inputs,p.agreement)
  let root = root_at(f,ri)
  let ctrl = control_at(f,get_input(tx.inputs,p.control))
  let ti = get_input(tx.reference_inputs,p.agreement_conditions)
  let a = read_agreement(f,ai.output,ti.output)
  expect True = root.phase == Open && root.window.valid_until < max_u64 && p.root != p.agreement && only_refs(f,[ri,ai,ti],tx) && a.family == f && a.id == c.agreement && a.version == p.agreement_version && a.evidence == p.agreement_evidence && a.funder_id == c.funder_id && a.funder_key == c.funder && list.has(tx.extra_signatories,c.funder) && within_window(w,root.window) && within_window(w,a.window) && within_window(w,c.window)
  expect True = p.income_gap.ids == [p.income_id]
  expect [first,..new_pages] = checked_evidence_gap(f,p.income_gap,get_input(tx.inputs,p.income_gap.predecessor),tx.extra_signatories)
  let page_outputs = list.map([first,..new_pages],fn(p) { page_output(f,p) })
  let (action,refs,nodes,minted) = when p.previous is {
    None -> {
      expect Some(g) = p.commitment_gap
      expect True = c.version == 1 && c.contributed == p.amount && c.balance == p.amount && c.disbursed == 0 && c.refunded == 0 && c.recognized == 0 && list.has(tx.extra_signatories,c.technical_owner)
      let (c0,c1) = gap(f,g,CommitmentIds,c.id,tx)
      (Constitute,[p.control,p.income_gap.predecessor,g.predecessor],[c0,c1],assets.from_asset(f.policy,capital_token(c),1) |> assets.add(f.policy,node_token(c1),1))
    }
    Some(ref) -> {
      expect True = p.commitment_gap == None
      let before = capital_at(f,get_input(tx.inputs,ref))
      expect True = c.deposit >= before.deposit && c == Capital { ..before,version:before.version+1,contributed:before.contributed+p.amount,balance:before.balance+p.amount,deposit:c.deposit }
      (Expand,[p.control,p.income_gap.predecessor,ref],[],assets.zero)
    }
  }
  let actual = list.filter(tx.inputs,fn(i) { protected(f,i.output) })
  let expected_mint = list.foldl(new_pages,minted,fn(page,m) { assets.add(m,f.policy,page_token(page),1) })
  let mint_count = if expected_mint == assets.zero { 0 } else { 1 }
  let h = capital_plan_hash(p)
  let m: Data = ApplyCapital(capital_tag,h)
  let k: Data = ExecuteCapital(p)
  let s: Data = FollowCapital(capital_tag,h)
  expect True = and {
    list.length(actual) == list.length(refs),
    list.all(refs,fn(ref) { list.length(list.filter(actual,fn(i) { i.output_reference == ref })) == 1 }),
    list.all(actual,fn(i) { list.length(list.filter(refs,fn(r) { r == i.output_reference })) == 1 }),
    tx.mint == expected_mint,
    tx.withdrawals == [Pair(Script(f.capital),0)],
    list.length(tx.redeemers) == list.length(actual)+1+mint_count,
    pairs.get_first(tx.redeemers,Mint(f.policy)) == (if mint_count == 0 { None } else { Some(m) }),
    pairs.get_first(tx.redeemers,Withdraw(Script(f.capital))) == Some(k),
    list.all(refs,fn(ref) { pairs.get_first(tx.redeemers,Spend(ref)) == Some(s) }),
  }
  expect Some(next) = control_successor(ctrl,action,p.control_increase)
  let states = [control_output(next),capital_output(c),..list.concat(page_outputs,list.map(nodes,node_output))]
  let fresh = list.concat(list.map(new_pages,page_token),when p.previous is {
    None -> { expect [_,c1] = nodes [capital_token(c),node_token(c1)] }
    Some(_) -> []
  })
  expect True = exact_state_names(f,actual,states,fresh,[])
  funded(p,tx,states)
}
