use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, NoDatum, InlineDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, lifecycle_manifest_hash, checked_agreement_key, checked_obligation_key}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{Open, Closing, AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_agreement.{DualAgreement, DualAgreementIdentity, DualAgreementTerms}
use grantflow/dual_settlement.{AgreementPosition, DualCommitment}
use grantflow/dual_custody.{DualAgreementDatum, DualCommitmentDatum, dual_financial_output, dual_commitment_token_name}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/dual_split_identity.{at_custody}
use grantflow/dual_split_capital_link.{CommitmentPlan, FinanceCapital, FinanceCapitalRoot, FinanceBeginClosing, FinanceExtinguish, SplitCapitalForward, SplitGenesisForward, SplitIssueForward}
use grantflow/dual_arithmetic.{max_u64}
use identity_dual_capital_split_opt_probe
use custody_dual_capital_split_opt_probe
use capital_dual_split_probe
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
const funder = #"11111111111111111111111111111111111111111111111111111111"
const new_owner = #"33333333333333333333333333333333333333333333333333333333"
fn ref(i: Int) -> OutputReference { OutputReference { ..seed(), output_index: i } }
fn agreement_key() -> ByteArray { expect Some(k) = checked_agreement_key(funder,"A-1") k }
fn need_key() -> ByteArray { expect Some(k) = checked_obligation_key("NS","N-1") k }
fn agreement() -> AgreementPosition {
 AgreementPosition { state: DualAgreement { identity: DualAgreementIdentity { project_policy: policy, agreement_id: agreement_key(), funder }, terms: DualAgreementTerms { version: 1, evidence_hash: agreement_hash, valid_from: 0, valid_until: 100 }, budget: AgreementBudget { total_limit: 1000, spent: 40, categories: [CategoryBudget { category: "X", limit: 1000, spent: 40 }], needs: [NeedBudget { obligation_key: need_key(), category: "X", limit: 1000, spent: 40 }] } }, technical_deposit: 10000000 }
}
const settlement_hash = #"77777777777777777777777777777777777777777777777777777777"
const maintenance_hash = #"88888888888888888888888888888888888888888888888888888888"
fn cp() -> CommitmentPlan {
 CommitmentPlan { root: ref(1), agreement: ref(2), commitment_seed: ref(3), agreement_id: agreement_key(), agreement_version: 1, agreement_evidence: agreement_hash, funder, principal: 20000000, technical_deposit: 5000000, deposit_owner: new_owner, window: TimeWindow { valid_from: 10, valid_until: 90 }, root_increase: 1000000 }
}
fn forward(p: CommitmentPlan) { SplitCapitalForward { policy, custody, seed: seed(), agreement_hash, manifest_hash: commitment(), target: p.root } }
fn root_output(r: DualProjectContext) -> Output { at_custody(custody,owned_root_output(dual_project_output(r),owner)) }
fn ordinary(key: ByteArray, coin: Int) -> Output { Output { address: address.from_verification_key(key), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None } }
fn tx_with(p: CommitmentPlan, r: DualProjectContext, a: AgreementPosition) -> Transaction {
 let m: Data = FinanceCapital(p)
 let s: Data = FinanceCapitalRoot(policy)
 let f: Data = forward(p)
 let name = dual_commitment_token_name(p.commitment_seed)
 let c = DualCommitment { commitment_id: name, project_policy: policy, agreement_id: p.agreement_id, funder: p.funder, contributed: p.principal, disbursed: 0, refunded: 0, balance: p.principal, technical_deposit: p.technical_deposit, window: p.window }
 let c_out = at_custody(custody,owned_financial_output(dual_financial_output(policy,DualCommitmentDatum { seed: p.commitment_seed, commitment: c }),p.deposit_owner))
 let root_out = root_output(DualProjectContext { ..r, live_commitments: r.live_commitments + 1, technical_deposit: r.technical_deposit + p.root_increase })
 Transaction { ..placeholder,
  inputs: [Input { output_reference: p.root, output: root_output(r) },Input { output_reference: p.commitment_seed, output: ordinary(funder,50000000) }],
  reference_inputs: [Input { output_reference: p.agreement, output: at_custody(custody,owned_financial_output(dual_financial_output(policy,DualAgreementDatum { agreement: a }),owner)) }],
  outputs: [root_out,c_out,ordinary(funder,50000000-p.principal-p.technical_deposit-p.root_increase-1000000)],
  fee: 1000000, mint: assets.from_asset(policy,name,1), extra_signatories: [funder,new_owner],
  redeemers: [Pair(Mint(policy),m),Pair(Spend(p.root),s),Pair(Withdraw(Script(specialist)),f)], withdrawals: [Pair(Script(specialist),0)], validity_range: range(20,30),
 }
}
fn tx(p: CommitmentPlan) -> Transaction { let g = plan() tx_with(p,g.root,agreement()) }
// Synthetic invocation with fixed expected L04 arguments, not phase 1.
fn run_p(p: CommitmentPlan,t: Transaction) -> Bool {
 identity_dual_capital_split_opt_probe.identity_dual_capital_split_opt_probe.mint(custody,issuance_hash,specialist,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),FinanceCapital(p),policy,t)
}
fn run_c(p: CommitmentPlan,t: Transaction) -> Bool {
 expect [i] = list.filter(t.inputs,fn(i) { i.output_reference == p.root })
 expect InlineDatum(raw) = i.output.datum
 custody_dual_capital_split_opt_probe.custody_dual_capital_split_opt_probe.spend(issuance_hash,specialist,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),Some(raw),FinanceCapitalRoot(policy),p.root,t)
}
fn run_k(p: CommitmentPlan,t: Transaction) -> Bool {
 capital_dual_split_probe.capital_dual_split_probe.withdraw(forward(p),Script(specialist),t)
}
fn run(p: CommitmentPlan,t: Transaction) -> Bool {
 run_p(p,t) && run_c(p,t) && run_k(p,t)
}
test accept_debited_agreement() { let p = cp() run(p,tx(p)) }
test accept_second_commitment_same_agreement() { let original = cp() let p = CommitmentPlan { ..original, root: ref(5), commitment_seed: ref(4) } let g = plan() run(p,tx_with(p,DualProjectContext { ..g.root, live_commitments: 1 },agreement())) }
test accept_same_technical_owner_and_funder() { let original = cp() let p = CommitmentPlan { ..original, deposit_owner: funder } let t = tx(p) run(p,Transaction { ..t, extra_signatories: [funder] }) }
test accept_without_root_increase() { let original = cp() let p = CommitmentPlan { ..original, root_increase: 0 } run(p,tx(p)) }
test accept_reordered() { let p = cp() let t = tx(p) run(p,Transaction { ..t, outputs: list.reverse(t.outputs), redeemers: list.reverse(t.redeemers) }) }
test reject_no_funder_signature() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [new_owner] }) }
test reject_no_owner_signature() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [funder] }) }
test reject_other_payer() fail { let p = cp() let t = tx(p) expect [r,s] = t.inputs expect True = run(p,Transaction { ..t, inputs: [r,Input { ..s, output: ordinary(new_owner,50000000) }] }) }
test reject_missing_seed() fail { let p = cp() let t = tx(p) expect [r,s] = t.inputs expect True = run(p,Transaction { ..t, inputs: [r,Input { ..s, output_reference: ref(9) }] }) }
test reject_reuse_genesis_seed() fail { let original = cp() let p = CommitmentPlan { ..original, commitment_seed: seed() } expect True = run(p,tx(p)) }
test reject_duplicate_seed() fail { let p = cp() let t = tx(p) expect [_,s] = t.inputs expect True = run(p,Transaction { ..t, inputs: [s,..t.inputs] }) }
test reject_missing_agreement() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t, reference_inputs: [] }) }
test reject_consumed_agreement() fail { let p = cp() let t = tx(p) expect [a] = t.reference_inputs expect True = run(p,Transaction { ..t, inputs: [a,..t.inputs] }) }
test reject_stale_agreement_version() fail { let original = cp() let p = CommitmentPlan { ..original, agreement_version: 2 } expect True = run(p,tx(p)) }
test reject_wrong_agreement_evidence() fail { let original = cp() let p = CommitmentPlan { ..original, agreement_evidence: #"0000000000000000000000000000000000000000000000000000000000000000" } expect True = run(p,tx(p)) }
test reject_wrong_agreement_id() fail { let original = cp() let p = CommitmentPlan { ..original, agreement_id: need_key() } expect True = run(p,tx(p)) }
test reject_wrong_funder() fail { let original = cp() let p = CommitmentPlan { ..original, funder: new_owner } expect True = run(p,tx(p)) }
test reject_closing_root() fail { let p = cp() let g = plan() expect True = run(p,tx_with(p,DualProjectContext { ..g.root, phase: Closing },agreement())) }
test reject_counter_overflow() fail { let p = cp() let g = plan() expect True = run(p,tx_with(p,DualProjectContext { ..g.root, live_commitments: max_u64 },agreement())) }
test reject_negative_root_increase() fail { let original = cp() let p = CommitmentPlan { ..original, root_increase: -1 } expect True = run(p,tx(p)) }
test reject_zero_principal() fail { let original = cp() let p = CommitmentPlan { ..original, principal: 0 } expect True = run(p,tx(p)) }
test reject_zero_deposit() fail { let original = cp() let p = CommitmentPlan { ..original, technical_deposit: 0 } expect True = run(p,tx(p)) }
test reject_window_beyond_project() fail { let original = cp() let p = CommitmentPlan { ..original, window: TimeWindow { valid_from: 10, valid_until: 101 } } expect True = run(p,tx(p)) }
test reject_outside_commitment_window() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t, validity_range: range(0,5) }) }
test reject_expired_agreement() fail { let p = cp() let a = agreement() let s = a.state let g = plan() expect True = run(p,tx_with(p,g.root,AgreementPosition { ..a, state: DualAgreement { ..s, terms: DualAgreementTerms { ..s.terms, valid_until: 20 } } })) }
test reject_extra_mint() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t, mint: assets.add(t.mint,policy,"EXTRA",1) }) }
test reject_missing_withdraw() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [] }) }
test reject_nonzero_withdraw() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [Pair(Script(specialist),1)] }) }
test reject_other_spend_route() fail { let p = cp() let t = tx(p) let m: Data = FinanceCapital(p) let s: Data = FinanceBeginClosing(0) let f: Data = forward(p) expect True = run(p,Transaction { ..t, redeemers: [Pair(Mint(policy),m),Pair(Spend(p.root),s),Pair(Withdraw(Script(specialist)),f)] }) }
test reject_root_counter_not_incremented() fail { let p = cp() let t = tx(p) let g = plan() expect [_,c,ch] = t.outputs expect True = run(p,Transaction { ..t, outputs: [root_output(DualProjectContext { ..g.root, technical_deposit: 11000000 }),c,ch] }) }
test reject_root_owner_changed() fail { let p = cp() let t = tx(p) let g = plan() let r = DualProjectContext { ..g.root, technical_deposit: 11000000, live_commitments: 1 } expect [_,c,ch] = t.outputs expect True = run(p,Transaction { ..t, outputs: [at_custody(custody,owned_root_output(dual_project_output(r),funder)),c,ch] }) }
test reject_missing_commitment() fail { let p = cp() let t = tx(p) expect [r,_,ch] = t.outputs expect True = run(p,Transaction { ..t, outputs: [r,ch] }) }
test reject_diverted_change() fail { let p = cp() let t = tx(p) expect [r,c,ch] = t.outputs expect True = run(p,Transaction { ..t, outputs: [r,c,Output { ..ch, address: address.from_verification_key(new_owner) }] }) }
test reject_extra_protected_output() fail { let p = cp() let t = tx(p) expect [r,_,_] = t.outputs expect True = run(p,Transaction { ..t, outputs: [r,..t.outputs] }) }
test reject_wrong_commitment_value() fail { let p = cp() let t = tx(p) expect [r,c,ch] = t.outputs expect True = run(p,Transaction { ..t, outputs: [r,Output { ..c, value: assets.add(c.value,policy,"EXTRA",1) },ch] }) }
test accept_independent_agreement_expiry() { let p = cp() let a = agreement() let s = a.state let g = plan() run(p,tx_with(p,g.root,AgreementPosition { ..a, state: DualAgreement { ..s, terms: DualAgreementTerms { ..s.terms, valid_until: 40 } } })) }
test accept_multiple_funder_inputs() { let p = cp() let t = tx(p) expect [r,c,ch] = t.outputs run(p,Transaction { ..t, inputs: [Input { output_reference: ref(8), output: ordinary(funder,1000000) },..t.inputs], outputs: [r,c,Output { ..ch, value: assets.from_lovelace(24000000) }] }) }
test reject_foreign_agreement() fail { let p = cp() let a = agreement() let s = a.state let g = plan() expect True = run(p,tx_with(p,g.root,AgreementPosition { ..a, state: DualAgreement { ..s, identity: DualAgreementIdentity { ..s.identity, project_policy: new_owner } } })) }
test reject_root_version_changed() fail { let p = cp() let t = tx(p) let g = plan() expect [_,c,ch] = t.outputs expect True = run(p,Transaction { ..t, outputs: [root_output(DualProjectContext { ..g.root, version: 2, live_commitments: 1, technical_deposit: 11000000 }),c,ch] }) }
test reject_agreement_recreated() fail { let p = cp() let t = tx(p) expect [a] = t.reference_inputs expect True = run(p,Transaction { ..t, outputs: [a.output,..t.outputs] }) }

// Delegation regressions: explicitly establish which local gates may pass,
// and that the unchanged specialist rejects the same malformed context.
fn extra_redeemer(p: CommitmentPlan) -> Transaction {
 let t = tx(p)
 let extra: Data = FinanceExtinguish
 Transaction { ..t, redeemers: [Pair(Mint(new_owner),extra),..t.redeemers] }
}
test gates_accept_extra_redeemer_only_locally() { let p = cp() let t = extra_redeemer(p) run_p(p,t) && run_c(p,t) }
test specialist_rejects_extra_redeemer() fail { let p = cp() expect True = run_k(p,extra_redeemer(p)) }
test composition_rejects_extra_redeemer() fail { let p = cp() expect True = run(p,extra_redeemer(p)) }
fn extra_capital_mint(p: CommitmentPlan) -> Transaction {
 let t = tx(p)
 Transaction { ..t, mint: assets.add(t.mint,policy,"EXTRA",1) }
}
test gates_accept_extra_mint_only_locally() { let p = cp() let t = extra_capital_mint(p) run_p(p,t) && run_c(p,t) }
test specialist_rejects_extra_capital_mint() fail { let p = cp() expect True = run_k(p,extra_capital_mint(p)) }
fn wrong_mint_route(p: CommitmentPlan) -> Transaction {
 let t = tx(p)
 expect [_,s,f] = t.redeemers
 let wrong: Data = FinanceExtinguish
 Transaction { ..t, redeemers: [Pair(Mint(policy),wrong),s,f] }
}
test custody_gate_accepts_wrong_mint_route_only_locally() { let p = cp() run_c(p,wrong_mint_route(p)) }
test specialist_rejects_wrong_mint_route() fail { let p = cp() expect True = run_k(p,wrong_mint_route(p)) }
fn replace_forward(p: CommitmentPlan, f: Data) -> Transaction {
 let t = tx(p)
 expect [m,s,_] = t.redeemers
 Transaction { ..t, redeemers: [m,s,Pair(Withdraw(Script(specialist)),f)] }
}
fn wrong_target(p: CommitmentPlan) -> Transaction {
 let f: Data = SplitCapitalForward { policy, custody, seed: seed(), agreement_hash, manifest_hash: commitment(), target: ref(9) }
 replace_forward(p,f)
}
test policy_rejects_wrong_forward_target() fail { let p = cp() expect True = run_p(p,wrong_target(p)) }
test custody_rejects_wrong_forward_target() fail { let p = cp() expect True = run_c(p,wrong_target(p)) }
fn wrong_project(p: CommitmentPlan) -> Transaction {
 let f: Data = SplitCapitalForward { policy: new_owner, custody, seed: seed(), agreement_hash, manifest_hash: commitment(), target: p.root }
 replace_forward(p,f)
}
test policy_rejects_cross_project_forward() fail { let p = cp() expect True = run_p(p,wrong_project(p)) }
test custody_rejects_cross_project_forward() fail { let p = cp() expect True = run_c(p,wrong_project(p)) }
fn wrong_manifest(p: CommitmentPlan) -> Transaction {
 let f: Data = SplitCapitalForward { policy, custody, seed: seed(), agreement_hash, manifest_hash: agreement_hash, target: p.root }
 replace_forward(p,f)
}
test policy_rejects_wrong_manifest() fail { let p = cp() expect True = run_p(p,wrong_manifest(p)) }
test custody_rejects_wrong_manifest() fail { let p = cp() expect True = run_c(p,wrong_manifest(p)) }
fn wrong_specialist(p: CommitmentPlan) -> Transaction {
 let t = tx(p)
 expect [m,s,f] = t.redeemers
 let Pair(_,raw) = f
 Transaction { ..t, withdrawals: [Pair(Script(maintenance_hash),0)], redeemers: [m,s,Pair(Withdraw(Script(maintenance_hash)),raw)] }
}
test policy_rejects_wrong_specialist() fail { let p = cp() expect True = run_p(p,wrong_specialist(p)) }
test custody_rejects_wrong_specialist() fail { let p = cp() expect True = run_c(p,wrong_specialist(p)) }
test custody_rejects_missing_mint() fail { let p = cp() let t = tx(p) expect [_,s,f] = t.redeemers expect True = run_c(p,Transaction { ..t, redeemers: [s,f] }) }
test policy_rejects_missing_spend() fail { let p = cp() let t = tx(p) expect [m,_,f] = t.redeemers expect True = run_p(p,Transaction { ..t, redeemers: [m,f] }) }
test custody_rejects_foreign_nft() fail {
 let p = cp()
 let t = tx(p)
 expect [r,s] = t.inputs
 let coin = assets.lovelace_of(r.output.value)
 let o = Output { ..r.output, value: assets.add(assets.from_lovelace(coin),new_owner,"PROJECT",1) }
 expect True = run_c(p,Transaction { ..t, inputs: [Input { ..r, output: o },s] })
}

// Additional sixth-credential tests from B4B2, now against optimized gates.

fn mint_with_capital(p: CommitmentPlan,t: Transaction,h: ByteArray) -> Bool {
 identity_dual_capital_split_opt_probe.identity_dual_capital_split_opt_probe.mint(custody,issuance_hash,h,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),FinanceCapital(p),policy,t)
}
fn spend_with_capital(p: CommitmentPlan,t: Transaction,h: ByteArray) -> Bool {
 expect [i] = list.filter(t.inputs,fn(i) { i.output_reference == p.root })
 expect InlineDatum(raw) = i.output.datum
 custody_dual_capital_split_opt_probe.custody_dual_capital_split_opt_probe.spend(issuance_hash,h,settlement_hash,maintenance_hash,seed(),agreement_hash,commitment(),Some(raw),FinanceCapitalRoot(policy),p.root,t)
}
fn routed(p: CommitmentPlan,t: Transaction,h: ByteArray) -> Transaction {
 let m: Data = FinanceCapital(p)
 let s: Data = FinanceCapitalRoot(policy)
 let f: Data = forward(p)
 Transaction { ..t, redeemers: [Pair(Mint(policy),m),Pair(Spend(p.root),s),Pair(Withdraw(Script(h)),f)], withdrawals: [Pair(Script(h),0)] }
}
fn holder(h: ByteArray,n: Int) -> Input { Input { output_reference: ref(n), output: Output { ..ordinary(funder,10000000), reference_script: Some(h) } } }
test accept_capital_holders() { let p = cp() let t = tx(p) run(p,Transaction { ..t,reference_inputs: list.concat(t.reference_inputs,[holder(policy,20),holder(custody,21),holder(specialist,22)]) }) }
test reject_unrelated_issuance_holder() fail { let p = cp() let t = tx(p) expect True = run(p,Transaction { ..t,reference_inputs: [holder(issuance_hash,20),..t.reference_inputs] }) }
test reject_policy_l04_routed_to_issuance() fail { let p = cp() expect True = mint_with_capital(p,routed(p,tx(p),issuance_hash),specialist) }
test reject_custody_l04_routed_to_issuance() fail { let p = cp() expect True = spend_with_capital(p,routed(p,tx(p),issuance_hash),specialist) }
test reject_policy_capital_alias_issuance() fail { let p = cp() expect True = mint_with_capital(p,routed(p,tx(p),issuance_hash),issuance_hash) }
test reject_policy_capital_alias_settlement() fail { let p = cp() expect True = mint_with_capital(p,routed(p,tx(p),settlement_hash),settlement_hash) }
test reject_policy_capital_alias_maintenance() fail { let p = cp() expect True = mint_with_capital(p,routed(p,tx(p),maintenance_hash),maintenance_hash) }
test reject_policy_capital_alias_custody() fail { let p = cp() expect True = mint_with_capital(p,routed(p,tx(p),custody),custody) }
test reject_policy_capital_alias_policy() fail { let p = cp() expect True = mint_with_capital(p,routed(p,tx(p),policy),policy) }
test reject_capital_genesis_forward() fail { let p = cp() expect True = capital_dual_split_probe.capital_dual_split_probe.withdraw(SplitGenesisForward { policy,custody,seed:seed(),agreement_hash,manifest_hash:commitment() },Script(specialist),tx(p)) }
test reject_capital_issue_forward() fail { let p = cp() expect True = capital_dual_split_probe.capital_dual_split_probe.withdraw(SplitIssueForward { policy,custody,seed:seed(),agreement_hash,manifest_hash:commitment(),target:p.root },Script(specialist),tx(p)) }
test reject_two_specialists() fail { let p = cp() let t = tx(p) let f: Data = forward(p) expect True = run(p,Transaction { ..t, withdrawals: [Pair(Script(issuance_hash),0),..t.withdrawals], redeemers: [Pair(Withdraw(Script(issuance_hash)),f),..t.redeemers] }) }
