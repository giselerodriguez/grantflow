// FIX-003C: predicados económicos puros, no handlers ni ABI de datum activo.
use aiken/builtin.{length_of_bytearray}
use grantflow/dual_arithmetic.{max_u64, max_rate, max_quanta, residual_budget, debit_budget}

pub type CoverageMode {
  PartialAllowed
  FullRequired
}

pub type DualNeedIdentity {
  project_policy: ByteArray,
  obligation_key: ByteArray,
  category: ByteArray,
  recipient: ByteArray,
  valuation_authority: ByteArray,
  mode: CoverageMode,
}

pub type NeedValuation {
  version: Int,
  amount: Int,
  evidence_hash: ByteArray,
  valid_from: Int,
  valid_until: Int,
}

pub type DualNeed {
  identity: DualNeedIdentity,
  valuation: NeedValuation,
  paid: Int,
}

pub type NeedAmounts {
  demand: Int,
  excess: Int,
}

fn bounded(n: Int, maximum: Int) -> Bool {
  n >= 0 && n <= maximum
}

fn positive(n: Int, maximum: Int) -> Bool {
  n > 0 && n <= maximum
}

pub fn valid_need_identity(i: DualNeedIdentity) -> Bool {
  let category_length = length_of_bytearray(i.category)
  and {
    length_of_bytearray(i.project_policy) == 28,
    length_of_bytearray(i.obligation_key) == 32,
    category_length > 0,
    category_length <= 32,
    length_of_bytearray(i.recipient) == 28,
    length_of_bytearray(i.valuation_authority) == 28,
  }
}

// POSIX UTC milliseconds. Forma del intervalo, no vigencia en ledger.
pub fn valid_valuation(v: NeedValuation) -> Bool {
  and {
    positive(v.version, max_u64),
    bounded(v.amount, max_quanta),
    length_of_bytearray(v.evidence_hash) == 32,
    bounded(v.valid_from, max_u64),
    bounded(v.valid_until, max_u64),
    v.valid_from < v.valid_until,
  }
}

pub fn valid_dual_need(s: DualNeed) -> Bool {
  valid_need_identity(s.identity) && valid_valuation(s.valuation) && bounded(s.paid, max_quanta)
}

pub fn initial_dual_need(identity: DualNeedIdentity, valuation: NeedValuation) -> Option<DualNeed> {
  if valid_need_identity(identity) && valid_valuation(valuation) && valuation.version == 1 {
    Some(DualNeed { identity, valuation, paid: 0 })
  } else { None }
}

pub fn need_amounts(s: DualNeed) -> Option<NeedAmounts> {
  if valid_dual_need(s) {
    when (residual_budget(s.valuation.amount, s.paid), residual_budget(s.paid, s.valuation.amount)) is {
      (Some(demand), Some(excess)) -> Some(NeedAmounts { demand, excess })
      _ -> None
    }
  } else { None }
}

// Autenticación de autoridad y sucesor único UTxO pertenecen al futuro handler.
pub fn revise_valuation(before: DualNeed, expected_version: Int, next: NeedValuation) -> Option<DualNeed> {
  if !valid_dual_need(before) || before.valuation.version != expected_version ||
    expected_version == max_u64 || !valid_valuation(next) || next.version != expected_version + 1 {
    None
  } else { Some(DualNeed { ..before, valuation: next }) }
}

pub fn valid_valuation_revision(before: DualNeed, expected_version: Int, after: DualNeed) -> Bool {
  valid_dual_need(after) && revise_valuation(before, expected_version, after.valuation) == Some(after)
}

// Suma nominal de líneas autenticadas a UNA necesidad, con k común.
// Cada línea se valida aparte; el agregado no se trunca a uint64.
pub fn credit_dual_need(before: DualNeed, expected_version: Int, k: Int, lovelace: Int, authorized_residual: Int) -> Option<DualNeed> {
  if !valid_dual_need(before) || before.valuation.version != expected_version ||
    !positive(k, max_rate) || !positive(lovelace, max_quanta) || !bounded(authorized_residual, max_quanta) {
    None
  } else {
    when need_amounts(before) is {
      None -> None
      Some(amounts) -> {
        let demand = amounts.demand
        let allowed = if demand < authorized_residual { demand } else { authorized_residual }
        if lovelace > allowed / k {
          None
        } else {
          let delta = k * lovelace
          if before.identity.mode == FullRequired && delta != demand {
            None
          } else {
            when debit_budget(before.valuation.amount, before.paid, delta) is {
              None -> None
              Some(paid) -> Some(DualNeed { ..before, paid })
            }
          }
        }
      }
    }
  }
}

pub fn valid_dual_need_credit(before: DualNeed, expected_version: Int, k: Int, lovelace: Int, authorized_residual: Int, after: DualNeed) -> Bool {
  credit_dual_need(before, expected_version, k, lovelace, authorized_residual) == Some(after)
}
