use aiken/interval.{Interval, IntervalBound, Finite, NegativeInfinity, PositiveInfinity}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_time.{TimeWindow, SettlementWindows, valid_window, intersect_windows, within_window, ledger_window, settlement_window, settlement_time_allowed, ledger_settlement_time_allowed, expiry_time_reached, ledger_expiry_time_reached}

fn w(lo: Int, hi: Int) -> TimeWindow { TimeWindow { valid_from: lo, valid_until: hi } }
fn range(lo: Int, hi: Int, li: Bool, ui: Bool) -> Interval {
  Interval {
    lower_bound: IntervalBound { bound_type: Finite(lo), is_inclusive: li },
    upper_bound: IntervalBound { bound_type: Finite(hi), is_inclusive: ui },
  }
}
fn scopes() -> SettlementWindows {
  SettlementWindows { project: w(0,300), commitment: w(20,240), agreement: w(30,220), valuation: w(40,210), authorization: w(60,180), rate: w(50,190), authority: w(10,250), rules: w(15,230) }
}

test window_zero_origin() {
  valid_window(w(0,1)) == True
}

test window_empty() {
  valid_window(w(1,1)) == False
}

test window_reversed() {
  valid_window(w(2,1)) == False
}

test window_negative() {
  valid_window(w(-1,1)) == False
}

test window_max_end() {
  valid_window(w(0,max_u64)) == True
}

test window_overflow_end() {
  valid_window(w(0,max_u64+1)) == False
}

test window_last_unit() {
  valid_window(w(18446744073709551614,max_u64)) == True
}

test window_max_empty() {
  valid_window(w(max_u64,max_u64)) == False
}

test intersection_equal() {
  intersect_windows(w(1,5),w(1,5)) == Some(w(1,5))
}

test intersection_nested() {
  intersect_windows(w(1,8),w(2,4)) == Some(w(2,4))
}

test intersection_overlap() {
  intersect_windows(w(1,5),w(3,9)) == Some(w(3,5))
}

test intersection_touch() {
  intersect_windows(w(1,3),w(3,5)) == None
}

test intersection_disjoint() {
  intersect_windows(w(1,2),w(3,5)) == None
}

test intersection_invalid_left() {
  intersect_windows(w(1,1),w(0,5)) == None
}

test intersection_invalid_right() {
  intersect_windows(w(0,5),w(-1,2)) == None
}

test containment_equal() {
  within_window(w(10,20),w(10,20)) == True
}

test containment_inner() {
  within_window(w(11,19),w(10,20)) == True
}

test containment_end_exact() {
  within_window(w(19,20),w(10,20)) == True
}

test containment_start_exact() {
  within_window(w(10,11),w(10,20)) == True
}

test containment_early() {
  within_window(w(9,11),w(10,20)) == False
}

test containment_late() {
  within_window(w(19,21),w(10,20)) == False
}

test containment_at_expiry() {
  within_window(w(20,21),w(10,20)) == False
}

test containment_empty() {
  within_window(w(20,20),w(10,20)) == False
}

test containment_invalid_allowed() {
  within_window(w(10,20),w(20,10)) == False
}

test containment_spans_all() {
  within_window(w(9,21),w(10,20)) == False
}

test ledger_canonical() {
  ledger_window(range(10,20,True,False)) == Some(w(10,20))
}

test ledger_open_lower() {
  ledger_window(range(10,20,False,False)) == None
}

test ledger_closed_upper() {
  ledger_window(range(10,20,True,True)) == None
}

test ledger_both_wrong() {
  ledger_window(range(10,20,False,True)) == None
}

test ledger_empty() {
  ledger_window(range(10,10,True,False)) == None
}

test ledger_reversed() {
  ledger_window(range(20,10,True,False)) == None
}

test ledger_negative() {
  ledger_window(range(-1,20,True,False)) == None
}

test ledger_max() {
  ledger_window(range(0,max_u64,True,False)) == Some(w(0,max_u64))
}

test ledger_overflow() {
  ledger_window(range(0,max_u64+1,True,False)) == None
}

test ledger_unbounded_lower() {
  let r = range(10,20,True,False)
  ledger_window(Interval { ..r, lower_bound: IntervalBound { bound_type: NegativeInfinity, is_inclusive: True } }) == None
}

test ledger_unbounded_upper() {
  let r = range(10,20,True,False)
  ledger_window(Interval { ..r, upper_bound: IntervalBound { bound_type: PositiveInfinity, is_inclusive: True } }) == None
}

test ledger_impossible_lower() {
  let r = range(10,20,True,False)
  ledger_window(Interval { ..r, lower_bound: IntervalBound { bound_type: PositiveInfinity, is_inclusive: True } }) == None
}

test ledger_impossible_upper() {
  let r = range(10,20,True,False)
  ledger_window(Interval { ..r, upper_bound: IntervalBound { bound_type: NegativeInfinity, is_inclusive: True } }) == None
}

test settlement_intersection() {
  settlement_window(scopes()) == Some(w(60,180))
}

test settlement_exact() {
  settlement_time_allowed(w(60,180),scopes())
}

test settlement_crosses_end() {
  !settlement_time_allowed(w(60,181),scopes())
}

test settlement_crosses_start() {
  !settlement_time_allowed(w(59,180),scopes())
}

test project_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, project: w(0,100) })
}

test project_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, project: w(120,300) })
}

test commitment_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, commitment: w(0,100) })
}

test commitment_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, commitment: w(120,300) })
}

test agreement_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, agreement: w(0,100) })
}

test agreement_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, agreement: w(120,300) })
}

test valuation_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, valuation: w(0,100) })
}

test valuation_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, valuation: w(120,300) })
}

test authorization_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, authorization: w(0,100) })
}

test authorization_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, authorization: w(120,300) })
}

test rate_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, rate: w(0,100) })
}

test rate_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, rate: w(120,300) })
}

test authority_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, authority: w(0,100) })
}

test authority_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, authority: w(120,300) })
}

test rules_expired() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, rules: w(0,100) })
}

test rules_not_started() {
  let s = scopes()
  !settlement_time_allowed(w(100,110),SettlementWindows { ..s, rules: w(120,300) })
}

test settlement_no_intersection() {
  let s = scopes()
  settlement_window(SettlementWindows { ..s, rate: w(180,200) }) == None
}

test settlement_invalid_scope() {
  let s = scopes()
  settlement_window(SettlementWindows { ..s, rules: w(100,100) }) == None
}

test ledger_settlement_valid() {
  ledger_settlement_time_allowed(range(60,180,True,False),scopes())
}

test ledger_settlement_bad_upper() {
  !ledger_settlement_time_allowed(range(60,180,True,True),scopes())
}

test recovery_before() {
  expiry_time_reached(w(100,110),w(20,120)) == False
}

test recovery_cross() {
  expiry_time_reached(w(119,121),w(20,120)) == False
}

test recovery_exact() {
  expiry_time_reached(w(120,121),w(20,120)) == True
}

test recovery_after() {
  expiry_time_reached(w(121,130),w(20,120)) == True
}

test recovery_empty() {
  expiry_time_reached(w(120,120),w(20,120)) == False
}

test recovery_invalid_own() {
  expiry_time_reached(w(120,121),w(120,120)) == False
}

test ledger_recovery_exact() {
  ledger_expiry_time_reached(range(120,121,True,False),w(20,120))
}

test ledger_recovery_bad_range() {
  !ledger_expiry_time_reached(range(120,121,False,False),w(20,120))
}

test extension_project_not_authorization() {
  let s = scopes()
  !settlement_time_allowed(w(180,181),SettlementWindows { ..s, project: w(0,500) })
}

test extension_valuation_not_commitment() {
  let s = scopes()
  !settlement_time_allowed(w(100,101),SettlementWindows { ..s, commitment: w(20,100), valuation: w(40,500) })
}

test recovery_not_conditioned_on_project() {
  let base = scopes()
  let s = SettlementWindows { ..base, commitment: w(20,100) }
  expiry_time_reached(w(100,101),s.commitment) && !settlement_time_allowed(w(100,101),s)
}

test independent_commitments() {
  let b = scopes()
  let a = SettlementWindows { ..b, commitment: w(20,100) }
  let tx = w(100,110)
  and {
    !settlement_time_allowed(tx,a),
    settlement_time_allowed(tx,b),
    expiry_time_reached(tx,a.commitment),
    !expiry_time_reached(tx,b.commitment),
  }
}

test recovery_last_representable_interval() {
  let tx = w(max_u64 - 1,max_u64)
  expiry_time_reached(tx,w(0,max_u64 - 1)) && !expiry_time_reached(tx,w(0,max_u64))
}
