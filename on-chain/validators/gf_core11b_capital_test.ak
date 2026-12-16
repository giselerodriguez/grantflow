// Fixture de ingreso real en valor del contexto sintético (sin fase 1).
// No usa el sucesor de K para producir sus resultados esperados.
use aiken/builtin.{less_than_bytearray, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use aiken/collection/pairs
use grantflow/core11b_auth.{FamilyPins, ActionEnvelope, validate_policy, validate_custody}
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/core11b_state.{Scope, Family, Root, Capital, CapitalControl, RegistryKind, identity_key, CommitmentIds, EvidenceIds, control_output, capital_output, capital_token, root_output}
use grantflow/core11b_evidence.{EvidencePage, EvidenceGap, page_output}
use grantflow/core11b_financial.{Agreement, LimitRow, RelationRow, agreement_output, agreement_conditions_output}
use grantflow/core11b_registry.{IdentityNode, NewIdentity, node_output, node_token}
use grantflow/core11b_capital.{CapitalPlan, CapitalGap, capital_tag, ApplyCapital, FollowCapital, ExecuteCapital, capital_plan_hash, validate_capital}
use grantflow/core11b_recovery.{cash, protected}
use grantflow/dual_time.{TimeWindow}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/types.{Open, Closing}

const policy = #"01010101010101010101010101010101010101010101010101010101"
const c_hash = #"02020202020202020202020202020202020202020202020202020202"
const f_hash = #"03030303030303030303030303030303030303030303030303030303"
const i_hash = #"04040404040404040404040404040404040404040404040404040404"
const k_hash = #"05050505050505050505050505050505050505050505050505050505"
const s_hash = #"06060606060606060606060606060606060606060606060606060606"
const payer = #"11111111111111111111111111111111111111111111111111111111"
const funder = #"33333333333333333333333333333333333333333333333333333333"
const refund = #"44444444444444444444444444444444444444444444444444444444"
const other = #"55555555555555555555555555555555555555555555555555555555"
const txid = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const deposit = 5000000
fn family() -> Family { Family { policy,capital_custody:c_hash,financial_custody:f_hash,issuance:i_hash,capital:k_hash,settlement:s_hash,scope:Scope { scenario:"core09c",project:"P-DUAL",unit:"ARS-quanta" } } }
fn window() -> TimeWindow { TimeWindow { valid_from:0,valid_until:100 } }
fn range(lo: Int,hi: Int) -> Interval { Interval { lower_bound:IntervalBound { bound_type:Finite(lo),is_inclusive:True },upper_bound:IntervalBound { bound_type:Finite(hi),is_inclusive:False } } }
fn ref(i: Int) -> OutputReference { OutputReference { transaction_id:txid,output_index:i } }
fn input(i: Int,o: Output) -> Input { Input { output_reference:ref(i),output:o } }
fn root() -> Root { Root { family:family(),phase:Open,window:window(),closing_keys:[other],version:1,owner:payer,deposit } }
fn agreement() -> Agreement { Agreement { family:family(),id:"A",funder_id:"uni",funder_key:funder,version:2,evidence:"agreement-v2",window:window(),limit:30,spent:44,categories:[LimitRow { id:"cat",limit:30,spent:44 }],needs:[RelationRow { id:"N",category:"cat",limit:30,spent:44 }],rules:[],revision_policy:None,owner:payer,deposit } }
fn capital() -> Capital { Capital { family:family(),id:"C.opaque",agreement:"A",funder_id:"uni",refund_id:"refund",funder,refund_owner:refund,technical_id:"payer",technical_owner:payer,version:1,contributed:10,disbursed:0,refunded:0,balance:10,recognized:0,deposit,window:TimeWindow { valid_from:0,valid_until:130 } } }
fn control(live: Int,created: Int,incomes: Int) -> CapitalControl { CapitalControl { family:family(),live,created,incomes,owner:payer,deposit } }
fn sentinel(kind: RegistryKind) -> IdentityNode { IdentityNode { family:family(),kind,id:None,next:None,owner:payer,deposit } }
fn entry(id: ByteArray) -> NewIdentity { NewIdentity { id,owner:payer,deposit } }
fn gap(i: Int,id: ByteArray) -> CapitalGap { CapitalGap { predecessor:ref(i),entry:entry(id),increase:0 } }
fn gap_nodes(n: IdentityNode,id: ByteArray) -> (IdentityNode,IdentityNode) {
  let first = IdentityNode { ..n,id:Some(id) }
  let key = identity_key(n.family.scope,n.kind,id)
  (IdentityNode { ..n,next:Some(key) },first)
}
fn evidence_gap(id: ByteArray) -> EvidenceGap { EvidenceGap { predecessor:ref(3),ids:[id],increase:0,splits:[] } }
fn empty_page() -> EvidencePage { EvidencePage { lower:None,next:None,keys:[],owner:payer,deposit } }
fn insert_key(k: ByteArray,xs: List<ByteArray>) -> List<ByteArray> {
  when xs is { [] -> [k] [x,..rest] -> if less_than_bytearray(k,x) { [k,..xs] } else { [x,..insert_key(k,rest)] } }
}
fn prior_page() -> EvidencePage {
  let f = family()
  let ka = identity_key(f.scope,EvidenceIds,"income-1")
  let kb = identity_key(f.scope,EvidenceIds,"income-old")
  EvidencePage { ..empty_page(),keys:insert_key(ka,[kb]) }
}
fn linked(p: CapitalPlan,tx: Transaction) -> Transaction {
  let m: Data = ApplyCapital(capital_tag,capital_plan_hash(p))
  let k: Data = ExecuteCapital(p)
  let s: Data = FollowCapital(capital_tag,capital_plan_hash(p))
  let refs = [p.control,p.income_gap.predecessor,ref(4)]
  let redeemers = [Pair(Withdraw(Script(k_hash)),k),..list.map(refs,fn(r) { Pair(Spend(r),s) })]
  Transaction { ..tx,redeemers:if tx.mint == assets.zero { redeemers } else { [Pair(Mint(policy),m),..redeemers] } }
}
fn create() -> (CapitalPlan,Transaction) {
  let c = capital()
  let p = CapitalPlan { family:family(),root:ref(0),agreement:ref(1),agreement_conditions:ref(7),control:ref(2),previous:None,after:c,amount:10,income_id:"income-1",agreement_version:2,agreement_evidence:"agreement-v2",control_increase:0,commitment_gap:Some(gap(4,c.id)),income_gap:evidence_gap("income-1"),technical_payer:payer }
  let e = empty_page()
  let h = sentinel(CommitmentIds)
  let e0 = EvidencePage { ..e,keys:insert_key(identity_key(p.family.scope,EvidenceIds,p.income_id),e.keys) }
  let (c0,c1) = gap_nodes(h,c.id)
  let t = Transaction { ..placeholder,inputs:[input(2,control_output(control(0,0,0))),input(3,page_output(family(),e)),input(4,node_output(h)),input(5,cash(funder,10000000)),input(6,cash(payer,20000000))],reference_inputs:[input(0,root_output(root())),input(1,agreement_output(agreement())),input(7,agreement_conditions_output(agreement(),payer,deposit))],outputs:[control_output(control(1,1,1)),capital_output(c),page_output(family(),e0),node_output(c0),node_output(c1),cash(funder,9999990),cash(payer,9000000)],mint:assets.from_asset(policy,capital_token(c),1) |> assets.add(policy,node_token(c1),1),fee:1000000,extra_signatories:[funder,payer],withdrawals:[Pair(Script(k_hash),0)],validity_range:range(10,11) }
  (p,linked(p,t))
}
fn expand() -> (CapitalPlan,Transaction) {
  let before = Capital { ..capital(),version:3,contributed:20,disbursed:7,balance:13,recognized:44 }
  let after = Capital { ..before,version:4,contributed:30,balance:23 }
  let p = CapitalPlan { family:family(),root:ref(0),agreement:ref(1),agreement_conditions:ref(7),control:ref(2),previous:Some(ref(4)),after,amount:10,income_id:"income-2",agreement_version:2,agreement_evidence:"agreement-v2",control_increase:0,commitment_gap:None,income_gap:evidence_gap("income-2"),technical_payer:payer }
  let e = prior_page()
  let e0 = EvidencePage { ..e,keys:insert_key(identity_key(p.family.scope,EvidenceIds,p.income_id),e.keys) }
  // Control contiene dos ingresos y un compromiso vivo antes de ampliar.
  let t = Transaction { ..placeholder,inputs:[input(2,control_output(control(1,1,2))),input(3,page_output(family(),e)),input(4,capital_output(before)),input(5,cash(funder,10000000)),input(6,cash(payer,10000000))],reference_inputs:[input(0,root_output(root())),input(1,agreement_output(agreement())),input(7,agreement_conditions_output(agreement(),payer,deposit))],outputs:[control_output(control(1,1,3)),capital_output(after),page_output(family(),e0),cash(funder,9999990),cash(payer,9000000)],mint:assets.zero,fee:1000000,extra_signatories:[funder,payer],withdrawals:[Pair(Script(k_hash),0)],validity_range:range(10,11) }
  (p,linked(p,t))
}
test capital_constitution_separate_funding_and_windows() { let (p,t) = create() validate_capital(p,t) }
test capital_expansion_preserves_history_and_holder() { let (p,t) = expand() validate_capital(p,t) }
test capital_combined_payer_no_double_count() {
  let (p,t) = create()
  let p = CapitalPlan { ..p,technical_payer:funder }
  // El titular de depósito y de nuevos registros consiente; no tiene que ser el pagador.
  let ins = list.filter(t.inputs,fn(i) { i.output_reference != ref(5) && i.output_reference != ref(6) })
  let outs = list.filter(t.outputs,fn(o) { o != cash(funder,9999990) && o != cash(payer,9000000) })
  validate_capital(p,linked(p,Transaction { ..t,inputs:[input(5,cash(funder,30000000)),..ins],outputs:list.concat(outs,[cash(funder,18999990)]) }))
}
test capital_reject_technical_payer_substituting_principal() fail {
  let (p,t) = create()
  let ins = list.filter(t.inputs,fn(i) { i.output_reference != ref(5) && i.output_reference != ref(6) })
  expect True = validate_capital(p,Transaction { ..t,inputs:[input(6,cash(payer,30000000)),..ins] })
}
test capital_reject_missing_funder_consent() fail { let (p,t) = create() expect True = validate_capital(p,Transaction { ..t,extra_signatories:[payer] }) }
test capital_reject_recreated_commitment_id() fail {
  let (p,t) = create()
  let n = IdentityNode { ..sentinel(CommitmentIds),id:Some(p.after.id) }
  let ins = list.map(t.inputs,fn(i) { if i.output_reference == ref(4) { input(4,node_output(n)) } else { i } })
  expect True = validate_capital(p,Transaction { ..t,inputs:ins })
}
test capital_reject_reconstructed_income_id() fail {
  let (p,t) = expand()
  let n = EvidencePage { ..empty_page(),keys:[identity_key(p.family.scope,EvidenceIds,p.income_id)] }
  let ins = list.map(t.inputs,fn(i) { if i.output_reference == ref(3) { input(3,page_output(family(),n)) } else { i } })
  expect True = validate_capital(p,Transaction { ..t,inputs:ins })
}
test capital_reject_agreement_version_substitution() fail { let (p,t) = create() let p = CapitalPlan { ..p,agreement_version:1 } expect True = validate_capital(p,linked(p,t)) }
test capital_reject_refund_owner_change() fail {
  let (p,t) = expand()
  let after = Capital { ..p.after,refund_owner:other }
  let outs = list.map(t.outputs,fn(o) { if o == capital_output(p.after) { capital_output(after) } else { o } })
  let p = CapitalPlan { ..p,after }
  expect True = validate_capital(p,linked(p,Transaction { ..t,outputs:outs }))
}
test capital_reject_recognized_history_reset() fail {
  let (p,t) = expand()
  let after = Capital { ..p.after,recognized:0 }
  let outs = list.map(t.outputs,fn(o) { if o == capital_output(p.after) { capital_output(after) } else { o } })
  let p = CapitalPlan { ..p,after }
  expect True = validate_capital(p,linked(p,Transaction { ..t,outputs:outs }))
}
test capital_reject_unrepresentable_expiry() fail { let (p,t) = create() let p = CapitalPlan { ..p,after:Capital { ..p.after,window:TimeWindow { valid_from:0,valid_until:max_u64 } } } expect True = validate_capital(p,linked(p,t)) }
test capital_reject_after_project_start_closing() fail {
  let (p,t) = create()
  let r = Root { ..root(),phase:Closing,version:2 }
  expect True = validate_capital(p,Transaction { ..t,reference_inputs:[input(0,root_output(r)),input(1,agreement_output(agreement())),input(7,agreement_conditions_output(agreement(),payer,deposit))] })
}
test capital_reject_saturated_income_count() fail {
  let (p,t) = expand()
  let ins = list.map(t.inputs,fn(i) { if i.output_reference == ref(2) { input(2,control_output(control(1,1,4096))) } else { i } })
  expect True = validate_capital(p,Transaction { ..t,inputs:ins })
}
test capital_reject_new_unrelated_mint() fail { let (p,t) = create() expect True = validate_capital(p,Transaction { ..t,mint:assets.add(t.mint,policy,"EXTRA",1) }) }

fn sample_constitution(_size: Int) -> Fuzzer<(CapitalPlan,Transaction)> { fn(seed) { Some((seed,create())) } }
fn sample_expansion(_size: Int) -> Fuzzer<(CapitalPlan,Transaction)> { fn(seed) { Some((seed,expand())) } }
bench isolated_constitution(sample via sample_constitution) { let (p,t) = sample expect True = validate_capital(p,t) }
bench isolated_expansion(sample via sample_expansion) { let (p,t) = sample expect True = validate_capital(p,t) }
test capital_reject_noncanonical_outputs() fail {
  let (p,t) = create()
  expect True = validate_capital(p,linked(p,Transaction { ..t,outputs:list.reverse(t.outputs) }))
}

fn datum_bytes(o: Output) -> Int {
  when o.datum is { InlineDatum(raw) -> length_of_bytearray(cbor.serialise(raw)) _ -> 0 }
}
fn observe_sizes(p: CapitalPlan,t: Transaction) -> Bool {
  let redeemers = list.foldl(t.redeemers,0,fn(pair,n) { let Pair(_,raw) = pair n+length_of_bytearray(cbor.serialise(raw)) })
  let in_datums = list.foldl(list.concat(t.inputs,t.reference_inputs),0,fn(i,n) { n+datum_bytes(i.output) })
  let out_datums = list.foldl(t.outputs,0,fn(o,n) { n+datum_bytes(o) })
  let old: Data = ExecuteCapital(p)
  let compact: Data = ApplyCapital(capital_tag,capital_plan_hash(p))
  let a = length_of_bytearray(cbor.serialise(old))
  let b = length_of_bytearray(cbor.serialise(compact))
  trace @"GF11B_K_SIZE": list.length(t.inputs),list.length(t.outputs),list.length(t.redeemers),redeemers,in_datums,out_datums,a,b
  a > b && redeemers > 0 && in_datums > 0 && out_datums > 0
}
test size_capital_constitution() { let (p,t) = create() observe_sizes(p,t) }
test size_capital_expansion() { let (p,t) = expand() observe_sizes(p,t) }

test structural_capital_reject_stale_conditions() fail {
  let (p,t) = create()
  let a = agreement()
  let stale = Agreement { ..a,version:1,evidence:"agreement-v1" }
  let rs = list.map(t.reference_inputs,fn(i) { if i.output_reference == ref(7) { input(7,agreement_conditions_output(stale,payer,deposit)) } else { i } })
  expect True = validate_capital(p,linked(p,Transaction { ..t,reference_inputs:rs }))
}

fn pins() -> FamilyPins { FamilyPins { capital_custody:c_hash,financial_custody:f_hash,issuance:i_hash,capital:k_hash,settlement:s_hash } }
fn all_followers(t: Transaction) -> Bool {
  list.all(list.filter(t.inputs,fn(i) { protected(family(),i.output) }),fn(i) {
    expect InlineDatum(raw) = i.output.datum
    expect Some(rd) = pairs.get_first(t.redeemers,Spend(i.output_reference))
    expect action: ActionEnvelope = rd
    validate_custody(i.output.address.payment_credential == Script(c_hash),Some(raw),action,i.output_reference,t)
  })
}
fn policy_purpose(t: Transaction) -> Bool {
  expect Some(raw) = pairs.get_first(t.redeemers,Mint(policy))
  expect action: ActionEnvelope = raw
  validate_policy(pins(),ref(99),txid,action,policy,t)
}

fn full_k(p: CapitalPlan,t: Transaction) -> Bool { validate_capital(p,t) && all_followers(t) && (if t.mint == assets.zero { pairs.get_first(t.redeemers,Mint(policy)) == None } else { policy_purpose(t) }) }
test structural_constitution_all_purposes() { let (p,t) = create() full_k(p,t) }
test structural_expansion_mintless_all_purposes() { let (p,t) = expand() t.mint == assets.zero && full_k(p,t) }
bench isolated_family_constitution(sample via sample_constitution) { let (p,t) = sample expect True = full_k(p,t) }
bench isolated_family_expansion(sample via sample_expansion) { let (p,t) = sample expect True = full_k(p,t) }
