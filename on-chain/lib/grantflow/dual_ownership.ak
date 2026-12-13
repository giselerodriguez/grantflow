// FIX-004B2: ABI explícito de titularidad. No crea ni migra derechos.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use cardano/transaction.{InlineDatum, Output}

// Alternativas y aridades diferentes de los datums históricos.
// El payload se autentica por igualdad exacta con el constructor económico.
pub type OwnedDatum {
  OwnedRoot { payload: Data, deposit_owner: ByteArray }
  OwnedFinancial { payload: Data, deposit_owner: ByteArray }
}
pub fn valid_deposit_owner(owner: ByteArray) -> Bool {
  length_of_bytearray(owner) == 28
}
// Auxiliar de alta futura: no sustituye autenticación de emisión, valor ni acuerdo.
pub fn owner_accepts_creation(owner: ByteArray, signers: List<ByteArray>) -> Bool {
  valid_deposit_owner(owner) && list.has(signers, owner)
}
pub fn owned_root_output(base: Output, owner: ByteArray) -> Output {
  expect InlineDatum(payload) = base.datum
  let raw: Data = OwnedRoot { payload, deposit_owner: owner }
  Output { ..base, datum: InlineDatum(raw) }
}
pub fn owned_financial_output(base: Output, owner: ByteArray) -> Output {
  expect InlineDatum(payload) = base.datum
  let raw: Data = OwnedFinancial { payload, deposit_owner: owner }
  Output { ..base, datum: InlineDatum(raw) }
}
