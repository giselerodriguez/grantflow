use aiken/collection/list
use grantflow/tests/settlement_cases.{Scenario, disjoint, initial, matrix}

// Referencia de costo del escenario sintético, no exUnits del ledger.
// Se construye el mismo contexto que en project_settlement_scale_test,
// sin invocar ningún handler. Las comprobaciones de tamaño agregan
// un costo pequeño que también se incluye en la medición.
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

test fixture_disjoint_1() {
  fixture_only(initial(1, 1, disjoint(1)), 1, 1)
}

test fixture_disjoint_4() {
  fixture_only(initial(4, 4, disjoint(4)), 4, 4)
}

test fixture_fan_out_4() {
  fixture_only(initial(1, 4, matrix(1, 4)), 1, 4)
}

test fixture_fan_in_4() {
  fixture_only(initial(4, 1, matrix(4, 1)), 4, 1)
}

test fixture_dense_4() {
  fixture_only(initial(2, 2, matrix(2, 2)), 2, 2)
}

test fixture_disjoint_8() {
  fixture_only(initial(8, 8, disjoint(8)), 8, 8)
}

test fixture_fan_out_8() {
  fixture_only(initial(1, 8, matrix(1, 8)), 1, 8)
}

test fixture_fan_in_8() {
  fixture_only(initial(8, 1, matrix(8, 1)), 8, 1)
}

test fixture_dense_8() {
  fixture_only(initial(2, 4, matrix(2, 4)), 2, 4)
}

test fixture_disjoint_16() {
  fixture_only(initial(16, 16, disjoint(16)), 16, 16)
}

test fixture_fan_out_16() {
  fixture_only(initial(1, 16, matrix(1, 16)), 1, 16)
}

test fixture_fan_in_16() {
  fixture_only(initial(16, 1, matrix(16, 1)), 16, 1)
}

test fixture_dense_16() {
  fixture_only(initial(4, 4, matrix(4, 4)), 4, 4)
}
