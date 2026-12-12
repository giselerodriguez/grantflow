// F3C3A: candidato experimental. Mint valida el registro y Withdraw la
// economía. Los dos deben ejecutarse en la misma transacción, no en secuencia.
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Credential, Script}
use cardano/assets
use cardano/transaction.{InlineDatum, Mint, Spend, OutputReference, Transaction}
use grantflow/dual_forwarding.{DualForward, DualOrder, DualSpendAction, ExecuteDualOrder, FollowDualOrder, RecordDualOrder, require_dual_forward}
use grantflow/dual_custody.{protected, valid_payment_split_financial_io, valid_lean_financial_io, valid_once_financial_io, valid_grouped_financial_io, valid_fused_financial_io, valid_resolved_financial_io, valid_paired_financial_io}
use grantflow/dual_receipt.{valid_split_receipt_mint}
use grantflow/dual_order_io.{valid_split_dual_order, valid_context_split_mint_order, valid_context_split_withdraw_order, valid_payment_split_mint_order, valid_runs_split_mint_order}

// Misma fuente de orden para ambos propósitos. El Core fija specialist por
// parámetro; require_dual_forward exige retiro real cero y redeemer exacto.
fn anchored_order(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Option<DualOrder> {
  let mint_action: Data = RecordDualOrder(f.anchor)
  if !require_dual_forward(specialist, f, tx) || pairs.get_first(tx.redeemers, Mint(f.policy)) != Some(mint_action) {
    None
  } else {
    expect Some(raw) = pairs.get_first(tx.redeemers, Spend(f.anchor))
    expect action: DualSpendAction = raw
    expect ExecuteDualOrder(order) = action
    Some(order)
  }
}
// Este propósito NO ejecuta compose_authorized_effects. Los totales del
// lote se prueban contra efectos reales en Withdraw; el hash también.
pub fn validate_split_mint(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Bool {
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_split_receipt_mint(f.policy, order.receipt, order.batch.nominal_total, order.batch.recognized_total, tx)
  }
}
// checked_split_financial_io exige exactamente +1 del NFT de recibo, no
// sólo un redeemer Mint ficticio. El ledger debe ejecutar Mint(f.policy).
pub fn validate_split_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> {
      expect Some(anchor) = list.find(tx.inputs, fn(i) { i.output_reference == f.anchor })
      expect Some(first) = list.head(order.batch.lines)
      let follower: Data = FollowDualOrder(f.anchor)
      and {
        order.root.agreement_hash == f.agreement_hash,
        assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
        list.all(tx.inputs, fn(i) {
          if protected(f.policy, i.output) && i.output_reference != f.anchor {
            pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
          } else { True }
        }),
        valid_split_dual_order(f.policy, order.root, order.batch, order.common, order.needs, order.seeds, order.receipt, tx),
      }
    }
  }
}

// Exactamente la ruta Spend del candidato; extraída para medirla y probar la
// conjunción de propósitos sin invocar varias veces la composición económica.
pub fn validate_split_spend(seed: OutputReference, agreement_hash: ByteArray, specialist: ScriptHash, datum: Option<Data>, action: DualSpendAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  expect Some(raw) = datum
  expect Some(input) = list.find(tx.inputs, fn(i) { i.output_reference == own_ref })
  expect Script(policy) = input.output.address.payment_credential
  expect True = input.output.address == address.from_script(policy) && input.output.datum == InlineDatum(raw)
  let anchor = when action is {
    ExecuteDualOrder(_) -> own_ref
    FollowDualOrder(ref) -> {
      expect True = ref != own_ref
      ref
    }
  }
  require_dual_forward(specialist, DualForward { policy, anchor, project_seed: seed, agreement_hash }, tx)
}

// F3C3B: mismo contrato de propósitos, distinta asignación de contexto.
// El acuerdo inmutable, raíz, autoridad y hash se acreditan aquí en Mint.
pub fn validate_context_split_mint(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Bool {
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> order.root.agreement_hash == f.agreement_hash &&
      valid_context_split_mint_order(f.policy, order.root, order.batch, order.common, order.receipt, tx)
  }
}
// El Core fija este especialista y exige Withdraw. El especialista exige
// Mint de la política exacta, el mismo ancla y emisión real no nula en
// checked_context_split_financial_io. El hash leído no es una autorización
// en sí: Mint lo deriva y verifica la salida exacta que aquí se consume.
pub fn validate_context_split_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> {
      expect Some(anchor) = list.find(tx.inputs, fn(i) { i.output_reference == f.anchor })
      expect Some(first) = list.head(order.batch.lines)
      let follower: Data = FollowDualOrder(f.anchor)
      and {
        assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
        list.all(tx.inputs, fn(i) {
          if protected(f.policy, i.output) && i.output_reference != f.anchor {
            pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
          } else { True }
        }),
        valid_context_split_withdraw_order(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx),
      }
    }
  }
}

// C3C: Mint acredita también ancla, seguidores, pagos y financiadores.
// Spend permanece intacto y la política exacta no ofrece otra rama Mint.
pub fn validate_payment_split_mint(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Bool {
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> {
      expect Some(anchor) = list.find(tx.inputs, fn(i) { i.output_reference == f.anchor })
      expect Some(first) = list.head(order.batch.lines)
      let follower: Data = FollowDualOrder(f.anchor)
      and {
        order.root.agreement_hash == f.agreement_hash,
        assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
        list.all(tx.inputs, fn(i) {
          if protected(f.policy, i.output) && i.output_reference != f.anchor {
            pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
          } else { True }
        }),
        valid_payment_split_mint_order(f.policy, order.root, order.batch, order.common, order.receipt, tx),
      }
    }
  }
}
// C3C: Withdraw exige el mismo ancla y Mint real exacto en la custodia.
// No valida aisladamente una orden. Sus efectos prueban el mismo lote que
// Mint usó para pagos, firmantes, hash, registro y propósitos seguidores.
pub fn validate_payment_split_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_payment_split_financial_io(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx)
  }
}

// C3D: mismo Mint obligatorio que C3C, sólo cambia la implementación de custodia.
pub fn validate_lean_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_lean_financial_io(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx)
  }
}

pub fn validate_once_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_once_financial_io(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx)
  }
}

pub fn validate_grouped_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_grouped_financial_io(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx)
  }
}

pub fn validate_fused_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_fused_financial_io(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx)
  }
}

pub fn validate_resolved_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_resolved_financial_io(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx)
  }
}

pub fn validate_paired_withdraw(f: DualForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(specialist) = account
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> valid_paired_financial_io(f.policy, order.batch, order.common, order.needs, order.seeds, order.receipt, tx)
  }
}

// C5F: Core alternativo; mantiene el especialista C5E exacto.
pub fn validate_runs_split_mint(specialist: ScriptHash, f: DualForward, tx: Transaction) -> Bool {
  when anchored_order(specialist, f, tx) is {
    None -> False
    Some(order) -> {
      expect Some(anchor) = list.find(tx.inputs, fn(i) { i.output_reference == f.anchor })
      expect Some(first) = list.head(order.batch.lines)
      let follower: Data = FollowDualOrder(f.anchor)
      and {
        order.root.agreement_hash == f.agreement_hash,
        assets.quantity_of(anchor.output.value, f.policy, first.commitment_id) == 1,
        list.all(tx.inputs, fn(i) {
          if protected(f.policy, i.output) && i.output_reference != f.anchor {
            pairs.get_first(tx.redeemers, Spend(i.output_reference)) == Some(follower)
          } else { True }
        }),
        valid_runs_split_mint_order(f.policy, order.root, order.batch, order.common, order.receipt, tx),
      }
    }
  }
}
