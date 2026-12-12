use aiken/crypto.{VerificationKeyHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference}
use grantflow/order_identity.{OrderIdentity}

pub type ProjectPhase {
  Open
  Closing
  Closed
}

pub type ProjectState {
  profile_version: Int,
  agreement_hash: ByteArray,
  phase: ProjectPhase,
  live_commitments: Int,
  technical_deposit: Int,
}

// El financiador firma el registro y es el titular de la devolución futura.
// La autoridad de apertura también aprueba la admisión en este experimento.
// El hash es una referencia al acuerdo, no una prueba de sus cláusulas.
pub type CommitmentTerms {
  funder: VerificationKeyHash,
  commitment_agreement_hash: ByteArray,
  category: ByteArray,
  principal: Int,
  technical_deposit: Int,
}

pub type CommitmentState {
  project_policy: PolicyId,
  commitment_id: ByteArray,
  funder: VerificationKeyHash,
  commitment_agreement_hash: ByteArray,
  category: ByteArray,
  contributed: Int,
  disbursed: Int,
  refunded: Int,
  balance: Int,
  technical_deposit: Int,
}

// Perfil experimental: una obligación individualizada, un destinatario
// de clave de pago y una categoría. Los hashes documentales no son políticas.
pub type NeedTerms {
  authority_namespace: ByteArray,
  obligation_reference: ByteArray,
  category: ByteArray,
  approved_amount: Int,
  recipient: VerificationKeyHash,
  evidence_hash: ByteArray,
  registry_deposit: Int,
  technical_deposit: Int,
}

pub type NeedState {
  project_policy: PolicyId,
  obligation_key: ByteArray,
  category: ByteArray,
  approved_amount: Int,
  paid: Int,
  recipient: VerificationKeyHash,
  evidence_hash: ByteArray,
  technical_deposit: Int,
}

// Límites acumulados del perfil nominal preparatorio. Las unidades de este
// formato son lovelace; FIX-003 definirá la contabilidad dual versionada.
pub type CategoryBudget {
  category: ByteArray,
  limit: Int,
  spent: Int,
}

pub type NeedBudget {
  obligation_key: ByteArray,
  category: ByteArray,
  limit: Int,
  spent: Int,
}

pub type AgreementBudget {
  total_limit: Int,
  spent: Int,
  categories: List<CategoryBudget>,
  needs: List<NeedBudget>,
}

// Datos internos: deben derivarse de líneas y necesidades autenticadas.
pub type AgreementCharge {
  obligation_key: ByteArray,
  category: ByteArray,
  amount: Int,
}

// Perfil incremental: registro de identidad, todavía sin autorización de gasto.
// El titular del depósito nuevo es el financiador que firma el alta.
pub type AgreementTerms {
  funder: VerificationKeyHash,
  agreement_reference: ByteArray,
  terms_hash: ByteArray,
  allowed_categories: List<ByteArray>,
  budget: AgreementBudget,
  registry_deposit: Int,
  technical_deposit: Int,
}

pub type AgreementState {
  profile_version: Int,
  project_policy: PolicyId,
  agreement_id: ByteArray,
  funder: VerificationKeyHash,
  agreement_reference: ByteArray,
  terms_hash: ByteArray,
  allowed_categories: List<ByteArray>,
  budget: AgreementBudget,
  technical_deposit: Int,
}

// Perfil cooperativo nominal experimental, distinto del datum histórico.
pub type LinkedCommitmentState {
  profile_version: Int,
  project_policy: PolicyId,
  commitment_id: ByteArray,
  root_ref: OutputReference,
  agreement_id: ByteArray,
  funder: VerificationKeyHash,
  contributed: Int,
  disbursed: Int,
  refunded: Int,
  balance: Int,
  technical_deposit: Int,
}

// Alta nominal: el acuerdo se autentica por su referencia vigente.
pub type LinkedCommitmentTerms {
  agreement_ref: OutputReference,
  principal: Int,
  technical_deposit: Int,
}

pub type LinkedRetirementPayment {
  domain: ByteArray,
  project_policy: PolicyId,
  commitment_ref: OutputReference,
  commitment_id: ByteArray,
  principal: Int,
  technical_deposit: Int,
}

pub type ProjectMintAction {
  OpenProject
  RegisterCommitment(CommitmentTerms)
  RegisterNeed(NeedTerms)
  RecordSettlement(OutputReference)
  BurnCommitment(OutputReference)
  RegisterAgreement(AgreementTerms)
  RegisterLinkedCommitment(LinkedCommitmentTerms)
  BurnLinkedCommitment(OutputReference)
}

// Las referencias consumidas vinculan el consentimiento a esta ejecución.
pub type SettlementLine {
  commitment_ref: OutputReference,
  need_ref: OutputReference,
  amount: Int,
}

pub type OrderTerms {
  identity: OrderIdentity,
  predecessor_ref: OutputReference,
  technical_deposit: Int,
}

pub type SettlementPayment {
  domain: ByteArray,
  project_policy: PolicyId,
  order_ref: OutputReference,
  order_id: ByteArray,
  obligation_key: ByteArray,
}

// Etiqueta de pago de cierre: identifica la obligación, no el suplemento.
pub type ClosurePayment {
  domain: ByteArray,
  project_policy: PolicyId,
  commitment_ref: OutputReference,
  commitment_id: ByteArray,
  amount: Int,
}

pub type ProjectSpendAction {
  RegisterCommitmentState
  InsertRegistryNode(ByteArray)
  BatchSettlement(OrderTerms, List<SettlementLine>)
  FollowSettlement(OutputReference)
  BeginClosing
  Refund(Int)
  RetireCommitment(OutputReference, Int)
  FollowRetirement(OutputReference)
  FinishClosing
  InsertAgreementNode(ByteArray)
  LinkedBatchSettlement(OrderTerms, List<SettlementLine>)
  RegisterLinkedCommitmentState
  RetireLinkedCommitment(OutputReference, Int)
  FollowLinkedRetirement(OutputReference)
}
