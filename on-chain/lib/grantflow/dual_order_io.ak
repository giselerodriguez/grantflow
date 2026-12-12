// FIX-003F3C1: sonda cerrada. No emisión, recibo ni handler activo.
use aiken/builtin.{blake2b_256, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Transaction}
use grantflow/identity.{project_token_name}
use grantflow/types.{ProjectPhase, Open}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_time.{TimeWindow, within_window}
use grantflow/dual_settlement.{DualBatch, DualContext, DualLine, NominalPayment}
use grantflow/dual_authorization.{AuthorizationContext, AuthorizedNeed}
use grantflow/dual_custody.{checked_dual_financial_io, protected}

// Perfil separado; la emisión única del PROJECT y sus revisiones son pendientes.
// La raíz es sólo referencia durante un pago. No sustituye GM.
pub type DualProjectContext {
  project_policy: PolicyId,
  phase: ProjectPhase,
  version: Int,
  agreement_hash: ByteArray,
  live_commitments: Int,
  currency: ByteArray,
  quantum: Int,
  p: Int,
  q: Int,
  rate_version: Int,
  rate_evidence: ByteArray,
  order_authority: ByteArray,
  authority_evidence: ByteArray,
  rules_evidence: ByteArray,
  project_window: TimeWindow,
  rate_window: TimeWindow,
  authority_window: TimeWindow,
  rules_window: TimeWindow,
  technical_deposit: Int,
}
pub fn dual_project_output(r: DualProjectContext) -> Output {
  let raw: Data = r
  Output { address: address.from_script(r.project_policy),
    value: assets.from_lovelace(r.technical_deposit) |> assets.add(r.project_policy, project_token_name, 1),
    datum: InlineDatum(raw), reference_script: None }
}
fn positive64(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_context(policy: PolicyId, r: DualProjectContext, c: DualContext) -> Bool {
  and {
    length_of_bytearray(policy) == 28, r.project_policy == policy, c.project_policy == policy,
    r.phase == Open, positive64(r.version), positive64(r.rate_version), positive64(r.technical_deposit),
    length_of_bytearray(r.agreement_hash) == 32, r.live_commitments >= 0, r.live_commitments <= max_u64,
    length_of_bytearray(r.currency) == 3,
    length_of_bytearray(r.rate_evidence) == 32, length_of_bytearray(r.authority_evidence) == 32,
    length_of_bytearray(r.rules_evidence) == 32, length_of_bytearray(r.order_authority) == 28,
    r.quantum == c.quantum, r.p == c.p, r.q == c.q,
    r.project_window == c.project_window, r.rate_window == c.rate_window,
    r.authority_window == c.authority_window, r.rules_window == c.rules_window,
    within_window(c.tx_window, r.project_window), within_window(c.tx_window, r.rate_window),
    within_window(c.tx_window, r.authority_window), within_window(c.tx_window, r.rules_window),
  }
}
// derive_rate se ejecuta en la composición F2B. No repetir mcd aquí.
fn root_ref(policy: PolicyId, r: DualProjectContext, c: DualContext, tx: Transaction) -> Option<OutputReference> {
  if !valid_context(policy, r, c) { None } else {
    when list.filter(tx.reference_inputs, fn(i) { assets.quantity_of(i.output.value, policy, project_token_name) != 0 }) is {
      [input] -> if input.output == dual_project_output(r) &&
        length_of_bytearray(input.output_reference.transaction_id) == 32 &&
        input.output_reference.output_index >= 0 && input.output_reference.output_index <= max_u64 &&
        !list.any(tx.inputs, fn(i) { i.output_reference == input.output_reference }) {
          Some(input.output_reference)
        } else { None }
      _ -> None
    }
  }
}
// El orden de referencias es el de tx.inputs (canónico en ledger); no es un
// hash de JSON ni el contextHash de AE. El root ref liga versión/tasa/reglas.
pub type DualOrderBinding {
  domain: ByteArray,
  policy: PolicyId,
  root: OutputReference,
  financial_refs: List<OutputReference>,
  context: DualContext,
  common: AuthorizationContext,
  selected_full: List<ByteArray>,
  lines: List<DualLine>,
}
pub fn dual_order_hash(policy: PolicyId, root: OutputReference, b: DualBatch, common: AuthorizationContext, refs: List<OutputReference>) -> ByteArray {
  DualOrderBinding { domain: "GRANTFLOW/DUAL/ORDER/V1", policy, root, financial_refs: refs,
    context: b.context, common, selected_full: b.selected_full, lines: b.lines }
    |> cbor.serialise |> blake2b_256
}
pub type DualPaymentTag {
  domain: ByteArray,
  policy: PolicyId,
  order_hash: ByteArray,
  recipient: ByteArray,
}
pub fn dual_payment_output(policy: PolicyId, hash: ByteArray, p: NominalPayment) -> Output {
  let raw: Data = DualPaymentTag { domain: "GRANTFLOW/DUAL/PAYMENT/V1", policy, order_hash: hash, recipient: p.recipient }
  Output { address: address.from_verification_key(p.recipient), value: assets.from_lovelace(p.lovelace),
    datum: InlineDatum(raw), reference_script: None }
}
fn exact_payment(policy: PolicyId, hash: ByteArray, p: NominalPayment, outputs: List<Output>) -> Bool {
  let wanted = dual_payment_output(policy, hash, p)
  when list.filter(outputs, fn(o) { o.datum == wanted.datum }) is {
    [out] -> out == wanted
    _ -> False
  }
}
// La firma de tx acredita consentimiento puntual sobre su cuerpo, no sobre
// un mero hash aportado por redeemer. El ledger deberá verificar esas firmas.
// Sólo se cuentan pagos etiquetados, exactos y de destinatario de clave.
// No admite min-ADA complementario: la frontera real se medirá en F4/FIX-004.
pub fn valid_dual_order_io(policy: PolicyId, r: DualProjectContext, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction) -> Bool {
  when root_ref(policy, r, b.context, tx) is {
    None -> False
    Some(root) -> if !list.has(tx.extra_signatories, r.order_authority) { False } else {
      when checked_dual_financial_io(policy, b, common, ns, seeds, tx) is {
        None -> False
        Some(result) -> {
          let refs = list.filter(tx.inputs, fn(i) { protected(policy, i.output) }) |> list.map(fn(i) { i.output_reference })
          let hash = dual_order_hash(policy, root, b, common, refs)
          list.all(result.effects.required_funders, fn(key) { list.has(tx.extra_signatories, key) }) &&
            list.all(result.effects.payments, fn(p) { exact_payment(policy, hash, p, tx.outputs) })
        }
      }
    }
  }
}
