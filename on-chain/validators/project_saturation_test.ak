use aiken/collection/list
use aiken/collection/pairs
use cardano/address
use cardano/transaction.{InlineDatum, Mint, Spend}
use grantflow/tests/fixtures.{test_agreement, test_opener, test_policy, test_seed}
use grantflow/tests/settlement_cases.{Edge, Scenario, initial}
use grantflow/types.{ProjectMintAction}
use project

// GF-CARDANO-012A: exclusivamente pruebas, sin cambios en el validador.
// El costo de Aiken incluye construcción del fixture y el harness.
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

fn fixture_only(s: Scenario, commitments: Int, needs: Int) -> Bool {
  let tx = s.tx
  and {
    list.length(tx.inputs) == commitments + needs + 2,
    list.length(tx.outputs) == commitments + 2 * needs + 2,
    list.length(tx.reference_inputs) == 1,
    list.length(tx.redeemers) == commitments + needs + 2,
    list.length(tx.extra_signatories) == commitments,
  }
}

fn scenario_c03_n04_l04() -> Scenario {
  initial(3, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
  ])
}
test sat_fixture_c03_n04_l04() { fixture_only(scenario_c03_n04_l04(), 3, 4) }
test sat_anchor_c03_n04_l04() { anchor_only(scenario_c03_n04_l04()) }
test sat_all_c03_n04_l04() { all_handlers(scenario_c03_n04_l04()) }

fn scenario_c03_n04_l06() -> Scenario {
  initial(3, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
  ])
}
test sat_fixture_c03_n04_l06() { fixture_only(scenario_c03_n04_l06(), 3, 4) }
test sat_anchor_c03_n04_l06() { anchor_only(scenario_c03_n04_l06()) }
test sat_all_c03_n04_l06() { all_handlers(scenario_c03_n04_l06()) }

fn scenario_c03_n04_l08() -> Scenario {
  initial(3, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 2 },
    Edge { c: 2, n: 2 },
  ])
}
test sat_fixture_c03_n04_l08() { fixture_only(scenario_c03_n04_l08(), 3, 4) }
test sat_anchor_c03_n04_l08() { anchor_only(scenario_c03_n04_l08()) }
test sat_all_c03_n04_l08() { all_handlers(scenario_c03_n04_l08()) }

fn scenario_c03_n04_l10() -> Scenario {
  initial(3, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 2 },
    Edge { c: 1, n: 3 },
    Edge { c: 2, n: 0 },
    Edge { c: 2, n: 2 },
  ])
}
test sat_fixture_c03_n04_l10() { fixture_only(scenario_c03_n04_l10(), 3, 4) }
test sat_anchor_c03_n04_l10() { anchor_only(scenario_c03_n04_l10()) }
test sat_all_c03_n04_l10() { all_handlers(scenario_c03_n04_l10()) }

fn scenario_c03_n04_l12() -> Scenario {
  initial(3, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 2 },
    Edge { c: 1, n: 3 },
    Edge { c: 2, n: 0 },
    Edge { c: 2, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 3 },
  ])
}
test sat_fixture_c03_n04_l12() { fixture_only(scenario_c03_n04_l12(), 3, 4) }
test sat_anchor_c03_n04_l12() { anchor_only(scenario_c03_n04_l12()) }
test sat_all_c03_n04_l12() { all_handlers(scenario_c03_n04_l12()) }

fn scenario_c04_n04_l04() -> Scenario {
  initial(4, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
  ])
}
test sat_fixture_c04_n04_l04() { fixture_only(scenario_c04_n04_l04(), 4, 4) }
test sat_anchor_c04_n04_l04() { anchor_only(scenario_c04_n04_l04()) }
test sat_all_c04_n04_l04() { all_handlers(scenario_c04_n04_l04()) }

fn scenario_c04_n04_l08() -> Scenario {
  initial(4, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
  ])
}
test sat_fixture_c04_n04_l08() { fixture_only(scenario_c04_n04_l08(), 4, 4) }
test sat_anchor_c04_n04_l08() { anchor_only(scenario_c04_n04_l08()) }
test sat_all_c04_n04_l08() { all_handlers(scenario_c04_n04_l08()) }

fn scenario_c04_n04_l12() -> Scenario {
  initial(4, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 2 },
    Edge { c: 1, n: 3 },
    Edge { c: 2, n: 0 },
    Edge { c: 2, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
  ])
}
test sat_fixture_c04_n04_l12() { fixture_only(scenario_c04_n04_l12(), 4, 4) }
test sat_anchor_c04_n04_l12() { anchor_only(scenario_c04_n04_l12()) }
test sat_all_c04_n04_l12() { all_handlers(scenario_c04_n04_l12()) }

fn scenario_c04_n04_l16() -> Scenario {
  initial(4, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 2 },
    Edge { c: 1, n: 3 },
    Edge { c: 2, n: 0 },
    Edge { c: 2, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 3 },
    Edge { c: 3, n: 0 },
    Edge { c: 3, n: 1 },
    Edge { c: 3, n: 2 },
    Edge { c: 3, n: 3 },
  ])
}
test sat_fixture_c04_n04_l16() { fixture_only(scenario_c04_n04_l16(), 4, 4) }
test sat_anchor_c04_n04_l16() { anchor_only(scenario_c04_n04_l16()) }
test sat_all_c04_n04_l16() { all_handlers(scenario_c04_n04_l16()) }

fn scenario_c05_n10_l10() -> Scenario {
  initial(5, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 5 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 6 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 7 },
    Edge { c: 3, n: 3 },
    Edge { c: 3, n: 8 },
    Edge { c: 4, n: 4 },
    Edge { c: 4, n: 9 },
  ])
}
test sat_fixture_c05_n10_l10() { fixture_only(scenario_c05_n10_l10(), 5, 10) }
test sat_anchor_c05_n10_l10() { anchor_only(scenario_c05_n10_l10()) }
test sat_all_c05_n10_l10() { all_handlers(scenario_c05_n10_l10()) }

fn scenario_c05_n10_l12() -> Scenario {
  initial(5, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 5 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 6 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 7 },
    Edge { c: 3, n: 3 },
    Edge { c: 3, n: 8 },
    Edge { c: 4, n: 4 },
    Edge { c: 4, n: 9 },
  ])
}
test sat_fixture_c05_n10_l12() { fixture_only(scenario_c05_n10_l12(), 5, 10) }
test sat_anchor_c05_n10_l12() { anchor_only(scenario_c05_n10_l12()) }
test sat_all_c05_n10_l12() { all_handlers(scenario_c05_n10_l12()) }

fn scenario_c05_n10_l14() -> Scenario {
  initial(5, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 0, n: 4 },
    Edge { c: 0, n: 5 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 6 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 7 },
    Edge { c: 3, n: 3 },
    Edge { c: 3, n: 8 },
    Edge { c: 4, n: 4 },
    Edge { c: 4, n: 9 },
  ])
}
test sat_fixture_c05_n10_l14() { fixture_only(scenario_c05_n10_l14(), 5, 10) }
test sat_anchor_c05_n10_l14() { anchor_only(scenario_c05_n10_l14()) }
test sat_all_c05_n10_l14() { all_handlers(scenario_c05_n10_l14()) }

fn scenario_c05_n10_l16() -> Scenario {
  initial(5, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 0, n: 4 },
    Edge { c: 0, n: 5 },
    Edge { c: 0, n: 6 },
    Edge { c: 0, n: 7 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 6 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 7 },
    Edge { c: 3, n: 3 },
    Edge { c: 3, n: 8 },
    Edge { c: 4, n: 4 },
    Edge { c: 4, n: 9 },
  ])
}
test sat_fixture_c05_n10_l16() { fixture_only(scenario_c05_n10_l16(), 5, 10) }
test sat_anchor_c05_n10_l16() { anchor_only(scenario_c05_n10_l16()) }
test sat_all_c05_n10_l16() { all_handlers(scenario_c05_n10_l16()) }

fn scenario_c10_n10_l10() -> Scenario {
  initial(10, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
    Edge { c: 4, n: 4 },
    Edge { c: 5, n: 5 },
    Edge { c: 6, n: 6 },
    Edge { c: 7, n: 7 },
    Edge { c: 8, n: 8 },
    Edge { c: 9, n: 9 },
  ])
}
test sat_fixture_c10_n10_l10() { fixture_only(scenario_c10_n10_l10(), 10, 10) }
test sat_anchor_c10_n10_l10() { anchor_only(scenario_c10_n10_l10()) }
test sat_all_c10_n10_l10() { all_handlers(scenario_c10_n10_l10()) }

fn scenario_c10_n10_l12() -> Scenario {
  initial(10, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
    Edge { c: 4, n: 4 },
    Edge { c: 5, n: 5 },
    Edge { c: 6, n: 6 },
    Edge { c: 7, n: 7 },
    Edge { c: 8, n: 8 },
    Edge { c: 9, n: 9 },
  ])
}
test sat_fixture_c10_n10_l12() { fixture_only(scenario_c10_n10_l12(), 10, 10) }
test sat_anchor_c10_n10_l12() { anchor_only(scenario_c10_n10_l12()) }
test sat_all_c10_n10_l12() { all_handlers(scenario_c10_n10_l12()) }

fn scenario_c10_n10_l14() -> Scenario {
  initial(10, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 0, n: 4 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
    Edge { c: 4, n: 4 },
    Edge { c: 5, n: 5 },
    Edge { c: 6, n: 6 },
    Edge { c: 7, n: 7 },
    Edge { c: 8, n: 8 },
    Edge { c: 9, n: 9 },
  ])
}
test sat_fixture_c10_n10_l14() { fixture_only(scenario_c10_n10_l14(), 10, 10) }
test sat_anchor_c10_n10_l14() { anchor_only(scenario_c10_n10_l14()) }
test sat_all_c10_n10_l14() { all_handlers(scenario_c10_n10_l14()) }

fn scenario_c10_n10_l16() -> Scenario {
  initial(10, 10, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 0, n: 4 },
    Edge { c: 0, n: 5 },
    Edge { c: 0, n: 6 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
    Edge { c: 4, n: 4 },
    Edge { c: 5, n: 5 },
    Edge { c: 6, n: 6 },
    Edge { c: 7, n: 7 },
    Edge { c: 8, n: 8 },
    Edge { c: 9, n: 9 },
  ])
}
test sat_fixture_c10_n10_l16() { fixture_only(scenario_c10_n10_l16(), 10, 10) }
test sat_anchor_c10_n10_l16() { anchor_only(scenario_c10_n10_l16()) }
test sat_all_c10_n10_l16() { all_handlers(scenario_c10_n10_l16()) }

fn scenario_c01_n12_l12() -> Scenario {
  initial(1, 12, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 0, n: 4 },
    Edge { c: 0, n: 5 },
    Edge { c: 0, n: 6 },
    Edge { c: 0, n: 7 },
    Edge { c: 0, n: 8 },
    Edge { c: 0, n: 9 },
    Edge { c: 0, n: 10 },
    Edge { c: 0, n: 11 },
  ])
}
test sat_fixture_c01_n12_l12() { fixture_only(scenario_c01_n12_l12(), 1, 12) }
test sat_anchor_c01_n12_l12() { anchor_only(scenario_c01_n12_l12()) }
test sat_all_c01_n12_l12() { all_handlers(scenario_c01_n12_l12()) }

fn scenario_c12_n01_l12() -> Scenario {
  initial(12, 1, [
    Edge { c: 0, n: 0 },
    Edge { c: 1, n: 0 },
    Edge { c: 2, n: 0 },
    Edge { c: 3, n: 0 },
    Edge { c: 4, n: 0 },
    Edge { c: 5, n: 0 },
    Edge { c: 6, n: 0 },
    Edge { c: 7, n: 0 },
    Edge { c: 8, n: 0 },
    Edge { c: 9, n: 0 },
    Edge { c: 10, n: 0 },
    Edge { c: 11, n: 0 },
  ])
}
test sat_fixture_c12_n01_l12() { fixture_only(scenario_c12_n01_l12(), 12, 1) }
test sat_anchor_c12_n01_l12() { anchor_only(scenario_c12_n01_l12()) }
test sat_all_c12_n01_l12() { all_handlers(scenario_c12_n01_l12()) }

fn scenario_c12_n12_l12() -> Scenario {
  initial(12, 12, [
    Edge { c: 0, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
    Edge { c: 4, n: 4 },
    Edge { c: 5, n: 5 },
    Edge { c: 6, n: 6 },
    Edge { c: 7, n: 7 },
    Edge { c: 8, n: 8 },
    Edge { c: 9, n: 9 },
    Edge { c: 10, n: 10 },
    Edge { c: 11, n: 11 },
  ])
}
test sat_fixture_c12_n12_l12() { fixture_only(scenario_c12_n12_l12(), 12, 12) }
test sat_anchor_c12_n12_l12() { anchor_only(scenario_c12_n12_l12()) }
test sat_all_c12_n12_l12() { all_handlers(scenario_c12_n12_l12()) }

fn scenario_c01_n16_l16() -> Scenario {
  initial(1, 16, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 0, n: 4 },
    Edge { c: 0, n: 5 },
    Edge { c: 0, n: 6 },
    Edge { c: 0, n: 7 },
    Edge { c: 0, n: 8 },
    Edge { c: 0, n: 9 },
    Edge { c: 0, n: 10 },
    Edge { c: 0, n: 11 },
    Edge { c: 0, n: 12 },
    Edge { c: 0, n: 13 },
    Edge { c: 0, n: 14 },
    Edge { c: 0, n: 15 },
  ])
}
test sat_fixture_c01_n16_l16() { fixture_only(scenario_c01_n16_l16(), 1, 16) }
test sat_anchor_c01_n16_l16() { anchor_only(scenario_c01_n16_l16()) }
test sat_all_c01_n16_l16() { all_handlers(scenario_c01_n16_l16()) }

fn scenario_c16_n01_l16() -> Scenario {
  initial(16, 1, [
    Edge { c: 0, n: 0 },
    Edge { c: 1, n: 0 },
    Edge { c: 2, n: 0 },
    Edge { c: 3, n: 0 },
    Edge { c: 4, n: 0 },
    Edge { c: 5, n: 0 },
    Edge { c: 6, n: 0 },
    Edge { c: 7, n: 0 },
    Edge { c: 8, n: 0 },
    Edge { c: 9, n: 0 },
    Edge { c: 10, n: 0 },
    Edge { c: 11, n: 0 },
    Edge { c: 12, n: 0 },
    Edge { c: 13, n: 0 },
    Edge { c: 14, n: 0 },
    Edge { c: 15, n: 0 },
  ])
}
test sat_fixture_c16_n01_l16() { fixture_only(scenario_c16_n01_l16(), 16, 1) }
test sat_anchor_c16_n01_l16() { anchor_only(scenario_c16_n01_l16()) }
test sat_all_c16_n01_l16() { all_handlers(scenario_c16_n01_l16()) }

fn scenario_c16_n16_l16() -> Scenario {
  initial(16, 16, [
    Edge { c: 0, n: 0 },
    Edge { c: 1, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 3, n: 3 },
    Edge { c: 4, n: 4 },
    Edge { c: 5, n: 5 },
    Edge { c: 6, n: 6 },
    Edge { c: 7, n: 7 },
    Edge { c: 8, n: 8 },
    Edge { c: 9, n: 9 },
    Edge { c: 10, n: 10 },
    Edge { c: 11, n: 11 },
    Edge { c: 12, n: 12 },
    Edge { c: 13, n: 13 },
    Edge { c: 14, n: 14 },
    Edge { c: 15, n: 15 },
  ])
}
test sat_fixture_c16_n16_l16() { fixture_only(scenario_c16_n16_l16(), 16, 16) }
test sat_anchor_c16_n16_l16() { anchor_only(scenario_c16_n16_l16()) }
test sat_all_c16_n16_l16() { all_handlers(scenario_c16_n16_l16()) }

fn scenario_shape_011d_c03_n04_l09() -> Scenario {
  initial(3, 4, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 3 },
    Edge { c: 1, n: 0 },
    Edge { c: 1, n: 2 },
    Edge { c: 1, n: 3 },
    Edge { c: 2, n: 1 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 3 },
  ])
}
test sat_fixture_shape_011d_c03_n04_l09() { fixture_only(scenario_shape_011d_c03_n04_l09(), 3, 4) }
test sat_anchor_shape_011d_c03_n04_l09() { anchor_only(scenario_shape_011d_c03_n04_l09()) }
test sat_all_shape_011d_c03_n04_l09() { all_handlers(scenario_shape_011d_c03_n04_l09()) }

fn scenario_c01_n17_l17() -> Scenario {
  initial(1, 17, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 1 },
    Edge { c: 0, n: 2 },
    Edge { c: 0, n: 3 },
    Edge { c: 0, n: 4 },
    Edge { c: 0, n: 5 },
    Edge { c: 0, n: 6 },
    Edge { c: 0, n: 7 },
    Edge { c: 0, n: 8 },
    Edge { c: 0, n: 9 },
    Edge { c: 0, n: 10 },
    Edge { c: 0, n: 11 },
    Edge { c: 0, n: 12 },
    Edge { c: 0, n: 13 },
    Edge { c: 0, n: 14 },
    Edge { c: 0, n: 15 },
    Edge { c: 0, n: 16 },
  ])
}
test sat_fixture_c01_n17_l17() { fixture_only(scenario_c01_n17_l17(), 1, 17) }
test sat_reject_c01_n17_l17() fail { anchor_only(scenario_c01_n17_l17()) }

fn scenario_c10_n20_l20() -> Scenario {
  initial(10, 20, [
    Edge { c: 0, n: 0 },
    Edge { c: 0, n: 10 },
    Edge { c: 1, n: 1 },
    Edge { c: 1, n: 11 },
    Edge { c: 2, n: 2 },
    Edge { c: 2, n: 12 },
    Edge { c: 3, n: 3 },
    Edge { c: 3, n: 13 },
    Edge { c: 4, n: 4 },
    Edge { c: 4, n: 14 },
    Edge { c: 5, n: 5 },
    Edge { c: 5, n: 15 },
    Edge { c: 6, n: 6 },
    Edge { c: 6, n: 16 },
    Edge { c: 7, n: 7 },
    Edge { c: 7, n: 17 },
    Edge { c: 8, n: 8 },
    Edge { c: 8, n: 18 },
    Edge { c: 9, n: 9 },
    Edge { c: 9, n: 19 },
  ])
}
test sat_fixture_c10_n20_l20() { fixture_only(scenario_c10_n20_l20(), 10, 20) }
test sat_reject_c10_n20_l20() fail { anchor_only(scenario_c10_n20_l20()) }
