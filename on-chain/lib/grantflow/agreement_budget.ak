use aiken/builtin.{length_of_bytearray, less_than_bytearray}
use aiken/collection/list
use grantflow/types.{AgreementBudget, AgreementCharge, AgreementState, CategoryBudget, NeedBudget}

// Cotas provisionales del perfil nominal. No son una medición de ExUnits.
pub const max_budget_categories = 16
pub const max_budget_needs = 32
pub const max_budget_charges = 16
pub const max_budget_quantity = 115792089237316195423570985008687907853269984665640564039457584007913129639935

fn valid_quantity(n: Int) -> Bool {
  n >= 0 && n <= max_budget_quantity
}

fn ordered_categories(entries: List<CategoryBudget>, previous: ByteArray, remaining: Int) -> Bool {
  when entries is {
    [] -> True
    [entry, ..rest] -> and {
      remaining > 0,
      length_of_bytearray(entry.category) <= 32,
      less_than_bytearray(previous, entry.category),
      valid_quantity(entry.limit),
      valid_quantity(entry.spent),
      ordered_categories(rest, entry.category, remaining - 1),
    }
  }
}

fn ordered_needs(entries: List<NeedBudget>, previous: ByteArray, categories: List<ByteArray>, remaining: Int) -> Bool {
  when entries is {
    [] -> True
    [entry, ..rest] -> and {
      remaining > 0,
      length_of_bytearray(entry.obligation_key) == 32,
      less_than_bytearray(previous, entry.obligation_key),
      list.has(categories, entry.category),
      valid_quantity(entry.limit),
      valid_quantity(entry.spent),
      ordered_needs(rest, entry.obligation_key, categories, remaining - 1),
    }
  }
}

// El consumo histórico no se borra si un máximo disminuye. La revisión de
// máximos todavía no está habilitada. El débito exige residual positivo.
// Las tres sumas deben coincidir, también por categoría.
pub fn valid_budget(budget: AgreementBudget, categories: List<ByteArray>) -> Bool {
  and {
    valid_quantity(budget.total_limit),
    valid_quantity(budget.spent),
    budget.categories != [],
    ordered_categories(budget.categories, "", max_budget_categories),
    list.map(budget.categories, fn(entry) { entry.category }) == categories,
    ordered_needs(budget.needs, "", categories, max_budget_needs),
    list.foldl(budget.categories, 0, fn(entry, acc) { acc + entry.spent }) == budget.spent,
    list.all(budget.categories, fn(category) {
      list.foldl(budget.needs, 0, fn(need, acc) {
        if need.category == category.category { acc + need.spent } else { acc }
      }) == category.spent
    }),
  }
}

// Sólo junto a valid_budget: todos los consumos son no negativos y las
// sumas coinciden, de modo que total cero implica todos los contadores cero.
pub fn zero_budget(budget: AgreementBudget) -> Bool {
  budget.spent == 0
}

fn charge_category(entries: List<CategoryBudget>, charge: AgreementCharge) -> Option<List<CategoryBudget>> {
  when entries is {
    [] -> None
    [entry, ..rest] ->
      if entry.category == charge.category {
        if charge.amount <= entry.limit - entry.spent {
          Some([CategoryBudget { ..entry, spent: entry.spent + charge.amount }, ..rest])
        } else { None }
      } else {
        when charge_category(rest, charge) is {
          None -> None
          Some(updated) -> Some([entry, ..updated])
        }
      }
  }
}

fn charge_need(entries: List<NeedBudget>, charge: AgreementCharge) -> Option<List<NeedBudget>> {
  when entries is {
    [] -> None
    [entry, ..rest] ->
      if entry.obligation_key == charge.obligation_key {
        if entry.category == charge.category && charge.amount <= entry.limit - entry.spent {
          Some([NeedBudget { ..entry, spent: entry.spent + charge.amount }, ..rest])
        } else { None }
      } else {
        when charge_need(rest, charge) is {
          None -> None
          Some(updated) -> Some([entry, ..updated])
        }
      }
  }
}

fn charge_one(budget: AgreementBudget, charge: AgreementCharge) -> Option<AgreementBudget> {
  if charge.amount <= 0 || charge.amount > budget.total_limit - budget.spent {
    None
  } else {
    when charge_category(budget.categories, charge) is {
      None -> None
      Some(categories) -> when charge_need(budget.needs, charge) is {
        None -> None
        Some(needs) -> Some(AgreementBudget {
          ..budget,
          spent: budget.spent + charge.amount,
          categories: categories,
          needs: needs,
        })
      }
    }
  }
}

fn charge_all(budget: AgreementBudget, charges: List<AgreementCharge>, remaining: Int) -> Option<AgreementBudget> {
  when charges is {
    [] -> Some(budget)
    [charge, ..rest] ->
      if remaining <= 0 { None } else {
        when charge_one(budget, charge) is {
          None -> None
          Some(next) -> charge_all(next, rest, remaining - 1)
        }
      }
  }
}

// Predicado puro: no autentica UTxOs, no valida pagos ni firma ni replay.
// El futuro ancla debe derivar todas las cargas del conjunto exacto de
// líneas autenticadas e impedir consumo de más de un sucesor del acuerdo.
pub fn debit_budget(budget: AgreementBudget, categories: List<ByteArray>, charges: List<AgreementCharge>) -> Option<AgreementBudget> {
  if charges == [] || !valid_budget(budget, categories) {
    None
  } else {
    charge_all(budget, charges, max_budget_charges)
  }
}

// La igualdad completa preserva identidad, términos, depósito y límites.
pub fn valid_agreement_debit(before: AgreementState, after: AgreementState, charges: List<AgreementCharge>) -> Bool {
  if before.profile_version != 3 {
    False
  } else {
    when debit_budget(before.budget, before.allowed_categories, charges) is {
      None -> False
      Some(budget) -> after == AgreementState { ..before, budget: budget }
    }
  }
}

// C5B: todas las cantidades deben ser positivas ANTES de agrupar.
// El residual decreciente acota también el total sin aritmética modular.
fn grouped_total(charges: List<AgreementCharge>, remaining: Int, residual: Int, total: Int) -> Option<Int> {
  when charges is {
    [] -> Some(total)
    [c, ..rest] -> if remaining <= 0 || c.amount <= 0 || c.amount > residual {
      None
    } else {
      grouped_total(rest, remaining - 1, residual - c.amount, total + c.amount)
    }
  }
}

// Se reconstruye cada prefijo una sola vez. No exigir residual positivo
// a ámbitos sin cargo: una revisión puede haber reducido su máximo.
fn grouped_categories(entries: List<CategoryBudget>, charges: List<AgreementCharge>, remaining: Int) -> Option<List<CategoryBudget>> {
  if remaining == 0 { Some(entries) } else {
    when entries is {
      [] -> None
      [entry, ..rest] -> {
        let delta = list.foldl(charges, 0, fn(c, acc) {
          if c.category == entry.category { acc + c.amount } else { acc }
        })
        if delta > 0 && delta > entry.limit - entry.spent { None } else {
          when grouped_categories(rest, charges, remaining - delta) is {
            None -> None
            Some(tail) -> Some([CategoryBudget { ..entry, spent: entry.spent + delta }, ..tail])
          }
        }
      }
    }
  }
}

// La pareja (necesidad, categoría) es obligatoria. Con claves únicas y
// cargos positivos, remaining == 0 prueba que no quedó ningún cargo sin
// correspondencia, incluso con categorías válidas pero equivocadas.
fn grouped_needs(entries: List<NeedBudget>, charges: List<AgreementCharge>, remaining: Int) -> Option<List<NeedBudget>> {
  if remaining == 0 { Some(entries) } else {
    when entries is {
      [] -> None
      [entry, ..rest] -> {
        let delta = list.foldl(charges, 0, fn(c, acc) {
          if c.obligation_key == entry.obligation_key && c.category == entry.category { acc + c.amount } else { acc }
        })
        if delta > 0 && delta > entry.limit - entry.spent { None } else {
          when grouped_needs(rest, charges, remaining - delta) is {
            None -> None
            Some(tail) -> Some([NeedBudget { ..entry, spent: entry.spent + delta }, ..tail])
          }
        }
      }
    }
  }
}

// Experimental, puro, mismo contrato Option que debit_budget. No cambia
// valid_budget ni el algoritmo nominal; no requiere cargos ordenados.
pub fn debit_budget_grouped(budget: AgreementBudget, categories: List<ByteArray>, charges: List<AgreementCharge>) -> Option<AgreementBudget> {
  if charges == [] || !valid_budget(budget, categories) { None } else {
    when grouped_total(charges, max_budget_charges, budget.total_limit - budget.spent, 0) is {
      None -> None
      Some(total) -> when grouped_categories(budget.categories, charges, total) is {
        None -> None
        Some(next_categories) -> when grouped_needs(budget.needs, charges, total) is {
          None -> None
          Some(next_needs) -> Some(AgreementBudget { ..budget, spent: budget.spent + total, categories: next_categories, needs: next_needs })
        }
      }
    }
  }
}
