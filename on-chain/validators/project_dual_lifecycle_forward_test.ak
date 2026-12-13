use aiken/collection/list
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, NoDatum, InlineDatum, Mint, Withdraw, placeholder}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, lifecycle_manifest_hash, dual_needs_token}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit, LifecycleGenesis, LifecycleRecordOrder, genesis_outputs, genesis_mint}
use grantflow/dual_order_io.{DualProjectContext}
use grantflow/dual_time.{TimeWindow}
use grantflow/types.{Open, Closing}
use grantflow/dual_lifecycle_forward.{LifecycleForward, ForwardGenesis, ForwardMaintenance, require_genesis_forward, validate_lifecycle_withdraw}
use grantflow/dual_maintenance_forward.{MaintenanceForward}
use cardano/address.{Script}
use project_dual_lifecycle_forward_probe
use maintenance_dual_lifecycle_probe
const settlement = #"99999999999999999999999999999999999999999999999999999999"
const specialist = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffff"
const policy = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const opener = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const payer = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const owner = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
const authority = #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
const agreement_hash = #"5555555555555555555555555555555555555555555555555555555555555555"
fn seed() -> OutputReference { OutputReference { transaction_id: #"0000000000000000000000000000000000000000000000000000000000000064", output_index: 0 } }
fn other() -> OutputReference { OutputReference { ..seed(), output_index: 1 } }
fn manifest() -> LifecycleManifest {
 LifecycleManifest { version: 1, seed: seed(), agreement_hash, opener, agreement_issuer: authority, need_issuer: authority, agreement_reviser: authority, authorization_authority: authority, rate_authority: authority, early_closer: None }
}
fn commitment() -> ByteArray { expect Some(h) = lifecycle_manifest_hash(manifest()) h }
fn plan() -> GenesisPlan {
 let w = TimeWindow { valid_from: 0, valid_until: 100 }
 GenesisPlan { manifest: manifest(), root: DualProjectContext { project_policy: policy, phase: Open, version: 1, agreement_hash, live_commitments: 0, currency: "USD", quantum: 10, p: 7, q: 10, rate_version: 1, rate_evidence: agreement_hash, order_authority: authority, authority_evidence: agreement_hash, rules_evidence: agreement_hash, project_window: w, rate_window: w, authority_window: w, rules_window: w, technical_deposit: 10000000 }, root_owner: owner, agreements: GenesisDeposit { coin: 10000000, owner }, needs: GenesisDeposit { coin: 10000000, owner }, orders: GenesisDeposit { coin: 10000000, owner } }
}
fn ordinary() -> Output { Output { address: address.from_verification_key(payer), value: assets.from_lovelace(50000000), datum: NoDatum, reference_script: None } }
fn range(lo: Int, hi: Int) -> Interval { Interval { lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: True }, upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: False } } }
fn forward() -> LifecycleForward { ForwardGenesis { policy, seed: seed(), agreement_hash, manifest_hash: commitment() } }
fn tx(p: GenesisPlan) -> Transaction {
 let raw: Data = LifecycleGenesis(p)
 let f: Data = forward()
 Transaction { ..placeholder, inputs: [Input { output_reference: seed(), output: ordinary() }], outputs: list.concat(genesis_outputs(policy,p), [Output { ..ordinary(), value: assets.from_lovelace(9000000) }]), fee: 1000000, mint: genesis_mint(policy), extra_signatories: [opener,payer,owner,authority], redeemers: [Pair(Mint(policy),raw), Pair(Withdraw(Script(specialist)),f)], withdrawals: [Pair(Script(specialist),0)], validity_range: range(20,30) }
}
fn run(p: GenesisPlan, t: Transaction) -> Bool {
 project_dual_lifecycle_forward_probe.project_dual_lifecycle_forward_probe.mint(seed(),agreement_hash,settlement,specialist,commitment(),LifecycleGenesis(p),policy,t) &&
 maintenance_dual_lifecycle_probe.maintenance_dual_lifecycle_probe.withdraw(forward(),Script(specialist),t)
}
fn run_plan(p: GenesisPlan) -> Bool { run(p,tx(p)) }
test accept_genesis() { run_plan(plan()) }
test accept_reordered_outputs() { let p = plan() let t = tx(p) run(p,Transaction { ..t, outputs: list.reverse(t.outputs) }) }
fn case_missing_seed() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, inputs: [Input { output_reference: other(), output: ordinary() }] }) }
test reject_missing_seed() fail { expect True = case_missing_seed() }
fn case_duplicate_seed() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, inputs: list.concat(t.inputs,t.inputs) }) }
test reject_duplicate_seed() fail { expect True = case_duplicate_seed() }
fn case_missing_opener() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, extra_signatories: [payer,owner,authority] }) }
test reject_missing_opener() fail { expect True = case_missing_opener() }
fn case_missing_payer() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, extra_signatories: [opener,owner,authority] }) }
test reject_missing_payer() fail { expect True = case_missing_payer() }
fn case_missing_owner() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, extra_signatories: [opener,payer,authority] }) }
test reject_missing_owner() fail { expect True = case_missing_owner() }
fn case_missing_order_authority() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, extra_signatories: [opener,payer,owner] }) }
test reject_missing_order_authority() fail { expect True = case_missing_order_authority() }
fn case_manifest_substitution() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, manifest: LifecycleManifest { ..p.manifest, opener: payer } }) }
test reject_manifest_substitution() fail { expect True = case_manifest_substitution() }
fn case_wrong_manifest_hash() -> Bool { let p = plan() let raw: Data = LifecycleGenesis(p) require_genesis_forward(specialist,policy,seed(),agreement_hash,agreement_hash,raw,tx(p)) }
test reject_wrong_manifest_hash() fail { expect True = case_wrong_manifest_hash() }
fn case_wrong_policy() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, project_policy: payer } }) }
test reject_wrong_policy() fail { expect True = case_wrong_policy() }
fn case_wrong_agreement() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, agreement_hash: seed().transaction_id } }) }
test reject_wrong_agreement() fail { expect True = case_wrong_agreement() }
fn case_nonzero_counter() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, live_commitments: 1 } }) }
test reject_nonzero_counter() fail { expect True = case_nonzero_counter() }
fn case_wrong_phase() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, phase: Closing } }) }
test reject_wrong_phase() fail { expect True = case_wrong_phase() }
fn case_wrong_version() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, version: 2 } }) }
test reject_wrong_version() fail { expect True = case_wrong_version() }
fn case_wrong_rate_version() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, rate_version: 2 } }) }
test reject_wrong_rate_version() fail { expect True = case_wrong_rate_version() }
fn case_invalid_rate() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, q: 3 } }) }
test reject_invalid_rate() fail { expect True = case_invalid_rate() }
fn case_outside_window() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, validity_range: range(90,110) }) }
test reject_outside_window() fail { expect True = case_outside_window() }
fn case_invalid_rate_window() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, root: DualProjectContext { ..p.root, rate_window: TimeWindow { valid_from: 20, valid_until: 20 } } }) }
test reject_invalid_rate_window() fail { expect True = case_invalid_rate_window() }
fn case_wrong_mint() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, mint: assets.add(t.mint,policy,dual_needs_token,1) }) }
test reject_wrong_mint() fail { expect True = case_wrong_mint() }
fn case_foreign_mint() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, mint: assets.add(t.mint,payer,"X",1) }) }
test reject_foreign_mint() fail { expect True = case_foreign_mint() }
fn case_missing_output() -> Bool { let p = plan() let t = tx(p) expect [_, ..rest] = t.outputs run(p,Transaction { ..t, outputs: rest }) }
test reject_missing_output() fail { expect True = case_missing_output() }
fn case_extra_output() -> Bool { let p = plan() let t = tx(p) expect [first, .._] = t.outputs run(p,Transaction { ..t, outputs: [first, ..t.outputs] }) }
test reject_extra_output() fail { expect True = case_extra_output() }
fn case_redirect_output() -> Bool { let p = plan() let t = tx(p) expect [first, ..rest] = t.outputs run(p,Transaction { ..t, outputs: [Output { ..first, address: address.from_verification_key(owner) }, ..rest] }) }
test reject_redirect_output() fail { expect True = case_redirect_output() }
fn case_datum_altered() -> Bool { let p = plan() let t = tx(p) expect [first, ..rest] = t.outputs let raw: Data = 0 run(p,Transaction { ..t, outputs: [Output { ..first, datum: InlineDatum(raw) }, ..rest] }) }
test reject_datum_altered() fail { expect True = case_datum_altered() }
fn case_zero_deposit() -> Bool { let p = plan() run_plan(GenesisPlan { ..p, needs: GenesisDeposit { coin: 0, owner } }) }
test reject_zero_deposit() fail { expect True = case_zero_deposit() }
fn case_wrong_redeemer() -> Bool { let p = plan() let t = tx(p) let raw: Data = LifecycleRecordOrder(seed()) run(p,Transaction { ..t, redeemers: [Pair(Mint(policy),raw)] }) }
test reject_wrong_redeemer() fail { expect True = case_wrong_redeemer() }
fn case_extra_reference() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, reference_inputs: [Input { output_reference: other(), output: ordinary() }] }) }
test reject_extra_reference() fail { expect True = case_extra_reference() }
fn case_script_seed() -> Bool { let p = plan() let t = tx(p) run(p,Transaction { ..t, inputs: [Input { output_reference: seed(), output: Output { ..ordinary(), address: address.from_script(policy) } }] }) }
test reject_script_seed() fail { expect True = case_script_seed() }
fn case_asset_seed() -> Bool { let p = plan() let t = tx(p) let o = ordinary() run(p,Transaction { ..t, inputs: [Input { output_reference: seed(), output: Output { ..o, value: assets.add(o.value,policy,"X",1) } }] }) }
test reject_asset_seed() fail { expect True = case_asset_seed() }

// Composición real: ninguna proyección de campos.
fn holder(index: Int, hash: ByteArray) -> Input {
 Input { output_reference: OutputReference { ..seed(), output_index: index }, output: Output { ..ordinary(), reference_script: Some(hash) } }
}
test accept_both_holders() { let p = plan() let t = tx(p) run(p,Transaction { ..t, reference_inputs: [holder(1,policy),holder(2,specialist)] }) }
test accept_core_holder() { let p = plan() let t = tx(p) run(p,Transaction { ..t, reference_inputs: [holder(1,policy)] }) }
test accept_specialist_holder() { let p = plan() let t = tx(p) run(p,Transaction { ..t, reference_inputs: [holder(1,specialist)] }) }
test accept_reordered_purposes() { let p = plan() let t = tx(p) run(p,Transaction { ..t, redeemers: list.reverse(t.redeemers) }) }
test accept_legacy_forward_abi() {
 let old: Data = MaintenanceForward { policy, target: seed(), agreement_hash }
 let updated: Data = ForwardMaintenance { policy, target: seed(), agreement_hash }
 old == updated
}
test reject_missing_withdrawal() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [] }) }
test reject_nonzero_withdrawal() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [Pair(Script(specialist),1)] }) }
test reject_wrong_specialist() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [Pair(Script(owner),0)] }) }
test reject_extra_withdrawal() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, withdrawals: [Pair(Script(owner),0),..t.withdrawals] }) }
test reject_extra_redeemer() fail { let p = plan() let t = tx(p) let raw: Data = 0 expect True = run(p,Transaction { ..t, redeemers: [Pair(Mint(owner),raw),..t.redeemers] }) }
test reject_duplicate_redeemer() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, redeemers: list.concat(t.redeemers,t.redeemers) }) }
fn with_forward(p: GenesisPlan, f: LifecycleForward) -> Transaction {
 let t = tx(p)
 let raw: Data = LifecycleGenesis(p)
 let data: Data = f
 Transaction { ..t, redeemers: [Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),data)] }
}
test reject_forward_cross_policy() fail { let p = plan() let f = ForwardGenesis { policy: owner, seed: seed(), agreement_hash, manifest_hash: commitment() } expect True = run(p,with_forward(p,f)) }
test reject_forward_cross_seed() fail { let p = plan() let f = ForwardGenesis { policy, seed: other(), agreement_hash, manifest_hash: commitment() } expect True = run(p,with_forward(p,f)) }
test reject_forward_cross_agreement() fail { let p = plan() let f = ForwardGenesis { policy, seed: seed(), agreement_hash: commitment(), manifest_hash: commitment() } expect True = run(p,with_forward(p,f)) }
test reject_forward_cross_manifest() fail { let p = plan() let f = ForwardGenesis { policy, seed: seed(), agreement_hash, manifest_hash: agreement_hash } expect True = run(p,with_forward(p,f)) }
test reject_forward_legacy_action() fail { let p = plan() let f = ForwardMaintenance { policy, target: seed(), agreement_hash } expect True = run(p,with_forward(p,f)) }
test reject_duplicate_holder_script() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, reference_inputs: [holder(1,policy),holder(2,policy)] }) }
test reject_duplicate_holder_ref() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, reference_inputs: [holder(1,policy),holder(1,specialist)] }) }
test reject_holder_consumed() fail { let p = plan() let t = tx(p) expect True = run(p,Transaction { ..t, reference_inputs: [holder(0,policy)] }) }
test reject_holder_protected() fail { let p = plan() let t = tx(p) let h = holder(1,policy) expect True = run(p,Transaction { ..t, reference_inputs: [Input { ..h, output: Output { ..h.output, address: address.from_script(policy) } }] }) }
test reject_specialist_without_mint() fail { let p = plan() let t = tx(p) expect True = validate_lifecycle_withdraw(forward(),Script(specialist),Transaction { ..t, redeemers: [] }) }
test reject_specialist_wrong_mint_action() fail { let p = plan() let t = tx(p) let raw: Data = LifecycleRecordOrder(seed()) let f: Data = forward() expect True = validate_lifecycle_withdraw(forward(),Script(specialist),Transaction { ..t, redeemers: [Pair(Mint(policy),raw),Pair(Withdraw(Script(specialist)),f)] }) }
test reject_specialist_wrong_forward() fail { let p = plan() let f = ForwardGenesis { policy, seed: seed(), agreement_hash, manifest_hash: agreement_hash } expect True = validate_lifecycle_withdraw(f,Script(specialist),with_forward(p,f)) }
test reject_specialist_wrong_account() fail { let p = plan() expect True = validate_lifecycle_withdraw(forward(),Script(owner),tx(p)) }
test reject_specialist_self_delegation() fail { let p = plan() let raw: Data = LifecycleGenesis(p) expect True = require_genesis_forward(policy,policy,seed(),agreement_hash,commitment(),raw,tx(p)) }

test reject_core_equal_specialists() fail {
 let p = plan()
 expect True = project_dual_lifecycle_forward_probe.project_dual_lifecycle_forward_probe.mint(seed(),agreement_hash,specialist,specialist,commitment(),LifecycleGenesis(p),policy,tx(p))
}
test reject_core_equal_policy() fail {
 let p = plan()
 expect True = project_dual_lifecycle_forward_probe.project_dual_lifecycle_forward_probe.mint(seed(),agreement_hash,policy,specialist,commitment(),LifecycleGenesis(p),policy,tx(p))
}
