use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, NoDatum, InlineDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, lifecycle_manifest_hash, AgreementRegistry, NeedRegistry, checked_agreement_key, checked_obligation_key, lifecycle_registry_token}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit, LifecycleNode, lifecycle_node_output, initial_lifecycle_node, LifecycleGenesis, genesis_mint, genesis_outputs}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{Open, Closing, AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_agreement.{DualAgreement, DualAgreementIdentity, DualAgreementTerms}
use grantflow/dual_valuation.{DualNeed, DualNeedIdentity, NeedValuation, FullRequired}
use grantflow/dual_authorization.{AuthorizedNeed, NeedAuthorization}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_agreement_token_name, dual_need_token_name}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_lifecycle_issue.{IssuePlan, IssueEconomicState, IssueAgreement, IssueNeed, IssuePredecessor, ForwardIssue, IssueGenesis, IssueForwardGenesis, IssueRecordOrder, IssueFollow}
use grantflow/dual_lifecycle_forward.{ForwardGenesis}
use grantflow/dual_state_maintenance.{StateFollow}
use grantflow/dual_lifecycle_genesis.{LifecycleRecordOrder}
use project_dual_issue_probe
use maintenance_dual_issue_probe
const settlement = #"99999999999999999999999999999999999999999999999999999999"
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
fn ordinary() -> Output { Output { address: address.from_verification_key(payer), value: assets.from_lovelace(50000000), datum: NoDatum, reference_script: None } }
fn range(lo: Int, hi: Int) -> Interval { Interval { lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: True }, upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: False } } }

const authz = #"44444444444444444444444444444444444444444444444444444444"
const funder = #"11111111111111111111111111111111111111111111111111111111"
const valuer = #"22222222222222222222222222222222222222222222222222222222"
const new_owner = #"33333333333333333333333333333333333333333333333333333333"
fn ref(i: Int) -> OutputReference { OutputReference { ..seed(), output_index: i } }
fn agreement_key() -> ByteArray { expect Some(k) = checked_agreement_key(funder,"A-1") k }
fn need_key() -> ByteArray { expect Some(k) = checked_obligation_key("NS","N-1") k }
fn agreement() -> AgreementPosition {
 AgreementPosition { state: DualAgreement { identity: DualAgreementIdentity { project_policy: policy, agreement_id: agreement_key(), funder }, terms: DualAgreementTerms { version: 1, evidence_hash: agreement_hash, valid_from: 0, valid_until: 100 }, budget: AgreementBudget { total_limit: 1000, spent: 0, categories: [CategoryBudget { category: "X", limit: 1000, spent: 0 }], needs: [NeedBudget { obligation_key: need_key(), category: "X", limit: 1000, spent: 0 }] } }, technical_deposit: 10000000 }
}
fn need() -> AuthorizedNeed {
 AuthorizedNeed { state: DualNeed { identity: DualNeedIdentity { project_policy: policy, obligation_key: need_key(), category: "X", recipient: opener, valuation_authority: valuer, mode: FullRequired }, valuation: NeedValuation { version: 1, amount: 100, evidence_hash: agreement_hash, valid_from: 0, valid_until: 100 }, paid: 0 }, technical_deposit: 10000000, authorization: NeedAuthorization { project_policy: policy, obligation_key: need_key(), version: 1, limit: 100, evidence_hash: agreement_hash, window: TimeWindow { valid_from: 0, valid_until: 100 } } }
}
fn ap() -> IssuePlan { IssuePlan { manifest: manifest(), predecessor: ref(1), economic: IssueAgreement { reference: "A-1", agreement: agreement() }, node_deposit: GenesisDeposit { coin: 10000000, owner: new_owner }, financial_owner: owner, predecessor_increase: 0 } }
fn np() -> IssuePlan { IssuePlan { ..ap(), economic: IssueNeed { namespace: "NS", reference: "N-1", need: need() } } }
fn forward(p: IssuePlan) { ForwardIssue { policy, seed: seed(), agreement_hash, manifest_hash: commitment(), target: p.predecessor } }
fn before(p: IssuePlan) -> LifecycleNode {
 let kind = when p.economic is { IssueAgreement { .. } -> AgreementRegistry IssueNeed { .. } -> NeedRegistry }
 initial_lifecycle_node(policy,kind,GenesisDeposit { coin: 10000000, owner: opener })
}
fn root_out() -> Output { let g = plan() owned_root_output(dual_project_output(g.root),g.root_owner) }
fn tx_with(p: IssuePlan, prev: LifecycleNode) -> Transaction {
 let (key, token, financial) = when p.economic is {
   IssueAgreement { agreement, .. } -> { let k = agreement.state.identity.agreement_id
     (k,dual_agreement_token_name(k),DualAgreementDatum { agreement }) }
   IssueNeed { need: n, .. } -> { let k = n.state.identity.obligation_key
     (k,dual_need_token_name(k),DualNeedDatum { need: n }) }
 }
 expect Some(node_token) = lifecycle_registry_token(prev.kind,Some(key))
 let raw: Data = IssueEconomicState(p)
 let spend: Data = IssuePredecessor
 let f: Data = forward(p)
 let next = LifecycleNode { ..prev, node: RegistryNode { key: prev.node.key, next_key: Some(key) }, technical_deposit: prev.technical_deposit + p.predecessor_increase }
 let inserted = LifecycleNode { project_policy: policy, kind: prev.kind, node: RegistryNode { key: Some(key), next_key: prev.node.next_key }, technical_deposit: p.node_deposit.coin, deposit_owner: p.node_deposit.owner }
 Transaction { ..placeholder, inputs: [Input { output_reference: p.predecessor, output: lifecycle_node_output(prev) },Input { output_reference: ref(2), output: ordinary() }], reference_inputs: [Input { output_reference: ref(3), output: root_out() }], outputs: [lifecycle_node_output(next),lifecycle_node_output(inserted),owned_financial_output(dual_financial_output(policy,financial),p.financial_owner),Output { ..ordinary(), value: assets.from_lovelace(29000000-p.predecessor_increase) }], fee: 1000000, mint: assets.from_asset(policy,node_token,1) |> assets.add(policy,token,1), extra_signatories: [payer,owner,new_owner,authority,funder,valuer,authz], redeemers: [Pair(Mint(policy),raw),Pair(Spend(p.predecessor),spend),Pair(Withdraw(Script(specialist)),f)], withdrawals: [Pair(Script(specialist),0)], validity_range: range(20,30) }
}
fn tx(p: IssuePlan) -> Transaction { tx_with(p,before(p)) }
fn run(p: IssuePlan,t: Transaction) -> Bool {
 expect [i] = list.filter(t.inputs,fn(i) { i.output_reference == p.predecessor })
 expect InlineDatum(raw) = i.output.datum
 project_dual_issue_probe.project_dual_issue_probe.mint(seed(),agreement_hash,settlement,specialist,commitment(),IssueEconomicState(p),policy,t) &&
 project_dual_issue_probe.project_dual_issue_probe.spend(seed(),agreement_hash,settlement,specialist,commitment(),Some(raw),IssuePredecessor,p.predecessor,t) &&
 maintenance_dual_issue_probe.maintenance_dual_issue_probe.withdraw(forward(p),Script(specialist),t)
}
fn run_plan(p: IssuePlan) -> Bool { run(p,tx(p)) }
test accept_agreement() { run_plan(ap()) }
test accept_need() { run_plan(np()) }
test accept_reordered() { let p = np() let t = tx(p) run(p,Transaction { ..t, outputs: list.reverse(t.outputs), redeemers: list.reverse(t.redeemers) }) }
test accept_sponsored_predecessor() { let p = ap() run_plan(IssuePlan { ..p, predecessor_increase: 1000000 }) }
test accept_middle() { let p = np() let n = before(p) run(p,tx_with(p,LifecycleNode { ..n, node: RegistryNode { key: Some(#"0000000000000000000000000000000000000000000000000000000000000000"), next_key: Some(#"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff") } })) }
test accept_legacy_abi() {
 let a: Data = IssueRecordOrder(seed()) let b: Data = LifecycleRecordOrder(seed())
 let c: Data = IssueFollow(seed()) let e: Data = StateFollow(seed())
 let f: Data = IssueGenesis(plan()) let g: Data = LifecycleGenesis(plan())
 a == b && c == e && f == g
}
test accept_legacy_genesis() {
 let p = plan() let raw: Data = IssueGenesis(p)
 let f = IssueForwardGenesis { policy, seed: seed(), agreement_hash, manifest_hash: commitment() }
 let fr: Data = f let old: Data = ForwardGenesis { policy, seed: seed(), agreement_hash, manifest_hash: commitment() }
 let t = Transaction { ..placeholder, inputs: [Input { output_reference: seed(), output: ordinary() }], outputs: list.concat(genesis_outputs(policy,p),[Output { ..ordinary(), value: assets.from_lovelace(9000000) }]), fee: 1000000, mint: genesis_mint(policy), extra_signatories: [opener,payer,owner,authority], redeemers: [Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),fr)], withdrawals: [Pair(Script(specialist),0)], validity_range: range(20,30) }
 fr == old && project_dual_issue_probe.project_dual_issue_probe.mint(seed(),agreement_hash,settlement,specialist,commitment(),IssueGenesis(p),policy,t) && maintenance_dual_issue_probe.maintenance_dual_issue_probe.withdraw(f,Script(specialist),t)
}
test reject_missing_issuer() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,funder,valuer,authz] }) }
test reject_missing_funder() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,authority,valuer,authz] }) }
test reject_missing_valuer() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,authority,funder,authz] }) }
test reject_missing_new_owner() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,authority,funder,valuer,authz] }) }
test reject_missing_financial_owner() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,new_owner,authority,funder,valuer,authz] }) }
test reject_missing_payer() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [owner,new_owner,authority,funder,valuer,authz] }) }
test reject_missing_root() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, reference_inputs: [] }) }
test reject_missing_withdraw() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [] }) }
test reject_nonzero_withdraw() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [Pair(Script(specialist),1)] }) }
test reject_missing_spend() fail { let p = np() let t = tx(p) let raw: Data = IssueEconomicState(p) let f: Data = forward(p) expect True = run(p,Transaction { ..t, redeemers: [Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),f)] }) }
test reject_extra_mint() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, mint: assets.add(t.mint,payer,"X",1) }) }
test reject_outside_project() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, validity_range: range(100,110) }) }
test reject_missing_output() fail { let p = ap() let t = tx(p) expect [_, ..rest] = t.outputs expect True = run(p,Transaction { ..t, outputs: rest }) }
test reject_duplicate_output() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, outputs: list.concat(t.outputs,t.outputs) }) }
test reject_duplicate_key() fail { let p = ap() let n = before(p) expect True = run(p,tx_with(p,LifecycleNode { ..n, node: RegistryNode { key: None, next_key: Some(agreement_key()) } })) }
test reject_wrong_registry() fail { let p = np() let n = before(p) expect True = run(p,tx_with(p,LifecycleNode { ..n, kind: AgreementRegistry })) }
test reject_reference_substitution() fail { let p = ap() expect True = run_plan(IssuePlan { ..p, economic: IssueAgreement { reference: "OTHER", agreement: agreement() } }) }
test reject_manifest_substitution() fail { let p = ap() expect True = run_plan(IssuePlan { ..p, manifest: LifecycleManifest { ..p.manifest, agreement_issuer: payer } }) }
test reject_negative_increase() fail { let p = ap() expect True = run_plan(IssuePlan { ..p, predecessor_increase: -1 }) }
test reject_nonzero_paid() fail { let p = np() let n = need() expect True = run_plan(IssuePlan { ..p, economic: IssueNeed { namespace: "NS", reference: "N-1", need: AuthorizedNeed { ..n, state: DualNeed { ..n.state, paid: 1 } } } }) }
test reject_auth_version() fail { let p = np() let n = need() expect True = run_plan(IssuePlan { ..p, economic: IssueNeed { namespace: "NS", reference: "N-1", need: AuthorizedNeed { ..n, authorization: NeedAuthorization { ..n.authorization, version: 2 } } } }) }
test reject_agreement_version() fail { let p = ap() let a = agreement() expect True = run_plan(IssuePlan { ..p, economic: IssueAgreement { reference: "A-1", agreement: AgreementPosition { ..a, state: DualAgreement { ..a.state, terms: DualAgreementTerms { ..a.state.terms, version: 2 } } } } }) }
test reject_closing_root() fail { let p = ap() let t = tx(p) let g = plan() let r = DualProjectContext { ..g.root, phase: Closing } expect True = run(p,Transaction { ..t, reference_inputs: [Input { output_reference: ref(3), output: owned_root_output(dual_project_output(r),g.root_owner) }] }) }
test reject_redirect() fail { let p = ap() let t = tx(p) expect [first,..rest] = t.outputs expect True = run(p,Transaction { ..t, outputs: [Output { ..first, address: address.from_verification_key(owner) },..rest] }) }
test reject_predecessor_owner_change() fail { let p = ap() let t = tx(p) expect [_,..rest] = t.outputs let n = before(p) let wrong = LifecycleNode { ..n, deposit_owner: owner, node: RegistryNode { key: None, next_key: Some(agreement_key()) } } expect True = run(p,Transaction { ..t, outputs: [lifecycle_node_output(wrong),..rest] }) }
test reject_missing_authorizer() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,authority,funder,valuer] }) }
test reject_nonzero_spent() fail { let p = ap() let a = agreement() let b = AgreementBudget { total_limit: 1000, spent: 1, categories: [CategoryBudget { category: "X", limit: 1000, spent: 1 }], needs: [NeedBudget { obligation_key: need_key(), category: "X", limit: 1000, spent: 1 }] } expect True = run_plan(IssuePlan { ..p, economic: IssueAgreement { reference: "A-1", agreement: AgreementPosition { ..a, state: DualAgreement { ..a.state, budget: b } } } }) }
test reject_wrong_auth_key() fail { let p = np() let n = need() expect True = run_plan(IssuePlan { ..p, economic: IssueNeed { namespace: "NS", reference: "N-1", need: AuthorizedNeed { ..n, authorization: NeedAuthorization { ..n.authorization, obligation_key: agreement_key() } } } }) }
test reject_foreign_root() fail { let p = ap() let t = tx(p) let g = plan() let r = DualProjectContext { ..g.root, project_policy: funder } expect True = run(p,Transaction { ..t, reference_inputs: [Input { output_reference: ref(3), output: owned_root_output(dual_project_output(r),g.root_owner) }] }) }
test accept_genesis_outputs_as_issue_prestate() {
 let g = plan()
 expect [root, a, n, _] = genesis_outputs(policy,g)
 let p = ap() let q = np()
 let t = tx(p) let u = tx(q)
 let ai = Input { output_reference: p.predecessor, output: a }
 let ni = Input { output_reference: q.predecessor, output: n }
 let payment = Input { output_reference: ref(2), output: ordinary() }
 let ri = Input { output_reference: ref(3), output: root }
 run(p,Transaction { ..t, inputs: [ai,payment], reference_inputs: [ri] }) && run(q,Transaction { ..u, inputs: [ni,payment], reference_inputs: [ri] })
}
test reject_replay_against_successor() fail {
 let p = ap() let t = tx(p)
 expect [first, .._] = t.outputs
 expect InlineDatum(raw) = first.datum
 expect n: LifecycleNode = raw
 expect True = run(p,tx_with(p,n))
}
