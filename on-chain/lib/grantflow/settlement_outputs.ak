use cardano/address
use cardano/assets.{Assets, PolicyId}
use cardano/transaction.{InlineDatum, Output}
use grantflow/identity.{need_token_name}
use grantflow/settlement_state.{valid_commitment, valid_need}
use grantflow/types.{CommitmentState, NeedState}

// Autentica el datum, el valor exacto y la ubicación de los estados financieros.
fn commitment_value(c: CommitmentState) -> Assets {
  assets.from_lovelace(c.balance + c.technical_deposit)
    |> assets.add(c.project_policy, c.commitment_id, 1)
}

fn need_value(n: NeedState) -> Assets {
  assets.from_lovelace(n.technical_deposit)
    |> assets.add(n.project_policy, need_token_name(n.obligation_key), 1)
}

pub fn valid_commitment_output(out: Output, c: CommitmentState, policy: PolicyId) -> Bool {
  let raw: Data = c
  and {
    valid_commitment(c),
    c.project_policy == policy,
    out.address == address.from_script(policy),
    out.value == commitment_value(c),
    out.datum == InlineDatum(raw),
    out.reference_script == None,
  }
}

pub fn valid_need_output(out: Output, n: NeedState, policy: PolicyId) -> Bool {
  let raw: Data = n
  and {
    valid_need(n),
    n.project_policy == policy,
    out.address == address.from_script(policy),
    out.value == need_value(n),
    out.datum == InlineDatum(raw),
    out.reference_script == None,
  }
}

