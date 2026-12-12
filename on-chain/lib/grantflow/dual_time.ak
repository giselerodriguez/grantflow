// FIX-003E. Predicados preparatorios; el handler debe autenticar cada ventana.
use aiken/interval.{Interval, Finite}
use grantflow/dual_arithmetic.{max_u64}

pub type TimeWindow {
  valid_from: Int,
  valid_until: Int,
}

pub type SettlementWindows {
  project: TimeWindow,
  commitment: TimeWindow,
  agreement: TimeWindow,
  valuation: TimeWindow,
  authorization: TimeWindow,
  rate: TimeWindow,
  authority: TimeWindow,
  rules: TimeWindow,
}

pub fn valid_window(w: TimeWindow) -> Bool {
  w.valid_from >= 0 && w.valid_from < w.valid_until && w.valid_until <= max_u64
}

pub fn intersect_windows(a: TimeWindow, b: TimeWindow) -> Option<TimeWindow> {
  if valid_window(a) && valid_window(b) {
    let w = TimeWindow {
      valid_from: if a.valid_from > b.valid_from { a.valid_from } else { b.valid_from },
      valid_until: if a.valid_until < b.valid_until { a.valid_until } else { b.valid_until },
    }
    if valid_window(w) { Some(w) } else { None }
  } else { None }
}

pub fn within_window(tx: TimeWindow, allowed: TimeWindow) -> Bool {
  valid_window(tx) && valid_window(allowed) && tx.valid_from >= allowed.valid_from && tx.valid_until <= allowed.valid_until
}

// Plutus V3: intervalo POSIX ms [inferior, superior). No aceptar infinito,
// vacío, extremo incorrecto o cantidad fuera del dominio experimental.
// En el handler usar tx.validity_range, nunca extremos de un redeemer.
pub fn ledger_window(range: Interval) -> Option<TimeWindow> {
  when (range.lower_bound.bound_type, range.upper_bound.bound_type) is {
    (Finite(lo), Finite(hi)) -> {
      let w = TimeWindow { valid_from: lo, valid_until: hi }
      if range.lower_bound.is_inclusive && !range.upper_bound.is_inclusive && valid_window(w) {
        Some(w)
      } else { None }
    }
    _ -> None
  }
}

fn intersect_rest(current: TimeWindow, rest: List<TimeWindow>) -> Option<TimeWindow> {
  when rest is {
    [] -> Some(current)
    [w, ..tail] -> when intersect_windows(current, w) is {
      Some(next) -> intersect_rest(next, tail)
      None -> None
    }
  }
}

// authority/rules: intersecciones completas autenticadas por el caller.
pub fn settlement_window(s: SettlementWindows) -> Option<TimeWindow> {
  if valid_window(s.project) {
    intersect_rest(s.project, [s.commitment, s.agreement, s.valuation, s.authorization, s.rate, s.authority, s.rules])
  } else { None }
}

pub fn settlement_time_allowed(tx: TimeWindow, s: SettlementWindows) -> Bool {
  when settlement_window(s) is {
    Some(w) -> within_window(tx, w)
    None -> False
  }
}

pub fn ledger_settlement_time_allowed(range: Interval, s: SettlementWindows) -> Bool {
  when ledger_window(range) is {
    Some(w) -> settlement_time_allowed(w, s)
    None -> False
  }
}

// Condición temporal solamente: no es una autorización ni handler de retiro.
pub fn expiry_time_reached(tx: TimeWindow, own_window: TimeWindow) -> Bool {
  valid_window(tx) && valid_window(own_window) && tx.valid_from >= own_window.valid_until
}

pub fn ledger_expiry_time_reached(range: Interval, own_window: TimeWindow) -> Bool {
  when ledger_window(range) is {
    Some(w) -> expiry_time_reached(w, own_window)
    None -> False
  }
}
