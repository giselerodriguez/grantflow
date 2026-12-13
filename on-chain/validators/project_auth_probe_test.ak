use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/address.{Script, VerificationKey}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, Mint, Spend, placeholder}
use grantflow/auth_probe.{RootState, CapitalState, Root, Capital, MintAction, Genesis, Issue, Retire, SpendAction, IssueRoot, CloseRoot, RetireRoot, RetireCapital, KeepCapital, ObserveRoot, root_token, capital_token, coin, initial_root, root_output, capital_output, plain, refund}
use identity_auth_probe
use root_auth_probe
use capital_auth_probe
use foreign_auth_probe

const p1 = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const p2 = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const pf = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const rh = #"11111111111111111111111111111111111111111111111111111111"
const ch = #"22222222222222222222222222222222222222222222222222222222"
const fake = #"33333333333333333333333333333333333333333333333333333333"
const owner = #"44444444444444444444444444444444444444444444444444444444"
const funder = #"55555555555555555555555555555555555555555555555555555555"
const sponsor = #"66666666666666666666666666666666666666666666666666666666"
fn rf(i: Int) -> OutputReference { OutputReference { transaction_id: #"000000000000000000000000000000000000000000000000000000000000000001", output_index:i } }
fn seed(p: ByteArray) -> OutputReference { if p == p1 { rf(0) } else { rf(1) } }
fn inp(ref:OutputReference,output:Output) -> Input { Input { output_reference:ref,output } }
fn funding(ref:OutputReference) -> Input { inp(ref,plain(sponsor,20000000)) }
fn change(required:Int) -> Output { plain(sponsor,19000000-required) }
fn rstate(p:ByteArray,closed:Bool) -> RootState { RootState { ..initial_root(p,owner),issued:True,live:True,closed } }
fn cstate(p:ByteArray) -> CapitalState { CapitalState { policy:p,owner:funder } }
fn genesis(p:ByteArray) -> Transaction {
 let m:Data=Genesis(owner)
 Transaction { ..placeholder, inputs:[funding(seed(p))],outputs:[root_output(rh,initial_root(p,owner)),change(coin)],mint:assets.from_asset(p,root_token,1),fee:1000000,extra_signatories:[sponsor,owner],redeemers:[Pair(Mint(p),m)] }
}
fn issue(p:ByteArray) -> Transaction {
 let m:Data=Issue(rf(2),funder)
 let s:Data=IssueRoot(funder)
 Transaction { ..placeholder,inputs:[inp(rf(2),root_output(rh,initial_root(p,owner))),funding(rf(4))],outputs:[root_output(rh,rstate(p,False)),capital_output(ch,cstate(p)),change(coin)],mint:assets.from_asset(p,capital_token,1),fee:1000000,extra_signatories:[owner,funder,sponsor],redeemers:[Pair(Mint(p),m),Pair(Spend(rf(2)),s)] }
}
fn close(p:ByteArray) -> Transaction {
 let s:Data=CloseRoot
 Transaction { ..placeholder,inputs:[inp(rf(2),root_output(rh,rstate(p,False))),funding(rf(4))],outputs:[root_output(rh,rstate(p,True)),change(0)],fee:1000000,extra_signatories:[owner,sponsor],redeemers:[Pair(Spend(rf(2)),s)] }
}
fn retire(p:ByteArray) -> Transaction {
 let m:Data=Retire(rf(2),rf(3))
 let sr:Data=RetireRoot(rf(3))
 let sc:Data=RetireCapital(rf(2))
 Transaction { ..placeholder,inputs:[inp(rf(2),root_output(rh,rstate(p,True))),inp(rf(3),capital_output(ch,cstate(p))),funding(rf(4))],outputs:[root_output(rh,RootState { ..rstate(p,True),live:False }),refund(cstate(p),rf(3)),change(0)],mint:assets.from_asset(p,capital_token,-1),fee:1000000,extra_signatories:[sponsor],redeemers:[Pair(Mint(p),m),Pair(Spend(rf(2)),sr),Pair(Spend(rf(3)),sc)] }
}
fn keep(p:ByteArray) -> Transaction {
 let s:Data=KeepCapital
 let out=capital_output(ch,cstate(p))
 Transaction { ..placeholder,inputs:[inp(rf(3),out),funding(rf(4))],outputs:[out,change(0)],fee:1000000,extra_signatories:[sponsor,funder],redeemers:[Pair(Spend(rf(3)),s)] }
}
fn observe(p:ByteArray,q:ByteArray) -> Transaction {
 let t=keep(p)
 let s:Data=ObserveRoot(rf(2))
 Transaction { ..t,reference_inputs:[inp(rf(2),root_output(rh,rstate(q,False)))],redeemers:[Pair(Spend(rf(3)),s)] }
}
// Synthetic dispatcher: only actual script inputs and actual nonzero mint policies.
// The ledger enforces the analogous binding and value conservation in real txs.
fn run_m(p:ByteArray,t:Transaction) -> Bool {
 expect Some(raw)=pairs.get_first(t.redeemers,Mint(p))
 if p == pf { foreign_auth_probe.foreign_auth_probe.mint(raw,p,t) } else {
  expect True=p==p1 || p==p2
  expect a:MintAction=raw
  identity_auth_probe.identity_auth_probe.mint(rh,ch,seed(p),a,p,t)
 }
}
fn run_s(i:Input,t:Transaction) -> Bool {
 when i.output.address.payment_credential is {
  VerificationKey(_) -> True
  Script(hash) -> {
   expect InlineDatum(raw)=i.output.datum
   expect Some(action)=pairs.get_first(t.redeemers,Spend(i.output_reference))
   expect a:SpendAction=action
   if hash==rh { root_auth_probe.root_auth_probe.spend(Some(raw),a,i.output_reference,t) } else if hash==ch { capital_auth_probe.capital_auth_probe.spend(Some(raw),a,i.output_reference,t) } else { False }
  }
 }
}
fn run(t:Transaction) -> Bool {
 list.all(assets.policies(t.mint),fn(p) { run_m(p,t) }) && list.all(t.inputs,fn(i) { run_s(i,t) })
}
test accept_genesis_p1() { run(genesis(p1)) }
test accept_genesis_p2() { run(genesis(p2)) }
test accept_issue_p1() { run(issue(p1)) }
test accept_issue_p2() { run(issue(p2)) }
test accept_close() { run(close(p1)) }
test accept_retire_p1_sponsor_only() { run(retire(p1)) }
test accept_retire_p2_sponsor_only() { run(retire(p2)) }
test accept_keep_without_root() { run(keep(p1)) }
test accept_authentic_root_reference() { run(observe(p1,p1)) }
test accept_reordered() { let t=retire(p1) run(Transaction { ..t,inputs:list.reverse(t.inputs),outputs:list.reverse(t.outputs),redeemers:list.reverse(t.redeemers) }) }
// Positive isolation controls: public address is not an instance registry.
test diagnostic_foreign_self_contained() { run(keep(pf)) }
test diagnostic_foreign_mint_own_asset() { let t=genesis(pf) run(t) }
// This direct fixture is deliberately UNREACHABLE by P's legal transitions.
// The no-descriptor hypothesis relies on inductive address preservation.
test diagnostic_unreachable_peer_address() { let t=observe(p1,p1) run(Transaction { ..t,reference_inputs:[inp(rf(2),root_output(fake,rstate(p1,False)))] }) }
// Local checks are not a complete composition: a Mint-only call is insufficient.
test diagnostic_mint_only_wrong_counter() { let t=retire(p1) expect [_,pay,chg]=t.outputs run_m(p1,Transaction { ..t,outputs:[root_output(rh,rstate(p1,True)),pay,chg] }) }

test reject_genesis_wrong_seed() fail { let t=genesis(p1) expect True=run(Transaction { ..t,inputs:[funding(seed(p2))] }) }
test reject_genesis_wrong_custody() fail { let t=genesis(p1) expect True=run(Transaction { ..t,outputs:[root_output(ch,initial_root(p1,owner)),change(coin)] }) }
test reject_genesis_extra_mint() fail { let t=genesis(p1) expect True=run(Transaction { ..t,mint:assets.add(t.mint,p1,capital_token,1) }) }
test reject_genesis_foreign_datum() fail { let t=genesis(p1) expect [r,c]=t.outputs let raw:Data=Root(initial_root(p2,owner)) expect True=run(Transaction { ..t,outputs:[Output { ..r,datum:InlineDatum(raw) },c] }) }
test reject_issue_wrong_capital_custody() fail { let t=issue(p1) expect [r,_,chg]=t.outputs expect True=run(Transaction { ..t,outputs:[r,capital_output(rh,cstate(p1)),chg] }) }
test reject_issue_missing_root() fail { let t=issue(p1) expect True=run(Transaction { ..t,inputs:[funding(rf(4))] }) }
test reject_issue_cross_instance_root() fail { let t=issue(p1) expect True=run(Transaction { ..t,inputs:[inp(rf(2),root_output(rh,initial_root(p2,owner))),funding(rf(4))] }) }
test reject_issue_fake_root() fail { let t=issue(p1) expect True=run(Transaction { ..t,inputs:[inp(rf(2),root_output(rh,initial_root(pf,owner))),funding(rf(4))] }) }
test reject_issue_repeated_after_retire() fail { let t=issue(p1) expect True=run(Transaction { ..t,inputs:[inp(rf(2),root_output(rh,RootState { ..rstate(p1,True),live:False })),funding(rf(4))] }) }
test reject_issue_already_issued_open() fail { let t=issue(p1) expect True=run(Transaction { ..t,inputs:[inp(rf(2),root_output(rh,rstate(p1,False))),funding(rf(4))] }) }
test reject_issue_missing_root_owner() fail { let t=issue(p1) expect True=run(Transaction { ..t,extra_signatories:[sponsor,funder] }) }
test reject_close_missing_owner() fail { let t=close(p1) expect True=run(Transaction { ..t,extra_signatories:[sponsor] }) }
test reject_close_moved_root() fail { let t=close(p1) expect True=run(Transaction { ..t,outputs:[root_output(ch,rstate(p1,True)),change(0)] }) }
test reject_close_changed_owner() fail { let t=close(p1) expect True=run(Transaction { ..t,outputs:[root_output(rh,RootState { ..rstate(p1,True),owner:sponsor }),change(0)] }) }
test reject_retire_open() fail { let t=retire(p1) expect [_,c,f]=t.inputs expect True=run(Transaction { ..t,inputs:[inp(rf(2),root_output(rh,rstate(p1,False))),c,f] }) }
test reject_retire_cross_instance() fail { let t=retire(p1) expect [r,_,f]=t.inputs expect True=run(Transaction { ..t,inputs:[r,inp(rf(3),capital_output(ch,cstate(p2))),f] }) }
test reject_retire_fake_capital() fail { let t=retire(p1) expect [r,_,f]=t.inputs expect True=run(Transaction { ..t,inputs:[r,inp(rf(3),capital_output(ch,cstate(pf))),f] }) }
test reject_retire_false_datum_on_genuine_nft() fail { let t=retire(p1) expect [r,c,f]=t.inputs let raw:Data=Capital(cstate(pf)) expect True=run(Transaction { ..t,inputs:[r,Input { ..c,output:Output { ..c.output,datum:InlineDatum(raw) } },f] }) }
test reject_retire_fake_nft_genuine_datum() fail { let t=retire(p1) expect [r,c,f]=t.inputs let out=capital_output(ch,cstate(pf)) expect True=run(Transaction { ..t,inputs:[r,Input { ..c,output:Output { ..out,datum:c.output.datum } },f] }) }
test reject_retire_wrong_capital_address() fail { let t=retire(p1) expect [r,_,f]=t.inputs expect True=run(Transaction { ..t,inputs:[r,inp(rf(3),capital_output(fake,cstate(p1))),f] }) }
test reject_retire_wrong_root_address() fail { let t=retire(p1) expect [_,c,f]=t.inputs expect True=run(Transaction { ..t,inputs:[inp(rf(2),root_output(ch,rstate(p1,True))),c,f] }) }
test reject_retire_fake_mint() fail { let t=retire(p1) let m:Data=Retire(rf(2),rf(3)) expect [_,r,c]=t.redeemers expect True=run(Transaction { ..t,mint:assets.from_asset(pf,capital_token,-1),redeemers:[Pair(Mint(pf),m),r,c] }) }
test reject_retire_missing_mint() fail { let t=retire(p1) expect [_,r,c]=t.redeemers expect True=run(Transaction { ..t,mint:assets.zero,redeemers:[r,c] }) }
test reject_retire_wrong_root_route() fail { let t=retire(p1) let s:Data=CloseRoot expect [m,_,c]=t.redeemers expect True=run(Transaction { ..t,redeemers:[m,Pair(Spend(rf(2)),s),c] }) }
test reject_retire_wrong_capital_route() fail { let t=retire(p1) let s:Data=KeepCapital expect [m,r,_]=t.redeemers expect True=run(Transaction { ..t,redeemers:[m,r,Pair(Spend(rf(3)),s)] }) }
test reject_retire_wrong_anchor() fail { let t=retire(p1) let s:Data=RetireCapital(rf(4)) expect [m,r,_]=t.redeemers expect True=run(Transaction { ..t,redeemers:[m,r,Pair(Spend(rf(3)),s)] }) }
test reject_retire_missing_spend() fail { let t=retire(p1) expect [m,r,_]=t.redeemers expect True=run(Transaction { ..t,redeemers:[m,r] }) }
test reject_retire_extra_foreign_input() fail { let t=retire(p1) expect True=run(Transaction { ..t,inputs:[inp(rf(5),capital_output(ch,cstate(pf))),..t.inputs] }) }
test reject_retire_extra_foreign_mint() fail { let t=retire(p1) expect True=run(Transaction { ..t,mint:assets.add(t.mint,pf,capital_token,1) }) }
test reject_retire_wrong_counter() fail { let t=retire(p1) expect [_,pay,chg]=t.outputs expect True=run(Transaction { ..t,outputs:[root_output(rh,rstate(p1,True)),pay,chg] }) }
test reject_retire_wrong_payment() fail { let t=retire(p1) expect [r,pay,chg]=t.outputs expect True=run(Transaction { ..t,outputs:[r,Output { ..pay,address:address.from_verification_key(sponsor) },chg] }) }
test reject_retire_duplicate_payment() fail { let t=retire(p1) expect [r,pay,_]=t.outputs expect True=run(Transaction { ..t,outputs:[r,pay,pay] }) }
test reject_retire_recreate_capital() fail { let t=retire(p1) expect [r,_,chg]=t.outputs expect True=run(Transaction { ..t,outputs:[r,capital_output(ch,cstate(p1)),chg] }) }
test reject_retire_changed_fee() fail { let t=retire(p1) expect True=run(Transaction { ..t,fee:t.fee+1 }) }
test reject_retire_funding_unsigned() fail { let t=retire(p1) expect True=run(Transaction { ..t,extra_signatories:[] }) }
test reject_retire_withdraw() fail { let t=retire(p1) expect True=run(Transaction { ..t,withdrawals:[Pair(Script(fake),0)] }) }
test reject_keep_wrong_destination() fail { let t=keep(p1) expect True=run(Transaction { ..t,outputs:[capital_output(rh,cstate(p1)),change(0)] }) }
test reject_keep_foreign_successor() fail { let t=keep(p1) expect True=run(Transaction { ..t,outputs:[capital_output(ch,cstate(pf)),change(0)] }) }
test reject_keep_forged_datum() fail { let t=keep(p1) expect [c,f]=t.inputs let raw:Data=Capital(cstate(pf)) expect True=run(Transaction { ..t,inputs:[Input { ..c,output:Output { ..c.output,datum:InlineDatum(raw) } },f] }) }
test reject_observe_other_instance() fail { expect True=run(observe(p1,p2)) }
test reject_observe_foreign_policy() fail { expect True=run(observe(p1,pf)) }
test reject_observe_foreign_nft_claims_p1() fail { let t=observe(p1,p1) let r=root_output(rh,rstate(pf,False)) let raw:Data=Root(rstate(p1,False)) expect True=run(Transaction { ..t,reference_inputs:[inp(rf(2),Output { ..r,datum:InlineDatum(raw) })] }) }
test reject_observe_missing_root() fail { let t=observe(p1,p1) expect True=run(Transaction { ..t,reference_inputs:[] }) }
test reject_observe_wrong_class() fail { let t=observe(p1,p1) expect True=run(Transaction { ..t,reference_inputs:[inp(rf(2),capital_output(ch,cstate(p1)))] }) }
test reject_observe_extra_root() fail { let t=observe(p1,p1) expect True=run(Transaction { ..t,reference_inputs:[inp(rf(5),root_output(rh,rstate(p2,False))),..t.reference_inputs] }) }

// Forward trace uses actual outputs of preceding accepted transitions. References
// are synthetic handles; phase 1 and one-shot consumption remain ledger assumptions.
fn forward_trace(p:ByteArray) -> Bool {
 let g=genesis(p)
 expect [gr,_]=g.outputs
 let i0=issue(p)
 let i=Transaction { ..i0,inputs:[inp(rf(2),gr),funding(rf(4))] }
 expect [ir,ic,_]=i.outputs
 let c0=close(p)
 let c=Transaction { ..c0,inputs:[inp(rf(2),ir),funding(rf(4))] }
 expect [cr,_]=c.outputs
 let t0=retire(p)
 let t=Transaction { ..t0,inputs:[inp(rf(2),cr),inp(rf(3),ic),funding(rf(4))] }
 run(g) && run(i) && run(c) && run(t)
}
test accept_forward_trace_p1() { forward_trace(p1) }
test accept_forward_trace_p2() { forward_trace(p2) }
test diagnostic_root_only_wrong_payment() { let t=retire(p1) expect [r,_,_]=t.inputs expect [ro,pay,chg]=t.outputs run_s(r,Transaction { ..t,outputs:[ro,Output { ..pay,address:address.from_verification_key(sponsor) },chg] }) }
test diagnostic_capital_only_wrong_counter() { let t=retire(p1) expect [_,c,_]=t.inputs expect [_,pay,chg]=t.outputs run_s(c,Transaction { ..t,outputs:[root_output(rh,rstate(p1,True)),pay,chg] }) }
test reject_issue_fake_mint_effective_policy() fail { let t=issue(p1) let m:Data=Issue(rf(2),funder) expect [_,s]=t.redeemers expect True=run(Transaction { ..t,mint:assets.from_asset(pf,capital_token,1),redeemers:[Pair(Mint(pf),m),s] }) }
test reject_keep_missing_owner() fail { let t=keep(p1) expect True=run(Transaction { ..t,extra_signatories:[sponsor] }) }
