// FIX-003F2B. Composición pura sobre estados tocados, NO handler de ledger.
use aiken/builtin.{length_of_bytearray, less_than_bytearray}
use aiken/collection/list
use grantflow/dual_arithmetic.{derive_rate, max_u64, max_quanta, recognize}
use grantflow/dual_agreement.{DualAgreement, DualAgreementLine, debit_dual_agreement, debit_dual_agreement_once, debit_dual_agreement_grouped}
use grantflow/dual_valuation.{DualNeed, FullRequired, credit_dual_need}
use grantflow/dual_time.{TimeWindow, within_window}

pub const max_order_lines = 16

pub type DualCommitment {
  commitment_id: ByteArray,
  project_policy: ByteArray,
  agreement_id: ByteArray,
  funder: ByteArray,
  contributed: Int,
  disbursed: Int,
  refunded: Int,
  balance: Int,
  technical_deposit: Int,
  window: TimeWindow,
}
pub type AgreementPosition {
  state: DualAgreement,
  technical_deposit: Int,
}
pub type NeedPosition {
  state: DualNeed,
  technical_deposit: Int,
  authorized_residual: Int,
}
pub type DualLine {
  commitment_id: ByteArray,
  agreement_id: ByteArray,
  agreement_version: Int,
  obligation_key: ByteArray,
  valuation_version: Int,
  recipient: ByteArray,
  lovelace: Int,
  quanta: Int,
}
pub type DualContext {
  project_policy: ByteArray,
  quantum: Int,
  p: Int,
  q: Int,
  tx_window: TimeWindow,
  project_window: TimeWindow,
  rate_window: TimeWindow,
  authorization_window: TimeWindow,
  authority_window: TimeWindow,
  rules_window: TimeWindow,
}
pub type DualBatch {
  context: DualContext,
  commitments: List<DualCommitment>,
  agreements: List<AgreementPosition>,
  needs: List<NeedPosition>,
  selected_full: List<ByteArray>,
  lines: List<DualLine>,
  nominal_total: Int,
  recognized_total: Int,
}
pub type NominalPayment {
  recipient: ByteArray,
  lovelace: Int,
}
pub type DualEffects {
  commitments: List<DualCommitment>,
  agreements: List<AgreementPosition>,
  needs: List<NeedPosition>,
  payments: List<NominalPayment>,
  required_funders: List<ByteArray>,
  k: Int,
  nominal_total: Int,
  recognized_total: Int,
}
fn positive64(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn uint64(n: Int) -> Bool { n >= 0 && n <= max_u64 }
fn bounded_list(xs: List<a>, remaining: Int) -> Bool {
  when xs is {
    [] -> True
    [_, ..tail] -> remaining > 0 && bounded_list(tail, remaining - 1)
  }
}
fn sorted_ids(ids: List<ByteArray>, size: Int, previous: Option<ByteArray>) -> Bool {
  when ids is {
    [] -> True
    [id, ..rest] -> length_of_bytearray(id) == size &&
      (when previous is {
        None -> True
        Some(prev) -> less_than_bytearray(prev, id)
      }) &&
      sorted_ids(rest, size, Some(id))
  }
}
fn ordered_lines(lines: List<DualLine>, previous: Option<DualLine>) -> Bool {
  when lines is {
    [] -> True
    [l, ..rest] -> {
      let ordered = when previous is {
        None -> True
        Some(prev) -> less_than_bytearray(prev.commitment_id, l.commitment_id) ||
          (prev.commitment_id == l.commitment_id && less_than_bytearray(prev.obligation_key, l.obligation_key))
      }
      ordered && ordered_lines(rest, Some(l))
    }
  }
}
fn valid_common(c: DualContext) -> Bool {
  length_of_bytearray(c.project_policy) == 28 && list.all(
    [c.project_window, c.rate_window, c.authorization_window, c.authority_window, c.rules_window],
    fn(w) { within_window(c.tx_window, w) },
  )
}
fn valid_commitment(c: DualCommitment, ctx: DualContext) -> Bool {
  and {
    c.project_policy == ctx.project_policy,
    length_of_bytearray(c.commitment_id) == 32,
    length_of_bytearray(c.agreement_id) == 32,
    length_of_bytearray(c.funder) == 28,
    positive64(c.contributed), positive64(c.technical_deposit),
    uint64(c.disbursed), uint64(c.refunded), uint64(c.balance),
    c.contributed == c.disbursed + c.refunded + c.balance,
    within_window(ctx.tx_window, c.window),
  }
}
fn valid_line(l: DualLine, b: DualBatch, k: Int) -> Bool {
  let c = list.find(b.commitments, fn(x) { x.commitment_id == l.commitment_id })
  let a = list.find(b.agreements, fn(x) { x.state.identity.agreement_id == l.agreement_id })
  let n = list.find(b.needs, fn(x) { x.state.identity.obligation_key == l.obligation_key })
  when (c, a, n) is {
    (Some(commitment), Some(agreement), Some(need)) -> and {
      commitment.agreement_id == l.agreement_id,
      commitment.funder == agreement.state.identity.funder,
      agreement.state.terms.version == l.agreement_version,
      need.state.valuation.version == l.valuation_version,
      need.state.identity.recipient == l.recipient,
      need.state.identity.mode != FullRequired || list.has(b.selected_full, l.obligation_key),
      positive64(l.lovelace),
      recognize(k, l.lovelace) == Some(l.quanta),
    }
    _ -> False
  }
}
fn nominal_sum(lines: List<DualLine>) -> Int {
  list.foldl(lines, 0, fn(l, acc) { acc + l.lovelace })
}
fn commitment_effect(c: DualCommitment, b: DualBatch) -> Option<DualCommitment> {
  let amount = nominal_sum(list.filter(b.lines, fn(l) { l.commitment_id == c.commitment_id }))
  if valid_commitment(c, b.context) && amount > 0 && amount <= c.balance && c.disbursed + amount <= max_u64 {
    Some(DualCommitment { ..c, disbursed: c.disbursed + amount, balance: c.balance - amount })
  } else { None }
}
fn agreement_effect(a: AgreementPosition, b: DualBatch, k: Int) -> Option<AgreementPosition> {
  let s = a.state
  let terms = s.terms
  if s.identity.project_policy != b.context.project_policy || !positive64(a.technical_deposit) ||
    !within_window(b.context.tx_window, TimeWindow { valid_from: terms.valid_from, valid_until: terms.valid_until }) {
    None
  } else {
    let relevant = list.filter(b.lines, fn(l) { l.agreement_id == s.identity.agreement_id })
    // Todos los vínculos fueron comprobados antes. Categoría derivada de la necesidad, no de la línea.
    let charges = list.map(relevant, fn(l) {
      expect Some(n) = list.find(b.needs, fn(x) { x.state.identity.obligation_key == l.obligation_key })
      DualAgreementLine { obligation_key: l.obligation_key, category: n.state.identity.category, lovelace: l.lovelace }
    })
    when debit_dual_agreement(s, terms.version, k, charges) is {
      Some(next) -> Some(AgreementPosition { ..a, state: next })
      None -> None
    }
  }
}
fn need_effect(n: NeedPosition, b: DualBatch, k: Int) -> Option<NeedPosition> {
  let s = n.state
  let v = s.valuation
  let amount = nominal_sum(list.filter(b.lines, fn(l) { l.obligation_key == s.identity.obligation_key }))
  if s.identity.project_policy != b.context.project_policy || !positive64(n.technical_deposit) ||
    !within_window(b.context.tx_window, TimeWindow { valid_from: v.valid_from, valid_until: v.valid_until }) {
    None
  } else {
    when credit_dual_need(s, v.version, k, amount, n.authorized_residual) is {
      Some(next) -> Some(NeedPosition { ..n, state: next, authorized_residual: n.authorized_residual - (next.paid - s.paid) })
      None -> None
    }
  }
}
// Recorrido corto; sólo produce Some si TODOS los elementos tienen sucesor.
fn traverse(xs: List<a>, f: fn(a) -> Option<b>) -> Option<List<b>> {
  when xs is {
    [] -> Some([])
    [x, ..rest] -> when f(x) is {
      None -> None
      Some(y) -> when traverse(rest, f) is {
        None -> None
        Some(tail) -> Some([y, ..tail])
      }
    }
  }
}
fn add_payment(xs: List<NominalPayment>, recipient: ByteArray, amount: Int) -> List<NominalPayment> {
  let next = NominalPayment { recipient, lovelace: amount }
  when xs is {
    [] -> [next]
    [x, ..rest] -> if x.recipient == recipient {
      [NominalPayment { ..x, lovelace: x.lovelace + amount }, ..rest]
    } else if less_than_bytearray(recipient, x.recipient) {
      [next, ..xs]
    } else { [x, ..add_payment(rest, recipient, amount)] }
  }
}
fn add_signer(xs: List<ByteArray>, key: ByteArray) -> List<ByteArray> {
  when xs is {
    [] -> [key]
    [x, ..rest] -> if x == key { xs } else if less_than_bytearray(key, x) { [key, ..xs] } else { [x, ..add_signer(rest, key)] }
  }
}
// Sólo historia de acuerdos tocados: no pretende reconstruir todos los acuerdos del proyecto.
fn historical_consistency(n: NeedPosition, agreements: List<AgreementPosition>) -> Bool {
  let id = n.state.identity.obligation_key
  list.foldl(agreements, Some(n.state.paid), fn(a, residual) {
    when residual is {
      None -> None
      Some(remaining) -> when list.find(a.state.budget.needs, fn(entry) { entry.obligation_key == id }) is {
        None -> Some(remaining)
        Some(entry) -> if entry.category == n.state.identity.category && entry.spent <= remaining {
          Some(remaining - entry.spent)
        } else { None }
      }
    }
  }) != None
}
// No sumar historiales enteros de estados independientes: sólo incrementos.
fn sum_changes(before: List<a>, after: List<a>, field: fn(a) -> Int) -> Int {
  when (before, after) is {
    ([], []) -> 0
    ([x, ..xs], [y, ..ys]) -> field(y) - field(x) + sum_changes(xs, ys, field)
    _ -> fail
  }
}
// Entradas tipadas y acotadas; caller F3 autentica UTxO, proyecto Open, tasa,
// autoridad, alcance/consumo de autorización, firmas, valores y recibo. No ABI.
pub fn compose_dual_effects(b: DualBatch) -> Option<DualEffects> {
  if !(and {
    b.lines != [], bounded_list(b.lines, max_order_lines),
    bounded_list(b.commitments, max_order_lines), bounded_list(b.agreements, max_order_lines),
    bounded_list(b.needs, max_order_lines), bounded_list(b.selected_full, max_order_lines),
    valid_common(b.context), ordered_lines(b.lines, None),
    sorted_ids(list.map(b.commitments, fn(c) { c.commitment_id }), 32, None),
    sorted_ids(list.map(b.agreements, fn(a) { a.state.identity.agreement_id }), 32, None),
    sorted_ids(list.map(b.needs, fn(n) { n.state.identity.obligation_key }), 32, None),
    sorted_ids(b.selected_full, 32, None),
    list.all(b.selected_full, fn(id) { list.any(b.needs, fn(n) { n.state.identity.obligation_key == id && n.state.identity.mode == FullRequired }) }),
  }) { None } else {
    when derive_rate(b.context.quantum, b.context.p, b.context.q) is {
      None -> None
      Some(k) -> if !list.all(b.lines, fn(l) { valid_line(l, b, k) }) { None } else {
        let nominal = nominal_sum(b.lines)
        let recognized = k * nominal
        if nominal != b.nominal_total || recognized != b.recognized_total || recognized > max_quanta { None } else {
          when (traverse(b.commitments, fn(c) { commitment_effect(c, b) }),
            traverse(b.agreements, fn(a) { agreement_effect(a, b, k) }),
            traverse(b.needs, fn(n) { need_effect(n, b, k) })) is {
            (Some(cs), Some(next_agreements), Some(ns)) -> {
              // Sólo después de validar las cotas estructurales de presupuestos.
              if !list.all(b.needs, fn(n) { historical_consistency(n, b.agreements) }) { None } else {
                let payments = list.foldl(b.lines, [], fn(l, acc) { add_payment(acc, l.recipient, l.lovelace) })
                let required_funders = list.foldl(cs, [], fn(c, acc) { add_signer(acc, c.funder) })
                let debit_total = sum_changes(b.commitments, cs, fn(c) { c.disbursed })
                let agreement_total = sum_changes(b.agreements, next_agreements, fn(a) { a.state.budget.spent })
                let need_total = sum_changes(b.needs, ns, fn(n) { n.state.paid })
                if debit_total == nominal && list.foldl(payments, 0, fn(p, acc) { acc + p.lovelace }) == nominal &&
                  agreement_total == recognized && need_total == recognized {
                  Some(DualEffects { commitments: cs, agreements: next_agreements, needs: ns, payments, required_funders, k, nominal_total: nominal, recognized_total: recognized })
                } else { None }
              }
            }
            _ -> None
          }
        }
      }
    }
  }
}
pub fn valid_dual_effects(b: DualBatch, candidate: DualEffects) -> Bool {
  compose_dual_effects(b) == Some(candidate)
}

// C3C: sólo agrupa líneas; validez, destinatarios y cantidades se acreditan
// en la composición económica obligatoria de la misma orden.
pub fn batch_nominal_payments(lines: List<DualLine>) -> List<NominalPayment> {
  list.foldl(lines, [], fn(l, acc) { add_payment(acc, l.recipient, l.lovelace) })
}

// C3D: interfaz estrecha para Withdraw; Mint agrupa y valida pagos y firmas.
// Mismos helpers económicos que la referencia; sólo omite los efectos de pago
// y firma ya verificados obligatoriamente por Mint. Conserva tres sumas de deltas.
pub type DualStateEffects {
  commitments: List<DualCommitment>,
  agreements: List<AgreementPosition>,
  needs: List<NeedPosition>,
}
pub fn compose_dual_state_effects(b: DualBatch) -> Option<DualStateEffects> {
  if !(and {
    b.lines != [], bounded_list(b.lines, max_order_lines),
    bounded_list(b.commitments, max_order_lines), bounded_list(b.agreements, max_order_lines),
    bounded_list(b.needs, max_order_lines), bounded_list(b.selected_full, max_order_lines),
    valid_common(b.context), ordered_lines(b.lines, None),
    sorted_ids(list.map(b.commitments, fn(c) { c.commitment_id }), 32, None),
    sorted_ids(list.map(b.agreements, fn(a) { a.state.identity.agreement_id }), 32, None),
    sorted_ids(list.map(b.needs, fn(n) { n.state.identity.obligation_key }), 32, None),
    sorted_ids(b.selected_full, 32, None),
    list.all(b.selected_full, fn(id) { list.any(b.needs, fn(n) { n.state.identity.obligation_key == id && n.state.identity.mode == FullRequired }) }),
  }) { None } else {
    when derive_rate(b.context.quantum, b.context.p, b.context.q) is {
      None -> None
      Some(k) -> if !list.all(b.lines, fn(l) { valid_line(l, b, k) }) { None } else {
        let nominal = nominal_sum(b.lines)
        let recognized = k * nominal
        if nominal != b.nominal_total || recognized != b.recognized_total || recognized > max_quanta { None } else {
          when (traverse(b.commitments, fn(c) { commitment_effect(c, b) }),
            traverse(b.agreements, fn(a) { agreement_effect(a, b, k) }),
            traverse(b.needs, fn(n) { need_effect(n, b, k) })) is {
            (Some(cs), Some(next_agreements), Some(ns)) -> {
              // Sólo después de validar las cotas estructurales de presupuestos.
              if !list.all(b.needs, fn(n) { historical_consistency(n, b.agreements) }) { None } else {
                let debit_total = sum_changes(b.commitments, cs, fn(c) { c.disbursed })
                let agreement_total = sum_changes(b.agreements, next_agreements, fn(a) { a.state.budget.spent })
                let need_total = sum_changes(b.needs, ns, fn(n) { n.state.paid })
                if debit_total == nominal &&
                  agreement_total == recognized && need_total == recognized {
                  Some(DualStateEffects { commitments: cs, agreements: next_agreements, needs: ns })
                } else { None }
              }
            }
            _ -> None
          }
        }
      }
    }
  }
}

// C5A: ruta experimental; única diferencia económica: validar presupuesto una vez.
fn agreement_effect_once(a: AgreementPosition, b: DualBatch, k: Int) -> Option<AgreementPosition> {
  let s = a.state
  let terms = s.terms
  if s.identity.project_policy != b.context.project_policy || !positive64(a.technical_deposit) ||
    !within_window(b.context.tx_window, TimeWindow { valid_from: terms.valid_from, valid_until: terms.valid_until }) {
    None
  } else {
    let relevant = list.filter(b.lines, fn(l) { l.agreement_id == s.identity.agreement_id })
    // Todos los vínculos fueron comprobados antes. Categoría derivada de la necesidad, no de la línea.
    let charges = list.map(relevant, fn(l) {
      expect Some(n) = list.find(b.needs, fn(x) { x.state.identity.obligation_key == l.obligation_key })
      DualAgreementLine { obligation_key: l.obligation_key, category: n.state.identity.category, lovelace: l.lovelace }
    })
    when debit_dual_agreement_once(s, terms.version, k, charges) is {
      Some(next) -> Some(AgreementPosition { ..a, state: next })
      None -> None
    }
  }
}
pub fn compose_dual_state_effects_once(b: DualBatch) -> Option<DualStateEffects> {
  if !(and {
    b.lines != [], bounded_list(b.lines, max_order_lines),
    bounded_list(b.commitments, max_order_lines), bounded_list(b.agreements, max_order_lines),
    bounded_list(b.needs, max_order_lines), bounded_list(b.selected_full, max_order_lines),
    valid_common(b.context), ordered_lines(b.lines, None),
    sorted_ids(list.map(b.commitments, fn(c) { c.commitment_id }), 32, None),
    sorted_ids(list.map(b.agreements, fn(a) { a.state.identity.agreement_id }), 32, None),
    sorted_ids(list.map(b.needs, fn(n) { n.state.identity.obligation_key }), 32, None),
    sorted_ids(b.selected_full, 32, None),
    list.all(b.selected_full, fn(id) { list.any(b.needs, fn(n) { n.state.identity.obligation_key == id && n.state.identity.mode == FullRequired }) }),
  }) { None } else {
    when derive_rate(b.context.quantum, b.context.p, b.context.q) is {
      None -> None
      Some(k) -> if !list.all(b.lines, fn(l) { valid_line(l, b, k) }) { None } else {
        let nominal = nominal_sum(b.lines)
        let recognized = k * nominal
        if nominal != b.nominal_total || recognized != b.recognized_total || recognized > max_quanta { None } else {
          when (traverse(b.commitments, fn(c) { commitment_effect(c, b) }),
            traverse(b.agreements, fn(a) { agreement_effect_once(a, b, k) }),
            traverse(b.needs, fn(n) { need_effect(n, b, k) })) is {
            (Some(cs), Some(next_agreements), Some(ns)) -> {
              // Sólo después de validar las cotas estructurales de presupuestos.
              if !list.all(b.needs, fn(n) { historical_consistency(n, b.agreements) }) { None } else {
                let debit_total = sum_changes(b.commitments, cs, fn(c) { c.disbursed })
                let agreement_total = sum_changes(b.agreements, next_agreements, fn(a) { a.state.budget.spent })
                let need_total = sum_changes(b.needs, ns, fn(n) { n.state.paid })
                if debit_total == nominal &&
                  agreement_total == recognized && need_total == recognized {
                  Some(DualStateEffects { commitments: cs, agreements: next_agreements, needs: ns })
                } else { None }
              }
            }
            _ -> None
          }
        }
      }
    }
  }
}

fn agreement_effect_grouped(a: AgreementPosition, b: DualBatch, k: Int) -> Option<AgreementPosition> {
  let s = a.state
  let terms = s.terms
  if s.identity.project_policy != b.context.project_policy || !positive64(a.technical_deposit) ||
    !within_window(b.context.tx_window, TimeWindow { valid_from: terms.valid_from, valid_until: terms.valid_until }) {
    None
  } else {
    let relevant = list.filter(b.lines, fn(l) { l.agreement_id == s.identity.agreement_id })
    // Todos los vínculos fueron comprobados antes. Categoría derivada de la necesidad, no de la línea.
    let charges = list.map(relevant, fn(l) {
      expect Some(n) = list.find(b.needs, fn(x) { x.state.identity.obligation_key == l.obligation_key })
      DualAgreementLine { obligation_key: l.obligation_key, category: n.state.identity.category, lovelace: l.lovelace }
    })
    when debit_dual_agreement_grouped(s, terms.version, k, charges) is {
      Some(next) -> Some(AgreementPosition { ..a, state: next })
      None -> None
    }
  }
}

pub fn compose_dual_state_effects_grouped(b: DualBatch) -> Option<DualStateEffects> {
  if !(and {
    b.lines != [], bounded_list(b.lines, max_order_lines),
    bounded_list(b.commitments, max_order_lines), bounded_list(b.agreements, max_order_lines),
    bounded_list(b.needs, max_order_lines), bounded_list(b.selected_full, max_order_lines),
    valid_common(b.context), ordered_lines(b.lines, None),
    sorted_ids(list.map(b.commitments, fn(c) { c.commitment_id }), 32, None),
    sorted_ids(list.map(b.agreements, fn(a) { a.state.identity.agreement_id }), 32, None),
    sorted_ids(list.map(b.needs, fn(n) { n.state.identity.obligation_key }), 32, None),
    sorted_ids(b.selected_full, 32, None),
    list.all(b.selected_full, fn(id) { list.any(b.needs, fn(n) { n.state.identity.obligation_key == id && n.state.identity.mode == FullRequired }) }),
  }) { None } else {
    when derive_rate(b.context.quantum, b.context.p, b.context.q) is {
      None -> None
      Some(k) -> if !list.all(b.lines, fn(l) { valid_line(l, b, k) }) { None } else {
        let nominal = nominal_sum(b.lines)
        let recognized = k * nominal
        if nominal != b.nominal_total || recognized != b.recognized_total || recognized > max_quanta { None } else {
          when (traverse(b.commitments, fn(c) { commitment_effect(c, b) }),
            traverse(b.agreements, fn(a) { agreement_effect_grouped(a, b, k) }),
            traverse(b.needs, fn(n) { need_effect(n, b, k) })) is {
            (Some(cs), Some(next_agreements), Some(ns)) -> {
              // Sólo después de validar las cotas estructurales de presupuestos.
              if !list.all(b.needs, fn(n) { historical_consistency(n, b.agreements) }) { None } else {
                let debit_total = sum_changes(b.commitments, cs, fn(c) { c.disbursed })
                let agreement_total = sum_changes(b.agreements, next_agreements, fn(a) { a.state.budget.spent })
                let need_total = sum_changes(b.needs, ns, fn(n) { n.state.paid })
                if debit_total == nominal &&
                  agreement_total == recognized && need_total == recognized {
                  Some(DualStateEffects { commitments: cs, agreements: next_agreements, needs: ns })
                } else { None }
              }
            }
            _ -> None
          }
        }
      }
    }
  }
}

// C5C: acumular por estado sin materializar sublistas; conserva el débito C5A.
fn commitment_effect_fused(c: DualCommitment, b: DualBatch) -> Option<DualCommitment> {
  let amount = list.foldl(b.lines, 0, fn(l, acc) {
    if l.commitment_id == c.commitment_id { acc + l.lovelace } else { acc }
  })
  if valid_commitment(c, b.context) && amount > 0 && amount <= c.balance && c.disbursed + amount <= max_u64 {
    Some(DualCommitment { ..c, disbursed: c.disbursed + amount, balance: c.balance - amount })
  } else { None }
}

fn need_effect_fused(n: NeedPosition, b: DualBatch, k: Int) -> Option<NeedPosition> {
  let s = n.state
  let v = s.valuation
  let amount = list.foldl(b.lines, 0, fn(l, acc) {
    if l.obligation_key == s.identity.obligation_key { acc + l.lovelace } else { acc }
  })
  if s.identity.project_policy != b.context.project_policy || !positive64(n.technical_deposit) ||
    !within_window(b.context.tx_window, TimeWindow { valid_from: v.valid_from, valid_until: v.valid_until }) {
    None
  } else {
    when credit_dual_need(s, v.version, k, amount, n.authorized_residual) is {
      Some(next) -> Some(NeedPosition { ..n, state: next, authorized_residual: n.authorized_residual - (next.paid - s.paid) })
      None -> None
    }
  }
}

pub fn compose_dual_state_effects_fused(b: DualBatch) -> Option<DualStateEffects> {
  if !(and {
    b.lines != [], bounded_list(b.lines, max_order_lines),
    bounded_list(b.commitments, max_order_lines), bounded_list(b.agreements, max_order_lines),
    bounded_list(b.needs, max_order_lines), bounded_list(b.selected_full, max_order_lines),
    valid_common(b.context), ordered_lines(b.lines, None),
    sorted_ids(list.map(b.commitments, fn(c) { c.commitment_id }), 32, None),
    sorted_ids(list.map(b.agreements, fn(a) { a.state.identity.agreement_id }), 32, None),
    sorted_ids(list.map(b.needs, fn(n) { n.state.identity.obligation_key }), 32, None),
    sorted_ids(b.selected_full, 32, None),
    list.all(b.selected_full, fn(id) { list.any(b.needs, fn(n) { n.state.identity.obligation_key == id && n.state.identity.mode == FullRequired }) }),
  }) { None } else {
    when derive_rate(b.context.quantum, b.context.p, b.context.q) is {
      None -> None
      Some(k) -> if !list.all(b.lines, fn(l) { valid_line(l, b, k) }) { None } else {
        let nominal = nominal_sum(b.lines)
        let recognized = k * nominal
        if nominal != b.nominal_total || recognized != b.recognized_total || recognized > max_quanta { None } else {
          when (traverse(b.commitments, fn(c) { commitment_effect_fused(c, b) }),
            traverse(b.agreements, fn(a) { agreement_effect_once(a, b, k) }),
            traverse(b.needs, fn(n) { need_effect_fused(n, b, k) })) is {
            (Some(cs), Some(next_agreements), Some(ns)) -> {
              // Sólo después de validar las cotas estructurales de presupuestos.
              if !list.all(b.needs, fn(n) { historical_consistency(n, b.agreements) }) { None } else {
                let debit_total = sum_changes(b.commitments, cs, fn(c) { c.disbursed })
                let agreement_total = sum_changes(b.agreements, next_agreements, fn(a) { a.state.budget.spent })
                let need_total = sum_changes(b.needs, ns, fn(n) { n.state.paid })
                if debit_total == nominal &&
                  agreement_total == recognized && need_total == recognized {
                  Some(DualStateEffects { commitments: cs, agreements: next_agreements, needs: ns })
                } else { None }
              }
            }
            _ -> None
          }
        }
      }
    }
  }
}

// C5D: validar el vínculo con la necesidad al derivar el cargo del acuerdo.
fn valid_line_agreement(l: DualLine, b: DualBatch, k: Int) -> Bool {
  let c = list.find(b.commitments, fn(x) { x.commitment_id == l.commitment_id })
  let a = list.find(b.agreements, fn(x) { x.state.identity.agreement_id == l.agreement_id })
  when (c, a) is {
    (Some(commitment), Some(agreement)) -> and {
      commitment.agreement_id == l.agreement_id,
      commitment.funder == agreement.state.identity.funder,
      agreement.state.terms.version == l.agreement_version,
      positive64(l.lovelace),
      recognize(k, l.lovelace) == Some(l.quanta),
    }
    _ -> False
  }
}

fn agreement_effect_resolved(a: AgreementPosition, b: DualBatch, k: Int) -> Option<AgreementPosition> {
  let s = a.state
  let terms = s.terms
  if s.identity.project_policy != b.context.project_policy || !positive64(a.technical_deposit) ||
    !within_window(b.context.tx_window, TimeWindow { valid_from: terms.valid_from, valid_until: terms.valid_until }) {
    None
  } else {
    let relevant = list.filter(b.lines, fn(l) { l.agreement_id == s.identity.agreement_id })
    // La necesidad se resuelve una sola vez para validar el vínculo y derivar la categoría.
    when traverse(relevant, fn(l) {
      when list.find(b.needs, fn(x) { x.state.identity.obligation_key == l.obligation_key }) is {
        None -> None
        Some(n) -> if n.state.valuation.version == l.valuation_version &&
          n.state.identity.recipient == l.recipient &&
          (n.state.identity.mode != FullRequired || list.has(b.selected_full, l.obligation_key)) {
          Some(DualAgreementLine { obligation_key: l.obligation_key, category: n.state.identity.category, lovelace: l.lovelace })
        } else { None }
      }
    }) is {
      None -> None
      Some(charges) -> when debit_dual_agreement_once(s, terms.version, k, charges) is {
        Some(next) -> Some(AgreementPosition { ..a, state: next })
        None -> None
      }
    }
  }
}

pub fn compose_dual_state_effects_resolved(b: DualBatch) -> Option<DualStateEffects> {
  if !(and {
    b.lines != [], bounded_list(b.lines, max_order_lines),
    bounded_list(b.commitments, max_order_lines), bounded_list(b.agreements, max_order_lines),
    bounded_list(b.needs, max_order_lines), bounded_list(b.selected_full, max_order_lines),
    valid_common(b.context), ordered_lines(b.lines, None),
    sorted_ids(list.map(b.commitments, fn(c) { c.commitment_id }), 32, None),
    sorted_ids(list.map(b.agreements, fn(a) { a.state.identity.agreement_id }), 32, None),
    sorted_ids(list.map(b.needs, fn(n) { n.state.identity.obligation_key }), 32, None),
    sorted_ids(b.selected_full, 32, None),
    list.all(b.selected_full, fn(id) { list.any(b.needs, fn(n) { n.state.identity.obligation_key == id && n.state.identity.mode == FullRequired }) }),
  }) { None } else {
    when derive_rate(b.context.quantum, b.context.p, b.context.q) is {
      None -> None
      Some(k) -> if !list.all(b.lines, fn(l) { valid_line_agreement(l, b, k) }) { None } else {
        let nominal = nominal_sum(b.lines)
        let recognized = k * nominal
        if nominal != b.nominal_total || recognized != b.recognized_total || recognized > max_quanta { None } else {
          when (traverse(b.commitments, fn(c) { commitment_effect_fused(c, b) }),
            traverse(b.agreements, fn(a) { agreement_effect_resolved(a, b, k) }),
            traverse(b.needs, fn(n) { need_effect_fused(n, b, k) })) is {
            (Some(cs), Some(next_agreements), Some(ns)) -> {
              // Sólo después de validar las cotas estructurales de presupuestos.
              if !list.all(b.needs, fn(n) { historical_consistency(n, b.agreements) }) { None } else {
                let debit_total = sum_changes(b.commitments, cs, fn(c) { c.disbursed })
                let agreement_total = sum_changes(b.agreements, next_agreements, fn(a) { a.state.budget.spent })
                let need_total = sum_changes(b.needs, ns, fn(n) { n.state.paid })
                if debit_total == nominal &&
                  agreement_total == recognized && need_total == recognized {
                  Some(DualStateEffects { commitments: cs, agreements: next_agreements, needs: ns })
                } else { None }
              }
            }
            _ -> None
          }
        }
      }
    }
  }
}

// C5F: compactar rachas consecutivas, no asumir orden por destinatario.
// La inserción global conserva el orden canónico y reúne rachas separadas.
fn payment_runs(rest: List<DualLine>, recipient: ByteArray, amount: Int, payments: List<NominalPayment>) -> List<NominalPayment> {
  when rest is {
    [] -> add_payment(payments, recipient, amount)
    [l, ..tail] -> if l.recipient == recipient {
      payment_runs(tail, recipient, amount + l.lovelace, payments)
    } else {
      payment_runs(tail, l.recipient, l.lovelace, add_payment(payments, recipient, amount))
    }
  }
}
pub fn batch_nominal_payment_runs(lines: List<DualLine>) -> List<NominalPayment> {
  when lines is {
    [] -> []
    [l, ..rest] -> payment_runs(rest, l.recipient, l.lovelace, [])
  }
}
