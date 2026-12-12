use aiken/collection/list
use grantflow/types.{AgreementState, CommitmentState, LinkedCommitmentState, NeedState}

// Única relación de elegibilidad del perfil experimental: igualdad exacta
// de categoría dentro del mismo proyecto. No interpreta hashes documentales,
// no verifica consentimientos ni habilita otros perfiles de gobernanza.
// Los estados deben estar previamente autenticados y validados.
pub fn category_eligible(commitment: CommitmentState, need: NeedState) -> Bool {
  and {
    commitment.project_policy == need.project_policy,
    commitment.category == need.category,
  }
}

// Predicado sobre estados ya autenticados. No equivale a autorización ni
// valida límites acumulados, vigencias o condiciones económicas adicionales.
pub fn linked_category_eligible(commitment: LinkedCommitmentState, agreement: AgreementState, need: NeedState) -> Bool {
  and {
    commitment.project_policy == agreement.project_policy,
    need.project_policy == agreement.project_policy,
    commitment.agreement_id == agreement.agreement_id,
    commitment.funder == agreement.funder,
    list.has(agreement.allowed_categories, need.category),
  }
}
