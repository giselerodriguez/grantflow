// ARCH: alternativa A parcial. No desplegar; mismos predicados, especialistas separados.
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Mint, OutputReference, Transaction}
use grantflow/dual_lifecycle_issue.{IssueMintAction, IssueSpendAction, IssueRecordOrder, IssueGenesis, IssueEconomicState, IssuePredecessor, require_issue_forward}
use grantflow/dual_forwarding.{DualForward}
use grantflow/dual_owned_profile.{validate_owned_mint}
use grantflow/dual_state_maintenance.{StateMaintenanceAction}
use grantflow/dual_maintenance_forward.{validate_delegated_spend}
use grantflow/dual_lifecycle_forward.{require_genesis_forward}
validator project_dual_arch_a_probe(seed: OutputReference, agreement_hash: ByteArray, settlement_hash: ScriptHash, maintenance_hash: ScriptHash, issuance_hash: ScriptHash, manifest_hash: ByteArray) {
  mint(action: IssueMintAction, policy_id: PolicyId, tx: Transaction) {
    expect True = settlement_hash != maintenance_hash && settlement_hash != issuance_hash && maintenance_hash != issuance_hash && policy_id != settlement_hash && policy_id != maintenance_hash && policy_id != issuance_hash
    when action is {
      IssueRecordOrder(anchor) -> validate_owned_mint(settlement_hash, DualForward { policy: policy_id, anchor, project_seed: seed, agreement_hash }, tx)
      IssueGenesis(_) -> { let raw: Data = action require_genesis_forward(issuance_hash, policy_id, seed, agreement_hash, manifest_hash, raw, tx) }
      IssueEconomicState(p) -> require_issue_forward(issuance_hash, policy_id, seed, agreement_hash, manifest_hash, p, tx)
    }
  }
  spend(datum: Option<Data>, action: IssueSpendAction, own_ref: OutputReference, tx: Transaction) {
    when action is {
      IssuePredecessor -> {
        expect Some(raw_datum) = datum
        expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == own_ref })
        expect Script(policy) = input.output.address.payment_credential
        expect Some(raw) = pairs.get_first(tx.redeemers, Mint(policy))
        expect mint_action: IssueMintAction = raw
        expect IssueEconomicState(p) = mint_action
        and { input.output.datum == InlineDatum(raw_datum), p.predecessor == own_ref, require_issue_forward(issuance_hash, policy, seed, agreement_hash, manifest_hash, p, tx) }
      }
      _ -> { let raw: Data = action expect legacy: StateMaintenanceAction = raw validate_delegated_spend(seed, agreement_hash, settlement_hash, maintenance_hash, datum, legacy, own_ref, tx) }
    }
  }
  else(_) { fail }
}
