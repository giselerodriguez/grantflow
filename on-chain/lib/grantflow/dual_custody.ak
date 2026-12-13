// FIX-003F3B. Sonda de correspondencia financiera, NO validador activo.
use aiken/builtin.{blake2b_256, length_of_bytearray}
use aiken/cbor
use aiken/collection/dict
use aiken/collection/list
use cardano/address
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Output, OutputReference, Transaction}
use grantflow/identity.{CommitmentSeed, ObligationTokenSeed}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/dual_settlement.{DualBatch, DualCommitment, AgreementPosition}
use grantflow/dual_authorization.{AuthorizationContext, AuthorizedNeed, AuthorizedEffects, compose_authorized_effects, compose_authorized_states, compose_authorized_states_once, compose_authorized_states_grouped, compose_authorized_states_fused, compose_authorized_states_resolved}
use grantflow/dual_time.{ledger_window}
use grantflow/dual_receipt.{DualReceiptRequest, DualReceiptContent, CheckedDualReceipt, checked_dual_receipt_io, locate_split_receipt_io, split_receipt_content, locate_asset_receipt_io}

// Dominios diferentes del perfil nominal. La clave económica no cambia.
pub fn dual_commitment_token_name(seed: OutputReference) -> ByteArray {
  CommitmentSeed { domain: "GRANTFLOW/DUAL/COMMITMENT/V1", root_ref: seed }
    |> cbor.serialise |> blake2b_256
}
pub fn dual_agreement_token_name(key: ByteArray) -> ByteArray {
  ObligationTokenSeed { domain: "GRANTFLOW/DUAL/AGREEMENT/V1", key }
    |> cbor.serialise |> blake2b_256
}
pub fn dual_need_token_name(key: ByteArray) -> ByteArray {
  ObligationTokenSeed { domain: "GRANTFLOW/DUAL/NEED/V1", key }
    |> cbor.serialise |> blake2b_256
}
pub type DualFinancialDatum {
  DualCommitmentDatum { seed: OutputReference, commitment: DualCommitment }
  DualAgreementDatum { agreement: AgreementPosition }
  DualNeedDatum { need: AuthorizedNeed }
}
pub type ExpectedOutput {
  token: ByteArray,
  output: Output,
}
fn token_name(d: DualFinancialDatum) -> ByteArray {
  when d is {
    DualCommitmentDatum { seed, .. } -> dual_commitment_token_name(seed)
    DualAgreementDatum { agreement } -> dual_agreement_token_name(agreement.state.identity.agreement_id)
    DualNeedDatum { need } -> dual_need_token_name(need.state.identity.obligation_key)
  }
}
// Constructor de representación exacta; no certifica validez ni procedencia.
pub fn dual_financial_output(policy: PolicyId, datum: DualFinancialDatum) -> Output {
  financial_output_with_token(policy, datum, token_name(datum))
}
fn financial_output_with_token(policy: PolicyId, datum: DualFinancialDatum, name: ByteArray) -> Output {
  let lovelace = when datum is {
    DualCommitmentDatum { commitment, .. } -> commitment.balance + commitment.technical_deposit
    DualAgreementDatum { agreement } -> agreement.technical_deposit
    DualNeedDatum { need } -> need.technical_deposit
  }
  let raw: Data = datum
  Output { address: address.from_script(policy),
    value: assets.from_lovelace(lovelace) |> assets.add(policy, name, 1),
    datum: InlineDatum(raw), reference_script: None }
}
fn expected(policy: PolicyId, d: DualFinancialDatum) -> ExpectedOutput {
  let name = token_name(d)
  ExpectedOutput { token: name, output: financial_output_with_token(policy, d, name) }
}
// Las semillas van en el mismo orden canónico que los compromisos. Se conservan
// en ambos extremos y se ligan al identificador derivado del compromiso.
fn commitment_outputs(policy: PolicyId, cs: List<DualCommitment>, seeds: List<OutputReference>) -> Option<List<ExpectedOutput>> {
  when (cs, seeds) is {
    ([], []) -> Some([])
    ([c, ..ct], [seed, ..st]) -> if length_of_bytearray(seed.transaction_id) != 32 ||
      seed.output_index < 0 || seed.output_index > max_u64 || c.commitment_id != dual_commitment_token_name(seed) {
      None
    } else {
      when commitment_outputs(policy, ct, st) is {
        Some(tail) -> Some([expected(policy, DualCommitmentDatum { seed, commitment: c }), ..tail])
        None -> None
      }
    }
    _ -> None
  }
}
pub fn expected_outputs(policy: PolicyId, cs: List<DualCommitment>, seeds: List<OutputReference>, agreements: List<AgreementPosition>, needs: List<AuthorizedNeed>) -> Option<List<ExpectedOutput>> {
  when commitment_outputs(policy, cs, seeds) is {
    None -> None
    Some(co) -> Some(list.concat(co, list.concat(
      list.map(agreements, fn(a) { expected(policy, DualAgreementDatum { agreement: a }) }),
      list.map(needs, fn(n) { expected(policy, DualNeedDatum { need: n }) }),
    )))
  }
}
pub fn protected(policy: PolicyId, out: Output) -> Bool {
  out.address.payment_credential == Script(policy) || dict.to_pairs(assets.tokens(out.value, policy)) != []
}
fn unique_tokens(xs: List<ExpectedOutput>) -> Bool {
  when xs is {
    [] -> True
    [x, ..rest] -> !list.any(rest, fn(y) { y.token == x.token }) && unique_tokens(rest)
  }
}
pub fn unique_refs(xs: List<Input>) -> Bool {
  when xs is {
    [] -> True
    [x, ..rest] -> !list.any(rest, fn(y) { y.output_reference == x.output_reference }) && unique_refs(rest)
  }
}
// La cardinalidad más una coincidencia única por token y por salida impide
// reutilizar una salida para dos estados o esconder un estado protegido extra.
fn exact_outputs(policy: PolicyId, wanted: List<ExpectedOutput>, actual: List<Output>) -> Bool {
  list.length(wanted) == list.length(actual) && unique_tokens(wanted) &&
    list.all(wanted, fn(w) {
      when list.filter(actual, fn(o) { assets.quantity_of(o.value, policy, w.token) != 0 }) is {
        [o] -> o == w.output
        _ -> False
      }
    })
}
// Sonda cerrada: no admite mint/burn de la política ni otros estados propios
// (raíz/registro/recibo). F3C debe integrar explícitamente esas excepciones
// autenticadas, no filtrar arbitrariamente entradas. No valida pagos ni firmas,
// procedencia del NFT, raíz/tasa/autoridades ni facultades de revisión.
// Auxiliar privado: no permite al llamador elegir excepciones de custodia.
fn checked_financial_sets(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction, inputs: List<Input>, outputs: List<Output>) -> Option<AuthorizedEffects> {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) {
    None
  } else {
    when compose_authorized_effects(b, common, ns) is {
      None -> None
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> if unique_refs(inputs) && exact_outputs(policy, before, list.map(inputs, fn(i) { i.output })) &&
            exact_outputs(policy, after, outputs) { Some(result) } else { None }
        _ -> None
      }
    }
  }
}
pub fn checked_dual_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction) -> Option<AuthorizedEffects> {
  if dict.to_pairs(assets.tokens(tx.mint, policy)) != [] { None } else {
    checked_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) }))
  }
}
// Única excepción: se verifica toda la inserción y el mint antes de excluir
// esos tres objetos exactos. No se modifica ni simula el Transaction original.
pub fn checked_dual_financial_io_with_receipt(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, hash: ByteArray, tx: Transaction) -> Option<AuthorizedEffects> {
  let content = DualReceiptContent { content_hash: hash, nominal_total: b.nominal_total, recognized_total: b.recognized_total }
  when checked_dual_receipt_io(policy, request, content, tx) is {
    None -> None
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> checked_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
  }
}
pub fn valid_dual_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction) -> Bool {
  checked_dual_financial_io(policy, b, common, ns, seeds, tx) != None
}

// F3C3A: sólo para el Withdraw compuesto con Mint exacto y obligatorio.
// Las exclusiones son objetos únicos localizados desde la transacción, nunca
// posiciones o salidas elegidas libremente. Mint certifica su forma completa.
pub fn checked_split_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, hash: ByteArray, tx: Transaction) -> Option<AuthorizedEffects> {
  let content = DualReceiptContent { content_hash: hash, nominal_total: b.nominal_total, recognized_total: b.recognized_total }
  when locate_split_receipt_io(policy, request, tx) is {
    None -> None
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> if split_receipt_content(receipt) != Some(content) {
      None
    } else {
      checked_financial_sets(policy, b, common, ns, seeds, tx,
        list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
        list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
    }
  }
}

// F3C3B: Mint autentica el hash y la inserción. Withdraw sólo puede usar
// este resultado cuando la emisión exacta obliga a ejecutar ese Mint.
// El hash se obtiene del mismo recibo localizado; no se acepta del constructor.
pub fn checked_context_split_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Option<(AuthorizedEffects, ByteArray)> {
  when locate_split_receipt_io(policy, request, tx) is {
    None -> None
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> when split_receipt_content(receipt) is {
      None -> None
      Some(content) -> if content.nominal_total != b.nominal_total || content.recognized_total != b.recognized_total {
        None
      } else {
        when checked_financial_sets(policy, b, common, ns, seeds, tx,
          list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
          list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt })) is {
          None -> None
          Some(result) -> Some((result, content.content_hash))
        }
      }
    }
  }
}

// C3C: el recibo y su contenido se verifican en Mint; la composición prueba
// nominal_total y recognized_total del mismo lote. No leer su datum aquí.
// Requiere política exacta con Mint obligatorio de registro y pagos.
pub fn valid_payment_split_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Bool {
  when locate_asset_receipt_io(policy, request, tx) is {
    None -> False
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> checked_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt })) != None
  }
}

// C3D: con cardinalidad igual y tokens esperados únicos, pertenencia
// por igualdad completa implica una biyección. No filtrar por token y luego
// comparar: ninguna salida puede igualar dos esperados distintos.
fn lean_exact_outputs(wanted: List<ExpectedOutput>, actual: List<Output>) -> Bool {
  list.length(wanted) == list.length(actual) && unique_tokens(wanted) &&
    list.all(wanted, fn(w) { list.has(actual, w.output) })
}
fn valid_lean_financial_sets(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction, inputs: List<Input>, outputs: List<Output>) -> Bool {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) {
    False
  } else {
    when compose_authorized_states(b, common, ns) is {
      None -> False
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> unique_refs(inputs) && lean_exact_outputs(before, list.map(inputs, fn(i) { i.output })) &&
            lean_exact_outputs(after, outputs)
        _ -> False
      }
    }
  }
}

pub fn valid_lean_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Bool {
  when locate_asset_receipt_io(policy, request, tx) is {
    None -> False
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> valid_lean_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
  }
}

fn valid_once_financial_sets(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction, inputs: List<Input>, outputs: List<Output>) -> Bool {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) {
    False
  } else {
    when compose_authorized_states_once(b, common, ns) is {
      None -> False
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> unique_refs(inputs) && lean_exact_outputs(before, list.map(inputs, fn(i) { i.output })) &&
            lean_exact_outputs(after, outputs)
        _ -> False
      }
    }
  }
}

pub fn valid_once_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Bool {
  when locate_asset_receipt_io(policy, request, tx) is {
    None -> False
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> valid_once_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
  }
}

fn valid_grouped_financial_sets(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction, inputs: List<Input>, outputs: List<Output>) -> Bool {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) {
    False
  } else {
    when compose_authorized_states_grouped(b, common, ns) is {
      None -> False
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> unique_refs(inputs) && lean_exact_outputs(before, list.map(inputs, fn(i) { i.output })) &&
            lean_exact_outputs(after, outputs)
        _ -> False
      }
    }
  }
}

pub fn valid_grouped_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Bool {
  when locate_asset_receipt_io(policy, request, tx) is {
    None -> False
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> valid_grouped_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
  }
}

fn valid_fused_financial_sets(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction, inputs: List<Input>, outputs: List<Output>) -> Bool {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) {
    False
  } else {
    when compose_authorized_states_fused(b, common, ns) is {
      None -> False
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> unique_refs(inputs) && lean_exact_outputs(before, list.map(inputs, fn(i) { i.output })) &&
            lean_exact_outputs(after, outputs)
        _ -> False
      }
    }
  }
}

pub fn valid_fused_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Bool {
  when locate_asset_receipt_io(policy, request, tx) is {
    None -> False
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> valid_fused_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
  }
}

fn valid_resolved_financial_sets(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction, inputs: List<Input>, outputs: List<Output>) -> Bool {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) {
    False
  } else {
    when compose_authorized_states_resolved(b, common, ns) is {
      None -> False
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> unique_refs(inputs) && lean_exact_outputs(before, list.map(inputs, fn(i) { i.output })) &&
            lean_exact_outputs(after, outputs)
        _ -> False
      }
    }
  }
}

pub fn valid_resolved_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Bool {
  when locate_asset_receipt_io(policy, request, tx) is {
    None -> False
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> valid_resolved_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
  }
}


// C5E: las listas esperadas siguen el orden de estados económicos, no el de
// la transacción. La igualdad de tokens entre extremos permite probar su
// unicidad una sola vez, sin presuponerla ni debilitar la igualdad de Output.
fn paired_membership(before: List<ExpectedOutput>, after: List<ExpectedOutput>, actual_before: List<Output>, actual_after: List<Output>) -> Bool {
  when (before, after) is {
    ([], []) -> True
    ([b, ..bt], [a, ..at]) -> b.token == a.token &&
      !list.any(bt, fn(x) { x.token == b.token }) &&
      list.has(actual_before, b.output) && list.has(actual_after, a.output) &&
      paired_membership(bt, at, actual_before, actual_after)
    _ -> False
  }
}
fn paired_exact_outputs(before: List<ExpectedOutput>, after: List<ExpectedOutput>, actual_before: List<Output>, actual_after: List<Output>) -> Bool {
  let count = list.length(before)
  count == list.length(actual_before) && count == list.length(actual_after) &&
    paired_membership(before, after, actual_before, actual_after)
}

fn valid_paired_financial_sets(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction, inputs: List<Input>, outputs: List<Output>) -> Bool {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) {
    False
  } else {
    when compose_authorized_states_resolved(b, common, ns) is {
      None -> False
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> unique_refs(inputs) && paired_exact_outputs(before, after, list.map(inputs, fn(i) { i.output }), outputs)
        _ -> False
      }
    }
  }
}

pub fn valid_paired_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, request: DualReceiptRequest, tx: Transaction) -> Bool {
  when locate_asset_receipt_io(policy, request, tx) is {
    None -> False
    Some(CheckedDualReceipt { predecessor, successor, receipt }) -> valid_paired_financial_sets(policy, b, common, ns, seeds, tx,
      list.filter(tx.inputs, fn(i) { protected(policy, i.output) && i.output_reference != predecessor.output_reference }),
      list.filter(tx.outputs, fn(o) { protected(policy, o) && o != successor && o != receipt }))
  }
}


// Pruebas del predicado privado con tokens y valores sintéticos, no UTxO reales.
fn paired_fixture(name: ByteArray, amount: Int) -> ExpectedOutput {
  let policy = #"01010101010101010101010101010101010101010101010101010101"
  let raw: Data = amount
  ExpectedOutput { token: name, output: Output { address: address.from_script(policy),
    value: assets.from_lovelace(amount) |> assets.add(policy, name, 1),
    datum: InlineDatum(raw), reference_script: None } }
}
test paired_custody_empty() { paired_exact_outputs([], [], [], []) }
test paired_custody_permuted() {
  let b = paired_fixture("A", 10)
  let c = paired_fixture("B", 20)
  let a = paired_fixture("A", 9)
  let d = paired_fixture("B", 21)
  paired_exact_outputs([b, c], [a, d], [c.output, b.output], [d.output, a.output]) &&
    lean_exact_outputs([b, c], [c.output, b.output]) && lean_exact_outputs([a, d], [d.output, a.output])
}
test paired_custody_duplicate_expected_token() {
  let b = paired_fixture("A", 10)
  let c = paired_fixture("A", 20)
  !paired_exact_outputs([b, c], [b, c], [b.output, c.output], [b.output, c.output]) &&
    !lean_exact_outputs([b, c], [b.output, c.output])
}
test paired_custody_changed_token() {
  let b = paired_fixture("A", 10)
  let a = paired_fixture("B", 10)
  !paired_exact_outputs([b], [a], [b.output], [a.output])
}
test paired_custody_duplicate_actual_before() {
  let b = paired_fixture("A", 10)
  let c = paired_fixture("B", 20)
  !paired_exact_outputs([b, c], [b, c], [b.output, b.output], [b.output, c.output])
}
test paired_custody_duplicate_actual_after() {
  let b = paired_fixture("A", 10)
  let c = paired_fixture("B", 20)
  !paired_exact_outputs([b, c], [b, c], [b.output, c.output], [c.output, c.output])
}
test paired_custody_wrong_value() {
  let b = paired_fixture("A", 10)
  let c = paired_fixture("A", 11)
  !paired_exact_outputs([b], [b], [b.output], [c.output])
}
test paired_custody_cardinality() {
  let b = paired_fixture("A", 10)
  !paired_exact_outputs([b], [], [b.output], [b.output]) &&
    !paired_exact_outputs([b], [b], [], [b.output]) &&
    !paired_exact_outputs([b], [b], [b.output], [b.output, b.output])
}

test paired_custody_expected_order_mismatch() {
  let b = paired_fixture("A", 10)
  let c = paired_fixture("B", 20)
  !paired_exact_outputs([b, c], [c, b], [b.output, c.output], [c.output, b.output])
}
