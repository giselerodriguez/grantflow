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
