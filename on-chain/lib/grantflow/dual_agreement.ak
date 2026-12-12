// FIX-003D: modelo puro en cuantos. No integra handlers ni autentica estados.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use grantflow/agreement_budget
use grantflow/dual_arithmetic.{max_u64, max_rate, max_quanta, recognize}
use grantflow/types.{AgreementBudget, AgreementCharge, CategoryBudget, NeedBudget}

pub type DualAgreementIdentity {
  project_policy: ByteArray,
  agreement_id: ByteArray,
  funder: ByteArray,
}
pub type DualAgreementTerms {
  version: Int,
  evidence_hash: ByteArray,
  valid_from: Int,
  valid_until: Int,
}
pub type DualAgreement {
  identity: DualAgreementIdentity,
  terms: DualAgreementTerms,
  budget: AgreementBudget,
}
pub type DualAgreementLine {
  obligation_key: ByteArray,
  category: ByteArray,
  lovelace: Int,
}

fn bounded(n: Int, maximum: Int) -> Bool { n >= 0 && n <= maximum }
fn positive(n: Int, maximum: Int) -> Bool { n > 0 && n <= maximum }
fn within_count(xs: List<a>, remaining: Int) -> Bool {
  when xs is {
    [] -> True
    [_, ..rest] -> remaining > 0 && within_count(rest, remaining - 1)
  }
}
// Reutiliza el predicado estructural, no el estado nominal ni sus handlers.
// Aquí TODOS los importes de AgreementBudget son cuantos.
pub fn valid_dual_budget(b: AgreementBudget) -> Bool {
  and {
    within_count(b.categories, agreement_budget.max_budget_categories),
    within_count(b.needs, agreement_budget.max_budget_needs),
    agreement_budget.valid_budget(b, list.map(b.categories, fn(c) { c.category })),
  }
}
fn valid_identity(i: DualAgreementIdentity) -> Bool {
  length_of_bytearray(i.project_policy) == 28 && length_of_bytearray(i.agreement_id) == 32 && length_of_bytearray(i.funder) == 28
}
fn valid_terms(t: DualAgreementTerms) -> Bool {
  and {
    positive(t.version, max_u64),
    length_of_bytearray(t.evidence_hash) == 32,
    bounded(t.valid_from, max_u64),
    bounded(t.valid_until, max_u64),
    t.valid_from < t.valid_until,
  }
}
pub fn valid_dual_agreement(s: DualAgreement) -> Bool {
  valid_identity(s.identity) && valid_terms(s.terms) && valid_dual_budget(s.budget)
}
pub fn initial_dual_agreement(identity: DualAgreementIdentity, terms: DualAgreementTerms, budget: AgreementBudget) -> Option<DualAgreement> {
  let s = DualAgreement { identity, terms, budget }
  if valid_dual_agreement(s) && terms.version == 1 && budget.spent == 0 { Some(s) } else { None }
}
fn same_categories(a: List<CategoryBudget>, b: List<CategoryBudget>) -> Bool {
  when (a,b) is {
    ([],[]) -> True
    ([x,..xs],[y,..ys]) -> x.category == y.category && x.spent == y.spent && same_categories(xs,ys)
    _ -> False
  }
}
fn same_needs(a: List<NeedBudget>, b: List<NeedBudget>) -> Bool {
  when (a,b) is {
    ([],[]) -> True
    ([x,..xs],[y,..ys]) -> x.obligation_key == y.obligation_key && x.category == y.category && x.spent == y.spent && same_needs(xs,ys)
    _ -> False
  }
}
pub fn revise_agreement(before: DualAgreement, expected_version: Int, terms: DualAgreementTerms, budget: AgreementBudget) -> Option<DualAgreement> {
  let b = before.budget
  let valid = and {
    valid_dual_agreement(before),
    before.terms.version == expected_version,
    expected_version < max_u64,
    valid_terms(terms),
    terms.version == expected_version + 1,
    valid_dual_budget(budget),
    b.spent == budget.spent,
    same_categories(b.categories,budget.categories),
    same_needs(b.needs,budget.needs),
  }
  if valid { Some(DualAgreement { ..before, terms: terms, budget: budget }) } else { None }
}
pub fn valid_agreement_revision(before: DualAgreement, expected_version: Int, after: DualAgreement) -> Bool {
  revise_agreement(before,expected_version,after.terms,after.budget) == Some(after)
}
fn charges(lines: List<DualAgreementLine>, k: Int, remaining: Int) -> Option<List<AgreementCharge>> {
  when lines is {
    [] -> Some([])
    [l,..rest] ->
      if remaining <= 0 || l.lovelace <= 0 { None } else {
        when (recognize(k,l.lovelace), charges(rest,k,remaining - 1)) is {
          (Some(amount),Some(tail)) -> Some([AgreementCharge { obligation_key: l.obligation_key, category: l.category, amount }, ..tail])
          _ -> None
        }
      }
  }
}
// Caller: debe autenticar acuerdo, versión, tasa y totalidad de líneas.
pub fn debit_dual_agreement(before: DualAgreement, expected_version: Int, k: Int, lines: List<DualAgreementLine>) -> Option<DualAgreement> {
  if !valid_dual_agreement(before) || before.terms.version != expected_version || !positive(k,max_rate) || lines == [] {
    None
  } else {
    when charges(lines,k,agreement_budget.max_budget_charges) is {
      None -> None
      Some(cs) -> when agreement_budget.debit_budget(before.budget,list.map(before.budget.categories,fn(c) { c.category }),cs) is {
        None -> None
        Some(budget) -> Some(DualAgreement { ..before, budget: budget })
      }
    }
  }
}
pub fn valid_dual_agreement_debit(before: DualAgreement, expected_version: Int, k: Int, lines: List<DualAgreementLine>, after: DualAgreement) -> Bool {
  debit_dual_agreement(before,expected_version,k,lines) == Some(after)
}

pub type FundingFormula {
  Fixed { amount: Int }
  Percentage { p: Int, q: Int }
  CappedPercentage { p: Int, q: Int, cap: Int }
}
pub type Rounding {
  Floor
  Ceil
}
fn gcd(a: Int,b: Int) -> Int { if b == 0 { a } else { gcd(b,a%b) } }
fn percent(base: Int,p: Int,q: Int,rounding: Rounding) -> Option<Int> {
  if !bounded(p,max_u64) || !positive(q,max_u64) || p > q || gcd(p,q) != 1 { None } else {
    let small = (base % q) * p
    let amount = (base / q) * p + small / q
    Some(if rounding == Ceil && small % q != 0 { amount + 1 } else { amount })
  }
}
fn evaluate(formula: FundingFormula, base: Int, rounding: Rounding) -> Option<Int> {
  if !bounded(base,max_quanta) { None } else {
    when formula is {
      Fixed { amount } -> if bounded(amount,max_quanta) { Some(amount) } else { None }
      Percentage { p,q } -> percent(base,p,q,rounding)
      CappedPercentage { p,q,cap } ->
        if !bounded(cap,max_quanta) { None } else {
          when percent(base,p,q,rounding) is {
            None -> None
            Some(amount) -> Some(if amount > cap { cap } else { amount })
          }
        }
    }
  }
}
pub fn evaluate_authorization(formula: FundingFormula, base: Int) -> Option<Int> { evaluate(formula,base,Floor) }
pub fn evaluate_obligation(formula: FundingFormula, base: Int, rounding: Rounding) -> Option<Int> { evaluate(formula,base,rounding) }

// C5A: debit_budget valida exactamente las mismas cotas, orden, cantidades
// y consistencia que valid_dual_budget. Mantener cotas tempranas ANTES
// de mapear categorías: no recorrer listas maliciosas sin límite.
pub fn debit_dual_agreement_once(before: DualAgreement, expected_version: Int, k: Int, lines: List<DualAgreementLine>) -> Option<DualAgreement> {
  if !valid_identity(before.identity) || !valid_terms(before.terms) || before.terms.version != expected_version || !positive(k,max_rate) || lines == [] ||
    !within_count(before.budget.categories, agreement_budget.max_budget_categories) ||
    !within_count(before.budget.needs, agreement_budget.max_budget_needs) {
    None
  } else {
    when charges(lines,k,agreement_budget.max_budget_charges) is {
      None -> None
      Some(cs) -> when agreement_budget.debit_budget(before.budget,list.map(before.budget.categories,fn(c) { c.category }),cs) is {
        None -> None
        Some(budget) -> Some(DualAgreement { ..before, budget: budget })
      }
    }
  }
}

pub fn debit_dual_agreement_grouped(before: DualAgreement, expected_version: Int, k: Int, lines: List<DualAgreementLine>) -> Option<DualAgreement> {
  if !valid_identity(before.identity) || !valid_terms(before.terms) || before.terms.version != expected_version || !positive(k,max_rate) || lines == [] ||
    !within_count(before.budget.categories, agreement_budget.max_budget_categories) ||
    !within_count(before.budget.needs, agreement_budget.max_budget_needs) {
    None
  } else {
    when charges(lines,k,agreement_budget.max_budget_charges) is {
      None -> None
      Some(cs) -> when agreement_budget.debit_budget_grouped(before.budget,list.map(before.budget.categories,fn(c) { c.category }),cs) is {
        None -> None
        Some(budget) -> Some(DualAgreement { ..before, budget: budget })
      }
    }
  }
}
