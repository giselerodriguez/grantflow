// Retorno técnico de estados financieros después de Closed; sin firma del titular.
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, Mint, Spend, placeholder}
use grantflow/core11b_state.{Scope, Family, Root, root_output, root_token}
use grantflow/core11b_financial.{Rate, Agreement, Need, Valuation, Authorization, LimitRow, RelationRow, rate_output, agreement_output, need_output, rate_token, agreement_token, need_token, agreement_conditions_output, need_conditions_output, agreement_conditions_token, need_conditions_token}
use grantflow/core11b_recovery.{CleanupPlan, CleanupKind, CleanupRate, CleanupAgreement, CleanupNeed, CleanupAgreementConditions, CleanupNeedConditions, CleanupEvidencePage, BurnTechnical, FollowCleanup, cleanup_payment, validate_cleanup, cash, cleanup_tag}
use grantflow/dual_time.{TimeWindow}
use grantflow/core11b_evidence.{EvidencePage, page_token, page_output}
use grantflow/dual_valuation.{PartialAllowed}
use grantflow/types.{Closed, Closing}
const policy = #"01010101010101010101010101010101010101010101010101010101"
const c_hash = #"02020202020202020202020202020202020202020202020202020202"
const f_hash = #"03030303030303030303030303030303030303030303030303030303"
const i_hash = #"04040404040404040404040404040404040404040404040404040404"
const k_hash = #"05050505050505050505050505050505050505050505050505050505"
const s_hash = #"06060606060606060606060606060606060606060606060606060606"
const payer = #"11111111111111111111111111111111111111111111111111111111"
const owner = #"22222222222222222222222222222222222222222222222222222222"
const authority = #"33333333333333333333333333333333333333333333333333333333"
const txid = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const deposit = 5000000
fn family() -> Family { Family { policy,capital_custody:c_hash,financial_custody:f_hash,issuance:i_hash,capital:k_hash,settlement:s_hash,scope:Scope { scenario:"core09c",project:"P-DUAL",unit:"ARS-quanta" } } }
fn w() -> TimeWindow { TimeWindow { valid_from:0,valid_until:100 } }
fn root() -> Root { Root { family:family(),phase:Closed,window:w(),closing_keys:[authority],version:3,owner,deposit } }
fn ref(i: Int) -> OutputReference { OutputReference { transaction_id:txid,output_index:i } }
fn input(i: Int,o: Output) -> Input { Input { output_reference:ref(i),output:o } }
fn rate() -> Rate { Rate { family:family(),currency:"ARS",quantum:10,id:"rate",source:"source",authority_id:"rate-auth",authority_key:authority,evidence:"rate-v2",version:2,p:7,q:10,window:w(),owner,deposit } }
fn agreement() -> Agreement { Agreement { family:family(),id:"A",funder_id:"uni",funder_key:authority,version:2,evidence:"a-v2",window:w(),limit:40,spent:44,categories:[LimitRow { id:"cat",limit:40,spent:44 }],needs:[RelationRow { id:"N",category:"cat",limit:40,spent:44 }],rules:[],revision_policy:None,owner,deposit } }
fn need() -> Need { Need { family:family(),id:"N",category:"cat",beneficiary_id:"uni",recipient_id:"recipient",recipient_key:authority,valuation_authority_id:"val",valuation_authority_key:authority,authorization_authority_id:"auth",authorization_authority_key:authority,coverage:PartialAllowed,valuation:Valuation { version:2,evidence:"v-v2",amount:40,window:w() },authorization:Authorization { version:2,evidence:"u-v2",valuation_version:2,valuation_evidence:"v-v2",limit:40,window:w() },paid:44,owner,deposit } }
fn fixture(kind: CleanupKind,target: Output,token: ByteArray) -> (CleanupPlan,Transaction) {
  let p = CleanupPlan { root:ref(0),target:ref(1),kind,payer,supplement:1000000 }
  let m: Data = BurnTechnical(cleanup_tag,p)
  let s: Data = FollowCleanup(cleanup_tag,p)
  let t = Transaction { ..placeholder,inputs:[input(1,target),input(2,cash(payer,10000000))],reference_inputs:[input(0,root_output(root()))],outputs:[cleanup_payment(family(),p,owner,deposit),cash(payer,8000000)],mint:assets.from_asset(policy,token,-1),fee:1000000,extra_signatories:[payer],redeemers:[Pair(Mint(policy),m),Pair(Spend(p.target),s)],validity_range:Interval { lower_bound:IntervalBound { bound_type:Finite(101),is_inclusive:True },upper_bound:IntervalBound { bound_type:Finite(102),is_inclusive:False } } }
  (p,t)
}
test cleanup_financial_rate_expired() { let (p,t) = fixture(CleanupRate,rate_output(rate()),rate_token) validate_cleanup(family(),p,t) }
test cleanup_financial_agreement_with_history() { let (p,t) = fixture(CleanupAgreement,agreement_output(agreement()),agreement_token(agreement())) validate_cleanup(family(),p,t) }
test cleanup_financial_need_over_revised_limit() { let (p,t) = fixture(CleanupNeed,need_output(need()),need_token(need())) validate_cleanup(family(),p,t) }
test cleanup_financial_reject_owner_substitution() { let (p,t) = fixture(CleanupRate,rate_output(rate()),rate_token) !validate_cleanup(family(),p,Transaction { ..t,outputs:[cleanup_payment(family(),p,payer,deposit),cash(payer,8000000)] }) }
test cleanup_financial_reject_closing() fail { let (p,t) = fixture(CleanupRate,rate_output(rate()),rate_token) expect True = validate_cleanup(family(),p,Transaction { ..t,reference_inputs:[input(0,root_output(Root { ..root(),phase:Closing,version:2 }))] }) }
test cleanup_financial_reject_terminal_root() fail { let (p,t) = fixture(CleanupRate,root_output(root()),root_token) expect True = validate_cleanup(family(),p,t) }
test cleanup_financial_reject_burn_extra() fail { let (p,t) = fixture(CleanupRate,rate_output(rate()),rate_token) expect True = validate_cleanup(family(),p,Transaction { ..t,mint:assets.add(t.mint,policy,root_token,-1) }) }

test cleanup_agreement_conditions_without_account() { let (p,t) = fixture(CleanupAgreementConditions,agreement_conditions_output(agreement(),owner,deposit),agreement_conditions_token(agreement().id)) validate_cleanup(family(),p,t) }
test cleanup_need_conditions_without_account() { let (p,t) = fixture(CleanupNeedConditions,need_conditions_output(need(),owner,deposit),need_conditions_token(need().id)) validate_cleanup(family(),p,t) }

test cleanup_grouped_evidence_without_owner_veto() {
  let page = EvidencePage { lower:None,next:None,keys:[txid],owner,deposit }
  let (p,t) = fixture(CleanupEvidencePage,page_output(family(),page),page_token(page))
  validate_cleanup(family(),p,t)
}
