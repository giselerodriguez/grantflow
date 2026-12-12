use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Mint, NoDatum, Output, OutputReference, Spend, Transaction, placeholder}
use grantflow/agreement.{initial_agreement, valid_agreement_output, valid_allowed_categories}
use grantflow/identity.{agreement_key, agreement_token_name, commitment_token_name, linked_commitment_token_name, need_token_name, obligation_key, registry_node_token_name}
use grantflow/linked_commitment.{initial_linked_commitment, valid_linked_commitment, valid_linked_commitment_output, valid_linked_eligibility}
use grantflow/obligation_registry.{RegistryNode, empty_registry}
use grantflow/registry_state.{RegistryState, node_token_name}
use grantflow/tests/fixtures.{initial_state, root_output, test_agreement, test_deposit, test_opener, test_policy, test_seed}
use grantflow/types.{AgreementState, AgreementTerms, Closing, InsertAgreementNode, InsertRegistryNode, LinkedCommitmentState, NeedState, OpenProject, ProjectState, RegisterAgreement, Refund}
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
const funder = #"55555555555555555555555555555555555555555555555555555555"
const low_key = #"0000000000000000000000000000000000000000000000000000000000000000"
const high_key = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"

fn terms() -> AgreementTerms {
  AgreementTerms {
    funder,
    agreement_reference: "CONVENIO-42",
    terms_hash: test_agreement,
    allowed_categories: ["EQUIP", "SOFTWARE"],
    registry_deposit: test_deposit,
    technical_deposit: test_deposit,
  }
}

fn key_of(t: AgreementTerms) -> ByteArray {
  agreement_key(t.funder, t.agreement_reference)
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

fn next_predecessor(node: RegistryNode, t: AgreementTerms) -> Output {
  registry_output(RegistryNode { key: node.key, next_key: Some(key_of(t)) }, test_deposit)
}

fn new_node(node: RegistryNode, t: AgreementTerms) -> Output {
  registry_output(RegistryNode { key: Some(key_of(t)), next_key: node.next_key }, t.registry_deposit)
}

fn new_agreement(t: AgreementTerms) -> Output {
  let datum: Data = initial_agreement(test_policy, t)
  Output {
    address: address.from_script(test_policy),
    value: assets.from_lovelace(t.technical_deposit) |> assets.add(test_policy, agreement_token_name(key_of(t)), 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

// Contextos de scripts, no transacciones reales ni comprobaciones de fees.
fn registration_tx(node: RegistryNode, t: AgreementTerms) -> Transaction {
  let key = key_of(t)
  let insertion: Data = InsertAgreementNode(key)
  let mint_action: Data = RegisterAgreement(t)
  Transaction {
    ..placeholder,
    inputs: [
      predecessor_input(node),
      Input {
        output_reference: funding_ref,
        output: Output {
          address: address.from_verification_key(t.funder),
          value: assets.from_lovelace(t.registry_deposit + t.technical_deposit),
          datum: NoDatum,
          reference_script: None,
        },
      },
    ],
    reference_inputs: [Input { output_reference: root_ref, output: root_output() }],
    extra_signatories: [test_opener, t.funder],
    mint: assets.from_asset(test_policy, registry_node_token_name(key), 1)
      |> assets.add(test_policy, agreement_token_name(key), 1),
    redeemers: [Pair(Spend(predecessor_ref), insertion), Pair(Mint(test_policy), mint_action)],
    outputs: [next_predecessor(node, t), new_node(node, t), new_agreement(t)],
  }
}

fn run_mint(tx: Transaction, t: AgreementTerms) -> Bool {
  project.project.mint(test_seed, test_opener, test_agreement, RegisterAgreement(t), test_policy, tx)
}

fn run_spend(tx: Transaction, node: RegistryNode, key: ByteArray) -> Bool {
  let raw: Data = RegistryState { project_policy: test_policy, node, technical_deposit: test_deposit }
  let action: Data = InsertAgreementNode(key)
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, predecessor_ref, tx)
}

test accepts_first_agreement_mint() {
  let t = terms()
  run_mint(registration_tx(empty_registry, t), t)
}

test accepts_first_agreement_spend() {
  let t = terms()
  run_spend(registration_tx(empty_registry, t), empty_registry, key_of(t))
}

test accepts_agreement_between_nodes() {
  let t = terms()
  let node = RegistryNode { key: Some(low_key), next_key: Some(high_key) }
  let tx = registration_tx(node, t)
  run_mint(tx, t) && run_spend(tx, node, key_of(t))
}

test accepts_agreement_after_last_node() {
  let t = terms()
  let node = RegistryNode { key: Some(low_key), next_key: None }
  run_mint(registration_tx(node, t), t)
}

test accepts_agreement_before_first_node() {
  let t = terms()
  let node = RegistryNode { key: None, next_key: Some(high_key) }
  run_mint(registration_tx(node, t), t)
}

test agreement_identity_ignores_terms_revision_and_deposit() {
  let t = terms()
  let revised = AgreementTerms { ..t, terms_hash: high_key, technical_deposit: test_deposit + 1 }
  key_of(t) == key_of(revised)
}

test agreement_namespaces_separate_funders() {
  let t = terms()
  key_of(t) != key_of(AgreementTerms { ..t, funder: test_opener })
}

test agreement_namespaces_separate_references() {
  let t = terms()
  key_of(t) != key_of(AgreementTerms { ..t, agreement_reference: "CONVENIO-43" })
}

test agreement_identity_domains_separate_needs() {
  let t = terms()
  let key = key_of(t)
  and {
    key != obligation_key(t.funder, t.agreement_reference),
    agreement_token_name(key) != need_token_name(key),
    agreement_token_name(key) != registry_node_token_name(key),
  }
}

test authenticates_agreement_output() {
  let t = terms()
  valid_agreement_output(new_agreement(t), initial_agreement(test_policy, t), test_policy)
}

test rejects_duplicate_at_lower_bound() fail {
  let t = terms()
  let node = RegistryNode { key: Some(key_of(t)), next_key: None }
  run_mint(registration_tx(node, t), t)
}

test rejects_duplicate_at_upper_bound_after_revision() fail {
  let t = terms()
  let revised = AgreementTerms { ..t, terms_hash: high_key }
  let node = RegistryNode { key: None, next_key: Some(key_of(t)) }
  run_mint(registration_tx(node, revised), revised)
}

test rejects_missing_funder_signature() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, extra_signatories: [test_opener] }, t)
}

test rejects_missing_opener_signature() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, extra_signatories: [funder] }, t)
}

test rejects_invalid_funder() fail {
  let base = terms()
  let t = AgreementTerms { ..base, funder: "BAD" }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_empty_agreement_reference() fail {
  let base = terms()
  let t = AgreementTerms { ..base, agreement_reference: "" }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_bad_terms_hash() fail {
  let base = terms()
  let t = AgreementTerms { ..base, terms_hash: "BAD" }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_zero_agreement_deposit() fail {
  let base = terms()
  let t = AgreementTerms { ..base, technical_deposit: 0 }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_zero_registry_deposit() fail {
  let base = terms()
  let t = AgreementTerms { ..base, registry_deposit: 0 }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_missing_root_reference() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, reference_inputs: [] }, t)
}

test rejects_closing_root() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let state = initial_state()
  let raw: Data = ProjectState { ..state, phase: Closing }
  let root = root_output()
  let reference = Input { output_reference: root_ref, output: Output { ..root, datum: InlineDatum(raw) } }
  run_mint(Transaction { ..tx, reference_inputs: [reference] }, t)
}

test rejects_extra_project_script_input_without_token() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let extra = Input { output_reference: test_seed, output: Output {
    address: address.from_script(test_policy), value: assets.from_lovelace(test_deposit), datum: NoDatum, reference_script: None,
  } }
  run_mint(Transaction { ..tx, inputs: [predecessor_input(empty_registry), extra] }, t)
}

test rejects_fake_registry_token() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let input = predecessor_input(empty_registry)
  let out = input.output
  let fake = Output { ..out, value: assets.from_lovelace(test_deposit) |> assets.add(test_opener, node_token_name(empty_registry), 1) }
  run_mint(Transaction { ..tx, inputs: [Input { ..input, output: fake }] }, t)
}

test rejects_agreement_mint_without_node() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, mint: assets.from_asset(test_policy, agreement_token_name(key_of(t)), 1) }, t)
}

test rejects_extra_mint() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, mint: assets.add(tx.mint, test_policy, "OTHER", 1) }, t)
}

test rejects_missing_spend_redeemer() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, redeemers: [] }, t)
}

test rejects_need_insertion_redeemer_for_agreement() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let insertion: Data = InsertRegistryNode(key_of(t))
  run_mint(Transaction { ..tx, redeemers: [Pair(Spend(predecessor_ref), insertion)] }, t)
}

test rejects_spend_without_mint_redeemer() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_spend(Transaction { ..tx, redeemers: [] }, empty_registry, key_of(t))
}

test rejects_spend_with_wrong_mint_redeemer() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let wrong: Data = OpenProject
  run_spend(Transaction { ..tx, redeemers: [Pair(Mint(test_policy), wrong)] }, empty_registry, key_of(t))
}

test rejects_spend_with_wrong_key() fail {
  let t = terms()
  run_spend(registration_tx(empty_registry, t), empty_registry, high_key)
}

test rejects_predecessor_link_not_updated() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, outputs: [registry_output(empty_registry, test_deposit), new_node(empty_registry, t), new_agreement(t)] }, t)
}

test rejects_dropped_successor_link() fail {
  let t = terms()
  let node = RegistryNode { key: None, next_key: Some(high_key) }
  let tx = registration_tx(node, t)
  let wrong = registry_output(RegistryNode { key: Some(key_of(t)), next_key: None }, t.registry_deposit)
  run_mint(Transaction { ..tx, outputs: [next_predecessor(node, t), wrong, new_agreement(t)] }, t)
}

test rejects_missing_agreement_output() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t)] }, t)
}

test rejects_agreement_at_wrong_address() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_agreement(t)
  let wrong = Output { ..out, address: address.from_verification_key(funder) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_changed_terms_hash_in_datum() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let state = initial_agreement(test_policy, t)
  let raw: Data = AgreementState { ..state, terms_hash: high_key }
  let out = new_agreement(t)
  let wrong = Output { ..out, datum: InlineDatum(raw) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_agreement_extra_value() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let out = new_agreement(t)
  let wrong = Output { ..out, value: assets.add(out.value, test_policy, "OTHER", 1) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}

test rejects_agreement_as_registry_predecessor() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let raw: Data = initial_agreement(test_policy, t)
  let action: Data = InsertAgreementNode(key_of(t))
  let fake = Input { output_reference: predecessor_ref, output: new_agreement(t) }
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, predecessor_ref, Transaction { ..tx, inputs: [fake] })
}

test rejects_agreement_as_refundable_commitment() fail {
  let t = terms()
  let raw: Data = initial_agreement(test_policy, t)
  let action: Data = Refund(0)
  let input = Input { output_reference: predecessor_ref, output: new_agreement(t) }
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, predecessor_ref, Transaction { ..placeholder, inputs: [input] })
}


test accepts_canonical_categories() {
  valid_allowed_categories(["EQUIP", "SOFTWARE"])
}

test accepts_single_category() {
  valid_allowed_categories(["EQUIP"])
}

test accepts_max_categories() {
  valid_allowed_categories(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P"])
}

test rejects_too_many_categories() {
  !valid_allowed_categories(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q"])
}

test rejects_empty_categories() fail {
  let base = terms()
  let t = AgreementTerms { ..base, allowed_categories: [] }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_duplicate_categories() fail {
  let base = terms()
  let t = AgreementTerms { ..base, allowed_categories: ["EQUIP", "EQUIP"] }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_unsorted_categories() fail {
  let base = terms()
  let t = AgreementTerms { ..base, allowed_categories: ["SOFTWARE", "EQUIP"] }
  run_mint(registration_tx(empty_registry, t), t)
}

test rejects_empty_category_identifier() {
  !valid_allowed_categories([""])
}

test rejects_overlong_category_identifier() {
  !valid_allowed_categories(["123456789012345678901234567890123"])
}

test accepts_32_byte_category_identifier() {
  valid_allowed_categories(["12345678901234567890123456789012"])
}

test category_change_does_not_change_agreement_identity() {
  let t = terms()
  key_of(t) == key_of(AgreementTerms { ..t, allowed_categories: ["SERVICES"] })
}

test rejects_category_change_in_output() fail {
  let t = terms()
  let tx = registration_tx(empty_registry, t)
  let state = initial_agreement(test_policy, t)
  let raw: Data = AgreementState { ..state, allowed_categories: ["EQUIP", "SERVICES", "SOFTWARE"] }
  let out = new_agreement(t)
  let wrong = Output { ..out, datum: InlineDatum(raw) }
  run_mint(Transaction { ..tx, outputs: [next_predecessor(empty_registry, t), new_node(empty_registry, t), wrong] }, t)
}


fn linked() -> LinkedCommitmentState {
  initial_linked_commitment(initial_agreement(test_policy, terms()), root_ref, 70_000_000, test_deposit)
}

fn linked_output(c: LinkedCommitmentState) -> Output {
  let raw: Data = c
  Output {
    address: address.from_script(c.project_policy),
    value: assets.from_lovelace(c.balance + c.technical_deposit) |> assets.add(c.project_policy, c.commitment_id, 1),
    datum: InlineDatum(raw),
    reference_script: None,
  }
}

fn need(category: ByteArray) -> NeedState {
  NeedState {
    project_policy: test_policy,
    obligation_key: obligation_key("PROJECT", category),
    category,
    approved_amount: 100_000_000,
    paid: 0,
    recipient: test_opener,
    evidence_hash: test_agreement,
    technical_deposit: test_deposit,
  }
}

fn need_output(n: NeedState) -> Output {
  let raw: Data = n
  Output {
    address: address.from_script(n.project_policy),
    value: assets.from_lovelace(n.technical_deposit) |> assets.add(n.project_policy, need_token_name(n.obligation_key), 1),
    datum: InlineDatum(raw),
    reference_script: None,
  }
}

fn eligible(c: LinkedCommitmentState, t: AgreementTerms, n: NeedState) -> Bool {
  valid_linked_eligibility(linked_output(c), c, new_agreement(t), initial_agreement(test_policy, t), need_output(n), n, test_policy)
}

test one_commitment_eligible_for_two_categories() {
  let c = linked()
  eligible(c, terms(), need("EQUIP")) && eligible(c, terms(), need("SOFTWARE"))
}

test rejects_unlisted_category() {
  !eligible(linked(), terms(), need("SERVICES"))
}

test rejects_category_prefix() {
  !eligible(linked(), terms(), need("EQUI"))
}

test second_commitment_same_agreement_same_categories() {
  let a = initial_agreement(test_policy, terms())
  let c1 = linked()
  let c2 = initial_linked_commitment(a, funding_ref, 60_000_000, test_deposit)
  and {
    c1.commitment_id != c2.commitment_id,
    c1.agreement_id == c2.agreement_id,
    eligible(c1, terms(), need("SOFTWARE")),
    eligible(c2, terms(), need("SOFTWARE")),
  }
}

test linked_commitment_domain_distinct_from_legacy() {
  linked_commitment_token_name(root_ref) != commitment_token_name(root_ref)
}

test linked_commitment_initial_conservation() {
  let c = linked()
  valid_linked_commitment(c) && c.balance == c.contributed && c.refunded == 0 && c.disbursed == 0
}

test rejects_linked_commitment_wrong_version() {
  let c = linked()
  !valid_linked_commitment(LinkedCommitmentState { ..c, profile_version: 2 })
}

test rejects_linked_commitment_wrong_id() {
  let c = linked()
  !valid_linked_commitment(LinkedCommitmentState { ..c, commitment_id: high_key })
}

test rejects_linked_commitment_wrong_root_ref() {
  let c = linked()
  !valid_linked_commitment(LinkedCommitmentState { ..c, root_ref: funding_ref })
}

test rejects_linked_commitment_invented_principal() {
  let c = linked()
  !valid_linked_commitment(LinkedCommitmentState { ..c, balance: c.balance + 1 })
}

test rejects_linked_commitment_negative_balance() {
  let c = linked()
  !valid_linked_commitment(LinkedCommitmentState { ..c, balance: -1, disbursed: c.contributed + 1 })
}

test accepts_exhausted_linked_commitment_shape() {
  let c = linked()
  valid_linked_commitment(LinkedCommitmentState { ..c, balance: 0, disbursed: c.contributed })
}

test rejects_wrong_agreement_identity() {
  let c = linked()
  !eligible(LinkedCommitmentState { ..c, agreement_id: high_key }, terms(), need("EQUIP"))
}

test rejects_wrong_agreement_funder() {
  let c = linked()
  !eligible(LinkedCommitmentState { ..c, funder: test_opener }, terms(), need("EQUIP"))
}

test rejects_need_from_another_project() {
  let n = need("EQUIP")
  !eligible(linked(), terms(), NeedState { ..n, project_policy: test_opener })
}

test rejects_linked_commitment_from_another_project() {
  let c = linked()
  !eligible(LinkedCommitmentState { ..c, project_policy: test_opener }, terms(), need("EQUIP"))
}

test rejects_linked_output_without_nft() {
  let c = linked()
  let out = linked_output(c)
  !valid_linked_commitment_output(Output { ..out, value: assets.from_lovelace(c.balance + c.technical_deposit) }, c, test_policy)
}

test rejects_linked_output_with_wrong_value() {
  let c = linked()
  let out = linked_output(c)
  !valid_linked_commitment_output(Output { ..out, value: assets.add(out.value, test_policy, c.commitment_id, 1) }, c, test_policy)
}

test rejects_linked_output_with_legacy_nft() {
  let c = linked()
  let out = linked_output(c)
  !valid_linked_commitment_output(Output { ..out, value: assets.from_lovelace(c.balance + c.technical_deposit) |> assets.add(test_policy, commitment_token_name(root_ref), 1) }, c, test_policy)
}

test rejects_forged_agreement_token_in_eligibility() {
  let t = terms()
  let c = linked()
  let n = need("EQUIP")
  let out = new_agreement(t)
  let fake = Output { ..out, value: assets.from_lovelace(t.technical_deposit) |> assets.add(test_opener, agreement_token_name(key_of(t)), 1) }
  !valid_linked_eligibility(linked_output(c), c, fake, initial_agreement(test_policy, t), need_output(n), n, test_policy)
}

test rejects_changed_agreement_categories_in_eligibility() {
  let t = terms()
  let c = linked()
  let n = need("SERVICES")
  let a = initial_agreement(test_policy, t)
  !valid_linked_eligibility(linked_output(c), c, new_agreement(t), AgreementState { ..a, allowed_categories: ["EQUIP", "SERVICES", "SOFTWARE"] }, need_output(n), n, test_policy)
}

test rejects_forged_need_token_in_eligibility() {
  let t = terms()
  let c = linked()
  let n = need("EQUIP")
  let out = need_output(n)
  let fake = Output { ..out, value: assets.from_lovelace(n.technical_deposit) }
  !valid_linked_eligibility(linked_output(c), c, new_agreement(t), initial_agreement(test_policy, t), fake, n, test_policy)
}
