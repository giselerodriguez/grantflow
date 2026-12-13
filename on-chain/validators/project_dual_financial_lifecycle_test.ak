use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, NoDatum, InlineDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, lifecycle_manifest_hash, AgreementRegistry, NeedRegistry, checked_agreement_key, checked_obligation_key, lifecycle_registry_token}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit, LifecycleNode, initial_lifecycle_node, genesis_mint}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{ProjectPhase, Open, Closing, Closed, AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_agreement.{DualAgreement, DualAgreementIdentity, DualAgreementTerms}
use grantflow/dual_valuation.{DualNeed, DualNeedIdentity, NeedValuation, FullRequired}
use grantflow/dual_authorization.{AuthorizedNeed, NeedAuthorization}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_agreement_token_name, dual_need_token_name}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_lifecycle_issue.{IssuePlan, IssueAgreement, IssueNeed}
use grantflow/dual_split_identity.{SplitMint, SplitSpend, SplitGenesis, SplitIssue, SplitExtinguish, SplitPredecessor, SplitBeginClosing, SplitCloseFinancial, SplitRetire, SplitGenesisForward, SplitIssueForward, split_node_output, split_genesis_outputs, at_custody}
use grantflow/dual_split_terminal.{empty_burn, terminal_payment}
use identity_dual_financial_probe
use custody_dual_financial_probe
use issuance_dual_split_probe
use grantflow/dual_split_financial_link.{FinanceMint, FinanceSpend}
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
fn forward(p: IssuePlan) { SplitIssueForward { policy, custody, seed: seed(), agreement_hash, manifest_hash: commitment(), target: p.predecessor } }
fn before(p: IssuePlan) -> LifecycleNode {
 let kind = when p.economic is { IssueAgreement { .. } -> AgreementRegistry IssueNeed { .. } -> NeedRegistry }
 initial_lifecycle_node(policy,kind,GenesisDeposit { coin: 10000000, owner: opener })
}
fn root_out() -> Output { let g = plan() at_custody(custody,owned_root_output(dual_project_output(g.root),g.root_owner)) }
fn tx_with(p: IssuePlan, prev: LifecycleNode) -> Transaction {
 let (key, token, financial) = when p.economic is {
   IssueAgreement { agreement, .. } -> { let k = agreement.state.identity.agreement_id
     (k,dual_agreement_token_name(k),DualAgreementDatum { agreement }) }
   IssueNeed { need: n, .. } -> { let k = n.state.identity.obligation_key
     (k,dual_need_token_name(k),DualNeedDatum { need: n }) }
 }
 expect Some(node_token) = lifecycle_registry_token(prev.kind,Some(key))
 let raw: Data = SplitIssue(p)
 let spend: Data = SplitPredecessor
 let f: Data = forward(p)
 let next = LifecycleNode { ..prev, node: RegistryNode { key: prev.node.key, next_key: Some(key) }, technical_deposit: prev.technical_deposit + p.predecessor_increase }
 let inserted = LifecycleNode { project_policy: policy, kind: prev.kind, node: RegistryNode { key: Some(key), next_key: prev.node.next_key }, technical_deposit: p.node_deposit.coin, deposit_owner: p.node_deposit.owner }
 Transaction { ..placeholder, inputs: [Input { output_reference: p.predecessor, output: split_node_output(custody,prev) },Input { output_reference: ref(2), output: ordinary() }], reference_inputs: [Input { output_reference: ref(3), output: root_out() }], outputs: [split_node_output(custody,next),split_node_output(custody,inserted),at_custody(custody,owned_financial_output(dual_financial_output(policy,financial),p.financial_owner)),Output { ..ordinary(), value: assets.from_lovelace(29000000-p.predecessor_increase) }], fee: 1000000, mint: assets.from_asset(policy,node_token,1) |> assets.add(policy,token,1), extra_signatories: [payer,owner,new_owner,authority,funder,valuer,authz], redeemers: [Pair(Mint(policy),raw),Pair(Spend(p.predecessor),spend),Pair(Withdraw(Script(specialist)),f)], withdrawals: [Pair(Script(specialist),0)], validity_range: range(20,30) }
}
fn tx(p: IssuePlan) -> Transaction { tx_with(p,before(p)) }
fn run(p: IssuePlan,t: Transaction) -> Bool {
 expect [i] = list.filter(t.inputs,fn(i) { i.output_reference == p.predecessor })
 expect InlineDatum(raw) = i.output.datum
 financial_mint(custody,specialist,seed(),agreement_hash,commitment(),SplitIssue(p),policy,t) &&
 financial_spend(specialist,seed(),agreement_hash,commitment(),Some(raw),SplitPredecessor,p.predecessor,t) &&
 issuance_dual_split_probe.issuance_dual_split_probe.withdraw(forward(p),Script(specialist),t)
}
fn run_plan(p: IssuePlan) -> Bool { run(p,tx(p)) }
test accept_agreement() { run_plan(ap()) }
test accept_need() { run_plan(np()) }
test accept_reordered() { let p = np() let t = tx(p) run(p,Transaction { ..t, outputs: list.reverse(t.outputs), redeemers: list.reverse(t.redeemers) }) }
test accept_sponsored_predecessor() { let p = ap() run_plan(IssuePlan { ..p, predecessor_increase: 1000000 }) }
test accept_middle() { let p = np() let n = before(p) run(p,tx_with(p,LifecycleNode { ..n, node: RegistryNode { key: Some(#"0000000000000000000000000000000000000000000000000000000000000000"), next_key: Some(#"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff") } })) }
test reject_missing_issuer() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,funder,valuer,authz] }) }
test reject_missing_funder() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,authority,valuer,authz] }) }
test reject_missing_valuer() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,authority,funder,authz] }) }
test reject_missing_new_owner() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,authority,funder,valuer,authz] }) }
test reject_missing_financial_owner() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,new_owner,authority,funder,valuer,authz] }) }
test reject_missing_payer() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [owner,new_owner,authority,funder,valuer,authz] }) }
test reject_missing_root() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, reference_inputs: [] }) }
test reject_missing_withdraw() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [] }) }
test reject_nonzero_withdraw() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [Pair(Script(specialist),1)] }) }
test reject_missing_spend() fail { let p = np() let t = tx(p) let raw: Data = SplitIssue(p) let f: Data = forward(p) expect True = run(p,Transaction { ..t, redeemers: [Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),f)] }) }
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
test reject_closing_root() fail { let p = ap() let t = tx(p) let g = plan() let r = DualProjectContext { ..g.root, phase: Closing } expect True = run(p,Transaction { ..t, reference_inputs: [Input { output_reference: ref(3), output: at_custody(custody,owned_root_output(dual_project_output(r),g.root_owner)) }] }) }
test reject_redirect() fail { let p = ap() let t = tx(p) expect [first,..rest] = t.outputs expect True = run(p,Transaction { ..t, outputs: [Output { ..first, address: address.from_verification_key(owner) },..rest] }) }
test reject_predecessor_owner_change() fail { let p = ap() let t = tx(p) expect [_,..rest] = t.outputs let n = before(p) let wrong = LifecycleNode { ..n, deposit_owner: owner, node: RegistryNode { key: None, next_key: Some(agreement_key()) } } expect True = run(p,Transaction { ..t, outputs: [split_node_output(custody,wrong),..rest] }) }
test reject_missing_authorizer() fail { let p = np() let t = tx(p) expect True = run(p,Transaction { ..t, extra_signatories: [payer,owner,new_owner,authority,funder,valuer] }) }
test reject_nonzero_spent() fail { let p = ap() let a = agreement() let b = AgreementBudget { total_limit: 1000, spent: 1, categories: [CategoryBudget { category: "X", limit: 1000, spent: 1 }], needs: [NeedBudget { obligation_key: need_key(), category: "X", limit: 1000, spent: 1 }] } expect True = run_plan(IssuePlan { ..p, economic: IssueAgreement { reference: "A-1", agreement: AgreementPosition { ..a, state: DualAgreement { ..a.state, budget: b } } } }) }
test reject_wrong_auth_key() fail { let p = np() let n = need() expect True = run_plan(IssuePlan { ..p, economic: IssueNeed { namespace: "NS", reference: "N-1", need: AuthorizedNeed { ..n, authorization: NeedAuthorization { ..n.authorization, obligation_key: agreement_key() } } } }) }
test reject_foreign_root() fail { let p = ap() let t = tx(p) let g = plan() let r = DualProjectContext { ..g.root, project_policy: funder } expect True = run(p,Transaction { ..t, reference_inputs: [Input { output_reference: ref(3), output: at_custody(custody,owned_root_output(dual_project_output(r),g.root_owner)) }] }) }
test accept_genesis_outputs_as_issue_prestate() {
 let g = plan()
 expect [root, a, n, _] = split_genesis_outputs(policy,custody,g)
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

fn genesis_tx(g: GenesisPlan) -> Transaction {
  let raw: Data = SplitGenesis(g)
  let f: Data = SplitGenesisForward { policy,custody,seed:seed(),agreement_hash,manifest_hash:commitment() }
  Transaction { ..placeholder, inputs:[Input { output_reference:seed(),output:ordinary() }], outputs:list.concat(split_genesis_outputs(policy,custody,g),[Output { ..ordinary(),value:assets.from_lovelace(9000000) }]), mint:genesis_mint(policy), fee:1000000, withdrawals:[Pair(Script(specialist),0)], redeemers:[Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),f)], extra_signatories:[payer,opener,owner,authority], validity_range:range(20,30) }
}
fn genesis_run(g: GenesisPlan,t: Transaction) -> Bool {
  let f = SplitGenesisForward { policy,custody,seed:seed(),agreement_hash,manifest_hash:commitment() }
  financial_mint(custody,specialist,seed(),agreement_hash,commitment(),SplitGenesis(g),policy,t) && issuance_dual_split_probe.issuance_dual_split_probe.withdraw(f,Script(specialist),t)
}
fn spend(i: Input, action: SplitSpend, t: Transaction) -> Bool {
  expect InlineDatum(raw) = i.output.datum
  financial_spend(specialist,seed(),agreement_hash,commitment(),Some(raw),action,i.output_reference,t)
}
fn holder(h: ByteArray, n: Int) -> Input { Input { output_reference:ref(n),output:Output { ..ordinary(),reference_script:Some(h) } } }
test accept_split_genesis() { let g = plan() genesis_run(g,genesis_tx(g)) }
test accept_genesis_holders() { let g = plan() let t = genesis_tx(g) genesis_run(g,Transaction { ..t,reference_inputs:[holder(policy,20),holder(specialist,21)] }) }
test accept_issue_three_holders() { let p = ap() let t = tx(p) run(p,Transaction { ..t,reference_inputs:list.concat(t.reference_inputs,[holder(policy,20),holder(custody,21),holder(specialist,22)]) }) }
test reject_duplicate_holder() fail { let p = ap() let t = tx(p) expect True = run(p,Transaction { ..t,reference_inputs:list.concat(t.reference_inputs,[holder(policy,20),holder(policy,21)]) }) }
test reject_genesis_seed_absent() fail { let g = plan() let t = genesis_tx(g) expect True = genesis_run(g,Transaction { ..t,inputs:[Input { output_reference:ref(99),output:ordinary() }] }) }
test reject_genesis_wrong_custody() fail { let g = plan() let t = genesis_tx(g) expect True = genesis_run(g,Transaction { ..t,outputs:list.map(t.outputs,fn(o) { if o.address == address.from_script(custody) { at_custody(policy,o) } else { o } }) }) }
test reject_genesis_wrong_forward_custody() fail {
  let g = plan() let t = genesis_tx(g) let raw: Data = SplitGenesis(g)
  let f: Data = SplitGenesisForward { policy,custody:funder,seed:seed(),agreement_hash,manifest_hash:commitment() }
  expect True = financial_mint(custody,specialist,seed(),agreement_hash,commitment(),SplitGenesis(g),policy,Transaction { ..t,redeemers:[Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),f)] })
}
test reject_genesis_without_issuance() fail { let g = plan() let t = genesis_tx(g) expect True = genesis_run(g,Transaction { ..t,withdrawals:[] }) }
test reject_equal_policy_custody() fail { let g = plan() expect True = financial_mint(policy,specialist,seed(),agreement_hash,commitment(),SplitGenesis(g),policy,genesis_tx(g)) }
test reject_cross_policy_input() fail {
  let p = ap() let t = tx(p) let n = before(p)
  let fake = Input { output_reference:ref(8),output:split_node_output(custody,LifecycleNode { ..n,project_policy:funder }) }
  expect True = run(p,Transaction { ..t,inputs:list.concat(t.inputs,[fake]) })
}
test reject_cross_policy_output() fail {
  let p = np() let t = tx(p) let n = before(p)
  expect True = run(p,Transaction { ..t,outputs:list.concat(t.outputs,[split_node_output(custody,LifecycleNode { ..n,project_policy:funder })]) })
}
test reject_foreign_mint_on_real_input() fail {
  let p = ap() let t = tx(p) expect [i,.._] = t.inputs
  let m: Data = SplitIssue(p) let a: Data = SplitPredecessor
  let f: Data = SplitIssueForward { policy:funder,custody,seed:seed(),agreement_hash,manifest_hash:commitment(),target:p.predecessor }
  expect True = spend(i,SplitPredecessor,Transaction { ..t,redeemers:[Pair(Mint(funder),m),Pair(Spend(i.output_reference),a),Pair(Withdraw(Script(specialist)),f)] })
}
test reject_datum_policy_not_asset() fail {
  let p = ap() let t = tx(p) expect [i,..rest] = t.inputs
  let n = before(p)
  let fake = split_node_output(custody,LifecycleNode { ..n,project_policy:funder })
  let j = Input { ..i, output:Output { ..i.output,datum:fake.datum } }
  expect True = spend(j,SplitPredecessor,Transaction { ..t,inputs:[j,..rest] })
}
fn root_for(g: GenesisPlan, phase: ProjectPhase, version: Int, count: Int) -> Output {
  let r = DualProjectContext { ..g.root,phase,version,live_commitments:count }
  at_custody(custody,owned_root_output(dual_project_output(r),g.root_owner))
}
fn phase_tx(i: Input, action: SplitSpend, next: Output) -> Transaction {
  let raw: Data = action
  Transaction { ..placeholder,inputs:[i,Input { output_reference:ref(90),output:ordinary() }],outputs:[next,Output { ..ordinary(),value:assets.from_lovelace(49000000) }],fee:1000000,extra_signatories:[payer],redeemers:[Pair(Spend(i.output_reference),raw)],validity_range:range(100,110) }
}
fn closing_input() -> Input { Input { output_reference:ref(11),output:root_for(plan(),Closing,1,0) } }
fn terminal_tx(g: GenesisPlan, root: Output) -> Transaction {
  expect [_,a,n,o] = split_genesis_outputs(policy,custody,g)
  let inputs = [Input { output_reference:ref(12),output:root },Input { output_reference:ref(13),output:a },Input { output_reference:ref(14),output:n },Input { output_reference:ref(15),output:o }]
  let raw: Data = SplitExtinguish
  let retire: Data = SplitRetire(policy)
  let payments = [terminal_payment(policy,custody,ref(12),g.root_owner,g.root.technical_deposit),terminal_payment(policy,custody,ref(13),g.agreements.owner,g.agreements.coin),terminal_payment(policy,custody,ref(14),g.needs.owner,g.needs.coin),terminal_payment(policy,custody,ref(15),g.orders.owner,g.orders.coin)]
  Transaction { ..placeholder,inputs:list.concat(inputs,[Input { output_reference:ref(90),output:ordinary() }]),outputs:list.concat(payments,[Output { ..ordinary(),value:assets.from_lovelace(49000000) }]),fee:1000000,mint:empty_burn(policy),extra_signatories:[payer],redeemers:[Pair(Mint(policy),raw),Pair(Spend(ref(12)),retire),Pair(Spend(ref(13)),retire),Pair(Spend(ref(14)),retire),Pair(Spend(ref(15)),retire)],validity_range:range(100,110) }
}
fn end_tx() -> Transaction { let g = plan() terminal_tx(g,root_for(g,Closed,1,0)) }
fn burn(t: Transaction) -> Bool { financial_mint(custody,specialist,seed(),agreement_hash,commitment(),SplitExtinguish,policy,t) }
fn end_run(t: Transaction) -> Bool { burn(t) && list.all(list.filter(t.inputs,fn(i) { i.output.address == address.from_script(custody) }),fn(i) { spend(i,SplitRetire(policy),t) }) }
test accept_objective_begin_closing() { let g = plan() let i = Input { output_reference:ref(10),output:root_out() } let a = SplitBeginClosing(0) spend(i,a,phase_tx(i,a,root_for(g,Closing,1,0))) }
test reject_premature_begin_closing() fail { let g = plan() let i = Input { output_reference:ref(10),output:root_out() } let a = SplitBeginClosing(0) let t = phase_tx(i,a,root_for(g,Closing,1,0)) expect True = spend(i,a,Transaction { ..t,validity_range:range(20,30) }) }
test accept_financial_close() { let i = closing_input() let a = SplitCloseFinancial(0) spend(i,a,phase_tx(i,a,root_for(plan(),Closed,1,0))) }
test reject_live_commitment_close() fail { let g = plan() let old = closing_input() let i = Input { ..old,output:root_for(g,Closing,1,1) } let a = SplitCloseFinancial(0) expect True = spend(i,a,phase_tx(i,a,root_for(g,Closed,1,1))) }
test accept_empty_terminal_without_registered_specialist() { end_run(end_tx()) }
test accept_terminal_holders_only_policy_custody() { let t = end_tx() end_run(Transaction { ..t,reference_inputs:[holder(policy,20),holder(custody,21)] }) }
test accept_complete_empty_lifecycle() {
  let g = plan() let t = genesis_tx(g)
  expect [root,.._] = t.outputs
  let i = Input { output_reference:ref(10),output:root }
  let a = SplitBeginClosing(0) let x = phase_tx(i,a,root_for(g,Closing,1,0))
  expect [r1,.._] = x.outputs
  let j = Input { output_reference:ref(11),output:r1 }
  let b = SplitCloseFinancial(0) let y = phase_tx(j,b,root_for(g,Closed,1,0))
  expect [r2,.._] = y.outputs
  genesis_run(g,t) && spend(i,a,x) && spend(j,b,y) && end_run(terminal_tx(g,r2))
}
test reject_terminal_missing_payment() fail { let t = end_tx() expect [_,..rest] = t.outputs expect True = burn(Transaction { ..t,outputs:rest }) }
test reject_terminal_short_payment() fail { let t = end_tx() expect [o,..rest] = t.outputs expect True = burn(Transaction { ..t,outputs:[Output { ..o,value:assets.from_lovelace(9999999) },..rest] }) }
test reject_terminal_redirect_payment() fail { let t = end_tx() expect [o,..rest] = t.outputs expect True = burn(Transaction { ..t,outputs:[Output { ..o,address:address.from_verification_key(payer) },..rest] }) }
test reject_terminal_duplicate_tag() fail { let t = end_tx() expect [o,.._] = t.outputs expect True = burn(Transaction { ..t,outputs:[o,..t.outputs] }) }
test reject_terminal_nonempty_registry() fail {
  let t = end_tx() expect [r,a,..rest] = t.inputs
  let n = before(ap())
  let j = Input { ..a,output:split_node_output(custody,LifecycleNode { ..n,node:RegistryNode { key:None,next_key:Some(agreement_key()) } }) }
  expect True = burn(Transaction { ..t,inputs:[r,j,..rest] })
}
test reject_terminal_open_root() fail { let t = end_tx() expect [r,..rest] = t.inputs expect True = burn(Transaction { ..t,inputs:[Input { ..r,output:root_out() },..rest] }) }
test reject_terminal_wrong_policy() fail { let t = end_tx() expect [i,.._] = t.inputs expect True = spend(i,SplitRetire(funder),t) }
test reject_terminal_partial_burn() fail { let t = end_tx() expect True = burn(Transaction { ..t,mint:assets.add(t.mint,policy,"PROJECT",1) }) }
test reject_terminal_missing_spend() fail { let t = end_tx() expect [m,_,..tail] = t.redeemers expect True = burn(Transaction { ..t,redeemers:[m,..tail] }) }
test reject_terminal_specialist_dependency() fail { let t = end_tx() expect True = burn(Transaction { ..t,withdrawals:[Pair(Script(specialist),0)] }) }
test reject_terminal_recreation() fail { let t = end_tx() expect [i,.._] = t.inputs expect True = burn(Transaction { ..t,outputs:[i.output,..t.outputs] }) }

test reject_phase_foreign_output() fail {
  let g = plan() let i = Input { output_reference:ref(10),output:root_out() }
  let a = SplitBeginClosing(0) let t = phase_tx(i,a,root_for(g,Closing,1,0))
  let n = before(ap())
  expect True = spend(i,a,Transaction { ..t,outputs:[split_node_output(custody,LifecycleNode { ..n,project_policy:funder }),..t.outputs] })
}
test reject_phase_extra_mint() fail {
  let g = plan() let i = Input { output_reference:ref(10),output:root_out() }
  let a = SplitBeginClosing(0) let t = phase_tx(i,a,root_for(g,Closing,1,0))
  expect True = spend(i,a,Transaction { ..t,mint:assets.from_asset(funder,"FAKE",1) })
}
test reject_terminal_mixed_policy() fail {
  let t = end_tx() expect [r,a,..rest] = t.inputs let n = before(ap())
  let j = Input { ..a,output:split_node_output(custody,LifecycleNode { ..n,project_policy:funder }) }
  expect True = burn(Transaction { ..t,inputs:[r,j,..rest] })
}
test accept_terminal_sponsored_payment() {
  let t = end_tx() expect [o,a,n,z,change] = t.outputs
  end_run(Transaction { ..t,outputs:[Output { ..o,value:assets.from_lovelace(11000000) },a,n,z,Output { ..change,value:assets.from_lovelace(48000000) }] })
}
test reject_genesis_mixed_policy_output() fail {
  let g = plan() let t = genesis_tx(g) let n = before(ap())
  expect True = genesis_run(g,Transaction { ..t,outputs:[split_node_output(custody,LifecycleNode { ..n,project_policy:funder }),..t.outputs] })
}

test reject_phase_version_change() fail {
  let g = plan() let i = Input { output_reference:ref(10),output:root_out() }
  let a = SplitBeginClosing(0)
  expect True = spend(i,a,phase_tx(i,a,root_for(g,Closing,2,0)))
}
test accept_closing_at_maximum_context_version() {
  let g = plan() let v = 18446744073709551615
  let i = Input { output_reference:ref(10),output:root_for(g,Open,v,0) }
  let a = SplitBeginClosing(0)
  spend(i,a,phase_tx(i,a,root_for(g,Closing,v,0)))
}

const finance_settlement = #"12121212121212121212121212121212121212121212121212121212"
const finance_maintenance = #"13131313131313131313131313131313131313131313131313131313"
fn financial_mint(c: ByteArray, i: ByteArray, sd: OutputReference, ag: ByteArray, mh: ByteArray, a: SplitMint, p: ByteArray, t: Transaction) -> Bool {
  let raw: Data = a
  expect action: FinanceMint = raw
  identity_dual_financial_probe.identity_dual_financial_probe.mint(c,i,finance_settlement,finance_maintenance,sd,ag,mh,action,p,t)
}
fn financial_spend(i: ByteArray, sd: OutputReference, ag: ByteArray, mh: ByteArray, datum: Option<Data>, a: SplitSpend, r: OutputReference, t: Transaction) -> Bool {
  let raw: Data = a
  expect action: FinanceSpend = raw
  custody_dual_financial_probe.custody_dual_financial_probe.spend(i,finance_settlement,finance_maintenance,sd,ag,mh,datum,action,r,t)
}
