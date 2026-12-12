use aiken/collection/list
use grantflow/dual_arithmetic.{max_u64, max_rate, max_quanta}
use grantflow/agreement_budget
use grantflow/types.{AgreementCharge, AgreementBudget, CategoryBudget, NeedBudget}
use grantflow/dual_agreement.{DualAgreementIdentity, DualAgreementTerms, DualAgreement, DualAgreementLine, Fixed, Percentage, CappedPercentage, Floor, Ceil, valid_dual_budget, valid_dual_agreement, initial_dual_agreement, revise_agreement, valid_agreement_revision, debit_dual_agreement, debit_dual_agreement_once, debit_dual_agreement_grouped, valid_dual_agreement_debit, evaluate_authorization, evaluate_obligation}

const a = #"0101010101010101010101010101010101010101010101010101010101010101"
const b = #"0202020202020202020202020202020202020202020202020202020202020202"
const c = #"0303030303030303030303030303030303030303030303030303030303030303"
fn identity() -> DualAgreementIdentity {
  DualAgreementIdentity { project_policy: #"11111111111111111111111111111111111111111111111111111111", agreement_id: #"2222222222222222222222222222222222222222222222222222222222222222", funder: #"33333333333333333333333333333333333333333333333333333333" }
}
fn terms() -> DualAgreementTerms {
  DualAgreementTerms { version: 1, evidence_hash: #"4444444444444444444444444444444444444444444444444444444444444444", valid_from: 100, valid_until: 200 }
}
fn next_terms() -> DualAgreementTerms {
  let t = terms()
  DualAgreementTerms { ..t, version: 2 }
}
fn budget() -> AgreementBudget {
  AgreementBudget { total_limit: 100, spent: 30,
    categories: [CategoryBudget { category: #"01", limit: 70, spent: 20 }, CategoryBudget { category: #"02", limit: 50, spent: 10 }],
    needs: [NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 20 }, NeedBudget { obligation_key: b, category: #"01", limit: 60, spent: 0 }, NeedBudget { obligation_key: c, category: #"02", limit: 50, spent: 10 }],
  }
}
fn zero_budget() -> AgreementBudget {
  AgreementBudget { total_limit: 100, spent: 0,
    categories: [CategoryBudget { category: #"01", limit: 70, spent: 0 }, CategoryBudget { category: #"02", limit: 50, spent: 0 }],
    needs: [NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 0 }, NeedBudget { obligation_key: b, category: #"01", limit: 60, spent: 0 }, NeedBudget { obligation_key: c, category: #"02", limit: 50, spent: 0 }],
  }
}
fn state() -> DualAgreement { DualAgreement { identity: identity(), terms: terms(), budget: budget() } }
fn line(key: ByteArray, category: ByteArray, lovelace: Int) -> DualAgreementLine { DualAgreementLine { obligation_key: key, category, lovelace } }
fn single() -> List<DualAgreementLine> { [line(a,#"01",1)] }
fn repeat_line(n: Int) -> List<DualAgreementLine> { if n <= 0 { [] } else { [line(a,#"01",1), ..repeat_line(n - 1)] } }

test initial_valid() { valid_dual_agreement(state()) && initial_dual_agreement(identity(),terms(),zero_budget()) != None }
test rejects_initial_history() { initial_dual_agreement(identity(),terms(),budget()) == None }
test rejects_initial_version_two() { initial_dual_agreement(identity(),next_terms(),zero_budget()) == None }
test rejects_bad_identity() {

  let s = state()
  let i = s.identity
  !valid_dual_agreement(DualAgreement { ..s, identity: DualAgreementIdentity { ..i, funder: #"00" } })
}
test rejects_empty_window() {

  let s = state()
  let t = s.terms
  !valid_dual_agreement(DualAgreement { ..s, terms: DualAgreementTerms { ..t, valid_until: 100 } })
}
test rejects_total_overflow() {

  let x = budget()
  !valid_dual_budget(AgreementBudget { ..x, total_limit: max_quanta + 1 })
}
test rejects_total_inconsistent() {

  let x = budget()
  !valid_dual_budget(AgreementBudget { ..x, spent: 31 })
}
test rejects_empty_categories() {

  let x = budget()
  !valid_dual_budget(AgreementBudget { ..x, categories: [] })
}
test rejects_empty_category() {

  let x = zero_budget()
  !valid_dual_budget(AgreementBudget { ..x, categories: [CategoryBudget { category: #"", limit: 1, spent: 0 }], needs: [] })
}
test rejects_duplicate_categories() {

  let x = zero_budget()
  let e = CategoryBudget { category: #"01", limit: 1, spent: 0 }
  !valid_dual_budget(AgreementBudget { ..x, categories: [e,e], needs: [] })
}
test rejects_unknown_category() {

  let x = zero_budget()
  !valid_dual_budget(AgreementBudget { ..x, needs: [NeedBudget { obligation_key: a, category: #"03", limit: 1, spent: 0 }] })
}
test rejects_duplicate_needs() {

  let x = zero_budget()
  let e = NeedBudget { obligation_key: a, category: #"01", limit: 1, spent: 0 }
  !valid_dual_budget(AgreementBudget { ..x, needs: [e,e] })
}
test accepts_reduction_preserves_history() {
  let s = state()
  let x = s.budget
  let reduced = AgreementBudget { ..x, total_limit: 20 }
  let expected = DualAgreement { ..s, terms: next_terms(), budget: reduced }
  revise_agreement(s,1,next_terms(),reduced) == Some(expected) && valid_agreement_revision(s,1,expected) && debit_dual_agreement(expected,2,1,single()) == None
}
test accepts_increase_after_reduction() {
  let s = state()
  let x = s.budget
  expect Some(down) = revise_agreement(s,1,next_terms(),AgreementBudget { ..x, total_limit: 0 })
  let t = next_terms()
  expect Some(up) = revise_agreement(down,2,DualAgreementTerms { ..t, version: 3 },x)
  expect Some(paid) = debit_dual_agreement(up,3,7,single())
  paid.budget.spent == 37
}
test rejects_reset() { revise_agreement(state(),1,next_terms(),zero_budget()) == None }
test rejects_reallocation_same_category() {
  let x = budget()
  let changed = AgreementBudget { ..x, needs: [NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 19 }, NeedBudget { obligation_key: b, category: #"01", limit: 60, spent: 1 }, NeedBudget { obligation_key: c, category: #"02", limit: 50, spent: 10 }] }
  valid_dual_budget(changed) && revise_agreement(state(),1,next_terms(),changed) == None
}
test rejects_reclassification() {
  let x = budget()
  let changed = AgreementBudget { ..x, needs: [NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 20 }, NeedBudget { obligation_key: b, category: #"02", limit: 60, spent: 0 }, NeedBudget { obligation_key: c, category: #"02", limit: 50, spent: 10 }] }
  valid_dual_budget(changed) && revise_agreement(state(),1,next_terms(),changed) == None
}
test rejects_remove_unused_need() {
  let x = budget()
  let changed = AgreementBudget { ..x, needs: [NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 20 }, NeedBudget { obligation_key: c, category: #"02", limit: 50, spent: 10 }] }
  valid_dual_budget(changed) && revise_agreement(state(),1,next_terms(),changed) == None
}
test rejects_version_jump() {

  let t = next_terms()
  revise_agreement(state(),1,DualAgreementTerms { ..t, version: 3 },budget()) == None
}
test rejects_stale_revision() { revise_agreement(state(),0,next_terms(),budget()) == None }
test rejects_version_overflow() {

  let s = state()
  let t = terms()
  let high = DualAgreement { ..s, terms: DualAgreementTerms { ..t, version: max_u64 } }
  revise_agreement(high,max_u64,DualAgreementTerms { ..t, version: max_u64 + 1 },budget()) == None
}
test rejects_change_funder() {

  let s = state()
  let i = s.identity
  let after = DualAgreement { ..s, terms: next_terms(), identity: DualAgreementIdentity { ..i, funder: #"66666666666666666666666666666666666666666666666666666666" } }
  !valid_agreement_revision(s,1,after)
}
test debit_all_scopes() {
  let s = state()
  let lines = [line(a,#"01",2),line(b,#"01",3),line(c,#"02",1)]
  let expected = AgreementBudget { total_limit: 100, spent: 72,
    categories: [CategoryBudget { category: #"01", limit: 70, spent: 55 }, CategoryBudget { category: #"02", limit: 50, spent: 17 }],
    needs: [NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 34 }, NeedBudget { obligation_key: b, category: #"01", limit: 60, spent: 21 }, NeedBudget { obligation_key: c, category: #"02", limit: 50, spent: 17 }],
  }
  valid_dual_agreement_debit(s,1,7,lines,DualAgreement { ..s, budget: expected })
}
test historical_rate_changes() {
  expect Some(x) = debit_dual_agreement(state(),1,7,single())
  expect Some(y) = debit_dual_agreement(x,1,9,single())
  y.budget.spent == 46
}
test rejects_stale_debit() { debit_dual_agreement(state(),2,7,single()) == None }
test rejects_zero_rate() { debit_dual_agreement(state(),1,0,single()) == None }
test rejects_rate_overflow() { debit_dual_agreement(state(),1,max_rate + 1,single()) == None }
test rejects_empty_lines() { debit_dual_agreement(state(),1,1,[]) == None }
test rejects_excess_lines() { debit_dual_agreement(state(),1,1,repeat_line(17)) == None }
test accepts_sixteen_lines() { debit_dual_agreement(state(),1,1,repeat_line(16)) != None }
test rejects_zero_line() { debit_dual_agreement(state(),1,1,[line(a,#"01",0)]) == None }
test rejects_negative_line() { debit_dual_agreement(state(),1,1,[line(a,#"01",-1)]) == None }
test rejects_line_overflow() { debit_dual_agreement(state(),1,1,[line(a,#"01",max_u64 + 1)]) == None }
test rejects_wrong_category() { debit_dual_agreement(state(),1,1,[line(a,#"02",1)]) == None }
test rejects_unknown_need() { debit_dual_agreement(state(),1,1,[line(#"ff",#"01",1)]) == None }
test rejects_need_cap() { debit_dual_agreement(state(),1,7,[line(a,#"01",2),line(a,#"01",1)]) == None }
test rejects_category_cap() { debit_dual_agreement(state(),1,1,[line(a,#"01",20),line(b,#"01",31)]) == None }
test rejects_total_cap() { debit_dual_agreement(state(),1,1,[line(b,#"01",40),line(c,#"02",31)]) == None }
test fragmentation_same_state() { debit_dual_agreement(state(),1,7,[line(a,#"01",2)]) == debit_dual_agreement(state(),1,7,[line(a,#"01",1),line(a,#"01",1)]) }
test rejects_modified_debit_successor() {

  let s = state()
  expect Some(n) = debit_dual_agreement(s,1,7,single())
  let x = n.budget
  !valid_dual_agreement_debit(s,1,7,single(),DualAgreement { ..n, budget: AgreementBudget { ..x, total_limit: 99 } })
}
test largest_line_and_accumulator() {
  let x = AgreementBudget { total_limit: max_quanta, spent: 0, categories: [CategoryBudget { category: #"01", limit: max_quanta, spent: 0 }], needs: [NeedBudget { obligation_key: a, category: #"01", limit: max_quanta, spent: 0 }] }
  let s = state()
  expect Some(n) = debit_dual_agreement(DualAgreement { ..s, budget: x },1,max_rate,[line(a,#"01",max_u64)])
  n.budget.spent == max_rate * max_u64
}
test accumulator_boundary() {
  let near = max_quanta - 1
  let x = AgreementBudget { total_limit: max_quanta, spent: near, categories: [CategoryBudget { category: #"01", limit: max_quanta, spent: near }], needs: [NeedBudget { obligation_key: a, category: #"01", limit: max_quanta, spent: near }] }
  let s = state()
  let high = DualAgreement { ..s, budget: x }
  expect Some(n) = debit_dual_agreement(high,1,1,single())
  n.budget.spent == max_quanta && debit_dual_agreement(high,1,2,single()) == None
}

test formula_fixed() {
  let formula = Fixed { amount: 80 }
  evaluate_authorization(formula,100) == Some(80) &&
    evaluate_obligation(formula,100,Floor) == Some(80) &&
    evaluate_obligation(formula,100,Ceil) == Some(80)
}

test formula_percent() {
  let formula = Percentage { p: 2, q: 5 }
  evaluate_authorization(formula,101) == Some(40) &&
    evaluate_obligation(formula,101,Floor) == Some(40) &&
    evaluate_obligation(formula,101,Ceil) == Some(41)
}

test formula_binding_cap() {
  let formula = CappedPercentage { p: 2, q: 5, cap: 30 }
  evaluate_authorization(formula,101) == Some(30) &&
    evaluate_obligation(formula,101,Floor) == Some(30) &&
    evaluate_obligation(formula,101,Ceil) == Some(30)
}

test formula_nonbinding_cap() {
  let formula = CappedPercentage { p: 2, q: 5, cap: 50 }
  evaluate_authorization(formula,101) == Some(40) &&
    evaluate_obligation(formula,101,Floor) == Some(40) &&
    evaluate_obligation(formula,101,Ceil) == Some(41)
}

test formula_between_rounds() {
  let formula = CappedPercentage { p: 2, q: 5, cap: 40 }
  evaluate_authorization(formula,101) == Some(40) &&
    evaluate_obligation(formula,101,Floor) == Some(40) &&
    evaluate_obligation(formula,101,Ceil) == Some(40)
}

test formula_zero_base() {
  let formula = Percentage { p: 2, q: 5 }
  evaluate_authorization(formula,0) == Some(0) &&
    evaluate_obligation(formula,0,Floor) == Some(0) &&
    evaluate_obligation(formula,0,Ceil) == Some(0)
}

test formula_zero_canonical() {
  let formula = Percentage { p: 0, q: 1 }
  evaluate_authorization(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(0) &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935,Floor) == Some(0) &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935,Ceil) == Some(0)
}

test formula_hundred_percent() {
  let formula = Percentage { p: 1, q: 1 }
  evaluate_authorization(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935) &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935,Floor) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935) &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935,Ceil) == Some(115792089237316195423570985008687907853269984665640564039457584007913129639935)
}

test formula_largest_base() {
  let formula = Percentage { p: 18446744073709551614, q: 18446744073709551615 }
  evaluate_authorization(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935) == Some(115792089237316195417293883273301227089093912875511959159873407211943617363966) &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935,Floor) == Some(115792089237316195417293883273301227089093912875511959159873407211943617363966) &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639935,Ceil) == Some(115792089237316195417293883273301227089093912875511959159873407211943617363966)
}

test formula_zero_denominator() {
  let formula = Percentage { p: 1, q: 0 }
  evaluate_authorization(formula,100) == None &&
    evaluate_obligation(formula,100,Floor) == None &&
    evaluate_obligation(formula,100,Ceil) == None
}

test formula_not_reduced() {
  let formula = Percentage { p: 2, q: 4 }
  evaluate_authorization(formula,100) == None &&
    evaluate_obligation(formula,100,Floor) == None &&
    evaluate_obligation(formula,100,Ceil) == None
}

test formula_above_one() {
  let formula = Percentage { p: 2, q: 1 }
  evaluate_authorization(formula,100) == None &&
    evaluate_obligation(formula,100,Floor) == None &&
    evaluate_obligation(formula,100,Ceil) == None
}

test formula_negative() {
  let formula = Percentage { p: -1, q: 2 }
  evaluate_authorization(formula,100) == None &&
    evaluate_obligation(formula,100,Floor) == None &&
    evaluate_obligation(formula,100,Ceil) == None
}

test formula_denominator_overflow() {
  let formula = Percentage { p: 1, q: 18446744073709551616 }
  evaluate_authorization(formula,100) == None &&
    evaluate_obligation(formula,100,Floor) == None &&
    evaluate_obligation(formula,100,Ceil) == None
}

test formula_base_overflow() {
  let formula = Percentage { p: 1, q: 2 }
  evaluate_authorization(formula,115792089237316195423570985008687907853269984665640564039457584007913129639936) == None &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639936,Floor) == None &&
    evaluate_obligation(formula,115792089237316195423570985008687907853269984665640564039457584007913129639936,Ceil) == None
}

test formula_fixed_overflow() {
  let formula = Fixed { amount: 115792089237316195423570985008687907853269984665640564039457584007913129639936 }
  evaluate_authorization(formula,100) == None &&
    evaluate_obligation(formula,100,Floor) == None &&
    evaluate_obligation(formula,100,Ceil) == None
}

test formula_negative_cap() {
  let formula = CappedPercentage { p: 1, q: 2, cap: -1 }
  evaluate_authorization(formula,100) == None &&
    evaluate_obligation(formula,100,Floor) == None &&
    evaluate_obligation(formula,100,Ceil) == None
}

test formula_aggregate_rounding() {
  let formula = Percentage { p: 1, q: 2 }
  evaluate_authorization(formula,2) == Some(1) && evaluate_authorization(formula,1) == Some(0)
}

test depleted_category_does_not_block_other_category() {
  let s = state()
  let x = s.budget
  let down = AgreementBudget { ..x, categories: [CategoryBudget { category: #"01", limit: 0, spent: 20 }, CategoryBudget { category: #"02", limit: 50, spent: 10 }] }
  expect Some(n) = revise_agreement(s,1,next_terms(),down)
  expect Some(paid) = debit_dual_agreement(n,2,1,[line(c,#"02",1)])
  debit_dual_agreement(n,2,1,single()) == None && paid.budget.spent == 31
}

// C5A: prueba de equivalencia de aceptación y sucesor, no sólo booleanos.
fn once_same(s: DualAgreement, version: Int, k: Int, lines: List<DualAgreementLine>, accepted: Bool) -> Bool {
  let reference = debit_dual_agreement(s, version, k, lines)
  let candidate = debit_dual_agreement_once(s, version, k, lines)
  reference == candidate && (candidate != None) == accepted
}
test once_budget_multiscope() { once_same(state(), 1, 7, [line(a,#"01",2),line(b,#"01",3),line(c,#"02",1)], True) }
test once_budget_sixteen_charges() { once_same(state(), 1, 1, repeat_line(16), True) }
test once_budget_seventeen_charges() { once_same(state(), 1, 1, repeat_line(17), False) }
test once_budget_empty_charges() { once_same(state(), 1, 1, [], False) }
test once_budget_wrong_version() { once_same(state(), 2, 1, single(), False) }
test once_budget_wrong_rate() { once_same(state(), 1, max_rate + 1, single(), False) }
test once_budget_zero_charge() { once_same(state(), 1, 1, [line(a,#"01",0)], False) }
test once_budget_negative_charge() { once_same(state(), 1, 1, [line(a,#"01",-1)], False) }
test once_budget_charge_overflow() { once_same(state(), 1, 1, [line(a,#"01",max_u64 + 1)], False) }
test once_budget_wrong_category() { once_same(state(), 1, 1, [line(a,#"02",1)], False) }
test once_budget_unknown_need() { once_same(state(), 1, 1, [line(#"ff",#"01",1)], False) }
test once_budget_need_cap() { once_same(state(), 1, 7, [line(a,#"01",2),line(a,#"01",1)], False) }
test once_budget_category_cap() { once_same(state(), 1, 1, [line(a,#"01",20),line(b,#"01",31)], False) }
test once_budget_total_cap() { once_same(state(), 1, 1, [line(b,#"01",40),line(c,#"02",31)], False) }
test once_budget_invalid_identity() {
  let s = state()
  let i = s.identity
  once_same(DualAgreement { ..s, identity: DualAgreementIdentity { ..i, funder: #"00" } }, 1, 1, single(), False)
}
test once_budget_invalid_terms() {
  let s = state()
  let t = s.terms
  once_same(DualAgreement { ..s, terms: DualAgreementTerms { ..t, valid_until: t.valid_from } }, 1, 1, single(), False)
}
test once_budget_invalid_total() {
  let s = state()
  let x = s.budget
  once_same(DualAgreement { ..s, budget: AgreementBudget { ..x, spent: 31 } }, 1, 1, single(), False)
}
test once_budget_duplicate_need() {
  let s = state()
  let x = s.budget
  let e = NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 0 }
  once_same(DualAgreement { ..s, budget: AgreementBudget { ..x, needs: [e, e] } }, 1, 1, single(), False)
}
test once_budget_empty_categories() {
  let s = state()
  let x = s.budget
  once_same(DualAgreement { ..s, budget: AgreementBudget { ..x, categories: [] } }, 1, 1, single(), False)
}
test once_budget_preserve_depleted_unrelated_category() {
  let s = state()
  let x = s.budget
  let down = AgreementBudget { ..x, categories: [CategoryBudget { category: #"01", limit: 0, spent: 20 }, CategoryBudget { category: #"02", limit: 50, spent: 10 }] }
  expect Some(n) = revise_agreement(s,1,next_terms(),down)
  once_same(n,2,1,[line(c,#"02",1)],True) && once_same(n,2,1,single(),False)
}
test once_budget_preserve_historical_rate() {
  expect Some(x) = debit_dual_agreement_once(state(),1,7,single())
  once_same(x,1,9,single(),True)
}

// Límites exactos con identidades únicas y estructura válida.
fn once_categories() -> List<CategoryBudget> {
  list.map([#"01", #"02", #"03", #"04", #"05", #"06", #"07", #"08", #"09", #"0a", #"0b", #"0c", #"0d", #"0e", #"0f", #"10"], fn(id) { CategoryBudget { category: id, limit: 100, spent: 0 } })
}
fn once_needs() -> List<NeedBudget> {
  list.map([
    #"0000000000000000000000000000000000000000000000000000000000000001",
    #"0000000000000000000000000000000000000000000000000000000000000002",
    #"0000000000000000000000000000000000000000000000000000000000000003",
    #"0000000000000000000000000000000000000000000000000000000000000004",
    #"0000000000000000000000000000000000000000000000000000000000000005",
    #"0000000000000000000000000000000000000000000000000000000000000006",
    #"0000000000000000000000000000000000000000000000000000000000000007",
    #"0000000000000000000000000000000000000000000000000000000000000008",
    #"0000000000000000000000000000000000000000000000000000000000000009",
    #"000000000000000000000000000000000000000000000000000000000000000a",
    #"000000000000000000000000000000000000000000000000000000000000000b",
    #"000000000000000000000000000000000000000000000000000000000000000c",
    #"000000000000000000000000000000000000000000000000000000000000000d",
    #"000000000000000000000000000000000000000000000000000000000000000e",
    #"000000000000000000000000000000000000000000000000000000000000000f",
    #"0000000000000000000000000000000000000000000000000000000000000010",
    #"0000000000000000000000000000000000000000000000000000000000000011",
    #"0000000000000000000000000000000000000000000000000000000000000012",
    #"0000000000000000000000000000000000000000000000000000000000000013",
    #"0000000000000000000000000000000000000000000000000000000000000014",
    #"0000000000000000000000000000000000000000000000000000000000000015",
    #"0000000000000000000000000000000000000000000000000000000000000016",
    #"0000000000000000000000000000000000000000000000000000000000000017",
    #"0000000000000000000000000000000000000000000000000000000000000018",
    #"0000000000000000000000000000000000000000000000000000000000000019",
    #"000000000000000000000000000000000000000000000000000000000000001a",
    #"000000000000000000000000000000000000000000000000000000000000001b",
    #"000000000000000000000000000000000000000000000000000000000000001c",
    #"000000000000000000000000000000000000000000000000000000000000001d",
    #"000000000000000000000000000000000000000000000000000000000000001e",
    #"000000000000000000000000000000000000000000000000000000000000001f",
    #"0000000000000000000000000000000000000000000000000000000000000020"
  ], fn(id) { NeedBudget { obligation_key: id, category: #"01", limit: 100, spent: 0 } })
}
test once_budget_category_bound() {
  let s = state()
  let b = zero_budget()
  let cats = once_categories()
  let valid = AgreementBudget { ..b, categories: cats }
  let excess = AgreementBudget { ..valid, categories: list.concat(cats, [CategoryBudget { category: #"11", limit: 100, spent: 0 }]) }
  once_same(DualAgreement { ..s, budget: valid },1,1,single(),True) &&
    once_same(DualAgreement { ..s, budget: excess },1,1,single(),False)
}
test once_budget_need_bound() {
  let s = state()
  let b = zero_budget()
  let needs = once_needs()
  let valid = AgreementBudget { ..b, needs: needs }
  let excess = AgreementBudget { ..valid, needs: list.concat(needs, [NeedBudget { obligation_key: a, category: #"01", limit: 100, spent: 0 }]) }
  let key = #"0000000000000000000000000000000000000000000000000000000000000001"
  once_same(DualAgreement { ..s, budget: valid },1,1,[line(key,#"01",1)],True) &&
    once_same(DualAgreement { ..s, budget: excess },1,1,[line(key,#"01",1)],False)
}
test once_budget_wrong_category_history() {
  let s = state()
  let x = s.budget
  let changed = AgreementBudget { ..x, categories: [CategoryBudget { category: #"01", limit: 70, spent: 21 }, CategoryBudget { category: #"02", limit: 50, spent: 9 }] }
  once_same(DualAgreement { ..s, budget: changed },1,1,single(),False)
}

fn grouped_same(s: DualAgreement, version: Int, k: Int, lines: List<DualAgreementLine>, accepted: Bool) -> Bool {
  let reference = debit_dual_agreement_once(s, version, k, lines)
  let candidate = debit_dual_agreement_grouped(s, version, k, lines)
  reference == candidate && (candidate != None) == accepted
}
test grouped_budget_multiscope() { grouped_same(state(), 1, 7, [line(a,#"01",2),line(b,#"01",3),line(c,#"02",1)], True) }
test grouped_budget_sixteen_charges() { grouped_same(state(), 1, 1, repeat_line(16), True) }
test grouped_budget_seventeen_charges() { grouped_same(state(), 1, 1, repeat_line(17), False) }
test grouped_budget_empty_charges() { grouped_same(state(), 1, 1, [], False) }
test grouped_budget_wrong_version() { grouped_same(state(), 2, 1, single(), False) }
test grouped_budget_wrong_rate() { grouped_same(state(), 1, max_rate + 1, single(), False) }
test grouped_budget_zero_charge() { grouped_same(state(), 1, 1, [line(a,#"01",0)], False) }
test grouped_budget_negative_charge() { grouped_same(state(), 1, 1, [line(a,#"01",-1)], False) }
test grouped_budget_charge_overflow() { grouped_same(state(), 1, 1, [line(a,#"01",max_u64 + 1)], False) }
test grouped_budget_wrong_category() { grouped_same(state(), 1, 1, [line(a,#"02",1)], False) }
test grouped_budget_unknown_need() { grouped_same(state(), 1, 1, [line(#"ff",#"01",1)], False) }
test grouped_budget_need_cap() { grouped_same(state(), 1, 7, [line(a,#"01",2),line(a,#"01",1)], False) }
test grouped_budget_category_cap() { grouped_same(state(), 1, 1, [line(a,#"01",20),line(b,#"01",31)], False) }
test grouped_budget_total_cap() { grouped_same(state(), 1, 1, [line(b,#"01",40),line(c,#"02",31)], False) }
test grouped_budget_invalid_identity() {
  let s = state()
  let i = s.identity
  grouped_same(DualAgreement { ..s, identity: DualAgreementIdentity { ..i, funder: #"00" } }, 1, 1, single(), False)
}
test grouped_budget_invalid_terms() {
  let s = state()
  let t = s.terms
  grouped_same(DualAgreement { ..s, terms: DualAgreementTerms { ..t, valid_until: t.valid_from } }, 1, 1, single(), False)
}
test grouped_budget_invalid_total() {
  let s = state()
  let x = s.budget
  grouped_same(DualAgreement { ..s, budget: AgreementBudget { ..x, spent: 31 } }, 1, 1, single(), False)
}
test grouped_budget_duplicate_need() {
  let s = state()
  let x = s.budget
  let e = NeedBudget { obligation_key: a, category: #"01", limit: 40, spent: 0 }
  grouped_same(DualAgreement { ..s, budget: AgreementBudget { ..x, needs: [e, e] } }, 1, 1, single(), False)
}
test grouped_budget_empty_categories() {
  let s = state()
  let x = s.budget
  grouped_same(DualAgreement { ..s, budget: AgreementBudget { ..x, categories: [] } }, 1, 1, single(), False)
}
test grouped_budget_preserve_depleted_unrelated_category() {
  let s = state()
  let x = s.budget
  let down = AgreementBudget { ..x, categories: [CategoryBudget { category: #"01", limit: 0, spent: 20 }, CategoryBudget { category: #"02", limit: 50, spent: 10 }] }
  expect Some(n) = revise_agreement(s,1,next_terms(),down)
  grouped_same(n,2,1,[line(c,#"02",1)],True) && grouped_same(n,2,1,single(),False)
}
test grouped_budget_preserve_historical_rate() {
  expect Some(x) = debit_dual_agreement_grouped(state(),1,7,single())
  grouped_same(x,1,9,single(),True)
}

// Límites exactos con identidades únicas y estructura válida.
fn grouped_categories() -> List<CategoryBudget> {
  list.map([#"01", #"02", #"03", #"04", #"05", #"06", #"07", #"08", #"09", #"0a", #"0b", #"0c", #"0d", #"0e", #"0f", #"10"], fn(id) { CategoryBudget { category: id, limit: 100, spent: 0 } })
}
fn grouped_needs() -> List<NeedBudget> {
  list.map([
    #"0000000000000000000000000000000000000000000000000000000000000001",
    #"0000000000000000000000000000000000000000000000000000000000000002",
    #"0000000000000000000000000000000000000000000000000000000000000003",
    #"0000000000000000000000000000000000000000000000000000000000000004",
    #"0000000000000000000000000000000000000000000000000000000000000005",
    #"0000000000000000000000000000000000000000000000000000000000000006",
    #"0000000000000000000000000000000000000000000000000000000000000007",
    #"0000000000000000000000000000000000000000000000000000000000000008",
    #"0000000000000000000000000000000000000000000000000000000000000009",
    #"000000000000000000000000000000000000000000000000000000000000000a",
    #"000000000000000000000000000000000000000000000000000000000000000b",
    #"000000000000000000000000000000000000000000000000000000000000000c",
    #"000000000000000000000000000000000000000000000000000000000000000d",
    #"000000000000000000000000000000000000000000000000000000000000000e",
    #"000000000000000000000000000000000000000000000000000000000000000f",
    #"0000000000000000000000000000000000000000000000000000000000000010",
    #"0000000000000000000000000000000000000000000000000000000000000011",
    #"0000000000000000000000000000000000000000000000000000000000000012",
    #"0000000000000000000000000000000000000000000000000000000000000013",
    #"0000000000000000000000000000000000000000000000000000000000000014",
    #"0000000000000000000000000000000000000000000000000000000000000015",
    #"0000000000000000000000000000000000000000000000000000000000000016",
    #"0000000000000000000000000000000000000000000000000000000000000017",
    #"0000000000000000000000000000000000000000000000000000000000000018",
    #"0000000000000000000000000000000000000000000000000000000000000019",
    #"000000000000000000000000000000000000000000000000000000000000001a",
    #"000000000000000000000000000000000000000000000000000000000000001b",
    #"000000000000000000000000000000000000000000000000000000000000001c",
    #"000000000000000000000000000000000000000000000000000000000000001d",
    #"000000000000000000000000000000000000000000000000000000000000001e",
    #"000000000000000000000000000000000000000000000000000000000000001f",
    #"0000000000000000000000000000000000000000000000000000000000000020"
  ], fn(id) { NeedBudget { obligation_key: id, category: #"01", limit: 100, spent: 0 } })
}
test grouped_budget_category_bound() {
  let s = state()
  let b = zero_budget()
  let cats = grouped_categories()
  let valid = AgreementBudget { ..b, categories: cats }
  let excess = AgreementBudget { ..valid, categories: list.concat(cats, [CategoryBudget { category: #"11", limit: 100, spent: 0 }]) }
  grouped_same(DualAgreement { ..s, budget: valid },1,1,single(),True) &&
    grouped_same(DualAgreement { ..s, budget: excess },1,1,single(),False)
}
test grouped_budget_need_bound() {
  let s = state()
  let b = zero_budget()
  let needs = grouped_needs()
  let valid = AgreementBudget { ..b, needs: needs }
  let excess = AgreementBudget { ..valid, needs: list.concat(needs, [NeedBudget { obligation_key: a, category: #"01", limit: 100, spent: 0 }]) }
  let key = #"0000000000000000000000000000000000000000000000000000000000000001"
  grouped_same(DualAgreement { ..s, budget: valid },1,1,[line(key,#"01",1)],True) &&
    grouped_same(DualAgreement { ..s, budget: excess },1,1,[line(key,#"01",1)],False)
}
test grouped_budget_wrong_category_history() {
  let s = state()
  let x = s.budget
  let changed = AgreementBudget { ..x, categories: [CategoryBudget { category: #"01", limit: 70, spent: 21 }, CategoryBudget { category: #"02", limit: 50, spent: 9 }] }
  grouped_same(DualAgreement { ..s, budget: changed },1,1,single(),False)
}

// C5B: orden de cargos arbitrario; repetición de necesidad no adyacente.
test grouped_budget_permuted_repeated() {
  let ls = [line(b,#"01",3),line(c,#"02",1),line(a,#"01",2),line(b,#"01",1)]
  grouped_same(state(),1,1,ls,True) && grouped_same(state(),1,1,list.reverse(ls),True) &&
    debit_dual_agreement_grouped(state(),1,1,ls) == debit_dual_agreement_grouped(state(),1,1,list.reverse(ls))
}
test grouped_budget_mixed_wrong_category() {
  grouped_same(state(),1,1,[line(a,#"01",1),line(a,#"02",1)],False)
}
test grouped_budget_mixed_unknown_need() {
  grouped_same(state(),1,1,[line(a,#"01",1),line(#"ff",#"01",1)],False)
}
test grouped_budget_exact_need_cap() { grouped_same(state(),1,1,[line(a,#"01",10),line(a,#"01",10)],True) }
fn grouped_raw_same(cs: List<AgreementCharge>, accepted: Bool) -> Bool {
  let x = budget()
  let cats = list.map(x.categories, fn(e) { e.category })
  let reference = agreement_budget.debit_budget(x,cats,cs)
  let candidate = agreement_budget.debit_budget_grouped(x,cats,cs)
  reference == candidate && (candidate != None) == accepted
}
test grouped_budget_no_cancellation() {
  grouped_raw_same([AgreementCharge { obligation_key: a, category: #"01", amount: 1 }, AgreementCharge { obligation_key: a, category: #"01", amount: -1 }],False)
}
test grouped_budget_no_zero_mixed() {
  grouped_raw_same([AgreementCharge { obligation_key: a, category: #"01", amount: 1 }, AgreementCharge { obligation_key: a, category: #"01", amount: 0 }],False)
}
test grouped_budget_raw_bound() {
  let cs = list.map(repeat_line(17),fn(l) { AgreementCharge { obligation_key: l.obligation_key, category: l.category, amount: l.lovelace } })
  grouped_raw_same(cs,False)
}


test grouped_budget_max_product() {
  let s = state()
  let x = AgreementBudget { total_limit: max_quanta, spent: 0, categories: [CategoryBudget { category: #"01", limit: max_quanta, spent: 0 }], needs: [NeedBudget { obligation_key: a, category: #"01", limit: max_quanta, spent: 0 }] }
  grouped_same(DualAgreement { ..s, budget: x },1,max_rate,[line(a,#"01",max_u64)],True)
}
test grouped_budget_uint256_exact_and_excess() {
  let s = state()
  let near = max_quanta - 1
  let x = AgreementBudget { total_limit: max_quanta, spent: near, categories: [CategoryBudget { category: #"01", limit: max_quanta, spent: near }], needs: [NeedBudget { obligation_key: a, category: #"01", limit: max_quanta, spent: near }] }
  let high = DualAgreement { ..s, budget: x }
  grouped_same(high,1,1,single(),True) && grouped_same(high,1,2,single(),False)
}
