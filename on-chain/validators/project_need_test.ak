use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder}
use grantflow/identity.{need_token_name, obligation_key, registry_node_token_name}
use grantflow/need.{initial_need}
use grantflow/obligation_registry.{RegistryNode, empty_registry}
use grantflow/registry_state.{RegistryState, node_token_name}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy, test_seed}
use grantflow/types.{Closing, InsertRegistryNode, NeedState, NeedTerms, ProjectState, RegisterNeed}
use project

const predecessor_ref = OutputReference {
  transaction_id: #"7777777777777777777777777777777777777777777777777777777777777777",
  output_index: 0,
}
const root_ref = OutputReference {
  transaction_id: #"8888888888888888888888888888888888888888888888888888888888888888",
  output_index: 0,
}
const funding_ref = OutputReference {
  transaction_id: #"9999999999999999999999999999999999999999999999999999999999999999",
  output_index: 0,
}
const recipient = #"55555555555555555555555555555555555555555555555555555555"
const low_key = #"0000000000000000000000000000000000000000000000000000000000000000"
const high_key = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"

fn terms() -> NeedTerms {
  NeedTerms {
    authority_namespace: "UNIVERSITY",
    obligation_reference: "OC-00482",
    category: "EQUIPMENT",
    approved_amount: 100_000_000,
    recipient,
    evidence_hash: test_agreement,
    registry_deposit: test_deposit,
    technical_deposit: test_deposit,
  }
}

fn key_of(t: NeedTerms) -> ByteArray {
  obligation_key(t.authority_namespace, t.obligation_reference)
}

fn registry_output(node: RegistryNode, deposit: Int) -> Output {
  let datum: Data = RegistryState { project_policy: test_policy, node, technical_deposit: deposit }
  Output {
    address: address.from_script(test_policy),
    value: assets.from_lovelace(deposit) |> assets.add(test_policy, node_token_name(node), 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn predecessor_input(node: RegistryNode) -> Input {
  Input { output_reference: predecessor_ref, output: registry_output(node, test_deposit) }
}

fn next_predecessor(node: RegistryNode, t: NeedTerms) -> Output {
  registry_output(RegistryNode { key: node.key, next_key: Some(key_of(t)) }, test_deposit)
}

fn new_node(node: RegistryNode, t: NeedTerms) -> Output {
  registry_output(RegistryNode { key: Some(key_of(t)), next_key: node.next_key }, t.registry_deposit)
}

fn new_need(t: NeedTerms) -> Output {
  let key = key_of(t)
  let datum: Data = initial_need(test_policy, key, t)
  Output {
    address: address.from_script(test_policy),
    value: assets.from_lovelace(t.technical_deposit) |> assets.add(test_policy, need_token_name(key), 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

// Contexto sintético: aporta los dos depósitos nuevos. No simula fees ni
// verifica las reglas completas del ledger; solo los predicados de script.
fn registration_tx(node: RegistryNode, t: NeedTerms) -> Transaction {
  let key = key_of(t)
  Transaction {
    ..placeholder,
    inputs: [
      predecessor_input(node),
      Input {
        output_reference: funding_ref,
        output: Output {
          address: address.from_verification_key(test_opener),
          value: assets.from_lovelace(t.registry_deposit + t.technical_deposit),
          datum: NoDatum,
          reference_script: None,
        },
      },
    ],
    reference_inputs: [Input { output_reference: root_ref, output: root_output() }],
    extra_signatories: [test_opener],
    mint: assets.from_asset(test_policy, registry_node_token_name(key), 1)
      |> assets.add(test_policy, need_token_name(key), 1),
    outputs: [next_predecessor(node, t), new_node(node, t), new_need(t)],
  }
}

fn run_mint(tx: Transaction, t: NeedTerms) -> Bool {
  project.project.mint(test_seed, test_opener, test_agreement, RegisterNeed(t), test_policy, tx)
}

fn run_spend(tx: Transaction, node: RegistryNode, key: ByteArray) -> Bool {
  let raw: Data = RegistryState { project_policy: test_policy, node, technical_deposit: test_deposit }
  let action: Data = InsertRegistryNode(key)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, predecessor_ref, tx)
}

// Ambas ramas se evalúan por separado; la integración deberá exigir las dos.
test accepts_initial_need_mint() {
  let t = terms()
  run_mint(registration_tx(empty_registry, t), t)
}

test accepts_initial_need_spend() {
  let t = terms()
  run_spend(registration_tx(empty_registry, t), empty_registry, key_of(t))
}

test accepts_first_need_before_existing() {
  let t = terms()
  let node = RegistryNode { key: None, next_key: Some(high_key) }
  run_mint(registration_tx(node, t), t)
}

test accepts_middle_need() {
  let t = terms()
  let node = RegistryNode { key: Some(low_key), next_key: Some(high_key) }
  run_mint(registration_tx(node, t), t)
}

test accepts_last_need() {
  let t = terms()
  let node = RegistryNode { key: Some(low_key), next_key: None }
  run_mint(registration_tx(node, t), t)
}

test accepts_non_sentinel_spend() {
  let t = terms()
  let node = RegistryNode { key: Some(low_key), next_key: None }
  run_spend(registration_tx(node, t), node, key_of(t))
}

test identity_stable_after_price_or_evidence_change() {
  let t = terms()
  let changed = NeedTerms { ..t, approved_amount: 200_000_000, evidence_hash: high_key }
  key_of(t) == key_of(changed)
}

test token_domains_are_distinct() {
  let key = key_of(terms())
  need_token_name(key) != registry_node_token_name(key)
}

test rejects_duplicate_at_lower_bound() fail {
  let t = terms()
  let node = RegistryNode { key: Some(key_of(t)), next_key: None }
  run_mint(registration_tx(node, t), t)
}

test rejects_duplicate_at_upper_bound() fail {
  let t = terms()
  let node = RegistryNode { key: None, next_key: Some(key_of(t)) }
  run_mint(registration_tx(node, t), t)
}

test rejects_need_without_approval() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, extra_signatories: [recipient] }, t)
}

test rejects_zero_limit() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, approved_amount: 0 }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_empty_category() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, category: "" }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_empty_namespace() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, authority_namespace: "" }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_empty_reference() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, obligation_reference: "" }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_wrong_recipient_length() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, recipient: "bad" }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_wrong_evidence_length() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, evidence_hash: "bad" }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_zero_node_deposit() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, registry_deposit: 0 }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_zero_need_deposit() fail {
  let t = terms()
  let invalid = NeedTerms { ..t, technical_deposit: 0 }
  run_mint(registration_tx(empty_registry, t), invalid)
}

test rejects_missing_root_reference() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, reference_inputs: [] }, t)
}

test rejects_closed_project_reference() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let root = root_output()
  let state = initial_state()
  let raw: Data = ProjectState { ..state, phase: Closing }
  let reference = Input { output_reference: root_ref, output: Output { ..root, datum: InlineDatum(raw) } }
  run_mint(Transaction { ..tx, reference_inputs: [reference] }, t)
}

test rejects_predecessor_reference_only() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let root = Input { output_reference: root_ref, output: root_output() }
  run_mint(Transaction { ..tx, inputs: [], reference_inputs: [root, predecessor_input(empty_registry)] }, t)
}

test rejects_extra_project_input() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  // Contexto adversarial: el predicado debe impedir otro estado propio consumido.
  let extra = Input { output_reference: test_seed, output: root_output() }
  run_mint(Transaction { ..tx, inputs: [extra, predecessor_input(empty_registry)] }, t)
}

test rejects_fake_predecessor_token() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let input = predecessor_input(empty_registry)
  let out = input.output
  let fake = Output { ..out, value: assets.from_lovelace(test_deposit) |> assets.add(test_opener, node_token_name(empty_registry), 1) }
  run_mint(Transaction { ..tx, inputs: [Input { ..input, output: fake }] }, t)
}

test rejects_need_mint_only() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, mint: assets.from_asset(test_policy, need_token_name(key_of(t)), 1) }, t)
}

test rejects_node_mint_only() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, mint: assets.from_asset(test_policy, registry_node_token_name(key_of(t)), 1) }, t)
}

test rejects_extra_mint() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "OTHER", 1) }, t)
}

test rejects_missing_need_output() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t)] }, t)
}

test rejects_missing_inserted_node() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_need(t)] }, t)
}

test rejects_unchanged_predecessor_link() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, outputs: [registry_output(empty_registry, test_deposit), new_node(empty_registry, t), new_need(t)] }, t)
}

test rejects_dropped_successor_link() fail {
  let t = terms()
  let before = RegistryNode { key: None, next_key: Some(high_key) }
  let tx = registration_tx(before, t)
  let wrong = registry_output(RegistryNode { key: Some(key_of(t)), next_key: None }, t.registry_deposit)
  run_mint(Transaction { ..tx, outputs: [next_predecessor(before, t), wrong, new_need(t)] }, t)
}

test rejects_predecessor_deposit_reduction() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let wrong = registry_output(RegistryNode { key: None, next_key: Some(key_of(t)) }, test_deposit - 1)
  run_mint(Transaction { ..tx, outputs: [wrong, new_node(empty_registry, t), new_need(t)] }, t)
}

test rejects_need_spend_without_mint() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_spend(Transaction { ..tx, mint: assets.zero }, empty_registry, key_of(t))
}

test rejects_need_spend_with_wrong_key() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_spend(tx, empty_registry, high_key)
}

test rejects_need_spend_with_fake_datum() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_spend(tx, RegistryNode { key: None, next_key: Some(high_key) }, key_of(t))
}

test rejects_need_nonzero_paid() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_need(t)
  let state = initial_need(test_policy, key_of(t), t)
  let datum: Data = NeedState { ..state, paid: 1 }
  let wrong = Output { ..out, datum: InlineDatum(datum) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_need_changed_recipient() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_need(t)
  let state = initial_need(test_policy, key_of(t), t)
  let datum: Data = NeedState { ..state, recipient: test_opener }
  let wrong = Output { ..out, datum: InlineDatum(datum) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_need_changed_limit() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_need(t)
  let state = initial_need(test_policy, key_of(t), t)
  let datum: Data = NeedState { ..state, approved_amount: 1 }
  let wrong = Output { ..out, datum: InlineDatum(datum) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_need_changed_category() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_need(t)
  let state = initial_need(test_policy, key_of(t), t)
  let datum: Data = NeedState { ..state, category: "OTHER" }
  let wrong = Output { ..out, datum: InlineDatum(datum) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_need_wrong_address() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_need(t)
  let wrong = Output { ..out, address: address.from_verification_key(recipient) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_need_extra_value() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_need(t)
  let wrong = Output { ..out, value: assets.add(out.value, test_policy, "OTHER", 1) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}
