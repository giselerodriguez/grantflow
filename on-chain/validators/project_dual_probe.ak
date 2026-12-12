// Sonda de liquidación dual: NO desplegar. No hay alta, revisión ni retiro.
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, OutputReference, Transaction}
use grantflow/dual_forwarding.{DualForward, DualMintAction, RecordDualOrder, DualSpendAction, ExecuteDualOrder, FollowDualOrder, require_dual_forward}

validator project_dual_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash) {
  mint(action: DualMintAction, policy_id: PolicyId, tx: Transaction) {
    let RecordDualOrder(anchor) = action
    require_dual_forward(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
  }
  spend(datum: Option<Data>, action: DualSpendAction, own_ref: OutputReference, tx: Transaction) {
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
    require_dual_forward(settlement_hash, DualForward { policy, anchor, project_seed: seed, agreement_hash }, tx)
  }
  else(_) { fail }
}
