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
use grantflow/dual_authorization.{AuthorizationContext, AuthorizedNeed, AuthorizedEffects, compose_authorized_effects}
use grantflow/dual_time.{ledger_window}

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
type ExpectedOutput {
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
fn expected_outputs(policy: PolicyId, cs: List<DualCommitment>, seeds: List<OutputReference>, agreements: List<AgreementPosition>, needs: List<AuthorizedNeed>) -> Option<List<ExpectedOutput>> {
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
fn unique_refs(xs: List<Input>) -> Bool {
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
pub fn checked_dual_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction) -> Option<AuthorizedEffects> {
  if policy != b.context.project_policy || ledger_window(tx.validity_range) != Some(b.context.tx_window) ||
    dict.to_pairs(assets.tokens(tx.mint, policy)) != [] {
    None
  } else {
    when compose_authorized_effects(b, common, ns) is {
      None -> None
      Some(result) -> when (expected_outputs(policy, b.commitments, seeds, b.agreements, ns),
        expected_outputs(policy, result.effects.commitments, seeds, result.effects.agreements, result.needs)) is {
        (Some(before), Some(after)) -> {
          let inputs = list.filter(tx.inputs, fn(i) { protected(policy, i.output) })
          let outputs = list.filter(tx.outputs, fn(o) { protected(policy, o) })
          if unique_refs(inputs) && exact_outputs(policy, before, list.map(inputs, fn(i) { i.output })) &&
            exact_outputs(policy, after, outputs) { Some(result) } else { None }
        }
        _ -> None
      }
    }
  }
}
pub fn valid_dual_financial_io(policy: PolicyId, b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, seeds: List<OutputReference>, tx: Transaction) -> Bool {
  checked_dual_financial_io(policy, b, common, ns, seeds, tx) != None
}
