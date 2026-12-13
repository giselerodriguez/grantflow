// FIX-005B1: identidad y facultades, sin autenticación de UTxOs ni emisión.
use aiken/builtin.{blake2b_256, length_of_bytearray}
use aiken/cbor
use cardano/transaction.{OutputReference}
use grantflow/identity.{ObligationTokenSeed, agreement_key, obligation_key}
use grantflow/dual_custody.{dual_commitment_token_name}

pub const dual_agreements_token = "DUAL_AGREEMENTS"
pub const dual_needs_token = "DUAL_NEEDS"

pub type LifecycleRegistryKind {
  AgreementRegistry
  NeedRegistry
}

// Cotas históricas de agreement.ak/need.ak; seed compatible con SP off-chain.
pub fn valid_lifecycle_seed(seed: OutputReference) -> Bool {
  length_of_bytearray(seed.transaction_id) == 32 && seed.output_index >= 0 && seed.output_index <= 65535
}

pub fn checked_agreement_key(funder: ByteArray, reference: ByteArray) -> Option<ByteArray> {
  let n = length_of_bytearray(reference)
  if length_of_bytearray(funder) == 28 && n > 0 && n <= 128 {
    Some(agreement_key(funder, reference))
  } else { None }
}

pub fn checked_obligation_key(namespace: ByteArray, reference: ByteArray) -> Option<ByteArray> {
  let n = length_of_bytearray(namespace)
  let r = length_of_bytearray(reference)
  if n > 0 && n <= 64 && r > 0 && r <= 128 {
    Some(obligation_key(namespace, reference))
  } else { None }
}

pub fn checked_commitment_token(seed: OutputReference) -> Option<ByteArray> {
  if valid_lifecycle_seed(seed) { Some(dual_commitment_token_name(seed)) } else { None }
}

pub fn lifecycle_registry_token(kind: LifecycleRegistryKind, key: Option<ByteArray>) -> Option<ByteArray> {
  when key is {
    None -> {
      let name = when kind is {
        AgreementRegistry -> dual_agreements_token
        NeedRegistry -> dual_needs_token
      }
      Some(name)
    }
    Some(id) -> if length_of_bytearray(id) != 32 { None } else {
      let domain = when kind is {
        AgreementRegistry -> "GRANTFLOW/DUAL/AGREEMENT-REGISTRY/V1"
        NeedRegistry -> "GRANTFLOW/DUAL/NEED-REGISTRY/V1"
      }
      Some(ObligationTokenSeed { domain, key: id } |> cbor.serialise |> blake2b_256)
    }
  }
}

// No incluye hash de policy: éste depende del parámetro manifest_hash.
// ValuationAuthority es parte de la identidad de cada necesidad.
// No hay facultad genérica para revisar reglas, ventanas o autoridades.
pub type LifecycleManifest {
  version: Int,
  seed: OutputReference,
  agreement_hash: ByteArray,
  opener: ByteArray,
  agreement_issuer: ByteArray,
  need_issuer: ByteArray,
  agreement_reviser: ByteArray,
  authorization_authority: ByteArray,
  rate_authority: ByteArray,
  early_closer: Option<ByteArray>,
}

type ManifestCommitment {
  domain: ByteArray,
  manifest: LifecycleManifest,
}

pub fn valid_lifecycle_manifest(m: LifecycleManifest) -> Bool {
  and {
    m.version == 1,
    valid_lifecycle_seed(m.seed),
    length_of_bytearray(m.agreement_hash) == 32,
    length_of_bytearray(m.opener) == 28,
    length_of_bytearray(m.agreement_issuer) == 28,
    length_of_bytearray(m.need_issuer) == 28,
    length_of_bytearray(m.agreement_reviser) == 28,
    length_of_bytearray(m.authorization_authority) == 28,
    length_of_bytearray(m.rate_authority) == 28,
    when m.early_closer is {
      None -> True
      Some(key) -> length_of_bytearray(key) == 28
    },
  }
}

pub fn lifecycle_manifest_hash(m: LifecycleManifest) -> Option<ByteArray> {
  if valid_lifecycle_manifest(m) {
    Some(ManifestCommitment { domain: "GRANTFLOW/DUAL/LIFECYCLE-MANIFEST/V1", manifest: m } |> cbor.serialise |> blake2b_256)
  } else { None }
}

// expected_hash debe provenir de la política parametrizada, no del redeemer.
// Una coincidencia NO sustituye las firmas ni el consentimiento transaccional.
pub fn lifecycle_manifest_matches(m: LifecycleManifest, seed: OutputReference, agreement_hash: ByteArray, expected_hash: ByteArray) -> Bool {
  length_of_bytearray(expected_hash) == 32 && m.seed == seed && m.agreement_hash == agreement_hash && lifecycle_manifest_hash(m) == Some(expected_hash)
}
