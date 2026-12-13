// AUTH: isolated research ABI. No production financial contracts are replaced.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/pairs
use aiken/crypto.{ScriptHash}
use cardano/address
use cardano/address.{Script, VerificationKey}
use cardano/assets
use cardano/assets.{PolicyId}
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, NoDatum, Mint, Spend}
use grantflow/dual_split_identity.{key_funding, no_other_effects, own_input, distinct_triple}

pub const root_token = "AUTH-ROOT"
pub const capital_token = "AUTH-CAPITAL"
pub const coin = 10000000

pub type RootState {
  policy: PolicyId,
  owner: ByteArray,
  issued: Bool,
  live: Bool,
  closed: Bool,
}
pub type CapitalState { policy: PolicyId, owner: ByteArray }
pub type State { Root(RootState) Capital(CapitalState) }
pub type MintAction {
  Genesis(ByteArray)
  Issue(OutputReference, ByteArray)
  Retire(OutputReference, OutputReference)
}
pub type SpendAction {
  IssueRoot(ByteArray)
  CloseRoot
  RetireRoot(OutputReference)
  RetireCapital(OutputReference)
  KeepCapital
  ObserveRoot(OutputReference)
}
pub type RefundLabel { policy: PolicyId, source: OutputReference }

pub fn initial_root(policy: PolicyId, owner: ByteArray) -> RootState {
  RootState { policy, owner, issued: False, live: False, closed: False }
}
pub fn root_output(hash: ScriptHash, r: RootState) -> Output {
  let raw: Data = Root(r)
  Output { address: address.from_script(hash), value: assets.merge(assets.from_lovelace(coin), assets.from_asset(r.policy,root_token,1)), datum: InlineDatum(raw), reference_script: None }
}
pub fn capital_output(hash: ScriptHash, c: CapitalState) -> Output {
  let raw: Data = Capital(c)
  Output { address: address.from_script(hash), value: assets.merge(assets.from_lovelace(coin), assets.from_asset(c.policy,capital_token,1)), datum: InlineDatum(raw), reference_script: None }
}
pub fn plain(owner: ByteArray, amount: Int) -> Output {
  Output { address: address.from_verification_key(owner), value: assets.from_lovelace(amount), datum: NoDatum, reference_script: None }
}
pub fn refund(c: CapitalState, source: OutputReference) -> Output {
  let raw: Data = RefundLabel { policy: c.policy, source }
  Output { ..plain(c.owner,coin), datum: InlineDatum(raw) }
}
pub fn find_input(inputs: List<Input>, ref: OutputReference) -> Input {
  expect [i] = list.filter(inputs,fn(i) { i.output_reference == ref })
  i
}
pub fn root_state(i: Input) -> RootState {
  expect InlineDatum(raw) = i.output.datum
  expect state: State = raw
  expect Root(r) = state
  expect Script(hash) = i.output.address.payment_credential
  expect True = length_of_bytearray(r.policy) == 28 && length_of_bytearray(r.owner) == 28 && (!r.live || r.issued) && i.output == root_output(hash,r)
  r
}
pub fn capital_state(i: Input) -> CapitalState {
  expect InlineDatum(raw) = i.output.datum
  expect state: State = raw
  expect Capital(c) = state
  expect Script(hash) = i.output.address.payment_credential
  expect True = length_of_bytearray(c.policy) == 28 && length_of_bytearray(c.owner) == 28 && i.output == capital_output(hash,c)
  c
}
pub fn exact_output(o: Output, tx: Transaction) -> Bool {
  list.length(list.filter(tx.outputs,fn(x) { x == o })) == 1
}
// One ordinary ADA funding input; no extra protected states or effects.
// required is NEW locked ADA, not capital already protected. Strict test profile,
// not the product transaction builder. Reference policy is checked by the caller.
pub fn envelope(tx: Transaction, refs: List<OutputReference>, count: Int, required: Int) -> Bool {
  expect True = tx.withdrawals == [] && no_other_effects(tx) && tx.fee >= 0 && list.length(tx.inputs) == list.length(refs)+1
  expect True = list.all(refs,fn(r) { list.length(list.filter(tx.inputs,fn(i) { i.output_reference == r })) == 1 })
  expect [funding] = list.filter(tx.inputs,fn(i) { !list.has(refs,i.output_reference) })
  expect True = key_funding(funding,tx)
  expect VerificationKey(owner) = funding.output.address.payment_credential
  let change = assets.lovelace_of(funding.output.value)-required-tx.fee
  expect True = change >= 0
  if change == 0 { list.length(tx.outputs) == count } else { list.length(tx.outputs) == count+1 && exact_output(plain(owner,change),tx) }
}
pub fn mint_link(p: PolicyId, a: MintAction, name: ByteArray, qty: Int, tx: Transaction) -> Bool {
  let raw: Data = a
  tx.mint == assets.from_asset(p,name,qty) && pairs.get_first(tx.redeemers,Mint(p)) == Some(raw)
}
pub fn spend_link(ref: OutputReference, a: SpendAction, tx: Transaction) -> Bool {
  let raw: Data = a
  pairs.get_first(tx.redeemers,Spend(ref)) == Some(raw)
}
// P knows the actual class destinations. Custodies need not know peer hashes.
pub fn validate_mint(root_hash: ScriptHash, capital_hash: ScriptHash, seed: OutputReference, a: MintAction, p: PolicyId, tx: Transaction) -> Bool {
  expect True = distinct_triple(p,root_hash,capital_hash) && tx.reference_inputs == []
  when a is {
    Genesis(owner) -> {
      expect True = length_of_bytearray(owner) == 28 && list.has(tx.extra_signatories,owner)
      expect [i] = tx.inputs
      i.output_reference == seed && list.length(tx.redeemers) == 1 && mint_link(p,a,root_token,1,tx) && envelope(tx,[],1,coin) && exact_output(root_output(root_hash,initial_root(p,owner)),tx)
    }
    Issue(rref,owner) -> {
      let i = find_input(tx.inputs,rref)
      let r = root_state(i)
      r.policy == p && i.output.address == address.from_script(root_hash) && length_of_bytearray(owner) == 28 && list.has(tx.extra_signatories,owner) &&
        list.length(tx.redeemers) == 2 && mint_link(p,a,capital_token,1,tx) && spend_link(rref,IssueRoot(owner),tx) &&
        envelope(tx,[rref],2,coin) && exact_output(capital_output(capital_hash,CapitalState { policy:p,owner }),tx)
    }
    Retire(rref,cref) -> {
      expect True = rref != cref
      let ri = find_input(tx.inputs,rref)
      let ci = find_input(tx.inputs,cref)
      let r = root_state(ri)
      let c = capital_state(ci)
      r.policy == p && c.policy == p && ri.output.address == address.from_script(root_hash) && ci.output.address == address.from_script(capital_hash) &&
        list.length(tx.redeemers) == 3 && mint_link(p,a,capital_token,-1,tx) && spend_link(rref,RetireRoot(cref),tx) && spend_link(cref,RetireCapital(rref),tx) && envelope(tx,[rref,cref],2,0)
    }
  }
}
pub fn validate_root(datum: Option<Data>, a: SpendAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  let i = own_input(own_ref,datum,tx)
  let r = root_state(i)
  expect Script(hash) = i.output.address.payment_credential
  expect True = spend_link(own_ref,a,tx)
  when a is {
    IssueRoot(owner) -> !r.issued && !r.closed && !r.live && list.has(tx.extra_signatories,r.owner) && mint_link(r.policy,Issue(own_ref,owner),capital_token,1,tx) && exact_output(root_output(hash,RootState { ..r,issued:True,live:True }),tx)
    CloseRoot -> !r.closed && list.has(tx.extra_signatories,r.owner) && tx.mint == assets.zero && tx.reference_inputs == [] && list.length(tx.redeemers) == 1 && envelope(tx,[own_ref],1,0) && exact_output(root_output(hash,RootState { ..r,closed:True }),tx)
    RetireRoot(cref) -> {
      expect True = cref != own_ref
      let c = capital_state(find_input(tx.inputs,cref))
      r.closed && r.live && c.policy == r.policy && mint_link(r.policy,Retire(own_ref,cref),capital_token,-1,tx) && spend_link(cref,RetireCapital(own_ref),tx) && exact_output(root_output(hash,RootState { ..r,live:False }),tx)
    }
    _ -> False
  }
}
pub fn validate_capital(datum: Option<Data>, a: SpendAction, own_ref: OutputReference, tx: Transaction) -> Bool {
  let i = own_input(own_ref,datum,tx)
  let c = capital_state(i)
  expect True = spend_link(own_ref,a,tx)
  when a is {
    RetireCapital(rref) -> {
      expect True = rref != own_ref
      let r = root_state(find_input(tx.inputs,rref))
      r.policy == c.policy && r.closed && r.live && mint_link(c.policy,Retire(rref,own_ref),capital_token,-1,tx) && spend_link(rref,RetireRoot(own_ref),tx) && exact_output(refund(c,own_ref),tx)
    }
    KeepCapital -> list.has(tx.extra_signatories,c.owner) && tx.mint == assets.zero && tx.reference_inputs == [] && list.length(tx.redeemers) == 1 && envelope(tx,[own_ref],1,0) && exact_output(i.output,tx)
    ObserveRoot(rref) -> {
      // A deliberately narrow read-only probe. Same-policy root token + type;
      // the correct peer address follows from induction, not a stored descriptor.
      expect [ri] = tx.reference_inputs
      let r = root_state(ri)
      rref == ri.output_reference && rref != own_ref && r.policy == c.policy && r.live && list.has(tx.extra_signatories,c.owner) && tx.mint == assets.zero && list.length(tx.redeemers) == 1 && envelope(tx,[own_ref],1,0) && exact_output(i.output,tx)
    }
    _ -> False
  }
}
