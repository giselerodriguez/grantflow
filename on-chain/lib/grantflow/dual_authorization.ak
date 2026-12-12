// FIX-003F3A. Autorización acumulada por necesidad. Modelo puro, no ABI activo.
use aiken/builtin.{length_of_bytearray}
use grantflow/dual_arithmetic.{max_u64, max_quanta, residual_budget}
use grantflow/dual_valuation.{DualNeed, valid_dual_need}
use grantflow/dual_time.{TimeWindow, valid_window}
use grantflow/dual_settlement.{DualBatch, DualEffects, DualStateEffects, NeedPosition, compose_dual_effects, compose_dual_state_effects, compose_dual_state_effects_once, compose_dual_state_effects_grouped, compose_dual_state_effects_fused, compose_dual_state_effects_resolved, max_order_lines}

pub type NeedAuthorization {
  project_policy: ByteArray,
  obligation_key: ByteArray,
  version: Int,
  limit: Int,
  evidence_hash: ByteArray,
  window: TimeWindow,
}
pub type AuthorizationContext {
  version: Int,
  evidence_hash: ByteArray,
  window: TimeWindow,
}
pub type AuthorizedNeed {
  state: DualNeed,
  technical_deposit: Int,
  authorization: NeedAuthorization,
}
pub type AuthorizedEffects {
  effects: DualEffects,
  needs: List<AuthorizedNeed>,
}
pub fn valid_need_authorization(a: NeedAuthorization) -> Bool {
  and {
    length_of_bytearray(a.project_policy) == 28,
    length_of_bytearray(a.obligation_key) == 32,
    a.version > 0, a.version <= max_u64,
    a.limit >= 0, a.limit <= max_quanta,
    length_of_bytearray(a.evidence_hash) == 32,
    valid_window(a.window),
  }
}
fn matches(n: DualNeed, a: NeedAuthorization) -> Bool {
  valid_dual_need(n) && valid_need_authorization(a) &&
    n.identity.project_policy == a.project_policy && n.identity.obligation_key == a.obligation_key
}
pub fn authorization_residual(n: DualNeed, a: NeedAuthorization) -> Option<Int> {
  if matches(n, a) { residual_budget(a.limit, n.paid) } else { None }
}
// La facultad de revisión debe ser autenticada por el handler. No se toca paid.
pub fn revise_need_authorization(n: DualNeed, before: NeedAuthorization, after: NeedAuthorization) -> Option<NeedAuthorization> {
  if matches(n, before) && matches(n, after) && before.version < max_u64 && after.version == before.version + 1 {
    Some(after)
  } else { None }
}
pub fn bound_authorization_residual(n: DualNeed, a: NeedAuthorization, common: AuthorizationContext) -> Option<Int> {
  if a.version == common.version && a.evidence_hash == common.evidence_hash && a.window == common.window {
    authorization_residual(n, a)
  } else { None }
}
// Ambas listas deben contener exactamente las mismas necesidades, en orden canónico.
fn matches_positions(ps: List<NeedPosition>, ns: List<AuthorizedNeed>, common: AuthorizationContext, remaining: Int) -> Bool {
  when (ps, ns) is {
    ([], []) -> True
    ([p, ..pt], [n, ..nt]) -> remaining > 0 && p.state == n.state && p.technical_deposit == n.technical_deposit &&
      bound_authorization_residual(n.state, n.authorization, common) == Some(p.authorized_residual) &&
      matches_positions(pt, nt, common, remaining - 1)
    _ -> False
  }
}
fn successors(ps: List<NeedPosition>, ns: List<AuthorizedNeed>) -> Option<List<AuthorizedNeed>> {
  when (ps, ns) is {
    ([], []) -> Some([])
    ([p, ..pt], [n, ..nt]) -> if p.state.identity != n.state.identity || p.technical_deposit != n.technical_deposit ||
      authorization_residual(p.state, n.authorization) != Some(p.authorized_residual) { None } else {
      when successors(pt, nt) is {
        Some(tail) -> Some([AuthorizedNeed { ..n, state: p.state }, ..tail])
        None -> None
      }
    }
    _ -> None
  }
}
// El caller todavía debe autenticar common, ns, todas las ventanas, UTxO y firmas.
// La autorización se preserva en cada sucesor: no se copia desde redeemer.
pub fn compose_authorized_effects(b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>) -> Option<AuthorizedEffects> {
  if common.window != b.context.authorization_window || !matches_positions(b.needs, ns, common, max_order_lines) { None } else {
    when compose_dual_effects(b) is {
      None -> None
      Some(effects) -> when successors(effects.needs, ns) is {
        None -> None
        Some(needs) -> Some(AuthorizedEffects { effects, needs })
      }
    }
  }
}
pub fn valid_authorized_effects(b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>, candidate: AuthorizedEffects) -> Bool {
  compose_authorized_effects(b, common, ns) == Some(candidate)
}

// C3D: conserva todos los controles de autorización de la referencia.
pub type AuthorizedStateEffects {
  effects: DualStateEffects,
  needs: List<AuthorizedNeed>,
}
pub fn compose_authorized_states(b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>) -> Option<AuthorizedStateEffects> {
  if common.window != b.context.authorization_window || !matches_positions(b.needs, ns, common, max_order_lines) { None } else {
    when compose_dual_state_effects(b) is {
      None -> None
      Some(effects) -> when successors(effects.needs, ns) is {
        None -> None
        Some(needs) -> Some(AuthorizedStateEffects { effects, needs })
      }
    }
  }
}

pub fn compose_authorized_states_once(b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>) -> Option<AuthorizedStateEffects> {
  if common.window != b.context.authorization_window || !matches_positions(b.needs, ns, common, max_order_lines) { None } else {
    when compose_dual_state_effects_once(b) is {
      None -> None
      Some(effects) -> when successors(effects.needs, ns) is {
        None -> None
        Some(needs) -> Some(AuthorizedStateEffects { effects, needs })
      }
    }
  }
}

pub fn compose_authorized_states_grouped(b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>) -> Option<AuthorizedStateEffects> {
  if common.window != b.context.authorization_window || !matches_positions(b.needs, ns, common, max_order_lines) { None } else {
    when compose_dual_state_effects_grouped(b) is {
      None -> None
      Some(effects) -> when successors(effects.needs, ns) is {
        None -> None
        Some(needs) -> Some(AuthorizedStateEffects { effects, needs })
      }
    }
  }
}

pub fn compose_authorized_states_fused(b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>) -> Option<AuthorizedStateEffects> {
  if common.window != b.context.authorization_window || !matches_positions(b.needs, ns, common, max_order_lines) { None } else {
    when compose_dual_state_effects_fused(b) is {
      None -> None
      Some(effects) -> when successors(effects.needs, ns) is {
        None -> None
        Some(needs) -> Some(AuthorizedStateEffects { effects, needs })
      }
    }
  }
}

pub fn compose_authorized_states_resolved(b: DualBatch, common: AuthorizationContext, ns: List<AuthorizedNeed>) -> Option<AuthorizedStateEffects> {
  if common.window != b.context.authorization_window || !matches_positions(b.needs, ns, common, max_order_lines) { None } else {
    when compose_dual_state_effects_resolved(b) is {
      None -> None
      Some(effects) -> when successors(effects.needs, ns) is {
        None -> None
        Some(needs) -> Some(AuthorizedStateEffects { effects, needs })
      }
    }
  }
}
