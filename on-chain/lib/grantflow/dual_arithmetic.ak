// FIX-003B: primitivas puras. No autentican tasa, UTxO ni autorización.
pub const max_u64 = 18446744073709551615
pub const max_rate = 340282366920938463426481119284349108225
pub const max_quanta = 115792089237316195423570985008687907853269984665640564039457584007913129639935

fn bounded(n: Int, maximum: Int) -> Bool {
  n >= 0 && n <= maximum
}

fn positive(n: Int, maximum: Int) -> Bool {
  n > 0 && n <= maximum
}

fn gcd(a: Int, b: Int) -> Int {
  if b == 0 { a } else { gcd(b, a % b) }
}

pub fn derive_rate(quantum: Int, p: Int, q: Int) -> Option<Int> {
  if !positive(quantum, max_u64) || !positive(p, max_u64) || !positive(q, max_u64) {
    None
  } else if quantum % q != 0 || gcd(p, q) != 1 {
    None
  } else {
    Some(p * (quantum / q))
  }
}

// k debe derivarse de la autorización auténtica en el caller.
// Cero sólo se admite para aritmética; una línea financiera debe ser positiva.
pub fn recognize(k: Int, lovelace: Int) -> Option<Int> {
  if positive(k, max_rate) && bounded(lovelace, max_u64) {
    Some(k * lovelace)
  } else { None }
}

pub fn budget_capacity(k: Int, quanta: Int) -> Option<Int> {
  if positive(k, max_rate) && bounded(quanta, max_quanta) {
    Some(quanta / k)
  } else { None }
}

pub fn budget_remainder(k: Int, quanta: Int) -> Option<Int> {
  if positive(k, max_rate) && bounded(quanta, max_quanta) {
    Some(quanta % k)
  } else { None }
}

pub fn residual_budget(limit: Int, spent: Int) -> Option<Int> {
  if bounded(limit, max_quanta) && bounded(spent, max_quanta) {
    if limit > spent { Some(limit - spent) } else { Some(0) }
  } else { None }
}

pub fn add_quanta(before: Int, delta: Int) -> Option<Int> {
  if !bounded(before, max_quanta) || !bounded(delta, max_quanta) {
    None
  } else if delta > max_quanta - before {
    None
  } else { Some(before + delta) }
}

pub fn debit_budget(limit: Int, spent: Int, delta: Int) -> Option<Int> {
  when residual_budget(limit, spent) is {
    None -> None
    Some(residual) ->
      if positive(delta, max_quanta) && delta <= residual {
        add_quanta(spent, delta)
      } else { None }
  }
}

// Resultado agregado, no necesariamente una única transferencia.
pub fn full_required_lovelace(k: Int, demand: Int, authorized: Int) -> Option<Int> {
  if !positive(k, max_rate) || !bounded(demand, max_quanta) || !bounded(authorized, max_quanta) {
    None
  } else if demand > authorized || demand % k != 0 {
    None
  } else { Some(demand / k) }
}
