// CORE-11B: predicados transaccionales terminales para P/C/F.
// No instalar como handlers aislados: requieren génesis/emisión y preservación
// inductiva de familia, registros y contador en todas las demás transiciones.
use aiken/collection/list
use aiken/collection/pairs
use aiken/collection/dict
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Mint, Spend}
use grantflow/core11b_state.{Family, Root, CapitalControl, Capital, Retire, named_token, positive64, valid_id, control_token, lane_token, lane_output, valid_lane, root_output, control_output, capital_output, capital_token, control_successor, valid_root, valid_control, valid_capital, owner_ok, uint64, decode_capital, decode_capital_control, decode_order_capacity}
use grantflow/dual_arithmetic.{max_quanta}
use grantflow/core11b_financial.{valid_rate, rate_output, rate_token, decode_rate, AgreementAccounting, NeedAccounting, AgreementConditionsState, NeedConditionsState, agreement_account_output, need_account_output, agreement_conditions_state_output, need_conditions_state_output, agreement_conditions_token, need_conditions_token, valid_agreement_account, valid_need_account}
use grantflow/core11b_registry.{valid_node, node_output, node_token, decode_identity_node}
use grantflow/core11b_evidence.{EvidencePage, valid_page, page_output, page_token}
use grantflow/dual_lifecycle_identity.{valid_lifecycle_seed}
use grantflow/dual_split_identity.{key_funding, no_other_effects}
use grantflow/dual_time.{ledger_window}
use grantflow/dual_custody.{unique_refs}
use grantflow/types.{Open, Closing, Closed}

pub const retirement_tag = "GF11B/R"
pub const close_tag = "GF11B/CLOSE"
pub const cleanup_tag = "GF11B/CLEAN"
pub type Retirement {
  root: OutputReference,
  control: OutputReference,
  commitment: OutputReference,
  payer: ByteArray,
  control_increase: Int,
  principal_supplement: Int,
  technical_supplement: Int,
}
pub type RetirementMint { BurnCommitment(ByteArray, Retirement) }
pub type RetirementSpend { FollowRetirement(ByteArray, Retirement) }
pub type RecoveryPayment {
  domain: ByteArray,
  policy: ByteArray,
  commitment_id: ByteArray,
  predecessor: OutputReference,
  recipient_id: ByteArray,
  recipient: ByteArray,
  principal: Int,
  technical: Int,
  supplement: Int,
  before_version: Int,
  after_version: Int,
}
pub fn protected(f: Family, o: Output) -> Bool {
  o.address.payment_credential == Script(f.capital_custody) || o.address.payment_credential == Script(f.financial_custody) || dict.to_pairs(assets.tokens(o.value,f.policy)) != []
}
pub fn cash(owner: ByteArray, coin: Int) -> Output {
  Output { address:address.from_verification_key(owner),value:assets.from_lovelace(coin),datum:NoDatum,reference_script:None }
}
pub fn payment(c: Capital, source: OutputReference, principal: Int, technical: Int, supplement: Int, is_principal: Bool) -> Output {
  let recipient = if is_principal { c.refund_owner } else { c.technical_owner }
  // Identidad económica/técnica y credencial física conservadas por separado.
  let raw: Data = RecoveryPayment { domain:"GRANTFLOW/CORE11B/RETIRE/V1",policy:c.family.policy,commitment_id:c.id,predecessor:source,recipient_id:if is_principal { c.refund_id } else { c.technical_id },recipient,principal,technical,supplement,before_version:c.version,after_version:c.version+1 }
  Output { address:address.from_verification_key(recipient),value:assets.from_lovelace(principal+technical+supplement),datum:InlineDatum(raw),reference_script:None }
}
pub fn exactly(actual: List<Output>, wanted: List<Output>) -> Bool {
  list.length(actual) == list.length(wanted) && list.all(wanted,fn(o) { list.length(list.filter(actual,fn(x) { x == o })) == list.length(list.filter(wanted,fn(x) { x == o })) })
}
pub fn get_input(xs: List<Input>, ref: OutputReference) -> Input {
  expect [i] = list.filter(xs,fn(x) { x.output_reference == ref })
  i
}
pub fn root_at(f: Family,i: Input) -> Root {
  expect InlineDatum(raw) = i.output.datum
  expect r: Root = raw
  expect True = valid_root(r) && r.family == f && i.output == root_output(r)
  r
}
pub fn control_at(f: Family,i: Input) -> CapitalControl {
  expect InlineDatum(raw) = i.output.datum
  let c = decode_capital_control(f,raw)
  expect True = valid_control(c) && c.family == f && i.output == control_output(c)
  c
}
pub fn capital_at(f: Family,i: Input) -> Capital {
  expect InlineDatum(raw) = i.output.datum
  let c = decode_capital(f,raw)
  expect True = valid_capital(c) && c.family == f && i.output == capital_output(c)
  c
}
pub fn valid_refs(tx: Transaction) -> Bool {
  let refs = list.concat(tx.inputs,tx.reference_inputs)
  unique_refs(refs) && list.all(refs,fn(i) { valid_lifecycle_seed(i.output_reference) })
}
// Referencias de scripts opcionales; ningún holder es una autoridad económica.
pub fn only_refs(f: Family, required: List<Input>, tx: Transaction) -> Bool {
  let actual = list.filter(tx.reference_inputs,fn(i) { protected(f,i.output) })
  let extra = list.filter(tx.reference_inputs,fn(i) { !protected(f,i.output) })
  let hashes = [f.policy,f.capital_custody,f.financial_custody,f.issuance,f.capital,f.settlement]
  list.length(actual) == list.length(required) && list.all(required,fn(i) { list.has(actual,i) }) &&
  list.length(extra) <= 6 && list.all(extra,fn(i) {
    when i.output.reference_script is {
      None -> False
      Some(h) -> list.has(hashes,h) && list.length(list.filter(extra,fn(j) { j.output.reference_script == Some(h) })) == 1
    }
  })
}
pub fn funded_outputs(f: Family, tx: Transaction, payer: ByteArray, cost: Int, wanted: List<Output>) -> Bool {
  let funding = list.filter(tx.inputs,fn(i) { !protected(f,i.output) })
  let total = list.foldl(funding,0,fn(i,n) { n+assets.lovelace_of(i.output.value) })
  let change = total-cost
  owner_ok(payer) && cost >= 0 && change >= 0 && uint64(change) &&
  list.all(funding,fn(i) { key_funding(i,tx) && i.output.address == address.from_verification_key(payer) }) &&
  exactly(tx.outputs,if change == 0 { wanted } else { list.concat(wanted,[cash(payer,change)]) })
}
// Todos los propósitos tienen el mismo plan. No se exige firma del aportante,
// de la autoridad de gasto, del titular de devolución ni del depósito técnico.
// El único financiador exigido firma exclusivamente sus inputs externos.
pub fn validate_retirement(f: Family,p: Retirement,tx: Transaction) -> Bool {
  expect Some(w) = ledger_window(tx.validity_range)
  expect True = valid_refs(tx) && no_other_effects(tx) && tx.withdrawals == [] && uint64(tx.fee) && uint64(p.control_increase) && uint64(p.principal_supplement) && uint64(p.technical_supplement)
  let ri = get_input(tx.reference_inputs,p.root)
  let ci = get_input(tx.inputs,p.control)
  let si = get_input(tx.inputs,p.commitment)
  let r = root_at(f,ri)
  let ctrl = control_at(f,ci)
  let c = capital_at(f,si)
  let m: Data = BurnCommitment(retirement_tag,p)
  let s: Data = FollowRetirement(retirement_tag,p)
  expect True = and {
    p.control != p.commitment,
    only_refs(f,[ri],tx),
    list.length(list.filter(tx.inputs,fn(i) { protected(f,i.output) })) == 2,
    r.phase == Closing || (r.phase == Open && w.valid_from >= c.window.valid_until),
    c.balance > 0 || p.principal_supplement == 0,
    uint64(c.balance+p.principal_supplement),uint64(c.deposit+p.technical_supplement),
    tx.mint == assets.from_asset(f.policy,capital_token(c),-1),
    list.length(tx.redeemers) == 3,
    pairs.get_first(tx.redeemers,Mint(f.policy)) == Some(m),
    pairs.get_first(tx.redeemers,Spend(p.control)) == Some(s),
    pairs.get_first(tx.redeemers,Spend(p.commitment)) == Some(s),
  }
  expect Some(next) = control_successor(ctrl,Retire,p.control_increase)
  let outputs = [control_output(next),payment(c,p.commitment,0,c.deposit,p.technical_supplement,False)]
  let wanted = if c.balance == 0 { outputs } else { list.concat(outputs,[payment(c,p.commitment,c.balance,0,p.principal_supplement,True)]) }
  funded_outputs(f,tx,p.payer,tx.fee+p.control_increase+p.principal_supplement+p.technical_supplement,wanted)
}

pub type CloseAction { Start Finish }
pub type ClosePlan {
  action: CloseAction,
  root: OutputReference,
  control: Option<OutputReference>,
  payer: ByteArray,
  increase: Int,
}
pub type CloseSpend { CloseRoot(ByteArray, ClosePlan) }
// Ruta de vencimiento y FinishClosing. El cierre temprano autorizado todavía
// requiere enlazar el registro de evidencias/consentimientos de génesis.
// No se habilita una ruta alternativa que lo omita.
pub fn validate_close(f: Family,p: ClosePlan,tx: Transaction) -> Bool {
  expect Some(w) = ledger_window(tx.validity_range)
  expect True = valid_refs(tx) && no_other_effects(tx) && tx.withdrawals == [] && tx.mint == assets.zero && uint64(tx.fee) && uint64(p.increase)
  let ri = get_input(tx.inputs,p.root)
  let r = root_at(f,ri)
  let s: Data = CloseRoot(close_tag,p)
  expect True = list.length(list.filter(tx.inputs,fn(i) { protected(f,i.output) })) == 1 && list.length(tx.redeemers) == 1 && pairs.get_first(tx.redeemers,Spend(p.root)) == Some(s) && r.version < max_quanta
  let phase = when p.action is {
    Start -> {
      expect True = r.phase == Open && w.valid_from >= r.window.valid_until && p.control == None && only_refs(f,[],tx)
      Closing
    }
    Finish -> {
      expect Some(ref) = p.control
      let ci = get_input(tx.reference_inputs,ref)
      let ctrl = control_at(f,ci)
      expect True = r.phase == Closing && ctrl.live == 0 && only_refs(f,[ci],tx)
      Closed
    }
  }
  let next = Root { ..r,phase,version:r.version+1,deposit:r.deposit+p.increase }
  valid_root(next) && funded_outputs(f,tx,p.payer,tx.fee+p.increase,[root_output(next)])
}

// Desmantelamiento de estados de control y nodos de identidad. Se conserva
// deliberadamente la raíz Closed. Cada estado financiero tiene su ruta
// tipada; no hay un burn genérico de cualquier datum.
pub type CleanupKind { CleanupControl CleanupCapacity CleanupIdentity CleanupRate CleanupAgreement CleanupNeed CleanupAgreementConditions CleanupNeedConditions CleanupEvidencePage }
pub type CleanupPlan {
  root: OutputReference,
  target: OutputReference,
  kind: CleanupKind,
  payer: ByteArray,
  supplement: Int,
}
pub type CleanupMint { BurnTechnical(ByteArray, CleanupPlan) }
pub type CleanupSpend { FollowCleanup(ByteArray, CleanupPlan) }
pub type TechnicalPayment {
  domain: ByteArray,
  policy: ByteArray,
  predecessor: OutputReference,
  owner: ByteArray,
  deposit: Int,
  supplement: Int,
}
pub fn cleanup_payment(f: Family,p: CleanupPlan,owner: ByteArray,deposit: Int) -> Output {
  let raw: Data = TechnicalPayment { domain:"GRANTFLOW/CORE11B/TECHNICAL-RETURN/V1",policy:f.policy,predecessor:p.target,owner,deposit,supplement:p.supplement }
  Output { address:address.from_verification_key(owner),value:assets.from_lovelace(deposit+p.supplement),datum:InlineDatum(raw),reference_script:None }
}
pub fn validate_cleanup(f: Family,p: CleanupPlan,tx: Transaction) -> Bool {
  expect Some(_) = ledger_window(tx.validity_range)
  expect True = valid_refs(tx) && no_other_effects(tx) && tx.withdrawals == [] && uint64(tx.fee) && uint64(p.supplement)
  let ri = get_input(tx.reference_inputs,p.root)
  let r = root_at(f,ri)
  let i = get_input(tx.inputs,p.target)
  expect True = r.phase == Closed && only_refs(f,[ri],tx) && list.length(list.filter(tx.inputs,fn(x) { protected(f,x.output) })) == 1
  expect InlineDatum(raw) = i.output.datum
  let (token,owner,deposit) = when p.kind is {
    CleanupControl -> {
      let c = control_at(f,i)
      expect True = c.live == 0
      (control_token,c.owner,c.deposit)
    }
    CleanupCapacity -> {
      let c = decode_order_capacity(f,raw)
      expect True = c.family == f && valid_lane(c) && i.output == lane_output(c)
      (lane_token(c.lane),c.owner,c.deposit)
    }
    CleanupIdentity -> {
      let n = decode_identity_node(f,raw)
      expect True = n.family == f && valid_node(n) && i.output == node_output(n)
      (node_token(n),n.owner,n.deposit)
    }
    CleanupEvidencePage -> {
      expect page: EvidencePage = raw
      expect True = valid_page(page) && i.output == page_output(f,page)
      (page_token(page),page.owner,page.deposit)
    }
    CleanupRate -> {
      let n = decode_rate(f,raw)
      expect True = n.family == f && valid_rate(n) && i.output == rate_output(n)
      (rate_token,n.owner,n.deposit)
    }
    CleanupAgreement -> {
      expect n: AgreementAccounting = raw
      expect True = valid_agreement_account(n) && i.output == agreement_account_output(f,n)
      (named_token("GRANTFLOW/CORE11B/AGREEMENT/V1",n.id),n.owner,n.deposit)
    }
    CleanupNeed -> {
      expect n: NeedAccounting = raw
      expect True = valid_need_account(n) && i.output == need_account_output(f,n)
      (named_token("GRANTFLOW/CORE11B/NEED/V1",n.id),n.owner,n.deposit)
    }
    CleanupAgreementConditions -> {
      expect n: AgreementConditionsState = raw
      expect True = valid_id(n.terms.id) && owner_ok(n.owner) && positive64(n.deposit) && i.output == agreement_conditions_state_output(f,n)
      (agreement_conditions_token(n.terms.id),n.owner,n.deposit)
    }
    CleanupNeedConditions -> {
      expect n: NeedConditionsState = raw
      expect True = valid_id(n.terms.id) && owner_ok(n.owner) && positive64(n.deposit) && i.output == need_conditions_state_output(f,n)
      (need_conditions_token(n.terms.id),n.owner,n.deposit)
    }
  }
  let m: Data = BurnTechnical(cleanup_tag,p)
  let s: Data = FollowCleanup(cleanup_tag,p)
  expect True = and {
    uint64(deposit+p.supplement), tx.mint == assets.from_asset(f.policy,token,-1),
    list.length(tx.redeemers) == 2,
    pairs.get_first(tx.redeemers,Mint(f.policy)) == Some(m),
    pairs.get_first(tx.redeemers,Spend(p.target)) == Some(s),
  }
  funded_outputs(f,tx,p.payer,tx.fee+p.supplement,[cleanup_payment(f,p,owner,deposit)])
}
