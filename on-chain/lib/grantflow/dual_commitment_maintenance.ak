// FIX-004C1. Candidato: mantenimiento unitario del compromiso ABI V2.
// La futura alta debe aceptar expresamente esta política; no migra B2R.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, NoDatum, Output, OutputReference, Spend, Transaction}
use grantflow/closure.{is_protected_input}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_custody.{DualFinancialDatum, DualCommitmentDatum, dual_commitment_token_name, dual_financial_output, protected}
use grantflow/dual_forwarding.{ExecuteDualOrder, FollowDualOrder}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_owned_profile.{OwnedOrder}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, OwnedFinancial, valid_deposit_owner, owned_root_output, owned_financial_output}
use grantflow/dual_recovery.{DualRefundPayment, refund_payment}
use grantflow/dual_settlement.{DualCommitment}
use grantflow/dual_split_forwarding.{validate_split_spend}
use grantflow/dual_time.{ledger_window, ledger_expiry_time_reached, valid_window}
use grantflow/identity.{project_token_name}
use grantflow/types.{Open, Closing}

// 0/1 compatibles con el Mint y especialista B2R; 2 refund sin suplemento.
// 3/4 ligan el consentimiento del aportante a la transacción firmada.
pub type MaintenanceAction {
  MaintenanceExecute(OwnedOrder)
  MaintenanceFollow(OutputReference)
  MaintenanceRefund(Int)
  SponsoredTopup { sponsor: ByteArray, increase: Int }
  SponsoredRefund { sponsor: ByteArray, increase: Int, payment_supplement: Int }
}
fn uint64(n: Int) -> Bool { n >= 0 && n <= max_u64 }
fn positive64(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_ref(r: OutputReference) -> Bool {
  length_of_bytearray(r.transaction_id) == 32 && uint64(r.output_index)
}
// Una única transición económica para refund con/sin suplemento y top-up.
pub fn maintenance_successor(before: DualCommitment, refund: Bool, increase: Int) -> Option<DualCommitment> {
  if and {
    length_of_bytearray(before.project_policy) == 28,
    length_of_bytearray(before.commitment_id) == 32,
    length_of_bytearray(before.agreement_id) == 32,
    length_of_bytearray(before.funder) == 28,
    positive64(before.contributed), uint64(before.disbursed), uint64(before.refunded), uint64(before.balance),
    positive64(before.technical_deposit), uint64(before.balance + before.technical_deposit),
    before.contributed == before.disbursed + before.refunded + before.balance,
    valid_window(before.window), uint64(increase), positive64(before.technical_deposit + increase),
    if refund { before.balance > 0 } else { increase > 0 },
    uint64(before.technical_deposit + increase + (if refund { 0 } else { before.balance })),
  } {
    Some(DualCommitment { ..before,
      balance: if refund { 0 } else { before.balance },
      refunded: if refund { before.refunded + before.balance } else { before.refunded },
      technical_deposit: before.technical_deposit + increase,
    })
  } else { None }
}
fn ordinary(sponsor: ByteArray, coin: Int) -> Output {
  Output { address: address.from_verification_key(sponsor), value: assets.from_lovelace(coin), datum: NoDatum, reference_script: None }
}
fn tagged_for(out: Output, policy: PolicyId, ref: OutputReference) -> Bool {
  when out.datum is {
    InlineDatum(raw) -> if raw is DualRefundPayment { raw.project_policy == policy && raw.commitment_ref == ref } else { False }
    _ -> False
  }
}
// Perfil deliberadamente cerrado: todos los inputs ordinarios pertenecen al
// aportante identificado y son ADA puro. Su cambio también es exacto.
// La firma explícita no se infiere de que el balance global cuadre.
pub fn sponsor_funding(sponsor: ByteArray, own_ref: OutputReference, successor: Output, payment: Option<Output>, increase: Int, supplement: Int, tx: Transaction) -> Bool {
  expect True = valid_deposit_owner(sponsor) && list.has(tx.extra_signatories, sponsor)
  let funding = list.filter(tx.inputs, fn(i) { i.output_reference != own_ref })
  expect True = funding != [] && list.all(funding, fn(i) {
    let coin = assets.lovelace_of(i.output.value)
    positive64(coin) && i.output == ordinary(sponsor, coin)
  })
  let change = list.foldl(funding, 0, fn(i, acc) { acc + assets.lovelace_of(i.output.value) }) - increase - supplement - tx.fee
  let remaining = list.filter(tx.outputs, fn(o) { o != successor && Some(o) != payment })
  uint64(change) && tx.fee >= 0 && (if change == 0 { remaining == [] } else { remaining == [ordinary(sponsor, change)] })
}
pub fn validate_maintenance(agreement_hash: ByteArray, datum: Option<Data>, own_ref: OutputReference, action: MaintenanceAction, tx: Transaction) -> Bool {
  let (refund, increase, supplement, sponsor) = when action is {
    MaintenanceRefund(s) -> { expect True = s == 0
      (True, 0, 0, None) }
    SponsoredTopup { sponsor, increase } -> (False, increase, 0, Some(sponsor))
    SponsoredRefund { sponsor, increase, payment_supplement } -> {
      expect True = increase > 0 || payment_supplement > 0
      (True, increase, payment_supplement, Some(sponsor))
    }
    _ -> fail
  }
  expect Some(raw) = datum
  expect [input] = list.filter(tx.inputs, fn(i) { i.output_reference == own_ref })
  expect Script(policy) = input.output.address.payment_credential
  expect owned: OwnedDatum = raw
  expect OwnedFinancial { payload, deposit_owner } = owned
  expect financial: DualFinancialDatum = payload
  expect DualCommitmentDatum { seed, commitment: before } = financial
  expect Some(after) = maintenance_successor(before, refund, increase)
  expect True = and {
    valid_deposit_owner(deposit_owner), valid_ref(own_ref), valid_ref(seed),
    before.project_policy == policy, before.commitment_id == dual_commitment_token_name(seed),
    input.output == owned_financial_output(dual_financial_output(policy, financial), deposit_owner),
    uint64(supplement), uint64(before.balance + supplement),
  }
  expect [only] = list.filter(tx.inputs, fn(i) { is_protected_input(i, policy) })
  let raw_action: Data = action
  expect True = and {
    only == input, tx.redeemers == [Pair(Spend(own_ref), raw_action)],
    tx.mint == assets.zero, tx.withdrawals == [], tx.certificates == [],
    tx.votes == [], tx.proposal_procedures == [], tx.current_treasury_amount == None, tx.treasury_donation == None,
  }
  expect [root_input] = list.filter(tx.reference_inputs, fn(i) { protected(policy, i.output) })
  expect InlineDatum(root_raw) = root_input.output.datum
  expect owned_root: OwnedDatum = root_raw
  expect OwnedRoot { payload: root_payload, deposit_owner: root_owner } = owned_root
  expect root: DualProjectContext = root_payload
  expect True = and {
    valid_deposit_owner(root_owner), valid_ref(root_input.output_reference), root_input.output_reference != own_ref,
    root.project_policy == policy, length_of_bytearray(agreement_hash) == 32, root.agreement_hash == agreement_hash,
    positive64(root.version), positive64(root.live_commitments), positive64(root.technical_deposit), valid_window(root.project_window),
    assets.quantity_of(root_input.output.value, policy, project_token_name) == 1,
    root_input.output == owned_root_output(dual_project_output(root), root_owner),
    root.phase == Open || root.phase == Closing, ledger_window(tx.validity_range) != None,
    !refund || root.phase == Closing || ledger_expiry_time_reached(tx.validity_range, before.window),
  }
  expect [successor] = list.filter(tx.outputs, fn(o) { protected(policy, o) })
  expect True = successor == owned_financial_output(dual_financial_output(policy, DualCommitmentDatum { seed, commitment: after }), deposit_owner)
  let payments = list.filter(tx.outputs, fn(o) { tagged_for(o, policy, own_ref) })
  let payment = if refund {
    expect [out] = payments
    expect True = out == refund_payment(policy, own_ref, before, supplement)
    Some(out)
  } else { expect True = payments == []
     None }
  when sponsor is {
    None -> True
    Some(key) -> sponsor_funding(key, own_ref, successor, payment, increase, supplement, tx)
  }
}
pub fn validate_maintenance_spend(seed: OutputReference, agreement_hash: ByteArray, specialist: ScriptHash, datum: Option<Data>, action: MaintenanceAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  when action is {
    MaintenanceExecute(o) -> validate_split_spend(seed, agreement_hash, specialist, datum, ExecuteDualOrder(o.order), own_ref, tx)
    MaintenanceFollow(anchor) -> validate_split_spend(seed, agreement_hash, specialist, datum, FollowDualOrder(anchor), own_ref, tx)
    _ -> validate_maintenance(agreement_hash, datum, own_ref, action, tx)
  }
}
