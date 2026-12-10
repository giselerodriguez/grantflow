use grantflow/types.{CommitmentState, NeedState}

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
