// CORE-11B: ABI lógica común. No es una familia de scripts desplegable.
// Los predicados de IO requieren una familia autenticada por P/génesis.
use aiken/builtin.{blake2b_256, index_bytearray, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Output, InlineDatum}
use grantflow/dual_arithmetic.{max_u64, max_quanta}
use grantflow/dual_time.{TimeWindow, valid_window}
use grantflow/types.{ProjectPhase, Open, Closing, Closed}

pub type Scope {
  scenario: ByteArray,
  project: ByteArray,
  unit: ByteArray,
}
pub type Family {
  policy: PolicyId,
  capital_custody: ByteArray,
  financial_custody: ByteArray,
  issuance: ByteArray,
  capital: ByteArray,
  settlement: ByteArray,
  scope: Scope,
}
pub type Root {
  family: Family,
  phase: ProjectPhase,
  window: TimeWindow,
  closing_keys: List<ByteArray>,
  version: Int,
  owner: ByteArray,
  deposit: Int,
}
pub type CapitalControl {
  family: Family,
  live: Int,
  created: Int,
  incomes: Int,
  owner: ByteArray,
  deposit: Int,
}
// Datum físico: la instancia se obtiene del token/dirección y raíz.
pub type CapitalControlDatum {
  live: Int,
  created: Int,
  incomes: Int,
  owner: ByteArray,
  deposit: Int,
}
pub fn capital_control_datum(x: CapitalControl) -> CapitalControlDatum {
  CapitalControlDatum { live:x.live,created:x.created,incomes:x.incomes,owner:x.owner,deposit:x.deposit }
}
pub fn decode_capital_control(f: Family,raw: Data) -> CapitalControl {
  expect x: CapitalControlDatum = raw
  CapitalControl { family:f,live:x.live,created:x.created,incomes:x.incomes,owner:x.owner,deposit:x.deposit }
}

pub type OrderCapacity {
  family: Family,
  lane: Int,
  used: Int,
  evidence_left: Int,
  owner: ByteArray,
  deposit: Int,
}
// Datum físico: la instancia se obtiene del token/dirección y raíz.
pub type OrderCapacityDatum {
  lane: Int,
  used: Int,
  evidence_left: Int,
  owner: ByteArray,
  deposit: Int,
}
pub fn order_capacity_datum(x: OrderCapacity) -> OrderCapacityDatum {
  OrderCapacityDatum { lane:x.lane,used:x.used,evidence_left:x.evidence_left,owner:x.owner,deposit:x.deposit }
}
pub fn decode_order_capacity(f: Family,raw: Data) -> OrderCapacity {
  expect x: OrderCapacityDatum = raw
  OrderCapacity { family:f,lane:x.lane,used:x.used,evidence_left:x.evidence_left,owner:x.owner,deposit:x.deposit }
}

pub type Capital {
  family: Family,
  id: ByteArray,
  agreement: ByteArray,
  funder_id: ByteArray,
  refund_id: ByteArray,
  funder: ByteArray,
  refund_owner: ByteArray,
  technical_id: ByteArray,
  technical_owner: ByteArray,
  version: Int,
  contributed: Int,
  disbursed: Int,
  refunded: Int,
  balance: Int,
  recognized: Int,
  deposit: Int,
  window: TimeWindow,
}
// Datum físico: la instancia se obtiene del token/dirección y raíz.
pub type CapitalDatum {
  id: ByteArray,
  agreement: ByteArray,
  funder_id: ByteArray,
  refund_id: ByteArray,
  funder: ByteArray,
  refund_owner: ByteArray,
  technical_id: ByteArray,
  technical_owner: ByteArray,
  version: Int,
  contributed: Int,
  disbursed: Int,
  refunded: Int,
  balance: Int,
  recognized: Int,
  deposit: Int,
  window: TimeWindow,
}
pub fn capital_datum(x: Capital) -> CapitalDatum {
  CapitalDatum { id:x.id,agreement:x.agreement,funder_id:x.funder_id,refund_id:x.refund_id,funder:x.funder,refund_owner:x.refund_owner,technical_id:x.technical_id,technical_owner:x.technical_owner,version:x.version,contributed:x.contributed,disbursed:x.disbursed,refunded:x.refunded,balance:x.balance,recognized:x.recognized,deposit:x.deposit,window:x.window }
}
pub fn decode_capital(f: Family,raw: Data) -> Capital {
  expect x: CapitalDatum = raw
  Capital { family:f,id:x.id,agreement:x.agreement,funder_id:x.funder_id,refund_id:x.refund_id,funder:x.funder,refund_owner:x.refund_owner,technical_id:x.technical_id,technical_owner:x.technical_owner,version:x.version,contributed:x.contributed,disbursed:x.disbursed,refunded:x.refunded,balance:x.balance,recognized:x.recognized,deposit:x.deposit,window:x.window }
}

pub type RegistryKind {
  CommitmentIds
  EvidenceIds
  OrderIds
}
type ScopedIdentity {
  domain: ByteArray,
  profile: ByteArray,
  scope: Scope,
  kind: RegistryKind,
  id: ByteArray,
}
type TokenSeed {
  domain: ByteArray,
  key: ByteArray,
}
pub fn owner_ok(k: ByteArray) -> Bool { length_of_bytearray(k) == 28 }
pub fn uint64(n: Int) -> Bool { n >= 0 && n <= max_u64 }
pub fn positive64(n: Int) -> Bool { n > 0 && n <= max_u64 }
fn valid_char(c: Int) -> Bool {
  (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c == 46 || c == 95 || c == 58 || c == 45
}
fn valid_chars(s: ByteArray, n: Int) -> Bool {
  if n == 0 { True } else { valid_char(index_bytearray(s,n-1)) && valid_chars(s,n-1) }
}
// Mismo alfabeto y longitud de Reference v2. No normalizar mayúsculas ni Unicode.
pub fn valid_id(s: ByteArray) -> Bool {
  let n = length_of_bytearray(s)
  n > 0 && n <= 128 && valid_chars(s,n)
}
pub fn valid_scope(s: Scope) -> Bool { valid_id(s.scenario) && valid_id(s.project) && valid_id(s.unit) }
fn distinct(xs: List<ByteArray>) -> Bool {
  when xs is {
    [] -> True
    [x,..tail] -> owner_ok(x) && !list.has(tail,x) && distinct(tail)
  }
}
pub fn valid_family(f: Family) -> Bool {
  valid_scope(f.scope) && distinct([f.policy,f.capital_custody,f.financial_custody,f.issuance,f.capital,f.settlement])
}
pub fn identity_key(scope: Scope, kind: RegistryKind, id: ByteArray) -> ByteArray {
  expect True = valid_scope(scope) && valid_id(id)
  ScopedIdentity { domain:"GRANTFLOW/CORE11B/IDENTITY/V1", profile:"dual-adaptive/v1", scope, kind, id } |> cbor.serialise |> blake2b_256
}
pub fn named_token(domain: ByteArray, key: ByteArray) -> ByteArray {
  TokenSeed { domain, key } |> cbor.serialise |> blake2b_256
}
pub const root_token = "GF11B_ROOT"
pub const control_token = "GF11B_CAPITAL"
pub fn lane_token(lane: Int) -> ByteArray {
  expect True = lane == 0 || lane == 1
  if lane == 0 { "GF11B_ORDER_A" } else { "GF11B_ORDER_B" }
}
pub fn capital_token(c: Capital) -> ByteArray {
  named_token("GRANTFLOW/CORE11B/CAPITAL/V1",identity_key(c.family.scope,CommitmentIds,c.id))
}
pub fn state_output(f: Family, custody: ByteArray, name: ByteArray, coin: Int, datum: Data) -> Output {
  Output { address:address.from_script(custody), value:assets.from_lovelace(coin) |> assets.add(f.policy,name,1), datum:InlineDatum(datum), reference_script:None }
}
pub fn root_output(r: Root) -> Output {
  let raw: Data = r
  state_output(r.family,r.family.financial_custody,root_token,r.deposit,raw)
}
pub fn control_output(c: CapitalControl) -> Output {
  let raw: Data = c |> capital_control_datum
  state_output(c.family,c.family.financial_custody,control_token,c.deposit,raw)
}
pub fn lane_output(c: OrderCapacity) -> Output {
  let raw: Data = c |> order_capacity_datum
  state_output(c.family,c.family.financial_custody,lane_token(c.lane),c.deposit,raw)
}
pub fn capital_output(c: Capital) -> Output {
  let raw: Data = c |> capital_datum
  state_output(c.family,c.family.capital_custody,capital_token(c),c.balance+c.deposit,raw)
}
pub fn valid_root(r: Root) -> Bool {
  valid_family(r.family) && valid_window(r.window) && r.version == (when r.phase is { Open -> 1 Closing -> 2 Closed -> 3 }) && owner_ok(r.owner) && positive64(r.deposit) && list.length(r.closing_keys) <= 512 && distinct(r.closing_keys)
}
pub fn valid_control(c: CapitalControl) -> Bool {
  valid_family(c.family) && c.live >= 0 && c.live <= c.created && c.created <= 512 && c.created <= c.incomes && c.incomes <= 4096 && owner_ok(c.owner) && positive64(c.deposit)
}
pub fn valid_lane(c: OrderCapacity) -> Bool {
  valid_family(c.family) && (c.lane == 0 || c.lane == 1) && c.used >= 0 && c.used <= 2048 && c.evidence_left >= 0 && c.evidence_left <= 32768 && owner_ok(c.owner) && positive64(c.deposit)
}
pub fn valid_capital(c: Capital) -> Bool {
  valid_family(c.family) && valid_id(c.id) && valid_id(c.agreement) && valid_id(c.funder_id) && valid_id(c.refund_id) && valid_id(c.technical_id) &&
  owner_ok(c.funder) && owner_ok(c.refund_owner) && owner_ok(c.technical_owner) && c.version > 0 && c.version < max_quanta &&
  positive64(c.contributed) && uint64(c.disbursed) && c.refunded == 0 && uint64(c.balance) && c.contributed == c.disbursed+c.refunded+c.balance &&
  c.recognized >= 0 && c.recognized <= max_quanta && positive64(c.deposit) && positive64(c.balance+c.deposit) && valid_window(c.window)
}
pub type CapitalChange { Constitute Expand Retire }
pub fn control_successor(before: CapitalControl, action: CapitalChange, increase: Int) -> Option<CapitalControl> {
  let next = when action is {
    Constitute -> CapitalControl { ..before, live:before.live+1,created:before.created+1,incomes:before.incomes+1,deposit:before.deposit+increase }
    Expand -> CapitalControl { ..before,incomes:before.incomes+1,deposit:before.deposit+increase }
    Retire -> CapitalControl { ..before,live:before.live-1,deposit:before.deposit+increase }
  }
  if valid_control(before) && uint64(increase) && (action != Expand || before.live > 0) && valid_control(next) { Some(next) } else { None }
}
// Cada lane nace con 32768 créditos de consentimiento. Sólo se consumen.
// El segundo lane puede aportar el déficit sin incrementar sus órdenes.
pub fn lane_successor(before: OrderCapacity, increase: Int, evidence: Int) -> Option<OrderCapacity> {
  let next = OrderCapacity { ..before,used:before.used+1,evidence_left:before.evidence_left-evidence,deposit:before.deposit+increase }
  if valid_lane(before) && uint64(increase) && evidence >= 0 && evidence <= 32 && valid_lane(next) { Some(next) } else { None }
}
pub fn lane_evidence_only(before: OrderCapacity,increase: Int,evidence: Int) -> Option<OrderCapacity> {
  let next = OrderCapacity { ..before,evidence_left:before.evidence_left-evidence,deposit:before.deposit+increase }
  if valid_lane(before) && uint64(increase) && evidence > 0 && evidence <= 32 && valid_lane(next) { Some(next) } else { None }
}
