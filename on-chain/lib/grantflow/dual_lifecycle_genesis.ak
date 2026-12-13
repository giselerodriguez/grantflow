// FIX-005B2A: base inductiva candidata. Sin custodia real.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use cardano/address.{VerificationKey}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, NoDatum, Mint, Output, OutputReference, Transaction}
use grantflow/dual_arithmetic.{max_u64, derive_rate}
use grantflow/dual_custody.{protected}
use grantflow/dual_lifecycle_identity.{LifecycleManifest, LifecycleRegistryKind, AgreementRegistry, NeedRegistry, lifecycle_manifest_matches, lifecycle_registry_token, dual_agreements_token, dual_needs_token}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{owned_root_output, owner_accepts_creation}
use grantflow/dual_receipt.{initial_dual_orders, dual_order_node_output, dual_orders_token}
use grantflow/dual_time.{ledger_window, within_window, valid_window}
use grantflow/identity.{project_token_name}
use grantflow/obligation_registry.{RegistryNode, empty_registry}
use grantflow/types.{Open}

// Constructor propio para los nodos de identidad, distinto de DualOrderNode.
pub type LifecycleNode {
  project_policy: PolicyId,
  kind: LifecycleRegistryKind,
  node: RegistryNode,
  technical_deposit: Int,
  deposit_owner: ByteArray,
}
pub type GenesisDeposit { coin: Int, owner: ByteArray }
pub type GenesisPlan {
  manifest: LifecycleManifest,
  root: DualProjectContext,
  root_owner: ByteArray,
  agreements: GenesisDeposit,
  needs: GenesisDeposit,
  orders: GenesisDeposit,
}
// Constructor 0 preserva el ABI de RecordDualOrder de C2R.
pub type LifecycleMintAction {
  LifecycleRecordOrder(OutputReference)
  LifecycleGenesis(GenesisPlan)
}
pub fn initial_lifecycle_node(policy: PolicyId, kind: LifecycleRegistryKind, d: GenesisDeposit) -> LifecycleNode {
  LifecycleNode { project_policy: policy, kind, node: empty_registry, technical_deposit: d.coin, deposit_owner: d.owner }
}
pub fn lifecycle_node_output(n: LifecycleNode) -> Output {
  expect Some(token) = lifecycle_registry_token(n.kind, n.node.key)
  let raw: Data = n
  Output { address: address.from_script(n.project_policy), value: assets.from_lovelace(n.technical_deposit) |> assets.add(n.project_policy, token, 1), datum: InlineDatum(raw), reference_script: None }
}
pub fn genesis_mint(policy: PolicyId) {
  assets.from_asset(policy, project_token_name, 1)
    |> assets.add(policy, dual_agreements_token, 1)
    |> assets.add(policy, dual_needs_token, 1)
    |> assets.add(policy, dual_orders_token, 1)
}
fn positive(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn accepted(d: GenesisDeposit, signers: List<ByteArray>) -> Bool {
  positive(d.coin) && owner_accepts_creation(d.owner, signers)
}
pub fn genesis_outputs(policy: PolicyId, p: GenesisPlan) -> List<Output> {
  [owned_root_output(dual_project_output(p.root), p.root_owner),
   lifecycle_node_output(initial_lifecycle_node(policy, AgreementRegistry, p.agreements)),
   lifecycle_node_output(initial_lifecycle_node(policy, NeedRegistry, p.needs)),
   dual_order_node_output(initial_dual_orders(policy, p.orders.coin, p.orders.owner))]
}
// Perfil de laboratorio deliberadamente estricto: fondeo ADA puro, claves
// enterprise, seed real de clave, consentimiento explícito de todos los pagadores.
// El ledger comprueba firmas y balance global; esto no sustituye fase 1.
pub fn validate_genesis(seed: OutputReference, agreement_hash: ByteArray, manifest_hash: ByteArray, policy: PolicyId, p: GenesisPlan, tx: Transaction) -> Bool {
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
    tx.mint == genesis_mint(policy), tx.redeemers == [Pair(Mint(policy), raw)],
    tx.withdrawals == [], tx.certificates == [], tx.votes == [], tx.proposal_procedures == [],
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
    // Sólo holder de este código, opcional, nunca un estado financiero.
    when tx.reference_inputs is {
      [] -> True
      [i] -> !protected(policy, i.output) && i.output.reference_script == Some(policy) &&
        !list.any(tx.inputs, fn(j) { j.output_reference == i.output_reference })
      _ -> False
    },
  }
  let actual = list.filter(tx.outputs, fn(o) { protected(policy, o) })
  let expected = genesis_outputs(policy, p)
  list.length(actual) == 4 && list.all(expected, fn(o) { list.has(actual, o) })
}
