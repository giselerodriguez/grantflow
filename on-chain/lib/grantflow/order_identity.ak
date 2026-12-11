use aiken/builtin.{blake2b_256, length_of_bytearray, less_than_bytearray}
use aiken/cbor
use cardano/assets.{PolicyId}

// Identidad de negocio estable, independiente de las referencias UTxO.
pub type OrderIdentity {
  authority_namespace: ByteArray,
  order_reference: ByteArray,
}

type IdentitySeed {
  domain: ByteArray,
  identity: OrderIdentity,
}

pub fn valid_order_identity(identity: OrderIdentity) -> Bool {
  and {
    length_of_bytearray(identity.authority_namespace) > 0,
    length_of_bytearray(identity.authority_namespace) <= 64,
    length_of_bytearray(identity.order_reference) > 0,
    length_of_bytearray(identity.order_reference) <= 128,
  }
}

pub fn order_id(identity: OrderIdentity) -> ByteArray {
  IdentitySeed { domain: "GRANTFLOW/ORDER/V1", identity }
    |> cbor.serialise |> blake2b_256
}

// Proyección de los estados auténticos, sin saldos mutables ni UTxOs.
pub type EconomicLine {
  commitment_id: ByteArray,
  obligation_key: ByteArray,
  amount: Int,
  funder: ByteArray,
  commitment_agreement_hash: ByteArray,
  category: ByteArray,
  recipient: ByteArray,
  evidence_hash: ByteArray,
  approved_amount: Int,
}

type ContentSeed {
  domain: ByteArray,
  project_policy: PolicyId,
  agreement_hash: ByteArray,
  asset: ByteArray,
  order_id: ByteArray,
  lines: List<EconomicLine>,
}

fn precedes(a: EconomicLine, b: EconomicLine) -> Bool {
  less_than_bytearray(a.commitment_id, b.commitment_id) ||
    (a.commitment_id == b.commitment_id && less_than_bytearray(a.obligation_key, b.obligation_key))
}

// Orden estricto: rechaza duplicados sin comparaciones cuadráticas.
// La autenticación de los datos ocurre antes de llamar este predicado.
pub fn canonical_lines(lines: List<EconomicLine>) -> Bool {
  when lines is {
    [] -> True
    [a] -> a.amount > 0
    [a, b, ..rest] -> a.amount > 0 && precedes(a, b) && canonical_lines([b, ..rest])
  }
}

// Formato propio del adaptador Cardano, no de los tres núcleos.
pub fn content_hash(policy: PolicyId, agreement: ByteArray, id: ByteArray, lines: List<EconomicLine>) -> ByteArray {
  ContentSeed { domain: "GRANTFLOW/ORDER-CONTENT/V1", project_policy: policy,
    agreement_hash: agreement, asset: "ADA", order_id: id, lines }
    |> cbor.serialise |> blake2b_256
}
