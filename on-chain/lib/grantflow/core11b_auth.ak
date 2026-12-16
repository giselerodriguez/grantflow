// Frontera P/C/F. El hash de P NO parametriza C/F: se deriva del único
// NFT del input propio. P fija los hashes C/F/I/K/S y la definición inicial.
// El marcador raíz no se puede quemar; conserva configuración también Closed.
use aiken/builtin.{length_of_bytearray}
use aiken/collection/list
use aiken/collection/dict
use aiken/collection/pairs
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{OutputReference, Transaction, Mint, Spend, Withdraw, InlineDatum}
use grantflow/core11b_state.{Family, Root, root_token}
use grantflow/core11b_genesis.{GenesisWithdraw, ExecuteGenesis, genesis_tag, definition_hash}
use grantflow/core11b_order_link.{SettlementWithdraw, ExecuteOrder, order_tag, follower_link}
use grantflow/core11b_capital.{CapitalWithdraw, ExecuteCapital, capital_tag, ApplyCapital, FollowCapital}
use grantflow/core11b_recovery.{root_at, Retirement, CleanupPlan, ClosePlan, retirement_tag, cleanup_tag, close_tag, BurnCommitment, BurnTechnical, validate_retirement, validate_cleanup, validate_close}
use grantflow/dual_split_identity.{own_input}

// Un discriminante explícito; nunca intentar casts de rutas sucesivas.
pub type ActionEnvelope { tag: ByteArray, payload: Data }
pub type FamilyPins {
  capital_custody: ByteArray,
  financial_custody: ByteArray,
  issuance: ByteArray,
  capital: ByteArray,
  settlement: ByteArray,
}
pub fn pins_match(p: FamilyPins,f: Family,policy: ByteArray) -> Bool {
  f.policy == policy && f.capital_custody == p.capital_custody && f.financial_custody == p.financial_custody && f.issuance == p.issuance && f.capital == p.capital && f.settlement == p.settlement
}
pub fn root_family(policy: ByteArray,tx: Transaction) -> Family {
  expect [i] = list.filter(list.concat(tx.inputs,tx.reference_inputs),fn(x) { assets.quantity_of(x.output.value,policy,root_token) == 1 })
  expect InlineDatum(raw) = i.output.datum
  expect r: Root = raw
  expect True = r.family.policy == policy && root_at(r.family,i) == r
  r.family
}
fn mandatory_withdraw(hash: ByteArray,tx: Transaction) -> Data {
  expect True = tx.withdrawals == [Pair(Script(hash),0)]
  expect Some(raw) = pairs.get_first(tx.redeemers,Withdraw(Script(hash)))
  raw
}
// P obliga a ejecutar el especialista concreto de los parámetros; la política
// no vuelve a validar su economía. El especialista cierra todo mint e IO.
pub fn validate_policy(pins: FamilyPins,seed: OutputReference,manifest: ByteArray,action: ActionEnvelope,policy: ByteArray,tx: Transaction) -> Bool {
  if action.tag == genesis_tag {
    expect h: ByteArray = action.payload
    expect g: GenesisWithdraw = mandatory_withdraw(pins.issuance,tx)
    let ExecuteGenesis(p) = g
    length_of_bytearray(h) == 32 && pins_match(pins,p.family,policy) && p.seed == seed && definition_hash(p.definition) == manifest && list.any(tx.inputs,fn(i) { i.output_reference == seed })
  } else {
    let f = root_family(policy,tx)
    expect True = pins_match(pins,f,policy)
    if action.tag == order_tag {
      expect h: ByteArray = action.payload
      expect s: SettlementWithdraw = mandatory_withdraw(f.settlement,tx)
      let ExecuteOrder(b) = s
      length_of_bytearray(h) == 32 && b.family == f
    } else if action.tag == capital_tag {
      expect h: ByteArray = action.payload
      expect k: CapitalWithdraw = mandatory_withdraw(f.capital,tx)
      let ExecuteCapital(p) = k
      length_of_bytearray(h) == 32 && p.family == f
    } else if action.tag == retirement_tag {
      expect p: Retirement = action.payload
      validate_retirement(f,p,tx)
    } else if action.tag == cleanup_tag {
      expect p: CleanupPlan = action.payload
      validate_cleanup(f,p,tx)
    } else { False }
  }
}
pub fn validate_custody(capital_role: Bool,datum: Option<Data>,action: ActionEnvelope,own_ref: OutputReference,tx: Transaction) -> Bool {
  let i = own_input(own_ref,datum,tx)
  expect [policy] = list.filter(assets.policies(i.output.value),fn(p) { p != "" })
  expect [Pair(_,quantity)] = dict.to_pairs(assets.tokens(i.output.value,policy))
  expect True = quantity == 1
  let f = root_family(policy,tx)
  expect True = i.output.address.payment_credential == Script(if capital_role { f.capital_custody } else { f.financial_custody })
  if action.tag == order_tag {
    follower_link(f,own_ref,tx)
  } else if action.tag == capital_tag {
    expect h: ByteArray = action.payload
    let spend: Data = FollowCapital(capital_tag,h)
    let mint: Data = ApplyCapital(capital_tag,h)
    expect k: CapitalWithdraw = mandatory_withdraw(f.capital,tx)
    let ExecuteCapital(p) = k
    length_of_bytearray(h) == 32 && p.family == f && pairs.get_first(tx.redeemers,Spend(own_ref)) == Some(spend) &&
    (if tx.mint == assets.zero { pairs.get_first(tx.redeemers,Mint(policy)) == None } else { pairs.get_first(tx.redeemers,Mint(policy)) == Some(mint) })
  } else if action.tag == retirement_tag {
    expect p: Retirement = action.payload
    let m: Data = BurnCommitment(retirement_tag,p)
    (if capital_role { own_ref == p.commitment } else { own_ref == p.control }) && pairs.get_first(tx.redeemers,Mint(policy)) == Some(m)
  } else if action.tag == cleanup_tag {
    expect p: CleanupPlan = action.payload
    let m: Data = BurnTechnical(cleanup_tag,p)
    !capital_role && own_ref == p.target && pairs.get_first(tx.redeemers,Mint(policy)) == Some(m)
  } else if action.tag == close_tag {
    expect p: ClosePlan = action.payload
    !capital_role && own_ref == p.root && validate_close(f,p,tx)
  } else { False }
}
