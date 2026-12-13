// ARCH: emisión aislada de mantenimiento. Copia experimental exacta de controles B2R.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address.{Credential, Script, VerificationKey}
use cardano/address
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/assets.{PolicyId}
use cardano/transaction.{Mint, NoDatum, OutputReference, Transaction}
use grantflow/dual_arithmetic.{max_u64, derive_rate}
use grantflow/dual_custody.{protected}
use grantflow/dual_lifecycle_identity.{lifecycle_manifest_matches}
use grantflow/dual_lifecycle_genesis.{GenesisPlan, GenesisDeposit, LifecycleGenesis, genesis_mint, genesis_outputs}
use grantflow/dual_ownership.{owner_accepts_creation}
use grantflow/dual_time.{ledger_window, within_window, valid_window}
use grantflow/types.{Open}
use grantflow/dual_lifecycle_forward.{require_genesis_forward}
use grantflow/dual_lifecycle_issue.{IssueForward, ForwardIssue, IssueForwardGenesis, IssueForwardMaintenance, IssueMintAction, IssueGenesis, IssueEconomicState, validate_issue_effects}
fn valid_genesis_references(policy: PolicyId, hash: ScriptHash, tx: Transaction) -> Bool {
  // Subconjunto de los dos holders; se permite script inline. Sin estado
  // financiero, sin solapamiento con inputs, máximo un holder por script.
  let refs = tx.reference_inputs
  and {
    list.length(refs) <= 2,
    list.length(list.filter(refs, fn(i) { i.output.reference_script == Some(policy) })) <= 1,
    list.length(list.filter(refs, fn(i) { i.output.reference_script == Some(hash) })) <= 1,
    list.all(refs, fn(i) {
      !protected(policy, i.output) &&
      (i.output.reference_script == Some(policy) || i.output.reference_script == Some(hash)) &&
      !list.any(tx.inputs, fn(j) { j.output_reference == i.output_reference }) &&
      list.length(list.filter(refs, fn(j) { j.output_reference == i.output_reference })) == 1
    }),
  }
}
fn positive(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn accepted(d: GenesisDeposit, signers: List<ByteArray>) -> Bool {
  positive(d.coin) && owner_accepts_creation(d.owner, signers)
}
fn validate_genesis_effects(seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, policy: PolicyId, hash: ScriptHash, p: GenesisPlan, tx: Transaction) -> Bool {
  let r = p.root
  let signers = tx.extra_signatories
  let raw: Data = LifecycleGenesis(p)
  expect Some(window) = ledger_window(tx.validity_range)
  expect [_] = list.filter(tx.inputs, fn(i) { i.output_reference == seed })
  expect True = and {
    length_of_bytearray(policy) == 28,
    lifecycle_manifest_matches(p.manifest, seed, agreement_hash, manifest_hash),
    owner_accepts_creation(p.manifest.opener, signers),
    owner_accepts_creation(r.order_authority, signers),
    owner_accepts_creation(p.root_owner, signers),
    accepted(p.agreements, signers), accepted(p.needs, signers), accepted(p.orders, signers),
    r.project_policy == policy, r.agreement_hash == agreement_hash,
    r.phase == Open, r.version == 1, r.rate_version == 1, r.live_commitments == 0,
    positive(r.technical_deposit), length_of_bytearray(r.currency) == 3,
    length_of_bytearray(r.rate_evidence) == 32, length_of_bytearray(r.authority_evidence) == 32, length_of_bytearray(r.rules_evidence) == 32,
    derive_rate(r.quantum, r.p, r.q) != None,
    within_window(window, r.project_window), valid_window(r.rate_window), valid_window(r.authority_window), valid_window(r.rules_window),
    tx.mint == genesis_mint(policy),
    require_genesis_forward(hash, policy, seed, agreement_hash, manifest_hash, raw, tx),
    tx.certificates == [], tx.votes == [], tx.proposal_procedures == [],
    tx.current_treasury_amount == None, tx.treasury_donation == None,
    list.all(tx.inputs, fn(i) {
      let out = i.output
      when out.address.payment_credential is {
        VerificationKey(key) -> out.address == address.from_verification_key(key) &&
          owner_accepts_creation(key, signers) && out.value == assets.from_lovelace(assets.lovelace_of(out.value)) &&
          positive(assets.lovelace_of(out.value)) && out.datum == NoDatum && out.reference_script == None
        _ -> False
      }
    }),
    valid_genesis_references(policy, hash, tx),
  }
  let actual = list.filter(tx.outputs, fn(o) { protected(policy, o) })
  let expected = genesis_outputs(policy, p)
  list.length(actual) == 4 && list.all(expected, fn(o) { list.has(actual, o) })
}

validator issuance_dual_arch_probe {
  withdraw(f: IssueForward, account: Credential, tx: Transaction) {
    expect Script(hash) = account
    when f is {
      IssueForwardMaintenance { .. } -> False
      IssueForwardGenesis { policy, seed, agreement_hash, manifest_hash } -> {
        expect Some(raw) = pairs.get_first(tx.redeemers, Mint(policy))
        expect action: IssueMintAction = raw
        expect IssueGenesis(p) = action
        validate_genesis_effects(seed, agreement_hash, manifest_hash, policy, hash, p, tx)
      }
      ForwardIssue { policy, seed, agreement_hash, manifest_hash, target } -> {
        expect Some(raw) = pairs.get_first(tx.redeemers, Mint(policy))
        expect action: IssueMintAction = raw
        expect IssueEconomicState(p) = action
        p.predecessor == target && validate_issue_effects(hash, policy, seed, agreement_hash, manifest_hash, p, tx)
      }
    }
  }
  publish(_action: Data, certificate: Certificate, _tx: Transaction) {
    when certificate is {
      RegisterCredential { credential, .. } -> when credential is {
        Script(_) -> True
        _ -> False
      }
      _ -> False
    }
  }
  else(_) { fail }
}
