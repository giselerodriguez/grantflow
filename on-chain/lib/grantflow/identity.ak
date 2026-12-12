use aiken/builtin.{blake2b_256}
use aiken/cbor
use cardano/transaction.{OutputReference}

pub const project_token_name = "PROJECT"

// Nombre reservado, distinto de PROJECT y de los hashes de 32 bytes.
pub const registry_token_name = "REGISTRY"

pub type CommitmentSeed {
  domain: ByteArray,
  root_ref: OutputReference,
}

// La raíz se consume exactamente una vez por registro. Separar dominios
// evita reutilizar este esquema como identidad de otros tipos de estados.
pub fn commitment_token_name(root_ref: OutputReference) -> ByteArray {
  CommitmentSeed { domain: "GRANTFLOW/COMMITMENT/V1", root_ref }
    |> cbor.serialise
    |> blake2b_256
}

// La referencia económica estable no contiene importes ni evidencias.
pub type ObligationIdentity {
  domain: ByteArray,
  authority_namespace: ByteArray,
  obligation_reference: ByteArray,
}

pub fn obligation_key(namespace: ByteArray, reference: ByteArray) -> ByteArray {
  ObligationIdentity {
    domain: "GRANTFLOW/OBLIGATION/V1",
    authority_namespace: namespace,
    obligation_reference: reference,
  } |> cbor.serialise |> blake2b_256
}

pub type ObligationTokenSeed {
  domain: ByteArray,
  key: ByteArray,
}

pub fn registry_node_token_name(key: ByteArray) -> ByteArray {
  ObligationTokenSeed { domain: "GRANTFLOW/REGISTRY/V1", key }
    |> cbor.serialise |> blake2b_256
}

pub fn need_token_name(key: ByteArray) -> ByteArray {
  ObligationTokenSeed { domain: "GRANTFLOW/NEED/V1", key }
    |> cbor.serialise |> blake2b_256
}

// Identidad económica del acuerdo: independiente de las versiones y del
// UTxO de registro. El firmante inicial delimita su espacio de nombres.
pub type AgreementIdentity {
  domain: ByteArray,
  funder: ByteArray,
  reference: ByteArray,
}

pub fn agreement_key(funder: ByteArray, reference: ByteArray) -> ByteArray {
  AgreementIdentity { domain: "GRANTFLOW/AGREEMENT/IDENTITY/V1", funder, reference }
    |> cbor.serialise
    |> blake2b_256
}

pub fn agreement_token_name(key: ByteArray) -> ByteArray {
  ObligationTokenSeed { domain: "GRANTFLOW/AGREEMENT/STATE/V1", key }
    |> cbor.serialise
    |> blake2b_256
}

// Dominio reservado para los compromisos cooperativos; no se acuña todavía.
pub fn linked_commitment_token_name(root_ref: OutputReference) -> ByteArray {
  CommitmentSeed { domain: "GRANTFLOW/LINKED-COMMITMENT/V1", root_ref }
    |> cbor.serialise |> blake2b_256
}
