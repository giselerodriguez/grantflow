// ARCH-B1: real L12 (objective expiry), L14 and L17 for empty registries.
// Policy checks complete burn and payout effects; Custody binds its actual input to that Mint.
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, Mint, Spend}
use grantflow/identity.{project_token_name}
use grantflow/dual_order_io.{DualProjectContext, dual_project_output}
use grantflow/dual_ownership.{OwnedDatum, OwnedRoot, owned_root_output, valid_deposit_owner}
use grantflow/dual_lifecycle_identity.{AgreementRegistry, NeedRegistry, dual_agreements_token, dual_needs_token}
use grantflow/dual_lifecycle_genesis.{LifecycleNode, GenesisDeposit, initial_lifecycle_node}
use grantflow/dual_receipt.{DualOrderNode, dual_orders_token, initial_dual_orders, dual_order_node_output}
use grantflow/dual_time.{ledger_expiry_time_reached, ledger_window, valid_window}
use grantflow/dual_arithmetic.{max_u64}
use grantflow/types.{Open, Closing, Closed}
use grantflow/dual_split_identity.{SplitSpend, SplitBeginClosing, SplitCloseFinancial, SplitRetire, SplitExtinguish, positive, distinct_pair, split_protected, at_custody, split_node_output, key_funding, holders, no_other_effects}

pub type TerminalPayment {
  domain: ByteArray,
  policy: PolicyId,
  custody: ScriptHash,
  source: OutputReference,
  owner: ByteArray,
}
pub fn empty_burn(policy: PolicyId) {
  assets.from_asset(policy,project_token_name,-1) |> assets.add(policy,dual_agreements_token,-1) |> assets.add(policy,dual_needs_token,-1) |> assets.add(policy,dual_orders_token,-1)
}
fn read_root(custody: ScriptHash, agreement_hash: ByteArray, i: Input) -> (DualProjectContext, ByteArray) {
  expect InlineDatum(raw) = i.output.datum
  expect owned: OwnedDatum = raw
  expect OwnedRoot { payload, deposit_owner } = owned
  expect root: DualProjectContext = payload
  expect True = and {
    distinct_pair(root.project_policy,custody), root.agreement_hash == agreement_hash,
    positive(root.version), positive(root.technical_deposit), valid_deposit_owner(deposit_owner),
    root.live_commitments >= 0, root.live_commitments <= max_u64, valid_window(root.project_window),
    i.output == at_custody(custody,owned_root_output(dual_project_output(root),deposit_owner)),
  }
  (root,deposit_owner)
}
pub fn phase_step(custody: ScriptHash, agreement_hash: ByteArray, action: SplitSpend, i: Input, tx: Transaction) -> Bool {
  let (root, owner) = read_root(custody,agreement_hash,i)
  let policy = root.project_policy
  let (phase, increase) = when action is {
    SplitBeginClosing(n) -> { expect True = root.phase == Open && ledger_expiry_time_reached(tx.validity_range,root.project_window)
      (Closing,n) }
    SplitCloseFinancial(n) -> { expect True = root.phase == Closing && root.live_commitments == 0
      (Closed,n) }
    _ -> fail
  }
  expect True = ledger_window(tx.validity_range) != None
  let raw: Data = action
  let next = DualProjectContext { ..root, phase, technical_deposit: root.technical_deposit + increase }
  let wanted = at_custody(custody,owned_root_output(dual_project_output(next),owner))
  and {
    increase >= 0, positive(next.technical_deposit),
    tx.mint == assets.zero, tx.withdrawals == [], no_other_effects(tx),
    tx.redeemers == [Pair(Spend(i.output_reference),raw)],
    list.filter(tx.inputs,fn(j) { split_protected(policy,custody,j.output) }) == [i],
    list.all(tx.inputs,fn(j) { j == i || key_funding(j,tx) }),
    holders(policy,custody,[custody],tx.reference_inputs,tx),
    list.filter(tx.outputs,fn(o) { split_protected(policy,custody,o) }) == [wanted],
  }
}
// Read the actual token and datum jointly, and require the exact canonical output.
// Only the four empty end-state identities can use L17.
pub fn terminal_piece(policy: PolicyId, custody: ScriptHash, agreement_hash: ByteArray, i: Input) -> (ByteArray, ByteArray, Int) {
  expect True = distinct_pair(policy,custody) && i.output.address == address.from_script(custody)
  expect InlineDatum(raw) = i.output.datum
  if assets.quantity_of(i.output.value,policy,project_token_name) == 1 {
    let (r,owner) = read_root(custody,agreement_hash,i)
    expect True = r.project_policy == policy && r.phase == Closed && r.live_commitments == 0
    (project_token_name,owner,r.technical_deposit)
  } else if assets.quantity_of(i.output.value,policy,dual_orders_token) == 1 {
    expect n: DualOrderNode = raw
    expect True = and {
      n.project_policy == policy, positive(n.technical_deposit), valid_deposit_owner(n.deposit_owner),
      n == initial_dual_orders(policy,n.technical_deposit,n.deposit_owner),
      i.output == at_custody(custody,dual_order_node_output(n)),
    }
    (dual_orders_token,n.deposit_owner,n.technical_deposit)
  } else {
    expect n: LifecycleNode = raw
    expect True = and {
      n.project_policy == policy, positive(n.technical_deposit), valid_deposit_owner(n.deposit_owner),
      n == initial_lifecycle_node(policy,n.kind,GenesisDeposit { coin: n.technical_deposit, owner: n.deposit_owner }),
      i.output == split_node_output(custody,n),
    }
    let name = when n.kind is { AgreementRegistry -> dual_agreements_token NeedRegistry -> dual_needs_token }
    (name,n.deposit_owner,n.technical_deposit)
  }
}
pub fn terminal_payment(policy: PolicyId, custody: ScriptHash, source: OutputReference, owner: ByteArray, coin: Int) -> Output {
  let tag: Data = TerminalPayment { domain: "GRANTFLOW/DUAL/SPLIT/TERMINAL/V1", policy, custody, source, owner }
  Output { address: address.from_verification_key(owner), value: assets.from_lovelace(coin), datum: InlineDatum(tag), reference_script: None }
}
fn exact_right(policy: PolicyId, custody: ScriptHash, i: Input, owner: ByteArray, deposit: Int, outputs: List<Output>) -> Bool {
  let wanted = terminal_payment(policy,custody,i.output_reference,owner,deposit)
  expect [o] = list.filter(outputs,fn(o) { o.datum == wanted.datum })
  let coin = assets.lovelace_of(o.value)
  positive(coin) && coin >= deposit && o == terminal_payment(policy,custody,i.output_reference,owner,coin)
}
pub fn burn_link(policy: PolicyId, tx: Transaction) -> Bool {
  let raw: Data = SplitExtinguish
  tx.mint == empty_burn(policy) && tx.withdrawals == [] && pairs.get_first(tx.redeemers,Mint(policy)) == Some(raw)
}
pub fn extinguish(policy: PolicyId, custody: ScriptHash, agreement_hash: ByteArray, tx: Transaction) -> Bool {
  expect True = ledger_window(tx.validity_range) != None
  let states = list.filter(tx.inputs,fn(i) { split_protected(policy,custody,i.output) })
  expect True = list.length(states) == 4 && list.length(tx.redeemers) == 5
  let raw: Data = SplitRetire(policy)
  let names = list.map(states,fn(i) {
    let (name,owner,deposit) = terminal_piece(policy,custody,agreement_hash,i)
    expect True = pairs.get_first(tx.redeemers,Spend(i.output_reference)) == Some(raw) && exact_right(policy,custody,i,owner,deposit,tx.outputs)
    name
  })
  and {
    distinct_pair(policy,custody), burn_link(policy,tx), no_other_effects(tx),
    list.all([project_token_name,dual_agreements_token,dual_needs_token,dual_orders_token],fn(n) { list.has(names,n) }),
    list.all(tx.inputs,fn(i) { list.has(states,i) || key_funding(i,tx) }),
    list.all(states,fn(i) { list.length(list.filter(states,fn(j) { j.output_reference == i.output_reference })) == 1 }),
    holders(policy,custody,[policy,custody],tx.reference_inputs,tx),
    !list.any(tx.outputs,fn(o) { split_protected(policy,custody,o) }),
  }
}
