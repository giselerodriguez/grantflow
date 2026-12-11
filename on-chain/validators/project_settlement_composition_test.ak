use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/assets
use cardano/transaction.{InlineDatum, Input, Mint, Output, OutputReference, Spend, Transaction}
use grantflow/tests/fixtures.{test_agreement, test_opener, test_policy, test_seed}
use grantflow/tests/settlement_cases.{Scenario, conserved, initial, matches_previous, matrix, second}
use grantflow/types.{FollowSettlement, ProjectMintAction}
use project

fn run_spend(tx: Transaction, ref: OutputReference) -> Bool {
  expect Some(input) = list.find(tx.inputs, fn(i) { i.output_reference == ref })
  expect InlineDatum(raw) = input.output.datum
  expect Some(action) = pairs.get_first(tx.redeemers, Spend(ref))
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, ref, tx)
}
fn run_all(s: Scenario) -> Bool {
  let tx = s.tx
  expect Some(raw) = pairs.get_first(tx.redeemers, Mint(test_policy))
  expect mint: ProjectMintAction = raw
  project.project.mint(test_seed, test_opener, test_agreement, mint, test_policy, tx) &&
    list.all(list.filter(tx.inputs, fn(i) { i.output.address == address.from_script(test_policy) }), fn(i) { run_spend(tx, i.output_reference) })
}

test accepts_all_handlers_one_line() {
  let s = initial(1, 1, matrix(1, 1))
  conserved(s.tx) && run_all(s)
}
test accepts_all_handlers_two_by_two() {
  let s = initial(2, 2, matrix(2, 2))
  conserved(s.tx) && run_all(s)
}
test accepts_second_distinct_order_on_actual_successors() {
  let first = initial(1, 1, matrix(1, 1))
  let next = second(False)
  and { conserved(first.tx), conserved(next.tx), matches_previous(first.tx, next.tx), run_all(first), run_all(next) }
}
test replay_fixture_uses_updated_outputs_and_conserves_assets() {
  let first = initial(1, 1, matrix(1, 1))
  let next = second(True)
  conserved(next.tx) && matches_previous(first.tx, next.tx)
}
test rejects_replay_on_actual_successors() fail {
  let next = second(True)
  run_spend(next.tx, next.anchor)
}

// Un seguidor no prueba el lote por sí solo: el ancla debe detectar
// entradas ajenas a la orden aunque declaren FollowSettlement válido.
fn with_unlisted_follower(s: Scenario) -> Scenario {
  let tx = s.tx
  let ref = OutputReference { transaction_id: #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", output_index: 0 }
  let raw: Data = 42
  let output = Output { address: address.from_script(test_policy), value: assets.from_lovelace(5_000_000), datum: InlineDatum(raw), reference_script: None }
  let follower: Data = FollowSettlement(s.anchor)
  let spends = list.filter(tx.redeemers, fn(pair) { pair.1st != Mint(test_policy) })
  expect Some(mint) = pairs.get_first(tx.redeemers, Mint(test_policy))
  Scenario { ..s, tx: Transaction { ..tx,
    inputs: list.concat(tx.inputs, [Input { output_reference: ref, output }]),
    outputs: list.concat(tx.outputs, [output]),
    redeemers: list.concat(spends, [Pair(Spend(ref), follower), Pair(Mint(test_policy), mint)]) } }
}
test rejects_unlisted_input_even_with_correct_follower() fail {
  let s = with_unlisted_follower(initial(1, 1, matrix(1, 1)))
  run_spend(s.tx, s.anchor)
}
test accepts_reordered_outputs() {
  let s = initial(2, 2, matrix(2, 2))
  let tx = s.tx
  run_all(Scenario { ..s, tx: Transaction { ..tx, outputs: list.reverse(tx.outputs) } })
}

// Control: la delegación local sí acepta el ancla correcta. El rechazo
// anterior depende de la validación global de participantes.
test unlisted_follower_passes_local_check_but_requires_anchor() {
  let s = with_unlisted_follower(initial(1, 1, matrix(1, 1)))
  let ref = OutputReference { transaction_id: #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", output_index: 0 }
  conserved(s.tx) && run_spend(s.tx, ref)
}
