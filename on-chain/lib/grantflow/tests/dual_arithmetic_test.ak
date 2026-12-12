use grantflow/dual_arithmetic.{derive_rate, recognize, budget_capacity, budget_remainder, residual_budget, add_quanta, debit_budget, full_required_lovelace}

// Vectores fijos idénticos a los de dual-arithmetic.test.mjs.

test derive_rate_01() {
  derive_rate(10, 3, 5) == Some(6)
}

test derive_rate_02() {
  derive_rate(60, 7, 3) == Some(140)
}

test derive_rate_03() {
  derive_rate(1, 1, 1) == Some(1)
}

test derive_rate_04() {
  derive_rate(18446744073709551615, 18446744073709551615, 1) == Some(340282366920938463426481119284349108225)
}

test derive_rate_05() {
  derive_rate(18446744073709551615, 1, 18446744073709551615) == Some(1)
}

test derive_rate_06() {
  derive_rate(7540113804746346429, 12200160415121876738, 7540113804746346429) == Some(12200160415121876738)
}

test derive_rate_07() {
  derive_rate(10, 6, 10) == None
}

test derive_rate_08() {
  derive_rate(10, 1, 3) == None
}

test derive_rate_09() {
  derive_rate(0, 1, 1) == None
}

test derive_rate_10() {
  derive_rate(1, 0, 1) == None
}

test derive_rate_11() {
  derive_rate(1, 1, 0) == None
}

test derive_rate_12() {
  derive_rate(-1, 1, 1) == None
}

test derive_rate_13() {
  derive_rate(1, -1, 1) == None
}

test derive_rate_14() {
  derive_rate(1, 1, -1) == None
}

test derive_rate_15() {
  derive_rate(18446744073709551616, 1, 1) == None
}

test derive_rate_16() {
  derive_rate(1, 18446744073709551616, 1) == None
}

test derive_rate_17() {
  derive_rate(1, 1, 18446744073709551616) == None
}

test recognize_01() {
  recognize(7, 14) == Some(98)
}

test recognize_02() {
  recognize(7, 0) == Some(0)
}

test recognize_03() {
  recognize(340282366920938463426481119284349108225, 18446744073709551615) == Some(6277101735386680762814942322444851025767571854389858533375)
}

test recognize_04() {
  recognize(1, 18446744073709551615) == Some(18446744073709551615)
}

test recognize_05() {
  recognize(1267650600228229401496703205376, 1152921504606846976) == Some(1461501637330902918203684832716283019655932542976)
}

test recognize_06() {
  recognize(0, 1) == None
}

test recognize_07() {
  recognize(-1, 1) == None
}

test recognize_08() {
  recognize(340282366920938463426481119284349108226, 1) == None
}

test recognize_09() {
  recognize(1, -1) == None
}

test recognize_10() {
  recognize(1, 18446744073709551616) == None
}

test budget_capacity_01() {
  budget_capacity(7, 100) == Some(14)
}

test budget_capacity_02() {
  budget_capacity(7, 0) == Some(0)
}

test budget_capacity_03() {
  budget_capacity(7, 6) == Some(0)
}

test budget_capacity_04() {
  budget_capacity(1, 115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935)
}

test budget_capacity_05() {
  budget_capacity(340282366920938463426481119284349108225, 115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(340282366920938463500268095579187314691)
}

test budget_capacity_06() {
  budget_capacity(0, 1) == None
}

test budget_capacity_07() {
  budget_capacity(-1, 1) == None
}

test budget_capacity_08() {
  budget_capacity(340282366920938463426481119284349108226, 1) == None
}

test budget_capacity_09() {
  budget_capacity(1, -1) == None
}

test budget_capacity_10() {
  budget_capacity(1, 115792089237316195423570985008687907853269984665640564039457584007913129639936) == None
}

test budget_remainder_01() {
  budget_remainder(7, 100) == Some(2)
}

test budget_remainder_02() {
  budget_remainder(7, 0) == Some(0)
}

test budget_remainder_03() {
  budget_remainder(7, 6) == Some(6)
}

test budget_remainder_04() {
  budget_remainder(7, 98) == Some(0)
}

test budget_remainder_05() {
  budget_remainder(1, 115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(0)
}

test budget_remainder_06() {
  budget_remainder(340282366920938463426481119284349108225, 115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(73786976294838206460)
}

test budget_remainder_07() {
  budget_remainder(0, 1) == None
}

test budget_remainder_08() {
  budget_remainder(340282366920938463426481119284349108226, 1) == None
}

test budget_remainder_09() {
  budget_remainder(1, -1) == None
}

test budget_remainder_10() {
  budget_remainder(1, 115792089237316195423570985008687907853269984665640564039457584007913129639936) == None
}

test residual_budget_01() {
  residual_budget(100, 30) == Some(70)
}

test residual_budget_02() {
  residual_budget(20, 30) == Some(0)
}

test residual_budget_03() {
  residual_budget(30, 30) == Some(0)
}

test residual_budget_04() {
  residual_budget(0, 0) == Some(0)
}

test residual_budget_05() {
  residual_budget(115792089237316195423570985008687907853269984665640564039457584007913129639935, 0) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935)
}

test residual_budget_06() {
  residual_budget(0, 115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(0)
}

test residual_budget_07() {
  residual_budget(-1, 0) == None
}

test residual_budget_08() {
  residual_budget(0, -1) == None
}

test residual_budget_09() {
  residual_budget(115792089237316195423570985008687907853269984665640564039457584007913129639936, 0) == None
}

test residual_budget_10() {
  residual_budget(0, 115792089237316195423570985008687907853269984665640564039457584007913129639936) == None
}

test add_quanta_01() {
  add_quanta(100, 30) == Some(130)
}

test add_quanta_02() {
  add_quanta(0, 0) == Some(0)
}

test add_quanta_03() {
  add_quanta(115792089237316195423570985008687907853269984665640564039457584007913129639934, 1) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935)
}

test add_quanta_04() {
  add_quanta(115792089237316195423570985008687907853269984665640564039457584007913129639935, 0) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935)
}

test add_quanta_05() {
  add_quanta(115792089237316195423570985008687907853269984665640564039457584007913129639935, 1) == None
}

test add_quanta_06() {
  add_quanta(115792089237316195423570985008687907853269984665640564039457584007913129639934, 2) == None
}

test add_quanta_07() {
  add_quanta(-1, 1) == None
}

test add_quanta_08() {
  add_quanta(1, -1) == None
}

test add_quanta_09() {
  add_quanta(115792089237316195423570985008687907853269984665640564039457584007913129639936, 0) == None
}

test add_quanta_10() {
  add_quanta(0, 115792089237316195423570985008687907853269984665640564039457584007913129639936) == None
}

test debit_budget_01() {
  debit_budget(100, 30, 70) == Some(100)
}

test debit_budget_02() {
  debit_budget(100, 30, 71) == None
}

test debit_budget_03() {
  debit_budget(100, 30, 0) == None
}

test debit_budget_04() {
  debit_budget(100, 30, -1) == None
}

test debit_budget_05() {
  debit_budget(20, 30, 1) == None
}

test debit_budget_06() {
  debit_budget(30, 30, 1) == None
}

test debit_budget_07() {
  debit_budget(115792089237316195423570985008687907853269984665640564039457584007913129639935, 115792089237316195423570985008687907853269984665640564039457584007913129639934, 1) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935)
}

test debit_budget_08() {
  debit_budget(115792089237316195423570985008687907853269984665640564039457584007913129639935, 115792089237316195423570985008687907853269984665640564039457584007913129639935, 1) == None
}

test debit_budget_09() {
  debit_budget(115792089237316195423570985008687907853269984665640564039457584007913129639936, 0, 1) == None
}

test debit_budget_10() {
  debit_budget(115792089237316195423570985008687907853269984665640564039457584007913129639935, 0, 115792089237316195423570985008687907853269984665640564039457584007913129639936) == None
}

test debit_budget_11() {
  debit_budget(115792089237316195423570985008687907853269984665640564039457584007913129639935, -1, 1) == None
}

test debit_budget_12() {
  debit_budget(115792089237316195423570985008687907853269984665640564039457584007913129639935, 115792089237316195423570985008687907853269984665640564039457584007913129639936, 1) == None
}

test full_required_lovelace_01() {
  full_required_lovelace(7, 98, 98) == Some(14)
}

test full_required_lovelace_02() {
  full_required_lovelace(7, 100, 100) == None
}

test full_required_lovelace_03() {
  full_required_lovelace(7, 98, 70) == None
}

test full_required_lovelace_04() {
  full_required_lovelace(7, 0, 0) == Some(0)
}

test full_required_lovelace_05() {
  full_required_lovelace(7, 98, 100) == Some(14)
}

test full_required_lovelace_06() {
  full_required_lovelace(1, 115792089237316195423570985008687907853269984665640564039457584007913129639935, 115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935)
}

test full_required_lovelace_07() {
  full_required_lovelace(7, -1, 0) == None
}

test full_required_lovelace_08() {
  full_required_lovelace(7, 0, -1) == None
}

test full_required_lovelace_09() {
  full_required_lovelace(0, 0, 0) == None
}

test full_required_lovelace_10() {
  full_required_lovelace(340282366920938463426481119284349108226, 0, 0) == None
}

test full_required_lovelace_11() {
  full_required_lovelace(1, 115792089237316195423570985008687907853269984665640564039457584007913129639936, 115792089237316195423570985008687907853269984665640564039457584007913129639935) == None
}

test full_required_lovelace_12() {
  full_required_lovelace(1, 115792089237316195423570985008687907853269984665640564039457584007913129639935, 115792089237316195423570985008687907853269984665640564039457584007913129639936) == None
}
