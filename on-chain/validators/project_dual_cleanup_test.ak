use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, Mint, Spend, placeholder}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, lifecycle_manifest_hash, AgreementRegistry, NeedRegistry, checked_agreement_key, checked_obligation_key, lifecycle_registry_token}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit, LifecycleNode}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{ProjectPhase, Open, Closed, Closing, AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_agreement.{DualAgreement, DualAgreementIdentity, DualAgreementTerms}
use grantflow/dual_valuation.{DualNeed, DualNeedIdentity, NeedValuation, FullRequired}
use grantflow/dual_authorization.{AuthorizedNeed, NeedAuthorization}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_agreement_token_name, dual_need_token_name}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_split_cleanup.{CleanupPlan, FinanceCleanup, FinanceCleanupInput}
use grantflow/dual_split_identity.{at_custody, split_node_output}
use grantflow/dual_split_retirement.{ordinary_payment}
use grantflow/dual_split_terminal.{terminal_payment}
use grantflow/dual_receipt.{DualOrderNode, DualReceiptContent, dual_order_node_output, dual_order_node_token}
use identity_dual_cleanup_probe
use custody_dual_cleanup_probe
const custody = #"99999999999999999999999999999999999999999999999999999999"
const specialist = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
const policy = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const opener = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const payer = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const owner = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
const authority = #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
const agreement_hash = #"5555555555555555555555555555555555555555555555555555555555555555"
fn seed() -> OutputReference { OutputReference { transaction_id: #"0000000000000000000000000000000000000000000000000000000000000064", output_index: 0 } }
fn manifest() -> LifecycleManifest {
 LifecycleManifest { version: 1, seed: seed(), agreement_hash, opener, agreement_issuer: authority, need_issuer: authority, agreement_reviser: authority, authorization_authority: authz, rate_authority: authority, early_closer: None }
}
fn commitment() -> ByteArray { expect Some(h) = lifecycle_manifest_hash(manifest()) h }
fn plan() -> GenesisPlan {
 let w = TimeWindow { valid_from: 0, valid_until: 100 }
 GenesisPlan { manifest: manifest(), root: DualProjectContext { project_policy: policy, phase: Open, version: 1, agreement_hash, live_commitments: 0, currency: "USD", quantum: 10, p: 7, q: 10, rate_version: 1, rate_evidence: agreement_hash, order_authority: authority, authority_evidence: agreement_hash, rules_evidence: agreement_hash, project_window: w, rate_window: w, authority_window: w, rules_window: w, technical_deposit: 10000000 }, root_owner: owner, agreements: GenesisDeposit { coin: 10000000, owner: opener }, needs: GenesisDeposit { coin: 10000000, owner: opener }, orders: GenesisDeposit { coin: 10000000, owner } }
}
fn range(lo: Int, hi: Int) -> Interval { Interval { lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: True }, upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: False } } }

const authz = #"44444444444444444444444444444444444444444444444444444444"
const funder = #"11111111111111111111111111111111111111111111111111111111"
const valuer = #"22222222222222222222222222222222222222222222222222222222"
const new_owner = #"33333333333333333333333333333333333333333333333333333333"
fn ref(i: Int) -> OutputReference { OutputReference { ..seed(), output_index: i } }
fn agreement_key() -> ByteArray { expect Some(k) = checked_agreement_key(funder,"A-1") k }
fn need_key() -> ByteArray { expect Some(k) = checked_obligation_key("NS","N-1") k }
fn agreement() -> AgreementPosition {
 AgreementPosition { state: DualAgreement { identity: DualAgreementIdentity { project_policy: policy, agreement_id: agreement_key(), funder }, terms: DualAgreementTerms { version: 1, evidence_hash: agreement_hash, valid_from: 0, valid_until: 100 }, budget: AgreementBudget { total_limit: 1000, spent: 40, categories: [CategoryBudget { category: "X", limit: 1000, spent: 40 }], needs: [NeedBudget { obligation_key: need_key(), category: "X", limit: 1000, spent: 40 }] } }, technical_deposit: 10000000 }
}
fn need() -> AuthorizedNeed {
 AuthorizedNeed { state: DualNeed { identity: DualNeedIdentity { project_policy: policy, obligation_key: need_key(), category: "X", recipient: opener, valuation_authority: valuer, mode: FullRequired }, valuation: NeedValuation { version: 1, amount: 100, evidence_hash: agreement_hash, valid_from: 0, valid_until: 100 }, paid: 40 }, technical_deposit: 10000000, authorization: NeedAuthorization { project_policy: policy, obligation_key: need_key(), version: 1, limit: 100, evidence_hash: agreement_hash, window: TimeWindow { valid_from: 0, valid_until: 100 } } }
}
const issuance_hash = #"12121212121212121212121212121212121212121212121212121212"
const settlement_hash = #"77777777777777777777777777777777777777777777777777777777"
const maintenance_hash = #"88888888888888888888888888888888888888888888888888888888"
const tail = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
fn cp(receipt: Bool) -> CleanupPlan {
 CleanupPlan { root:ref(1),sentinel:ref(2),head:ref(3),financial:if receipt { None } else { Some(ref(4)) },sponsor:payer,sentinel_increase:1000000,head_supplement:2000000,financial_supplement:if receipt { 0 } else { 3000000 } }
}
fn root_out() -> Output { let g=plan() at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..g.root,phase:Closed }),g.root_owner)) }
fn rnode(key: Option<ByteArray>, next: Option<ByteArray>) -> RegistryNode { RegistryNode { key,next_key:next } }
fn fixture(p: CleanupPlan, is_need: Bool, next: Option<ByteArray>, same_owner: Bool) -> Transaction {
 let ma:Data=FinanceCleanup(p)
 let sa:Data=FinanceCleanupInput(policy)
 let howner=if same_owner { owner } else { new_owner }
 let (s,h,successor,burn,extra,rights,extra_redeemers)=when p.financial is {
  None -> {
   let key=need_key()
   let sn=DualOrderNode { project_policy:policy,node:rnode(None,Some(key)),receipt:None,technical_deposit:10000000,deposit_owner:opener }
   let hn=DualOrderNode { project_policy:policy,node:rnode(Some(key),next),receipt:Some(DualReceiptContent { content_hash:agreement_hash,nominal_total:40,recognized_total:28 }),technical_deposit:10000000,deposit_owner:howner }
   let after=DualOrderNode { ..sn,node:rnode(None,next),technical_deposit:sn.technical_deposit+p.sentinel_increase }
   (at_custody(custody,dual_order_node_output(sn)),at_custody(custody,dual_order_node_output(hn)),at_custody(custody,dual_order_node_output(after)),assets.from_asset(policy,dual_order_node_token(hn.node),-1),[],[terminal_payment(policy,custody,p.head,howner,10000000+p.head_supplement)],[])
  }
  Some(fref) -> {
   let (kind,key,token,f)=if is_need { (NeedRegistry,need_key(),dual_need_token_name(need_key()),DualNeedDatum { need:need() }) } else { (AgreementRegistry,agreement_key(),dual_agreement_token_name(agreement_key()),DualAgreementDatum { agreement:agreement() }) }
   expect Some(nt)=lifecycle_registry_token(kind,Some(key))
   let sn=LifecycleNode { project_policy:policy,kind,node:rnode(None,Some(key)),technical_deposit:10000000,deposit_owner:opener }
   let hn=LifecycleNode { ..sn,node:rnode(Some(key),next),deposit_owner:howner }
   let after=LifecycleNode { ..sn,node:rnode(None,next),technical_deposit:sn.technical_deposit+p.sentinel_increase }
   (split_node_output(custody,sn),split_node_output(custody,hn),split_node_output(custody,after),assets.from_asset(policy,nt,-1)|>assets.add(policy,token,-1),[Input { output_reference:fref,output:at_custody(custody,owned_financial_output(dual_financial_output(policy,f),owner)) }],[terminal_payment(policy,custody,p.head,howner,10000000+p.head_supplement),terminal_payment(policy,custody,fref,owner,10000000+p.financial_supplement)],[Pair(Spend(fref),sa)])
  }
 }
 let change=20000000-p.sentinel_increase-p.head_supplement-p.financial_supplement-1000000
 let outputs=if change==0 { [successor,..rights] } else { [successor,ordinary_payment(payer,change),..rights] }
 Transaction { ..placeholder,inputs:[Input { output_reference:p.sentinel,output:s },Input { output_reference:p.head,output:h },Input { output_reference:ref(5),output:ordinary_payment(payer,20000000) },..extra],reference_inputs:[Input { output_reference:p.root,output:root_out() }],outputs,mint:burn,fee:1000000,extra_signatories:[payer],redeemers:[Pair(Mint(policy),ma),Pair(Spend(p.sentinel),sa),Pair(Spend(p.head),sa),..extra_redeemers],validity_range:range(110,120) }
}
fn tx(p:CleanupPlan) -> Transaction { fixture(p,False,Some(tail),False) }
fn run_p(p:CleanupPlan,t:Transaction) -> Bool { identity_dual_cleanup_probe.identity_dual_cleanup_probe.mint(custody,issuance_hash,specialist,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),FinanceCleanup(p),policy,t) }
fn run_c(i:Input,t:Transaction) -> Bool { expect InlineDatum(raw)=i.output.datum custody_dual_cleanup_probe.custody_dual_cleanup_probe.spend(issuance_hash,specialist,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),Some(raw),FinanceCleanupInput(policy),i.output_reference,t) }
fn run(p:CleanupPlan,t:Transaction) -> Bool { run_p(p,t) && list.all(list.filter(t.inputs,fn(i) { i.output_reference==p.sentinel || i.output_reference==p.head || p.financial==Some(i.output_reference) }),fn(i) { run_c(i,t) }) }
fn root_phase(t:Transaction, phase: ProjectPhase, n:Int) -> Transaction { let g=plan() Transaction { ..t,reference_inputs:[Input { output_reference:ref(1),output:at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..g.root,phase,live_commitments:n }),g.root_owner)) }] } }
test accept_agreement_head_with_tail() { let p=cp(False) run(p,tx(p)) }
test accept_need_head_with_tail() { let p=cp(False) run(p,fixture(p,True,Some(tail),False)) }
test accept_receipt_head_with_tail() { let p=cp(True) run(p,tx(p)) }
test accept_agreement_last_head() { let p=cp(False) run(p,fixture(p,False,None,False)) }
test accept_need_last_head() { let p=cp(False) run(p,fixture(p,True,None,False)) }
test accept_receipt_last_head() { let p=cp(True) run(p,fixture(p,False,None,False)) }
test accept_same_owner_separate_labels() { let p=cp(False) run(p,fixture(p,False,Some(tail),True)) }
test accept_reordered() { let p=cp(False) let t=tx(p) run(p,Transaction { ..t,inputs:list.reverse(t.inputs),outputs:list.reverse(t.outputs),redeemers:list.reverse(t.redeemers) }) }
test accept_no_supplements() { let a=cp(False) let p=CleanupPlan { ..a,sentinel_increase:0,head_supplement:0,financial_supplement:0 } run(p,tx(p)) }
test accept_exact_funding() { let a=cp(False) let p=CleanupPlan { ..a,sentinel_increase:14000000 } run(p,tx(p)) }
test reject_open() fail { let p=cp(False) expect True=run(p,root_phase(tx(p),Open,0)) }
test reject_closing() fail { let p=cp(False) expect True=run(p,root_phase(tx(p),Closing,0)) }
test reject_closed_nonzero_counter() fail { let p=cp(False) expect True=run(p,root_phase(tx(p),Closed,1)) }
test reject_missing_root() fail { let p=cp(False) let t=tx(p) expect True=run(p,Transaction { ..t,reference_inputs:[] }) }
test reject_consumed_root() fail { let p=cp(False) let t=tx(p) expect [r]=t.reference_inputs expect True=run(p,Transaction { ..t,inputs:[r,..t.inputs] }) }
test reject_wrong_root_ref() fail { let p=cp(False) let t=tx(p) expect [r]=t.reference_inputs expect True=run(p,Transaction { ..t,reference_inputs:[Input { ..r,output_reference:ref(8) }] }) }
test reject_duplicate_root_ref() fail { let p=cp(False) let t=tx(p) expect [r]=t.reference_inputs expect True=run(p,Transaction { ..t,reference_inputs:[r,r] }) }
test reject_wrong_head_link() fail { let p=cp(False) let t=tx(p) expect [s,h,f,a]=t.inputs expect InlineDatum(raw)=s.output.datum expect sn:LifecycleNode=raw let wrong=split_node_output(custody,LifecycleNode { ..sn,node:rnode(None,Some(tail)) }) expect True=run(p,Transaction { ..t,inputs:[Input { ..s,output:wrong },h,f,a] }) }
test reject_backward_tail() fail { let p=cp(False) expect True=run(p,fixture(p,False,Some(agreement_key()),False)) }
test reject_skip_tail() fail { let p=cp(False) let t=tx(p) expect [s,..rest]=t.outputs expect InlineDatum(raw)=s.datum expect sn:LifecycleNode=raw expect True=run(p,Transaction { ..t,outputs:[split_node_output(custody,LifecycleNode { ..sn,node:rnode(None,None) }),..rest] }) }
test reject_receipt_skip_tail() fail { let p=cp(True) let t=tx(p) expect [s,..rest]=t.outputs expect InlineDatum(raw)=s.datum expect sn:DualOrderNode=raw expect True=run(p,Transaction { ..t,outputs:[at_custody(custody,dual_order_node_output(DualOrderNode { ..sn,node:rnode(None,None) })),..rest] }) }
test reject_missing_financial() fail { let p=cp(False) let t=tx(p) expect [s,h,f,_]=t.inputs expect True=run(p,Transaction { ..t,inputs:[s,h,f] }) }
test reject_wrong_financial_kind() fail { let p=cp(False) let t=tx(p) expect [s,h,f,a]=t.inputs let wrong=at_custody(custody,owned_financial_output(dual_financial_output(policy,DualNeedDatum { need:need() }),owner)) expect True=run(p,Transaction { ..t,inputs:[s,h,f,Input { ..a,output:wrong }] }) }
test reject_extra_burn() fail { let p=cp(False) let t=tx(p) expect True=run(p,Transaction { ..t,mint:assets.add(t.mint,policy,"EXTRA",-1) }) }
test reject_missing_burn() fail { let p=cp(False) let t=tx(p) expect True=run(p,Transaction { ..t,mint:assets.zero }) }
test reject_receipt_extra_burn() fail { let p=cp(True) let t=tx(p) expect True=run(p,Transaction { ..t,mint:assets.add(t.mint,policy,"EXTRA",-1) }) }
test reject_extra_redeemer() fail { let p=cp(False) let t=tx(p) let raw:Data=FinanceCleanupInput(policy) expect True=run(p,Transaction { ..t,redeemers:[Pair(Spend(ref(9)),raw),..t.redeemers] }) }
test reject_missing_spend() fail { let p=cp(False) let t=tx(p) expect [m,s,h,_]=t.redeemers expect True=run(p,Transaction { ..t,redeemers:[m,s,h] }) }
test reject_withdrawal() fail { let p=cp(True) let t=tx(p) expect True=run(p,Transaction { ..t,withdrawals:[Pair(Script(specialist),0)] }) }
test reject_missing_sponsor() fail { let p=cp(False) let t=tx(p) expect True=run(p,Transaction { ..t,extra_signatories:[] }) }
test reject_diverted_deposit() fail { let p=cp(False) let t=tx(p) expect [s,ch,h,f]=t.outputs expect True=run(p,Transaction { ..t,outputs:[s,ch,Output { ..h,address:address.from_verification_key(payer) },f] }) }
test reject_duplicate_payment() fail { let p=cp(False) let t=tx(p) expect [s,ch,h,_]=t.outputs expect True=run(p,Transaction { ..t,outputs:[s,ch,h,h] }) }
test reject_wrong_amount() fail { let p=cp(True) let t=tx(p) expect [s,ch,h]=t.outputs expect True=run(p,Transaction { ..t,outputs:[s,ch,Output { ..h,value:assets.from_lovelace(1) }] }) }
test reject_sentinel_owner_changed() fail { let p=cp(False) let t=tx(p) expect [s,..rest]=t.outputs expect InlineDatum(raw)=s.datum expect sn:LifecycleNode=raw expect True=run(p,Transaction { ..t,outputs:[split_node_output(custody,LifecycleNode { ..sn,deposit_owner:payer }),..rest] }) }
test reject_recreated_head() fail { let p=cp(True) let t=tx(p) expect [_,h,_]=t.inputs expect True=run(p,Transaction { ..t,outputs:[h.output,..t.outputs] }) }
test reject_fee_from_deposit() fail { let p=cp(False) let t=tx(p) expect True=run(p,Transaction { ..t,fee:t.fee+1000000 }) }
test reject_negative_supplement() fail { let a=cp(False) let p=CleanupPlan { ..a,head_supplement:-1 } expect True=run(p,tx(p)) }
test reject_receipt_financial_supplement() fail { let a=cp(True) let p=CleanupPlan { ..a,financial_supplement:1 } expect True=run(p,tx(p)) }
test reject_duplicate_funding() fail { let p=cp(True) let t=tx(p) expect [s,h,f]=t.inputs expect True=run(p,Transaction { ..t,inputs:[s,h,f,f] }) }
test reject_foreign_funding() fail { let p=cp(True) let t=tx(p) expect [s,h,f]=t.inputs expect True=run(p,Transaction { ..t,inputs:[s,h,Input { ..f,output:ordinary_payment(owner,20000000) }] }) }
test reject_custody_missing_burn() fail { let p=cp(True) let t=tx(p) expect [s,_,_]=t.inputs expect True=run_c(s,Transaction { ..t,mint:assets.zero }) }
test reject_foreign_root() fail { let p=cp(False) let t=tx(p) let g=plan() let wrong=at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..g.root,phase:Closed,project_policy:specialist }),g.root_owner)) expect True=run(p,Transaction { ..t,reference_inputs:[Input { output_reference:p.root,output:wrong }] }) }
test reject_wrong_financial_key() fail { let p=cp(False) let t=tx(p) expect [s,h,f,a]=t.inputs let before=agreement() let state=before.state let wrong=AgreementPosition { ..before,state:DualAgreement { ..state,identity:DualAgreementIdentity { ..state.identity,agreement_id:need_key() } } } let o=at_custody(custody,owned_financial_output(dual_financial_output(policy,DualAgreementDatum { agreement:wrong }),owner)) expect True=run(p,Transaction { ..t,inputs:[s,h,f,Input { ..a,output:o }] }) }
test reject_foreign_custody_nft() fail { let p=cp(True) let t=tx(p) expect [s,h,f]=t.inputs let bad=Input { ..h,output:Output { ..h.output,value:assets.from_lovelace(10000000) } } expect True=run_c(bad,Transaction { ..t,inputs:[s,bad,f] }) }
test accept_receipt_no_supplements() { let a=cp(True) let p=CleanupPlan { ..a,sentinel_increase:0,head_supplement:0 } run(p,tx(p)) }
