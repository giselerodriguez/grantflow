use aiken/builtin.{length_of_bytearray}
use grantflow/types.{CommitmentState, NeedState}

// Predicados sobre datos: no autentican tokens, salidas, firmas ni pagos.
// El perfil experimental opera con cantidades enteras de un solo activo.
pub fn valid_commitment(state: CommitmentState) -> Bool {
  and {
    length_of_bytearray(state.project_policy) == 28,
    length_of_bytearray(state.commitment_id) == 32,
    length_of_bytearray(state.funder) == 28,
    length_of_bytearray(state.commitment_agreement_hash) == 32,
    length_of_bytearray(state.category) > 0,
    length_of_bytearray(state.category) <= 32,
    state.contributed > 0,
    state.disbursed >= 0,
    state.refunded >= 0,
    state.balance >= 0,
    state.technical_deposit > 0,
    state.contributed == state.disbursed + state.refunded + state.balance,
  }
}

pub fn valid_need(state: NeedState) -> Bool {
  and {
    length_of_bytearray(state.project_policy) == 28,
    length_of_bytearray(state.obligation_key) == 32,
    length_of_bytearray(state.recipient) == 28,
    length_of_bytearray(state.evidence_hash) == 32,
    length_of_bytearray(state.category) > 0,
    length_of_bytearray(state.category) <= 32,
    state.approved_amount > 0,
    state.paid >= 0,
    state.paid <= state.approved_amount,
    state.technical_deposit > 0,
  }
}

// delta es el total de las líneas imputadas al compromiso, no una línea
// individual necesariamente. En el perfil sin devoluciones anticipadas,
// una liquidación en fase abierta no puede partir de capital ya devuelto.
pub fn valid_commitment_debit(
  before: CommitmentState,
  after: CommitmentState,
  delta: Int,
) -> Bool {
  and {
    valid_commitment(before),
    before.refunded == 0,
    delta > 0,
    delta <= before.balance,
    after == CommitmentState {
      ..before,
      disbursed: before.disbursed + delta,
      balance: before.balance - delta,
    },
  }
}

// delta es el total acreditado a una necesidad por todos los compromisos.
// La igualdad de registros conserva todos los demás campos aprobados.
pub fn valid_need_credit(before: NeedState, after: NeedState, delta: Int) -> Bool {
  and {
    valid_need(before),
    delta > 0,
    delta <= before.approved_amount - before.paid,
    after == NeedState { ..before, paid: before.paid + delta },
  }
}

// Devuelve todo el principal remanente, sin cambiar el depósito ni el titular.
pub fn valid_commitment_refund(
  before: CommitmentState,
  after: CommitmentState,
) -> Bool {
  and {
    valid_commitment(before),
    before.balance > 0,
    after == CommitmentState {
      ..before,
      refunded: before.refunded + before.balance,
      balance: 0,
    },
  }
}
