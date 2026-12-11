use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Output, Transaction, placeholder}
use grantflow/obligation_registry.{RegistryNode}
use grantflow/order_registry.{OrderRegistryState, order_node_token_name, receipt_token_name, validate_receipt}
use grantflow/tests/fixtures.{test_agreement, test_deposit, test_policy, test_seed}

const new_id = #"5555555555555555555555555555555555555555555555555555555555555555"
const next_id = #"7777777777777777777777777777777777777777777777777777777777777777"
const new_hash = #"9999999999999999999999999999999999999999999999999999999999999999"

fn before() -> OrderRegistryState {
  OrderRegistryState { project_policy: test_policy,
    node: RegistryNode { key: Some(test_agreement), next_key: Some(next_id) },
    content_hash: Some(test_agreement), technical_deposit: test_deposit }
}

fn after() -> OrderRegistryState {
  let state = before()
  OrderRegistryState { ..state, node: RegistryNode { key: Some(test_agreement), next_key: Some(new_id) } }
}

fn inserted() -> OrderRegistryState {
  OrderRegistryState { project_policy: test_policy,
    node: RegistryNode { key: Some(new_id), next_key: Some(next_id) },
    content_hash: Some(new_hash), technical_deposit: test_deposit }
}

fn out(state: OrderRegistryState) -> Output {
  let raw: Data = state
  Output { address: address.from_script(test_policy),
    value: assets.from_lovelace(state.technical_deposit) |> assets.add(test_policy, order_node_token_name(state.node), 1),
    datum: InlineDatum(raw), reference_script: None }
}

// Predicado local: no representa una transacción completa del ledger.
fn run(after_state: OrderRegistryState, inserted_state: OrderRegistryState) -> Bool {
  let input = Input { output_reference: test_seed, output: out(before()) }
  let tx = Transaction { ..placeholder, inputs: [input], outputs: [out(after_state), out(inserted_state)],
    mint: assets.from_asset(test_policy, receipt_token_name(new_id), 1) }
  validate_receipt(input, new_id, new_hash, test_deposit, test_policy, tx)
}

test accepts_insertion_between_existing_order_receipts() { run(after(), inserted()) }

test rejects_changed_historical_receipt_hash() fail {
  let state = after()
  run(OrderRegistryState { ..state, content_hash: Some(new_hash) }, inserted())
}

test rejects_dropped_order_successor() fail {
  let state = inserted()
  run(after(), OrderRegistryState { ..state, node: RegistryNode { key: Some(new_id), next_key: None } })
}

test rejects_changed_historical_deposit() fail {
  let state = after()
  run(OrderRegistryState { ..state, technical_deposit: test_deposit - 1 }, inserted())
}
