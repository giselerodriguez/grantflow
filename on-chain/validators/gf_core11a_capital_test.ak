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
use grantflow/types.{Open, AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_agreement.{DualAgreement, DualAgreementIdentity, DualAgreementTerms}
use grantflow/dual_valuation.{DualNeed, DualNeedIdentity, NeedValuation, FullRequired}
use grantflow/dual_authorization.{AuthorizedNeed, NeedAuthorization}
use grantflow/dual_settlement.{AgreementPosition}
use grantflow/dual_custody.{DualAgreementDatum, DualNeedDatum, dual_financial_output, dual_agreement_token_name, dual_need_token_name}
use grantflow/dual_ownership.{owned_root_output, owned_financial_output}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/dual_lifecycle_issue.{IssuePlan, IssueAgreement, IssueNeed}
use grantflow/dual_split_identity.{SplitGenesisForward, SplitIssueForward, split_node_output, split_genesis_outputs, at_custody}
use grantflow/core11a_capital_link.{CapitalSpend, CapitalGenesis, CapitalIssue, CapitalPredecessor, CapitalCreate, CapitalRoot, CapitalExpand, CapitalForward, Creation, Expansion}
use grantflow/core11a_capital.{CapitalState, state_output, token_name}
use core11a_capital_probe
use core11a_policy_probe
use core11a_custody_probe
use issuance_dual_split_probe
const capital_hash = #"77777777777777777777777777777777777777777777777777777777"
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
 GenesisPlan { manifest: manifest(), root: DualProjectContext { project_policy: policy, phase: Open, version: 1, agreement_hash, live_commitments: 0, currency: "ARS", quantum: 10, p: 3, q: 5, rate_version: 1, rate_evidence: agreement_hash, order_authority: authority, authority_evidence: agreement_hash, rules_evidence: agreement_hash, project_window: w, rate_window: w, authority_window: w, rules_window: w, technical_deposit: 10000000 }, root_owner: owner, agreements: GenesisDeposit { coin: 10000000, owner: opener }, needs: GenesisDeposit { coin: 10000000, owner: opener }, orders: GenesisDeposit { coin: 10000000, owner } }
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
 AgreementPosition { state: DualAgreement { identity: DualAgreementIdentity { project_policy: policy, agreement_id: agreement_key(), funder }, terms: DualAgreementTerms { version: 1, evidence_hash: agreement_hash, valid_from: 0, valid_until: 100 }, budget: AgreementBudget { total_limit: 100, spent: 0, categories: [CategoryBudget { category: "X", limit: 100, spent: 0 }], needs: [NeedBudget { obligation_key: need_key(), category: "X", limit: 100, spent: 0 }] } }, technical_deposit: 10000000 }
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
 let raw: Data = CapitalIssue(p)
 let spend: Data = CapitalPredecessor
 let f: Data = forward(p)
 let next = LifecycleNode { ..prev, node: RegistryNode { key: prev.node.key, next_key: Some(key) }, technical_deposit: prev.technical_deposit + p.predecessor_increase }
 let inserted = LifecycleNode { project_policy: policy, kind: prev.kind, node: RegistryNode { key: Some(key), next_key: prev.node.next_key }, technical_deposit: p.node_deposit.coin, deposit_owner: p.node_deposit.owner }
 Transaction { ..placeholder, inputs: [Input { output_reference: p.predecessor, output: split_node_output(custody,prev) },Input { output_reference: ref(2), output: ordinary() }], reference_inputs: [Input { output_reference: ref(3), output: root_out() }], outputs: [split_node_output(custody,next),split_node_output(custody,inserted),at_custody(custody,owned_financial_output(dual_financial_output(policy,financial),p.financial_owner)),Output { ..ordinary(), value: assets.from_lovelace(29000000-p.predecessor_increase) }], fee: 1000000, mint: assets.from_asset(policy,node_token,1) |> assets.add(policy,token,1), extra_signatories: [payer,owner,new_owner,authority,funder,valuer,authz], redeemers: [Pair(Mint(policy),raw),Pair(Spend(p.predecessor),spend),Pair(Withdraw(Script(specialist)),f)], withdrawals: [Pair(Script(specialist),0)], validity_range: range(0,1) }
}
fn tx(p: IssuePlan) -> Transaction { tx_with(p,before(p)) }
fn run(p: IssuePlan,t: Transaction) -> Bool {
 expect [i] = list.filter(t.inputs,fn(i) { i.output_reference == p.predecessor })
 expect InlineDatum(raw) = i.output.datum
 core11a_policy_probe.core11a_policy_probe.mint(custody,specialist,capital_hash,seed(),agreement_hash,commitment(),CapitalIssue(p),policy,t) &&
 core11a_custody_probe.core11a_custody_probe.spend(specialist,capital_hash,seed(),agreement_hash,commitment(),Some(raw),CapitalPredecessor,p.predecessor,t) &&
 issuance_dual_split_probe.issuance_dual_split_probe.withdraw(forward(p),Script(specialist),t)
}
fn genesis_tx(g: GenesisPlan) -> Transaction {
  let raw: Data = CapitalGenesis(g)
  let f: Data = SplitGenesisForward { policy,custody,seed:seed(),agreement_hash,manifest_hash:commitment() }
  Transaction { ..placeholder, inputs:[Input { output_reference:seed(),output:ordinary() }], outputs:list.concat(split_genesis_outputs(policy,custody,g),[Output { ..ordinary(),value:assets.from_lovelace(9000000) }]), mint:genesis_mint(policy), fee:1000000, withdrawals:[Pair(Script(specialist),0)], redeemers:[Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),f)], extra_signatories:[payer,opener,owner,authority], validity_range:range(0,1) }
}
fn genesis_run(g: GenesisPlan,t: Transaction) -> Bool {
  let f = SplitGenesisForward { policy,custody,seed:seed(),agreement_hash,manifest_hash:commitment() }
  core11a_policy_probe.core11a_policy_probe.mint(custody,specialist,capital_hash,seed(),agreement_hash,commitment(),CapitalGenesis(g),policy,t) && issuance_dual_split_probe.issuance_dual_split_probe.withdraw(f,Script(specialist),t)
}

// Prefix fixture: actual handlers, synthetic Transaction contexts, not ledger phase 1.
fn cash(key: ByteArray, coin: Int) -> Output { Output { address:address.from_verification_key(key), value:assets.from_lovelace(coin), datum:NoDatum, reference_script:None } }
fn funding(ref_index: Int,key: ByteArray,coin: Int) -> Input { Input { output_reference:ref(ref_index),output:cash(key,coin) } }
fn cp() -> Creation {
 Creation { root:ref(10),agreement:ref(11),commitment_seed:ref(12),agreement_id:agreement_key(),agreement_version:1,agreement_evidence:agreement_hash,funder,refund_owner:valuer,technical_owner:new_owner,fee_payer:payer,principal:10,technical_deposit:5000000,window:TimeWindow { valid_from:0,valid_until:30 } }
}
fn cf(target: OutputReference,kind: Int) -> CapitalForward { CapitalForward { policy,custody,issuance:specialist,seed:seed(),agreement_hash,manifest_hash:commitment(),target,kind } }
fn initial(p: Creation) -> CapitalState { CapitalState { project_policy:policy,seed:p.commitment_seed,agreement_id:p.agreement_id,funder:p.funder,refund_owner:p.refund_owner,technical_owner:p.technical_owner,version:1,contributed:p.principal,disbursed:0,refunded:0,balance:p.principal,recognized:0,technical_deposit:p.technical_deposit,window:p.window } }
fn creation_tx(p: Creation) -> Transaction {
 let g = plan()
 let m: Data = CapitalCreate(p)
 let s: Data = CapitalRoot(policy)
 let f: Data = cf(p.root,0)
 let r = root_out()
 let successor = at_custody(custody,owned_root_output(dual_project_output(DualProjectContext { ..g.root,live_commitments:1 }),owner))
 let a = at_custody(custody,owned_financial_output(dual_financial_output(policy,DualAgreementDatum { agreement:agreement() }),owner))
 Transaction { ..placeholder,
  inputs:[Input { output_reference:p.root,output:r },Input { output_reference:p.commitment_seed,output:cash(p.funder,10000000) },funding(13,p.technical_owner,10000000),funding(14,p.fee_payer,10000000)],
  reference_inputs:[Input { output_reference:p.agreement,output:a }],
  outputs:[successor,state_output(custody,initial(p)),cash(p.funder,10000000-p.principal),cash(p.technical_owner,10000000-p.technical_deposit),cash(p.fee_payer,9000000)],
  mint:assets.from_asset(policy,token_name(p.commitment_seed),1), fee:1000000, extra_signatories:[p.funder,p.technical_owner,p.fee_payer],
  redeemers:[Pair(Mint(policy),m),Pair(Spend(p.root),s),Pair(Withdraw(Script(capital_hash)),f)], withdrawals:[Pair(Script(capital_hash),0)],validity_range:range(0,1),
 }
}
fn mint_cap(p: Creation,t: Transaction) -> Bool { core11a_policy_probe.core11a_policy_probe.mint(custody,specialist,capital_hash,seed(),agreement_hash,commitment(),CapitalCreate(p),policy,t) }
fn spend_cap(i: Input, a: CapitalSpend,t: Transaction) -> Bool {
 expect InlineDatum(raw) = i.output.datum
 core11a_custody_probe.core11a_custody_probe.spend(specialist,capital_hash,seed(),agreement_hash,commitment(),Some(raw),a,i.output_reference,t)
}
fn run_create(p: Creation,t: Transaction) -> Bool {
 expect [i] = list.filter(t.inputs,fn(x) { x.output_reference == p.root })
 mint_cap(p,t) && spend_cap(i,CapitalRoot(policy),t) && core11a_capital_probe.core11a_capital_probe.withdraw(cf(p.root,0),Script(capital_hash),t)
}
fn ep() -> Expansion { Expansion { root:ref(20),agreement:ref(11),agreement_version:1,agreement_evidence:agreement_hash,expected_version:1,principal:10,technical_increase:0,fee_payer:payer } }
fn expansion_tx(p: Expansion,c: CapitalState,first: Transaction) -> Transaction {
 expect [r,_,.._] = first.outputs
 expect [a] = first.reference_inputs
 let target = ref(21)
 let s: Data = CapitalExpand(policy,p)
 let f: Data = cf(target,1)
 let n = CapitalState { ..c,version:c.version+1,contributed:c.contributed+p.principal,balance:c.balance+p.principal,technical_deposit:c.technical_deposit+p.technical_increase }
 Transaction { ..placeholder,
  inputs:[Input { output_reference:target,output:state_output(custody,c) },funding(22,c.funder,10000000),funding(23,p.fee_payer,10000000)],
  reference_inputs:[Input { output_reference:p.root,output:r },a],outputs:[state_output(custody,n),cash(c.funder,10000000-p.principal),cash(p.fee_payer,9000000)],
  mint:assets.zero,fee:1000000,extra_signatories:[c.funder,p.fee_payer],redeemers:[Pair(Spend(target),s),Pair(Withdraw(Script(capital_hash)),f)],withdrawals:[Pair(Script(capital_hash),0)],validity_range:range(1,2),
 }
}
fn expansion(p: Expansion) -> Transaction { let c = cp() expansion_tx(p,initial(c),creation_tx(c)) }
fn run_expand(p: Expansion,t: Transaction) -> Bool {
 expect [i] = list.filter(t.inputs,fn(x) { x.output_reference == ref(21) })
 spend_cap(i,CapitalExpand(policy,p),t) && core11a_capital_probe.core11a_capital_probe.withdraw(cf(ref(21),1),Script(capital_hash),t)
}
test accept_genesis_new_policy() { let g = plan() genesis_run(g,genesis_tx(g)) }
test accept_issue_new_policy() { let p = ap() run(p,tx(p)) }
test accept_need_new_policy() { let p = np() run(p,tx(p)) }
test accept_create_expand_prefix() {
 let g = plan()
 let a = ap()
 let p = cp()
 let t = creation_tx(p)
 let q = ep()
 let u = expansion(q)
 let gt = genesis_tx(g)
 let at = tx(a)
 expect [r0,.._] = gt.outputs
 expect [_,_,a0,.._] = at.outputs
 expect [ri,.._] = t.inputs
 expect [ai] = t.reference_inputs
 expect [_,before,.._] = t.outputs
 expect [ci,.._] = u.inputs
 expect [after,.._] = u.outputs
 expect InlineDatum(raw) = after.datum
 expect c: CapitalState = raw
 genesis_run(g,genesis_tx(g)) && run(a,tx(a)) && run_create(p,t) && run_expand(q,u) && ri.output == r0 && ai.output == a0 && ci.output == before && c.contributed == 20 && c.balance == 20 && c.version == 2 && c.refund_owner == valuer && c.technical_owner == new_owner && token_name(c.seed) == token_name(p.commitment_seed)
}
test accept_expand_no_sponsor_veto() { let p = ep() run_expand(p,expansion(p)) }
test accept_create_reordered_outputs() { let p = cp() let t = creation_tx(p) run_create(p,Transaction { ..t,outputs:list.reverse(t.outputs) }) }
test reject_missing_capital_withdraw() fail { let p = cp() let t = creation_tx(p) expect True = run_create(p,Transaction { ..t,withdrawals:[] }) }
test reject_stale_agreement() fail { let x = cp() let p = Creation { ..x,agreement_version:2 } expect True = run_create(p,creation_tx(p)) }
test reject_missing_seed() fail { let p = cp() let t = creation_tx(p) expect [r,i,..rest] = t.inputs expect True = run_create(p,Transaction { ..t,inputs:[r,Input { ..i,output_reference:ref(99) },..rest] }) }
test reject_technical_owner_without_consent() fail { let p = cp() let t = creation_tx(p) expect True = run_create(p,Transaction { ..t,extra_signatories:[funder,payer] }) }
test reject_funder_debit_substituted_by_sponsor() fail { let p = cp() let t = creation_tx(p) expect [r,c,_,.._] = t.outputs expect True = run_create(p,Transaction { ..t,outputs:[r,c,cash(funder,10000000),cash(new_owner,4999990),cash(payer,9000000)] }) }
test reject_wrong_refund_owner() fail { let p = cp() let t = creation_tx(p) let c = initial(p) expect [r,_,..rest] = t.outputs expect True = run_create(p,Transaction { ..t,outputs:[r,state_output(custody,CapitalState { ..c,refund_owner:funder }),..rest] }) }
test reject_duplicate_commitment_output() fail { let p = cp() let t = creation_tx(p) expect [_,c,.._] = t.outputs expect True = run_create(p,Transaction { ..t,outputs:[c,..t.outputs] }) }
test reject_expand_mint() fail { let p = ep() let t = expansion(p) expect True = run_expand(p,Transaction { ..t,mint:assets.from_asset(policy,"EXTRA",1) }) }
test reject_expand_stale_version() fail { let q = ep() let p = Expansion { ..q,expected_version:2 } expect True = run_expand(p,expansion(p)) }
test reject_expand_expired() fail { let p = ep() let t = expansion(p) expect True = run_expand(p,Transaction { ..t,validity_range:range(29,31) }) }
test reject_expand_missing_root() fail { let p = ep() let t = expansion(p) expect [_,a] = t.reference_inputs expect True = run_expand(p,Transaction { ..t,reference_inputs:[a] }) }
test reject_expand_changed_refund() fail { let p = ep() let t = expansion(p) expect [o,..rest] = t.outputs expect InlineDatum(raw) = o.datum expect c: CapitalState = raw expect True = run_expand(p,Transaction { ..t,outputs:[state_output(custody,CapitalState { ..c,refund_owner:funder }),..rest] }) }
test reject_expand_new_nft() fail { let p = ep() let t = expansion(p) expect [o,..rest] = t.outputs expect InlineDatum(raw) = o.datum expect c: CapitalState = raw expect True = run_expand(p,Transaction { ..t,outputs:[state_output(custody,CapitalState { ..c,seed:ref(99) }),..rest] }) }
test reject_expand_duplicate_input() fail { let p = ep() let t = expansion(p) expect [_,i,.._] = t.inputs expect True = run_expand(p,Transaction { ..t,inputs:[i,..t.inputs] }) }
test reject_expand_reset_history() fail { let p = ep() let c = initial(cp()) let paid = CapitalState { ..c,disbursed:5,balance:5,recognized:30 } let t = expansion_tx(p,paid,creation_tx(cp())) expect [o,..rest] = t.outputs expect InlineDatum(raw) = o.datum expect n: CapitalState = raw expect True = run_expand(p,Transaction { ..t,outputs:[state_output(custody,CapitalState { ..n,disbursed:0,balance:20,recognized:0 }),..rest] }) }
test accept_expand_preserves_paid_history_synthetic() {
 let p = ep()
 let c = initial(cp())
 let paid = CapitalState { ..c,disbursed:5,balance:5,recognized:30 }
 let t = expansion_tx(p,paid,creation_tx(cp()))
 run_expand(p,t)
}
test accept_create_all_payers_same_key() {
 let c = cp()
 let p = Creation { ..c,technical_owner:funder,fee_payer:funder }
 let t = creation_tx(p)
 run_create(p,Transaction { ..t,extra_signatories:[funder] })
}
test reject_expand_technical_debit_unfunded() fail {
 let q = ep()
 let p = Expansion { ..q,technical_increase:1000000 }
 expect True = run_expand(p,expansion(p))
}
test accept_expand_technical_debit_funded() {
 let q = ep()
 let p = Expansion { ..q,technical_increase:1000000 }
 let t = expansion(p)
 run_expand(p,Transaction { ..t,inputs:[funding(24,new_owner,5000000),..t.inputs],outputs:[cash(new_owner,4000000),..t.outputs],extra_signatories:[new_owner,..t.extra_signatories] })
}
