use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/transaction.{InlineDatum, Mint, Spend}
use grantflow/tests/fixtures.{test_agreement, test_opener, test_policy, test_seed}
use grantflow/tests/settlement_cases.{Scenario, disjoint, initial, matrix}
use grantflow/types.{ProjectMintAction}
use project

// Escenarios deterministas. Los costos incluyen construir el contexto;
// no son exUnits del ledger ni una prueba de que el lote cabe en un bloque.
fn anchor_only(s: Scenario) -> Bool {
  let tx = s.tx
  expect Some(input) = list.find(tx.inputs, fn(i) { i.output_reference == s.anchor })
  expect InlineDatum(raw) = input.output.datum
  expect Some(action) = pairs.get_first(tx.redeemers, Spend(s.anchor))
  project.project.spend(test_seed, test_opener, test_agreement, Some(raw), action, s.anchor, tx)
}
fn all_handlers(s: Scenario) -> Bool {
  let tx = s.tx
  expect Some(raw) = pairs.get_first(tx.redeemers, Mint(test_policy))
  expect mint: ProjectMintAction = raw
  project.project.mint(test_seed, test_opener, test_agreement, mint, test_policy, tx) &&
    list.all(list.filter(tx.inputs, fn(i) { i.output.address == address.from_script(test_policy) }), fn(i) {
      expect InlineDatum(datum) = i.output.datum
      expect Some(action) = pairs.get_first(tx.redeemers, Spend(i.output_reference))
      project.project.spend(test_seed, test_opener, test_agreement, Some(datum), action, i.output_reference, tx)
    })
}

test scale_anchor_disjoint_1() { anchor_only(initial(1, 1, disjoint(1))) }

test scale_all_disjoint_1() { all_handlers(initial(1, 1, disjoint(1))) }

test scale_anchor_disjoint_4() { anchor_only(initial(4, 4, disjoint(4))) }

test scale_all_disjoint_4() { all_handlers(initial(4, 4, disjoint(4))) }

test scale_anchor_fan_out_4() { anchor_only(initial(1, 4, matrix(1, 4))) }

test scale_all_fan_out_4() { all_handlers(initial(1, 4, matrix(1, 4))) }

test scale_anchor_fan_in_4() { anchor_only(initial(4, 1, matrix(4, 1))) }

test scale_all_fan_in_4() { all_handlers(initial(4, 1, matrix(4, 1))) }

test scale_anchor_dense_4() { anchor_only(initial(2, 2, matrix(2, 2))) }

test scale_all_dense_4() { all_handlers(initial(2, 2, matrix(2, 2))) }

test scale_anchor_disjoint_8() { anchor_only(initial(8, 8, disjoint(8))) }

test scale_all_disjoint_8() { all_handlers(initial(8, 8, disjoint(8))) }

test scale_anchor_fan_out_8() { anchor_only(initial(1, 8, matrix(1, 8))) }

test scale_all_fan_out_8() { all_handlers(initial(1, 8, matrix(1, 8))) }

test scale_anchor_fan_in_8() { anchor_only(initial(8, 1, matrix(8, 1))) }

test scale_all_fan_in_8() { all_handlers(initial(8, 1, matrix(8, 1))) }

test scale_anchor_dense_8() { anchor_only(initial(2, 4, matrix(2, 4))) }

test scale_all_dense_8() { all_handlers(initial(2, 4, matrix(2, 4))) }

test scale_anchor_disjoint_16() { anchor_only(initial(16, 16, disjoint(16))) }

test scale_all_disjoint_16() { all_handlers(initial(16, 16, disjoint(16))) }

test scale_anchor_fan_out_16() { anchor_only(initial(1, 16, matrix(1, 16))) }

test scale_all_fan_out_16() { all_handlers(initial(1, 16, matrix(1, 16))) }

test scale_anchor_fan_in_16() { anchor_only(initial(16, 1, matrix(16, 1))) }

test scale_all_fan_in_16() { all_handlers(initial(16, 1, matrix(16, 1))) }

test scale_anchor_dense_16() { anchor_only(initial(4, 4, matrix(4, 4))) }

test scale_all_dense_16() { all_handlers(initial(4, 4, matrix(4, 4))) }

test rejects_seventeen_lines() fail { anchor_only(initial(1, 17, matrix(1, 17))) }
