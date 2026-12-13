// FIX-004C2R: delegación específica, sin dependencia circular de hashes.
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{Credential, Script}
use cardano/transaction.{InlineDatum, OutputReference, Spend, Withdraw, Transaction}
use grantflow/dual_state_maintenance.{StateMaintenanceAction, StateExecute, StateFollow, StateRefund, StateCommitmentTopup, StateSponsoredRefund, StateTopup, validate_state_topup}
use grantflow/dual_commitment_maintenance.{MaintenanceExecute, MaintenanceFollow, MaintenanceRefund, SponsoredTopup, SponsoredRefund, validate_maintenance_spend}

pub type MaintenanceForward {
  policy: ByteArray,
  target: OutputReference,
  agreement_hash: ByteArray,
}
// Exactamente un retiro cero y dos propósitos. No se comparte autoridad
// entre liquidación, mantenimiento de otro estado ni otro proyecto.
pub fn require_maintenance_forward(hash: ScriptHash, f: MaintenanceForward, raw_action: Data, tx: Transaction) -> Bool {
  let account = Script(hash)
  let raw: Data = f
  and {
    tx.withdrawals == [Pair(account, 0)],
    list.length(tx.redeemers) == 2,
    pairs.get_first(tx.redeemers, Spend(f.target)) == Some(raw_action),
    pairs.get_first(tx.redeemers, Withdraw(account)) == Some(raw),
  }
}

pub fn validate_delegated_spend(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash, maintenance_hash: ScriptHash, datum: Option<Data>, action: StateMaintenanceAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  when action is {
    StateTopup { .. } -> {
      expect Some(raw) = datum
      expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == own_ref })
      expect Script(policy) = input.output.address.payment_credential
      let raw_action: Data = action
      and {
        settlement_hash != maintenance_hash,
        input.output.address == address.from_script(policy),
        input.output.datum == InlineDatum(raw),
        require_maintenance_forward(maintenance_hash, MaintenanceForward { policy, target: own_ref, agreement_hash }, raw_action, tx),
      }
    }
    _ -> {
      let legacy = when action is {
        StateExecute(o) -> MaintenanceExecute(o)
        StateFollow(r) -> MaintenanceFollow(r)
        StateRefund(s) -> MaintenanceRefund(s)
        StateCommitmentTopup { sponsor, increase } -> SponsoredTopup { sponsor, increase }
        StateSponsoredRefund { sponsor, increase, payment_supplement } -> SponsoredRefund { sponsor, increase, payment_supplement }
        _ -> fail
      }
      validate_maintenance_spend(seed, agreement_hash, settlement_hash, datum, legacy, own_ref, tx)
    }
  }
}

pub fn validate_maintenance_withdraw(f: MaintenanceForward, account: Credential, tx: Transaction) -> Bool {
  expect Script(hash) = account
  expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == f.target })
  expect Script(policy) = input.output.address.payment_credential
  expect InlineDatum(raw) = input.output.datum
  expect Some(raw_action) = pairs.get_first(tx.redeemers, Spend(f.target))
  expect action: StateMaintenanceAction = raw_action
  expect True = policy == f.policy && require_maintenance_forward(hash, f, raw_action, tx)
  // Sólo se proyectan los dos campos de composición después de verificar
  // exhaustivamente su forma real. Todos los datos económicos y de aislamiento
  // del C2 original se evalúan sin alteración.
  let isolated = Transaction { ..tx, withdrawals: [], redeemers: [Pair(Spend(f.target), raw_action)] }
  validate_state_topup(f.agreement_hash, Some(raw), f.target, action, isolated)
}
