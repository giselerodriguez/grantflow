// Pruebas de predicados nuevos. No validan una familia aplicada ni fase 1.
use aiken/builtin.{less_than_bytearray, cons_bytearray}
use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, Mint, Spend, Withdraw, placeholder}
use grantflow/core11b_state.{Scope, Family, Root, CapitalControl, Capital, OrderCapacity, CommitmentIds, EvidenceIds, OrderIds, Constitute, Expand, Retire, valid_id, identity_key, capital_token, valid_capital, control_successor, lane_successor, root_output, control_output, capital_output, lane_output}
use grantflow/core11b_registry.{IdentityNode, NewIdentity, insertion, node_output, node_token, checked_gap, checked_gap_io}
use grantflow/core11b_capacity_io.{checked_order_capacity, derive_order_lanes}
use grantflow/core11b_evidence.{EvidencePage, EvidenceGap, PageDeposit, page_output, checked_evidence_gap, page_token}
use grantflow/core11b_recovery.{root_at, Retirement, BurnCommitment, FollowRetirement, validate_retirement, payment, cash, ClosePlan, CloseRoot, Start, Finish, validate_close, CleanupPlan, CleanupControl, BurnTechnical, FollowCleanup, cleanup_payment, validate_cleanup, retirement_tag, close_tag, cleanup_tag}
use grantflow/core11b_order_link.{OrderBinding, order_tag, RecordOrder, FollowOrder, ExecuteOrder, binding_hash, outputs_hash, follower_link, order_envelope}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{Open, Closing, Closed}

const policy = #"01010101010101010101010101010101010101010101010101010101"
const c_hash = #"02020202020202020202020202020202020202020202020202020202"
const f_hash = #"03030303030303030303030303030303030303030303030303030303"
const i_hash = #"04040404040404040404040404040404040404040404040404040404"
const k_hash = #"05050505050505050505050505050505050505050505050505050505"
const s_hash = #"06060606060606060606060606060606060606060606060606060606"
const payer = #"11111111111111111111111111111111111111111111111111111111"
const owner = #"22222222222222222222222222222222222222222222222222222222"
const funder = #"33333333333333333333333333333333333333333333333333333333"
const refund = #"44444444444444444444444444444444444444444444444444444444"
const technical = #"55555555555555555555555555555555555555555555555555555555"
const digest = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
fn family() -> Family { Family { policy,capital_custody:c_hash,financial_custody:f_hash,issuance:i_hash,capital:k_hash,settlement:s_hash,scope:Scope { scenario:"core09c",project:"P-DUAL",unit:"ARS-quanta" } } }
fn ref(i: Int) -> OutputReference { OutputReference { transaction_id:digest,output_index:i } }
fn range(lo: Int,hi: Int) -> Interval { Interval { lower_bound:IntervalBound { bound_type:Finite(lo),is_inclusive:True },upper_bound:IntervalBound { bound_type:Finite(hi),is_inclusive:False } } }
fn input(i: Int,o: Output) -> Input { Input { output_reference:ref(i),output:o } }
fn root() -> Root { Root { family:family(),phase:Open,window:TimeWindow { valid_from:0,valid_until:100 },closing_keys:[owner],version:1,owner,deposit:5000000 } }
fn ctrl() -> CapitalControl { CapitalControl { family:family(),live:1,created:1,incomes:2,owner,deposit:5000000 } }
fn commitment() -> Capital { Capital { family:family(),id:"C",agreement:"A",funder_id:"uni",refund_id:"refund",technical_id:"sponsor",funder,refund_owner:refund,technical_owner:technical,version:4,contributed:20,disbursed:7,refunded:0,balance:13,recognized:44,deposit:5000000,window:TimeWindow { valid_from:0,valid_until:30 } } }
fn lane(n: Int,used: Int) -> OrderCapacity { OrderCapacity { family:family(),lane:n,used,evidence_left:32768-used,owner,deposit:5000000 } }
fn sentinel() -> IdentityNode { IdentityNode { family:family(),kind:CommitmentIds,id:None,next:None,owner,deposit:5000000 } }
fn entry(id: ByteArray) -> NewIdentity { NewIdentity { id,owner,deposit:5000000 } }

test opaque_identity_and_domains() {
  let f = family()
  valid_id("abc-09._:") && !valid_id("") && !valid_id(#"61620a") &&
  identity_key(f.scope,CommitmentIds,"C") != identity_key(f.scope,EvidenceIds,"C") &&
  identity_key(f.scope,OrderIds,"C") != identity_key(Scope { ..f.scope,project:"other" },OrderIds,"C")
}
test historical_limits_never_reset() {
  let c = CapitalControl { ..ctrl(),live:1,created:512,incomes:4096 }
  expect Some(next) = control_successor(c,Retire,0)
  next.live == 0 && next.created == 512 && next.incomes == 4096 && control_successor(next,Constitute,0) == None && control_successor(c,Expand,0) == None && control_successor(next,Retire,0) == None
}
test accumulate_constitution_and_expansion() {
  let c = CapitalControl { ..ctrl(),live:0,created:0,incomes:0 }
  expect Some(a) = control_successor(c,Constitute,0)
  expect Some(b) = control_successor(a,Expand,0)
  a.live == 1 && a.created == 1 && a.incomes == 1 && b.live == 1 && b.created == 1 && b.incomes == 2
}
test independent_capacity_states() {
  expect Some(b) = lane_successor(lane(1,2047),0,1)
  lane_successor(lane(0,2048),0,1) == None && b.used == 2048 && b.lane == 1 && lane_successor(b,0,1) == None
}
test lane_io_excludes_other_lane() {
  let a = lane(0,0)
  let b = lane(1,0)
  expect Some(next) = lane_successor(a,0,1)
  let tx = Transaction { ..placeholder,inputs:[input(0,lane_output(a))],outputs:[lane_output(next)] }
  checked_order_capacity(family(),ref(0),0,1,tx) == Some(next) && checked_order_capacity(family(),ref(0),0,1,Transaction { ..tx,inputs:[input(1,lane_output(b)),..tx.inputs] }) == None
}
test local_registry_rejects_same_identity_after_insertion() {
  expect Some((a,b)) = insertion(sentinel(),entry("C"),0)
  insertion(a,entry("C"),0) == None && insertion(b,entry("C"),0) == None
}
test registry_multi_entry_preserves_predecessor() {
  let f = family()
  let a = entry("C")
  let b = entry("D")
  let es = if less_than_bytearray(identity_key(f.scope,CommitmentIds,a.id),identity_key(f.scope,CommitmentIds,b.id)) { [a,b] } else { [b,a] }
  expect Some([s,n1,n2]) = checked_gap(f,CommitmentIds,input(0,node_output(sentinel())),es,0,[owner])
  s.id == None && s.deposit == sentinel().deposit && n1.next != None && n2.next == None && checked_gap(f,CommitmentIds,input(0,node_output(sentinel())),es,0,[]) == None
}
test registry_exact_io() {
  let f = family()
  let e = entry("C")
  expect Some((a,b)) = insertion(sentinel(),e,0)
  let tx = Transaction { ..placeholder,inputs:[input(0,node_output(sentinel()))],outputs:[node_output(a),node_output(b)],mint:assets.from_asset(policy,node_token(b),1),extra_signatories:[owner] }
  checked_gap_io(f,CommitmentIds,ref(0),[e],0,tx) == Some([a,b]) && checked_gap_io(f,CommitmentIds,ref(0),[e],0,Transaction { ..tx,outputs:[node_output(a)] }) == None
}
test registry_cannot_substitute_project() {
  let f = family()
  let foreign = Family { ..f,policy:#"07070707070707070707070707070707070707070707070707070707",scope:Scope { ..f.scope,project:"other" } }
  checked_gap(foreign,CommitmentIds,input(0,node_output(sentinel())),[entry("C")],0,[owner]) == None
}
fn retirement() -> Retirement { Retirement { root:ref(0),control:ref(1),commitment:ref(2),payer,control_increase:0,principal_supplement:1000000,technical_supplement:0 } }
fn retire_tx(p: Retirement,c: Capital,ctrl: CapitalControl,r: Root) -> Transaction {
  expect Some(next) = control_successor(ctrl,Retire,p.control_increase)
  let m: Data = BurnCommitment(retirement_tag,p)
  let s: Data = FollowRetirement(retirement_tag,p)
  let fee = 1000000
  let change = 10000000-fee-p.control_increase-p.principal_supplement-p.technical_supplement
  let outs = [control_output(next),payment(c,p.commitment,0,c.deposit,p.technical_supplement,False),cash(payer,change)]
  let outs = if c.balance > 0 { [payment(c,p.commitment,c.balance,0,p.principal_supplement,True),..outs] } else { outs }
  Transaction { ..placeholder,inputs:[input(1,control_output(ctrl)),input(2,capital_output(c)),input(3,cash(payer,10000000))],reference_inputs:[input(0,root_output(r))],outputs:outs,mint:assets.from_asset(policy,capital_token(c),-1),extra_signatories:[payer],fee,redeemers:[Pair(Mint(policy),m),Pair(Spend(p.control),s),Pair(Spend(p.commitment),s)],validity_range:range(30,31) }
}
test retirement_expired_no_veto() { let p = retirement() validate_retirement(family(),p,retire_tx(p,commitment(),ctrl(),root())) }
test retirement_closing_no_veto_before_own_expiry() {
  let p = retirement()
  let r = Root { ..root(),phase:Closing,version:2 }
  let t = retire_tx(p,commitment(),ctrl(),r)
  validate_retirement(family(),p,Transaction { ..t,validity_range:range(1,2) })
}
test retirement_saturated_counters() {
  let p = retirement()
  let c = CapitalControl { ..ctrl(),created:512,incomes:4096 }
  validate_retirement(family(),p,retire_tx(p,commitment(),c,root()))
}
test retirement_zero_balance() {
  let p = Retirement { ..retirement(),principal_supplement:0 }
  let c = Capital { ..commitment(),disbursed:20,balance:0 }
  valid_capital(c) && validate_retirement(family(),p,retire_tx(p,c,ctrl(),root()))
}
test retirement_technical_topup_from_payer() {
  let p = Retirement { ..retirement(),control_increase:500000 }
  validate_retirement(family(),p,retire_tx(p,commitment(),ctrl(),root()))
}
test retirement_reject_wrong_refund_destination() {
  let p = retirement()
  let t = retire_tx(p,commitment(),ctrl(),root())
  expect [_,..rest] = t.outputs
  !validate_retirement(family(),p,Transaction { ..t,outputs:[cash(funder,1000013),..rest] })
}
test retirement_reject_before_expiry() fail {
  let p = retirement()
  let t = retire_tx(p,commitment(),ctrl(),root())
  expect True = validate_retirement(family(),p,Transaction { ..t,validity_range:range(29,30) })
}
test retirement_reject_new_withdraw() fail {
  let p = retirement()
  let t = retire_tx(p,commitment(),ctrl(),root())
  expect True = validate_retirement(family(),p,Transaction { ..t,withdrawals:[Pair(Script(s_hash),0)] })
}
test retirement_reject_missing_burn() fail {
  let p = retirement()
  let t = retire_tx(p,commitment(),ctrl(),root())
  expect True = validate_retirement(family(),p,Transaction { ..t,mint:assets.zero })
}
test retirement_reject_extra_protected_output() {
  let p = retirement()
  let t = retire_tx(p,commitment(),ctrl(),root())
  !validate_retirement(family(),p,Transaction { ..t,outputs:[capital_output(commitment()),..t.outputs] })
}
fn close_tx(p: ClosePlan,r: Root,c: CapitalControl) -> Transaction {
  let next = Root { ..r,phase:if p.action == Start { Closing } else { Closed },version:r.version+1,deposit:r.deposit+p.increase }
  let s: Data = CloseRoot(close_tag,p)
  Transaction { ..placeholder,inputs:[input(0,root_output(r)),input(3,cash(payer,10000000))],reference_inputs:if p.action == Start { [] } else { [input(1,control_output(c))] },outputs:[root_output(next),cash(payer,9000000-p.increase)],extra_signatories:[payer],fee:1000000,redeemers:[Pair(Spend(p.root),s)],validity_range:range(100,101) }
}
test close_expired_then_finish() {
  let a = ClosePlan { action:Start,root:ref(0),control:None,payer,increase:0 }
  let b = ClosePlan { ..a,action:Finish,control:Some(ref(1)) }
  let c = CapitalControl { ..ctrl(),live:0 }
  let r = root()
  validate_close(family(),a,close_tx(a,r,c)) && validate_close(family(),b,close_tx(b,Root { ..r,phase:Closing,version:2 },c))
}
test finish_reject_live_commitment() fail {
  let p = ClosePlan { action:Finish,root:ref(0),control:Some(ref(1)),payer,increase:0 }
  let r = Root { ..root(),phase:Closing,version:2 }
  expect True = validate_close(family(),p,close_tx(p,r,ctrl()))
}
test finish_reject_non_closing() fail {
  let p = ClosePlan { action:Finish,root:ref(0),control:Some(ref(1)),payer,increase:0 }
  expect True = validate_close(family(),p,close_tx(p,root(),CapitalControl { ..ctrl(),live:0 }))
}
fn cleanup_tx(p: CleanupPlan,r: Root,c: CapitalControl) -> Transaction {
  let m: Data = BurnTechnical(cleanup_tag,p)
  let s: Data = FollowCleanup(cleanup_tag,p)
  Transaction { ..placeholder,inputs:[input(1,control_output(c)),input(3,cash(payer,10000000))],reference_inputs:[input(0,root_output(r))],outputs:[cleanup_payment(family(),p,c.owner,c.deposit),cash(payer,9000000-p.supplement)],mint:assets.from_asset(policy,"GF11B_CAPITAL",-1),extra_signatories:[payer],fee:1000000,redeemers:[Pair(Mint(policy),m),Pair(Spend(p.target),s)],validity_range:range(100,101) }
}
test cleanup_after_closed_without_owner_veto() {
  let p = CleanupPlan { root:ref(0),target:ref(1),kind:CleanupControl,payer,supplement:0 }
  validate_cleanup(family(),p,cleanup_tx(p,Root { ..root(),phase:Closed,version:3 },CapitalControl { ..ctrl(),live:0 }))
}
test cleanup_reject_open() fail {
  let p = CleanupPlan { root:ref(0),target:ref(1),kind:CleanupControl,payer,supplement:0 }
  expect True = validate_cleanup(family(),p,cleanup_tx(p,root(),CapitalControl { ..ctrl(),live:0 }))
}
fn order_tx() -> (OrderBinding,Transaction) {
  let t = Transaction { ..placeholder,inputs:[input(1,capital_output(commitment())),input(2,lane_output(lane(0,0)))],reference_inputs:[input(0,root_output(root()))],outputs:[capital_output(commitment()),lane_output(lane(0,1))],mint:assets.from_asset(policy,"TEST_ORDER",1),withdrawals:[Pair(Script(s_hash),0)] }
  let plan: Data = 0
  let b = OrderBinding { family:family(),order_id:"O1",intent_hash:digest,inputs:[ref(1),ref(2)],references:[ref(0)],outputs_hash:outputs_hash(t),plan }
  let m: Data = RecordOrder(order_tag,binding_hash(b))
  let s: Data = ExecuteOrder(b)
  let f: Data = FollowOrder(order_tag,binding_hash(b))
  (b,Transaction { ..t,redeemers:[Pair(Mint(policy),m),Pair(Spend(ref(1)),f),Pair(Spend(ref(2)),f),Pair(Withdraw(Script(s_hash)),s)] })
}
test order_binding_followers_and_specialist() {
  let (b,t) = order_tx()
  order_envelope(family(),b,t) && follower_link(family(),ref(1),t) && follower_link(family(),ref(2),t)
}
test order_binding_reject_undeclared_input() {
  let (b,t) = order_tx()
  !order_envelope(family(),b,Transaction { ..t,inputs:[input(9,control_output(ctrl())),..t.inputs] })
}
test order_binding_reject_alternate_specialist() {
  let (b,t) = order_tx()
  !order_envelope(family(),b,Transaction { ..t,withdrawals:[Pair(Script(i_hash),0)] })
}
test order_binding_reject_output_mutation() {
  let (b,t) = order_tx()
  !order_envelope(family(),b,Transaction { ..t,outputs:[cash(payer,1000000),..t.outputs] })
}
test order_binding_reject_different_family() {
  let (b,t) = order_tx()
  let f = family()
  !order_envelope(Family { ..f,scope:Scope { ..f.scope,project:"other" } },b,t)
}

// Los seguidores compactos no autorizan aisladamente. S obliga a verificar
// el hash contra el plan entero y la pertenencia de todos los inputs.
test order_binding_reject_compact_mint_substitution() {
  let (b,t) = order_tx()
  let wrong: Data = RecordOrder(order_tag,digest)
  let altered = list.map(t.redeemers,fn(pair) { let Pair(p,_) = pair if p == Mint(policy) { Pair(p,wrong) } else { pair } })
  let tx = Transaction { ..t,redeemers:altered }
  !order_envelope(family(),b,tx) && !follower_link(family(),ref(1),tx)
}
test order_binding_reject_missing_specialist_redeemer() {
  let (b,t) = order_tx()
  let rs = list.filter(t.redeemers,fn(pair) { let Pair(p,_) = pair p != Withdraw(Script(s_hash)) })
  let tx = Transaction { ..t,redeemers:rs }
  !order_envelope(family(),b,tx) && !follower_link(family(),ref(1),tx)
}
test order_binding_reject_compact_follower_substitution() {
  let (b,t) = order_tx()
  let wrong: Data = FollowOrder(order_tag,digest)
  let rs = list.map(t.redeemers,fn(pair) { let Pair(p,_) = pair if p == Spend(ref(1)) { Pair(p,wrong) } else { pair } })
  let tx = Transaction { ..t,redeemers:rs }
  !order_envelope(family(),b,tx) && !follower_link(family(),ref(1),tx)
}

test order_binding_reject_specialist_plan_substitution() {
  let (b,t) = order_tx()
  let other: Data = 99
  let changed = OrderBinding { ..b,plan:other }
  let s: Data = ExecuteOrder(changed)
  let rs = list.map(t.redeemers,fn(pair) { let Pair(p,_) = pair if p == Withdraw(Script(s_hash)) { Pair(p,s) } else { pair } })
  let tx = Transaction { ..t,redeemers:rs }
  // La presencia del propósito no es prueba suficiente por sí sola; el S
  // obligatorio rechaza el plan cambiado por no corresponder al digest.
  follower_link(family(),ref(1),tx) && !order_envelope(family(),changed,tx)
}

test structural_root_rejects_same_policy_forged_scope() fail {
  let f = family()
  let forged = Family { ..f,scope:Scope { ..f.scope,project:"other" } }
  expect True = root_at(forged,input(0,root_output(root()))) == root()
}

// Registro común: casos de división, replay y separación de titulares.
fn insert_key(k: ByteArray,ks: List<ByteArray>) -> List<ByteArray> {
  when ks is { [] -> [k] [x,..rest] -> if less_than_bytearray(k,x) { [k,x,..rest] } else { [x,..insert_key(k,rest)] } }
}
fn evidence_page() -> EvidencePage {
  let keys = list.foldl(list.range(0,15),[],fn(i: Int,acc: List<ByteArray>) { insert_key(identity_key(family().scope,EvidenceIds,cons_bytearray(65+i,"")),acc) })
  EvidencePage { lower:None,next:None,keys,owner,deposit:5000000 }
}
fn split_gap() -> EvidenceGap { EvidenceGap { predecessor:ref(1),ids:["Z"],increase:0,splits:[PageDeposit { owner:technical,deposit:6000000 }] } }
test structural_page_split_preserves_rights() {
  let before = evidence_page()
  expect [a,b] = checked_evidence_gap(family(),split_gap(),input(1,page_output(family(),before)),[technical])
  list.length(a.keys) == 16 && list.length(b.keys) == 1 && a.next == b.lower && b.next == before.next && a.owner == owner && a.deposit == 5000000 && b.owner == technical && b.deposit == 6000000 && page_token(a) == page_token(before) && page_token(b) != page_token(a) && list.all(before.keys,fn(k) { list.has(list.concat(a.keys,b.keys),k) }) && list.has(list.concat(a.keys,b.keys),identity_key(family().scope,EvidenceIds,"Z"))
}
test structural_page_replay() fail {
  let p = evidence_page()
  let g = EvidenceGap { ..split_gap(),ids:["A"],splits:[] }
  expect [_] = checked_evidence_gap(family(),g,input(1,page_output(family(),p)),[technical])
  True
}
test structural_page_split_requires_deposit_owner() fail {
  expect [_,_] = checked_evidence_gap(family(),split_gap(),input(1,page_output(family(),evidence_page())),[payer])
  True
}
test structural_page_interval_rejects_next_key() fail {
  let k = identity_key(family().scope,EvidenceIds,"Z")
  let p = EvidencePage { ..evidence_page(),keys:[],next:Some(k) }
  expect [_] = checked_evidence_gap(family(),EvidenceGap { ..split_gap(),splits:[] },input(1,page_output(family(),p)),[technical])
  True
}
test structural_page_rejects_extra_split() fail {
  let p = EvidencePage { ..evidence_page(),keys:[] }
  expect [_] = checked_evidence_gap(family(),split_gap(),input(1,page_output(family(),p)),[technical])
  True
}
test structural_evidence_overflow_without_second_order() {
  let a = OrderCapacity { ..lane(0,2),evidence_left:1 }
  let b = OrderCapacity { ..lane(1,2048),evidence_left:1 }
  expect [x,y] = derive_order_lanes(family(),input(1,lane_output(a)),0,Some((input(2,lane_output(b)),0)),2)
  x.used == 3 && y.used == 2048 && x.evidence_left == 0 && y.evidence_left == 0
}
test structural_evidence_rejects_unnecessary_second_lane() fail {
  expect [_] = derive_order_lanes(family(),input(1,lane_output(lane(0,0))),0,Some((input(2,lane_output(lane(1,0))),0)),2)
  True
}
test structural_evidence_exhaustion() fail {
  let a = OrderCapacity { ..lane(0,1),evidence_left:1 }
  let b = OrderCapacity { ..lane(1,1),evidence_left:0 }
  expect [_,_] = derive_order_lanes(family(),input(1,lane_output(a)),0,Some((input(2,lane_output(b)),0)),2)
  True
}
