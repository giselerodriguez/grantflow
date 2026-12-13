use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, lifecycle_manifest_hash, checked_agreement_key}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{Open, Closing, Closed}
use grantflow/dual_settlement.{DualCommitment}
use grantflow/dual_custody.{DualCommitmentDatum, dual_financial_output, dual_commitment_token_name}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/dual_split_identity.{at_custody}
use grantflow/dual_split_retirement.{RetirementPlan, FinanceWithdrawCommitment, FinanceWithdrawInput, retirement_payment, ordinary_payment}
use identity_dual_retirement_probe
use custody_dual_retirement_probe
const custody = #"99999999999999999999999999999999999999999999999999999999"
const issuance_hash = #"22222222222222222222222222222222222222222222222222222222"
const specialist = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
const policy = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const opener = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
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
const sponsor_key = #"66666666666666666666666666666666666666666666666666666666"
const funder = #"11111111111111111111111111111111111111111111111111111111"
const new_owner = #"33333333333333333333333333333333333333333333333333333333"
fn ref(i: Int) -> OutputReference { OutputReference { ..seed(), output_index: i } }
fn agreement_key() -> ByteArray { expect Some(k) = checked_agreement_key(funder,"A-1") k }
const settlement_hash = #"77777777777777777777777777777777777777777777777777777777"
const maintenance_hash = #"88888888888888888888888888888888888888888888888888888888"

fn rp() -> RetirementPlan {
 RetirementPlan { root: ref(1), commitment: ref(4), sponsor: sponsor_key, root_increase: 1000000, principal_supplement: 1000000, technical_supplement: 2000000, grouped_supplement: 0, grouped: False }
}
fn root() -> DualProjectContext { let g = plan() DualProjectContext { ..g.root, phase: Closing, live_commitments: 2 } }
fn capital(balance: Int) -> DualCommitment {
 DualCommitment { commitment_id: dual_commitment_token_name(ref(3)), project_policy: policy, agreement_id: agreement_key(), funder, contributed: 20000000, disbursed: 2000000, refunded: 18000000-balance, balance, technical_deposit: 5000000, window: TimeWindow { valid_from: 10, valid_until: 90 } }
}
fn fixture(p: RetirementPlan,r: DualProjectContext,c: DualCommitment,d: ByteArray) -> Transaction {
 let m: Data = FinanceWithdrawCommitment(p)
 let s: Data = FinanceWithdrawInput(policy)
 let before = at_custody(custody,owned_financial_output(dual_financial_output(policy,DualCommitmentDatum { seed: ref(3), commitment:c }),d))
 let after = at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..r, live_commitments:r.live_commitments-1, technical_deposit:r.technical_deposit+p.root_increase }),owner))
 let t = retirement_payment(policy,p.commitment,c.commitment_id,d,0,c.technical_deposit,p.technical_supplement)
 let payments = if p.grouped { [retirement_payment(policy,p.commitment,c.commitment_id,d,c.balance,c.technical_deposit,p.grouped_supplement)] } else if c.balance == 0 { [t] } else { [retirement_payment(policy,p.commitment,c.commitment_id,funder,c.balance,0,p.principal_supplement),t] }
 let change = 20000000-p.root_increase-p.principal_supplement-p.technical_supplement-p.grouped_supplement-1000000
 Transaction { ..placeholder,
  inputs: [Input { output_reference:p.root, output:at_custody(custody,owned_root_output(dual_project_output(r),owner)) },Input { output_reference:p.commitment, output:before },Input { output_reference:ref(5),output:ordinary_payment(p.sponsor,20000000) }],
  outputs: [after,ordinary_payment(p.sponsor,change),..payments], mint:assets.from_asset(policy,c.commitment_id,-1),fee:1000000,
  extra_signatories:[p.sponsor],redeemers:[Pair(Mint(policy),m),Pair(Spend(p.root),s),Pair(Spend(p.commitment),s)], validity_range:range(20,30),
 }
}
fn tx(p: RetirementPlan) -> Transaction { fixture(p,root(),capital(10000000),new_owner) }
fn run_p(p: RetirementPlan,t: Transaction) -> Bool {
 identity_dual_retirement_probe.identity_dual_retirement_probe.mint(custody,issuance_hash,specialist,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),FinanceWithdrawCommitment(p),policy,t)
}
fn run_c(i: Input,t: Transaction) -> Bool {
 expect InlineDatum(raw) = i.output.datum
 custody_dual_retirement_probe.custody_dual_retirement_probe.spend(issuance_hash,specialist,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),Some(raw),FinanceWithdrawInput(policy),i.output_reference,t)
}
fn run(p: RetirementPlan,t: Transaction) -> Bool {
 expect [r] = list.filter(t.inputs,fn(i) { i.output_reference == p.root })
 expect [c] = list.filter(t.inputs,fn(i) { i.output_reference == p.commitment })
 run_p(p,t) && run_c(r,t) && run_c(c,t)
}
test accept_closing_without_rights_holders_signatures() { let p=rp() run(p,tx(p)) }
test accept_expired_open() { let p=rp() let r=root() let t=fixture(p,DualProjectContext { ..r, phase:Open },capital(10000000),new_owner) run(p,Transaction { ..t, validity_range:range(90,101) }) }
test accept_zero_closing() { let original=rp() let p=RetirementPlan { ..original, principal_supplement:0 } run(p,fixture(p,root(),capital(0),new_owner)) }
test accept_zero_open_with_funder() { let original=rp() let p=RetirementPlan { ..original, principal_supplement:0 } let r=root() let t=fixture(p,DualProjectContext { ..r, phase:Open },capital(0),new_owner) run(p,Transaction { ..t, extra_signatories:[sponsor_key,funder] }) }
test accept_same_owner_grouped() { let original=rp() let p=RetirementPlan { ..original, grouped:True, principal_supplement:0,technical_supplement:0,grouped_supplement:3000000 } run(p,fixture(p,root(),capital(10000000),funder)) }
test accept_same_owner_separate() { let p=rp() run(p,fixture(p,root(),capital(10000000),funder)) }
test accept_zero_same_owner() { let original=rp() let p=RetirementPlan { ..original, principal_supplement:0 } run(p,fixture(p,root(),capital(0),funder)) }
test accept_no_supplements() { let original=rp() let p=RetirementPlan { ..original, root_increase:0,principal_supplement:0,technical_supplement:0 } run(p,tx(p)) }
test accept_reordered() { let p=rp() let t=tx(p) run(p,Transaction { ..t, inputs:list.reverse(t.inputs),outputs:list.reverse(t.outputs),redeemers:list.reverse(t.redeemers) }) }
test reject_open_unexpired() fail { let p=rp() let r=root() expect True=run(p,fixture(p,DualProjectContext { ..r, phase:Open },capital(10000000),new_owner)) }
test reject_expiry_crossing() fail { let p=rp() let r=root() let t=fixture(p,DualProjectContext { ..r,phase:Open },capital(10000000),new_owner) expect True=run(p,Transaction { ..t,validity_range:range(89,100) }) }
test reject_zero_open_no_consent() fail { let original=rp() let p=RetirementPlan { ..original,principal_supplement:0 } let r=root() expect True=run(p,fixture(p,DualProjectContext { ..r,phase:Open },capital(0),new_owner)) }
test reject_closed() fail { let p=rp() let r=root() expect True=run(p,fixture(p,DualProjectContext { ..r,phase:Closed },capital(10000000),new_owner)) }
test reject_missing_sponsor_signature() fail { let p=rp() let t=tx(p) expect True=run(p,Transaction { ..t,extra_signatories:[] }) }
test reject_zero_counter() fail { let p=rp() let r=root() expect True=run(p,fixture(p,DualProjectContext { ..r,live_commitments:0 },capital(10000000),new_owner)) }
test reject_extra_burn() fail { let p=rp() let t=tx(p) expect True=run(p,Transaction { ..t,mint:assets.add(t.mint,policy,"EXTRA",-1) }) }
test reject_no_burn() fail { let p=rp() let t=tx(p) expect True=run(p,Transaction { ..t,mint:assets.zero }) }
test reject_extra_redeemer() fail { let p=rp() let t=tx(p) let s:Data=FinanceWithdrawInput(policy) expect True=run(p,Transaction { ..t,redeemers:[Pair(Spend(ref(7)),s),..t.redeemers] }) }
test reject_missing_spend() fail { let p=rp() let t=tx(p) expect [m,s,_]=t.redeemers expect True=run(p,Transaction { ..t,redeemers:[m,s] }) }
test reject_wrong_mint_route() fail { let p=rp() let t=tx(p) expect [_,s,c]=t.redeemers let wrong:Data=FinanceWithdrawInput(policy) expect True=run(p,Transaction { ..t,redeemers:[Pair(Mint(policy),wrong),s,c] }) }
test reject_diverted_principal() fail { let p=rp() let t=tx(p) expect [r,ch,f,d]=t.outputs expect True=run(p,Transaction { ..t,outputs:[r,ch,Output { ..f,address:address.from_verification_key(opener) },d] }) }
test reject_diverted_deposit() fail { let p=rp() let t=tx(p) expect [r,ch,f,d]=t.outputs expect True=run(p,Transaction { ..t,outputs:[r,ch,f,Output { ..d,address:address.from_verification_key(funder) }] }) }
test reject_duplicate_payment() fail { let p=rp() let t=tx(p) expect [r,ch,f,_]=t.outputs expect True=run(p,Transaction { ..t,outputs:[r,ch,f,f] }) }
test reject_wrong_payment_amount() fail { let p=rp() let t=tx(p) expect [r,ch,f,d]=t.outputs expect True=run(p,Transaction { ..t,outputs:[r,ch,Output { ..f,value:assets.from_lovelace(1) },d] }) }
test reject_wrong_payment_label() fail { let p=rp() let t=tx(p) expect [r,ch,_,d]=t.outputs let c=capital(10000000) let wrong=retirement_payment(policy,ref(7),c.commitment_id,funder,c.balance,0,p.principal_supplement) expect True=run(p,Transaction { ..t,outputs:[r,ch,wrong,d] }) }
test reject_root_counter_unchanged() fail { let p=rp() let t=tx(p) let r=root() expect [_,ch,f,d]=t.outputs let wrong=at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..r,technical_deposit:r.technical_deposit+p.root_increase }),owner)) expect True=run(p,Transaction { ..t,outputs:[wrong,ch,f,d] }) }
test reject_root_owner_changed() fail { let p=rp() let t=tx(p) let r=root() expect [_,ch,f,d]=t.outputs let wrong=at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..r,live_commitments:1,technical_deposit:r.technical_deposit+p.root_increase }),opener)) expect True=run(p,Transaction { ..t,outputs:[wrong,ch,f,d] }) }
test reject_commitment_recreated() fail { let p=rp() let t=tx(p) expect [_,c,_]=t.inputs expect True=run(p,Transaction { ..t,outputs:[c.output,..t.outputs] }) }
test reject_grouped_distinct_owners() fail { let original=rp() let p=RetirementPlan { ..original,grouped:True,principal_supplement:0,technical_supplement:0,grouped_supplement:3000000 } expect True=run(p,tx(p)) }
test reject_zero_with_principal_supplement() fail { let p=rp() expect True=run(p,fixture(p,root(),capital(0),new_owner)) }
test reject_inconsistent_accounting() fail { let p=rp() let c=capital(10000000) expect True=run(p,fixture(p,root(),DualCommitment { ..c,refunded:0 },new_owner)) }
test reject_foreign_policy() fail { let p=rp() let c=capital(10000000) expect True=run(p,fixture(p,root(),DualCommitment { ..c,project_policy:specialist },new_owner)) }
test reject_wrong_commitment_id() fail { let p=rp() let c=capital(10000000) expect True=run(p,fixture(p,root(),DualCommitment { ..c,commitment_id:agreement_hash },new_owner)) }
test reject_foreign_funding() fail { let p=rp() let t=tx(p) expect [r,c,f]=t.inputs expect True=run(p,Transaction { ..t,inputs:[r,c,Input { ..f,output:ordinary_payment(funder,20000000) }] }) }
test reject_financial_reference() fail { let p=rp() let t=tx(p) expect [r,_,_]=t.inputs expect True=run(p,Transaction { ..t,reference_inputs:[r] }) }
test accept_zero_expired_open_no_funder() { let original=rp() let p=RetirementPlan { ..original,principal_supplement:0 } let r=root() let t=fixture(p,DualProjectContext { ..r,phase:Open },capital(0),new_owner) run(p,Transaction { ..t,validity_range:range(90,100) }) }
test accept_expired_economic_windows() { let p=rp() let r=root() let w=TimeWindow { valid_from:0,valid_until:10 } run(p,fixture(p,DualProjectContext { ..r,rate_window:w,authority_window:w,rules_window:w },capital(10000000),new_owner)) }
test accept_exact_funding_no_change() { let original=rp() let p=RetirementPlan { ..original,root_increase:16000000 } let t=tx(p) expect [r,_,f,d]=t.outputs run(p,Transaction { ..t,outputs:[r,f,d] }) }
test reject_extra_withdrawal() fail { let p=rp() let t=tx(p) let raw:Data=FinanceWithdrawInput(policy) expect True=run(p,Transaction { ..t,withdrawals:[Pair(Script(specialist),0)],redeemers:[Pair(Withdraw(Script(specialist)),raw),..t.redeemers] }) }
test reject_duplicate_funding_ref() fail { let p=rp() let t=tx(p) expect [r,c,f]=t.inputs expect True=run(p,Transaction { ..t,inputs:[r,c,f,f] }) }
test reject_sponsor_underfunded() fail { let p=rp() let t=tx(p) expect [r,c,f]=t.inputs expect True=run(p,Transaction { ..t,inputs:[r,c,Input { ..f,output:ordinary_payment(p.sponsor,1000000) }] }) }
test reject_fee_diverted_from_principal() fail { let p=rp() let t=tx(p) expect True=run(p,Transaction { ..t,fee:t.fee+1000000 }) }
test reject_negative_supplement() fail { let original=rp() let p=RetirementPlan { ..original,principal_supplement:-1 } expect True=run(p,tx(p)) }
test reject_root_phase_changed() fail { let p=rp() let t=tx(p) let r=root() expect [_,ch,f,d]=t.outputs let wrong=at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..r,phase:Closed,live_commitments:1,technical_deposit:r.technical_deposit+p.root_increase }),owner)) expect True=run(p,Transaction { ..t,outputs:[wrong,ch,f,d] }) }
test reject_custody_gate_missing_burn() fail { let p=rp() let t=tx(p) expect [r,_,_]=t.inputs expect True=run_c(r,Transaction { ..t,mint:assets.zero }) }
test reject_custody_gate_foreign_nft() fail { let p=rp() let t=tx(p) expect [r,c,f]=t.inputs let bad=Input { ..r,output:Output { ..r.output,value:assets.from_lovelace(10000000) } } expect True=run_c(bad,Transaction { ..t,inputs:[bad,c,f] }) }
