// Estados financieros del candidato 11B. Sin límites locales históricos 16/32.
// P/I deben acreditar globalmente identidades, cotas y bases de reglas en génesis.
use aiken/builtin.{less_than_bytearray, blake2b_256, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use cardano/transaction.{Output, InlineDatum}
use grantflow/core11b_state.{Family, valid_family, valid_id, owner_ok, positive64, named_token, state_output}
use grantflow/dual_arithmetic.{max_quanta, max_u64, derive_rate, debit_budget}
use grantflow/dual_time.{TimeWindow, valid_window, within_window}
use grantflow/dual_valuation.{CoverageMode, FullRequired}

pub type Rate {
  family: Family,
  currency: ByteArray,
  quantum: Int,
  id: ByteArray,
  source: ByteArray,
  authority_id: ByteArray,
  authority_key: ByteArray,
  evidence: ByteArray,
  version: Int,
  p: Int,
  q: Int,
  window: TimeWindow,
  owner: ByteArray,
  deposit: Int,
}
// Datum físico: la instancia se obtiene del token/dirección y raíz.
pub type RateDatum {
  currency: ByteArray,
  quantum: Int,
  id: ByteArray,
  source: ByteArray,
  authority_id: ByteArray,
  authority_key: ByteArray,
  evidence: ByteArray,
  version: Int,
  p: Int,
  q: Int,
  window: TimeWindow,
  owner: ByteArray,
  deposit: Int,
}
pub fn rate_datum(x: Rate) -> RateDatum {
  RateDatum { currency:x.currency,quantum:x.quantum,id:x.id,source:x.source,authority_id:x.authority_id,authority_key:x.authority_key,evidence:x.evidence,version:x.version,p:x.p,q:x.q,window:x.window,owner:x.owner,deposit:x.deposit }
}
pub fn decode_rate(f: Family,raw: Data) -> Rate {
  expect x: RateDatum = raw
  Rate { family:f,currency:x.currency,quantum:x.quantum,id:x.id,source:x.source,authority_id:x.authority_id,authority_key:x.authority_key,evidence:x.evidence,version:x.version,p:x.p,q:x.q,window:x.window,owner:x.owner,deposit:x.deposit }
}

pub type LimitRow { id: ByteArray, limit: Int, spent: Int }
pub type RelationRow { id: ByteArray, category: ByteArray, limit: Int, spent: Int }
pub type RuleScope { AgreementScope CategoryScope NeedScope }
pub type Formula { Fixed(Int) Percentage(Int, Int) CappedPercentage(Int, Int, Int) }
pub type RuleEffect { AuthorizationMaximum ContributionObligation(ByteArray, Int, Int, Bool) }
pub type Rule {
  id: ByteArray,
  version: Int,
  evidence: ByteArray,
  scope: RuleScope,
  target: ByteArray,
  authority_id: ByteArray,
  base_id: ByteArray,
  base_version: Int,
  base_amount: Int,
  formula: Formula,
  effect: RuleEffect,
  window: TimeWindow,
}
pub type Grant {
  id: ByteArray,
  party_id: ByteArray,
  actor_id: ByteArray,
  actor_key: ByteArray,
  window: TimeWindow,
}
pub type RevisionPolicy {
  id: ByteArray,
  version: Int,
  parties: List<ByteArray>,
  grants: List<Grant>,
  window: TimeWindow,
}
pub type Agreement {
  family: Family,
  id: ByteArray,
  funder_id: ByteArray,
  funder_key: ByteArray,
  version: Int,
  evidence: ByteArray,
  window: TimeWindow,
  limit: Int,
  spent: Int,
  categories: List<LimitRow>,
  needs: List<RelationRow>,
  rules: List<Rule>,
  revision_policy: Option<RevisionPolicy>,
  owner: ByteArray,
  deposit: Int,
}
pub type Valuation { version: Int, evidence: ByteArray, amount: Int, window: TimeWindow }
pub type Authorization { version: Int, evidence: ByteArray, valuation_version: Int, valuation_evidence: ByteArray, limit: Int, window: TimeWindow }
pub type Need {
  family: Family,
  id: ByteArray,
  category: ByteArray,
  beneficiary_id: ByteArray,
  recipient_id: ByteArray,
  recipient_key: ByteArray,
  valuation_authority_id: ByteArray,
  valuation_authority_key: ByteArray,
  authorization_authority_id: ByteArray,
  authorization_authority_key: ByteArray,
  coverage: CoverageMode,
  valuation: Valuation,
  authorization: Authorization,
  paid: Int,
  owner: ByteArray,
  deposit: Int,
}
pub fn quanta(n: Int) -> Bool { n >= 0 && n <= max_quanta }
fn pos(n: Int) -> Bool { n > 0 && n <= max_quanta }
fn gcd(a: Int,b: Int) -> Int { if b == 0 { a } else { gcd(b,a%b) } }
pub fn ordered_ids(ids: List<ByteArray>) -> Bool {
  when ids is {
    [] -> True
    [x] -> valid_id(x)
    [x,y,..rest] -> valid_id(x) && less_than_bytearray(x,y) && ordered_ids([y,..rest])
  }
}
fn fraction(base: Int,p: Int,q: Int,ceil: Bool) -> Option<Int> {
  if quanta(p) && pos(q) && p <= q && gcd(p,q) == 1 {
    let product = base*p
    let remainder = if ceil && product%q != 0 { 1 } else { 0 }
    Some(product/q + remainder)
  } else { None }
}
pub fn rule_amount(r: Rule) -> Option<Int> {
  let ceil = when r.effect is { AuthorizationMaximum -> False ContributionObligation(_,_,_,up) -> up }
  if !quanta(r.base_amount) { None } else {
    when r.formula is {
      Fixed(n) -> if quanta(n) { Some(n) } else { None }
      Percentage(p,q) -> fraction(r.base_amount,p,q,ceil)
      CappedPercentage(p,q,cap) -> when fraction(r.base_amount,p,q,ceil) is {
        None -> None
        Some(n) -> if quanta(cap) { Some(if n < cap { n } else { cap }) } else { None }
      }
    }
  }
}
fn valid_rule(a: Agreement,r: Rule) -> Bool {
  let target = when r.scope is {
    AgreementScope -> r.target == a.id
    CategoryScope -> list.any(a.categories,fn(x) { x.id == r.target })
    NeedScope -> list.any(a.needs,fn(x) { x.id == r.target })
  }
  let effect = when r.effect is {
    AuthorizationMaximum -> True
    ContributionObligation(id,start,due,_) -> valid_id(id) && start >= 0 && due >= start && due <= max_u64
  }
  valid_id(r.id) && pos(r.version) && valid_id(r.evidence) && target && r.authority_id == a.funder_id && valid_id(r.base_id) && pos(r.base_version) && valid_window(r.window) && effect && rule_amount(r) != None
}
fn valid_policy(a: Agreement,p: RevisionPolicy) -> Bool {
  valid_id(p.id) && pos(p.version) && valid_window(p.window) && list.length(p.parties) <= 512 && ordered_ids(p.parties) && list.has(p.parties,a.funder_id) &&
  list.length(p.grants) <= 512 && ordered_ids(list.map(p.grants,fn(g) { g.id })) &&
  list.all(p.grants,fn(g) { list.has(p.parties,g.party_id) && valid_id(g.actor_id) && owner_ok(g.actor_key) && within_window(g.window,p.window) }) &&
  list.all(p.parties,fn(id) { list.any(p.grants,fn(g) { g.party_id == id }) })
}
pub fn valid_rate(r: Rate) -> Bool {
  valid_family(r.family) && list.all([r.currency,r.id,r.source,r.authority_id,r.evidence],valid_id) && owner_ok(r.authority_key) && positive64(r.version) && derive_rate(r.quantum,r.p,r.q) != None && valid_window(r.window) && owner_ok(r.owner) && positive64(r.deposit)
}
pub fn valid_agreement(a: Agreement) -> Bool {
  valid_family(a.family) && list.all([a.id,a.funder_id,a.evidence],valid_id) && owner_ok(a.funder_key) && positive64(a.version) && valid_window(a.window) && quanta(a.limit) && quanta(a.spent) && owner_ok(a.owner) && positive64(a.deposit) &&
  a.categories != [] && list.length(a.categories) <= 8192 && list.length(a.needs) <= 8192 && ordered_ids(list.map(a.categories,fn(x) { x.id })) && ordered_ids(list.map(a.needs,fn(x) { x.id })) &&
  list.all(a.categories,fn(x) { quanta(x.limit) && quanta(x.spent) }) && list.all(a.needs,fn(x) { valid_id(x.category) && quanta(x.limit) && quanta(x.spent) && list.any(a.categories,fn(c) { c.id == x.category }) }) &&
  list.length(a.rules) <= 512 && ordered_ids(list.map(a.rules,fn(r) { r.id })) && list.all(a.rules,fn(r) { valid_rule(a,r) }) &&
  when a.revision_policy is { None -> True Some(p) -> valid_policy(a,p) }
}
pub fn valid_need(n: Need) -> Bool {
  let v = n.valuation
  let a = n.authorization
  valid_family(n.family) && list.all([n.id,n.category,n.beneficiary_id,n.recipient_id,n.valuation_authority_id,n.authorization_authority_id,v.evidence,a.evidence,a.valuation_evidence],valid_id) &&
  list.all([n.recipient_key,n.valuation_authority_key,n.authorization_authority_key,n.owner],owner_ok) && positive64(n.deposit) && quanta(n.paid) &&
  positive64(v.version) && positive64(a.version) && positive64(a.valuation_version) && quanta(v.amount) && quanta(a.limit) && valid_window(v.window) && valid_window(a.window)
}
pub const rate_token = "GF11B_RATE"
pub fn agreement_token(a: Agreement) -> ByteArray { named_token("GRANTFLOW/CORE11B/AGREEMENT/V1",a.id) }
pub fn need_token(n: Need) -> ByteArray { named_token("GRANTFLOW/CORE11B/NEED/V1",n.id) }
pub fn rate_output(r: Rate) -> Output { let raw: Data = r |> rate_datum state_output(r.family,r.family.financial_custody,rate_token,r.deposit,raw) }
// Los términos versionados se referencian; sólo los consumos se reescriben.
// El depósito de las condiciones es independiente del depósito contable.
pub type CategoryTerms { id: ByteArray, limit: Int }
pub type RelationTerms { id: ByteArray, category: ByteArray, limit: Int }
pub type AgreementConditions {
  id: ByteArray,
  funder_id: ByteArray,
  funder_key: ByteArray,
  version: Int,
  evidence: ByteArray,
  window: TimeWindow,
  limit: Int,
  categories: List<CategoryTerms>,
  needs: List<RelationTerms>,
  rules: List<Rule>,
  revision_policy: Option<RevisionPolicy>,
}
pub type AgreementConditionsState { terms: AgreementConditions, owner: ByteArray, deposit: Int }
pub type AgreementAccounting {
  id: ByteArray,
  version: Int,
  conditions_hash: ByteArray,
  spent: Int,
  category_spent: List<Int>,
  relation_spent: List<Int>,
  owner: ByteArray,
  deposit: Int,
}
pub type NeedConditions {
  id: ByteArray,
  category: ByteArray,
  beneficiary_id: ByteArray,
  recipient_id: ByteArray,
  recipient_key: ByteArray,
  valuation_authority_id: ByteArray,
  valuation_authority_key: ByteArray,
  authorization_authority_id: ByteArray,
  authorization_authority_key: ByteArray,
  coverage: CoverageMode,
  valuation: Valuation,
  authorization: Authorization,
}
pub type NeedConditionsState { terms: NeedConditions, owner: ByteArray, deposit: Int }
pub type NeedAccounting {
  id: ByteArray,
  valuation_version: Int,
  authorization_version: Int,
  conditions_hash: ByteArray,
  paid: Int,
  owner: ByteArray,
  deposit: Int,
}
pub fn agreement_conditions(a: Agreement) -> AgreementConditions {
  AgreementConditions { id:a.id,funder_id:a.funder_id,funder_key:a.funder_key,version:a.version,evidence:a.evidence,window:a.window,limit:a.limit,categories:list.map(a.categories,fn(c) { CategoryTerms { id:c.id,limit:c.limit } }),needs:list.map(a.needs,fn(n) { RelationTerms { id:n.id,category:n.category,limit:n.limit } }),rules:a.rules,revision_policy:a.revision_policy }
}
pub fn need_conditions(n: Need) -> NeedConditions {
  NeedConditions { id:n.id,category:n.category,beneficiary_id:n.beneficiary_id,recipient_id:n.recipient_id,recipient_key:n.recipient_key,valuation_authority_id:n.valuation_authority_id,valuation_authority_key:n.valuation_authority_key,authorization_authority_id:n.authorization_authority_id,authorization_authority_key:n.authorization_authority_key,coverage:n.coverage,valuation:n.valuation,authorization:n.authorization }
}
pub fn agreement_conditions_hash(t: AgreementConditions) -> ByteArray { t |> cbor.serialise |> blake2b_256 }
pub fn need_conditions_hash(t: NeedConditions) -> ByteArray { t |> cbor.serialise |> blake2b_256 }
pub fn agreement_accounting(a: Agreement) -> AgreementAccounting {
  AgreementAccounting { id:a.id,version:a.version,conditions_hash:agreement_conditions_hash(agreement_conditions(a)),spent:a.spent,category_spent:list.map(a.categories,fn(c) { c.spent }),relation_spent:list.map(a.needs,fn(n) { n.spent }),owner:a.owner,deposit:a.deposit }
}
pub fn need_accounting(n: Need) -> NeedAccounting {
  NeedAccounting { id:n.id,valuation_version:n.valuation.version,authorization_version:n.authorization.version,conditions_hash:need_conditions_hash(need_conditions(n)),paid:n.paid,owner:n.owner,deposit:n.deposit }
}
pub fn agreement_conditions_token(id: ByteArray) -> ByteArray { named_token("GRANTFLOW/CORE11B/AGREEMENT-CONDITIONS/V1",id) }
pub fn need_conditions_token(id: ByteArray) -> ByteArray { named_token("GRANTFLOW/CORE11B/NEED-CONDITIONS/V1",id) }
pub fn agreement_account_output(f: Family,a: AgreementAccounting) -> Output {
  let raw: Data = a
  state_output(f,f.financial_custody,named_token("GRANTFLOW/CORE11B/AGREEMENT/V1",a.id),a.deposit,raw)
}
pub fn need_account_output(f: Family,n: NeedAccounting) -> Output {
  let raw: Data = n
  state_output(f,f.financial_custody,named_token("GRANTFLOW/CORE11B/NEED/V1",n.id),n.deposit,raw)
}
pub fn agreement_conditions_state_output(f: Family,s: AgreementConditionsState) -> Output {
  let raw: Data = s
  state_output(f,f.financial_custody,agreement_conditions_token(s.terms.id),s.deposit,raw)
}
pub fn need_conditions_state_output(f: Family,s: NeedConditionsState) -> Output {
  let raw: Data = s
  state_output(f,f.financial_custody,need_conditions_token(s.terms.id),s.deposit,raw)
}
pub fn agreement_conditions_output(a: Agreement,owner: ByteArray,deposit: Int) -> Output {
  agreement_conditions_state_output(a.family,AgreementConditionsState { terms:agreement_conditions(a),owner,deposit })
}
pub fn need_conditions_output(n: Need,owner: ByteArray,deposit: Int) -> Output {
  need_conditions_state_output(n.family,NeedConditionsState { terms:need_conditions(n),owner,deposit })
}
pub fn agreement_output(a: Agreement) -> Output { agreement_account_output(a.family,agreement_accounting(a)) }
pub fn need_output(n: Need) -> Output { need_account_output(n.family,need_accounting(n)) }
pub fn valid_agreement_account(a: AgreementAccounting) -> Bool {
  valid_id(a.id) && positive64(a.version) && length_of_bytearray(a.conditions_hash) == 32 && quanta(a.spent) && list.length(a.category_spent) <= 8192 && list.length(a.relation_spent) <= 8192 && list.all(a.category_spent,quanta) && list.all(a.relation_spent,quanta) && owner_ok(a.owner) && positive64(a.deposit)
}
pub fn valid_need_account(n: NeedAccounting) -> Bool {
  valid_id(n.id) && positive64(n.valuation_version) && positive64(n.authorization_version) && length_of_bytearray(n.conditions_hash) == 32 && quanta(n.paid) && owner_ok(n.owner) && positive64(n.deposit)
}
fn category_rows(ts: List<CategoryTerms>,cs: List<Int>) -> List<LimitRow> {
  when (ts,cs) is {
    ([],[]) -> []
    ([t,..rest],[c,..tail]) -> [LimitRow { id:t.id,limit:t.limit,spent:c },..category_rows(rest,tail)]
    _ -> fail
  }
}
fn relation_rows(ts: List<RelationTerms>,cs: List<Int>) -> List<RelationRow> {
  when (ts,cs) is {
    ([],[]) -> []
    ([t,..rest],[c,..tail]) -> [RelationRow { id:t.id,category:t.category,limit:t.limit,spent:c },..relation_rows(rest,tail)]
    _ -> fail
  }
}
// La coincidencia de versión e identidad no basta: el hash vincula TODOS
// los términos, incluido orden de filas. Los estados históricos no autorizan.
pub fn read_agreement(f: Family,account: Output,conditions: Output) -> Agreement {
  expect InlineDatum(raw) = account.datum
  expect a: AgreementAccounting = raw
  expect InlineDatum(traw) = conditions.datum
  expect s: AgreementConditionsState = traw
  let t = s.terms
  expect True = valid_agreement_account(a) && owner_ok(s.owner) && positive64(s.deposit) && a.id == t.id && a.version == t.version && a.conditions_hash == agreement_conditions_hash(t) && account == agreement_account_output(f,a) && conditions == agreement_conditions_state_output(f,s)
  let result = Agreement { family:f,id:t.id,funder_id:t.funder_id,funder_key:t.funder_key,version:t.version,evidence:t.evidence,window:t.window,limit:t.limit,spent:a.spent,categories:category_rows(t.categories,a.category_spent),needs:relation_rows(t.needs,a.relation_spent),rules:t.rules,revision_policy:t.revision_policy,owner:a.owner,deposit:a.deposit }
  expect True = valid_agreement(result)
  result
}
pub fn read_need(f: Family,account: Output,conditions: Output) -> Need {
  expect InlineDatum(raw) = account.datum
  expect n: NeedAccounting = raw
  expect InlineDatum(traw) = conditions.datum
  expect s: NeedConditionsState = traw
  let t = s.terms
  expect True = valid_need_account(n) && owner_ok(s.owner) && positive64(s.deposit) && n.id == t.id && n.valuation_version == t.valuation.version && n.authorization_version == t.authorization.version && n.conditions_hash == need_conditions_hash(t) && account == need_account_output(f,n) && conditions == need_conditions_state_output(f,s)
  let result = Need { family:f,id:t.id,category:t.category,beneficiary_id:t.beneficiary_id,recipient_id:t.recipient_id,recipient_key:t.recipient_key,valuation_authority_id:t.valuation_authority_id,valuation_authority_key:t.valuation_authority_key,authorization_authority_id:t.authorization_authority_id,authorization_authority_key:t.authorization_authority_key,coverage:t.coverage,valuation:t.valuation,authorization:t.authorization,paid:n.paid,owner:n.owner,deposit:n.deposit }
  expect True = valid_need(result)
  result
}
// Reglas de máximo: intersección con tope absoluto; fuera de ventana, cero.
// Obligación de aporte no se convierte en capital ni en autorización de gasto.
pub fn effective_limit(a: Agreement,scope: RuleScope,id: ByteArray,limit: Int,w: TimeWindow) -> Int {
  list.foldl(a.rules,limit,fn(r,cap) {
    if r.effect == AuthorizationMaximum && r.scope == scope && r.target == id {
      expect Some(amount) = rule_amount(r)
      let allowed = if within_window(w,r.window) { amount } else { 0 }
      if allowed < cap { allowed } else { cap }
    } else { cap }
  })
}
pub type Charge { need: ByteArray, category: ByteArray, amount: Int }
fn total(xs: List<Charge>) -> Int { list.foldl(xs,0,fn(x,n) { n+x.amount }) }
fn update_categories(a: Agreement,rows: List<LimitRow>,charges: List<Charge>,w: TimeWindow) -> List<LimitRow> {
  list.map(rows,fn(row) {
    let delta = total(list.filter(charges,fn(c) { c.category == row.id }))
    if delta == 0 { row } else {
      expect Some(spent) = debit_budget(effective_limit(a,CategoryScope,row.id,row.limit,w),row.spent,delta)
      LimitRow { ..row,spent }
    }
  })
}
fn update_relations(a: Agreement,rows: List<RelationRow>,charges: List<Charge>,w: TimeWindow) -> List<RelationRow> {
  list.map(rows,fn(row) {
    let delta = total(list.filter(charges,fn(c) { c.need == row.id }))
    if delta == 0 { row } else {
      expect Some(spent) = debit_budget(effective_limit(a,NeedScope,row.id,row.limit,w),row.spent,delta)
      RelationRow { ..row,spent }
    }
  })
}
pub fn charge_agreement(a: Agreement,charges: List<Charge>,w: TimeWindow) -> Agreement {
  expect True = charges != [] && within_window(w,a.window) && list.all(charges,fn(c) {
    pos(c.amount) && list.any(a.needs,fn(n) { n.id == c.need && n.category == c.category }) && list.any(a.categories,fn(x) { x.id == c.category })
  })
  expect Some(spent) = debit_budget(effective_limit(a,AgreementScope,a.id,a.limit,w),a.spent,total(charges))
  Agreement { ..a,spent,categories:update_categories(a,a.categories,charges,w),needs:update_relations(a,a.needs,charges,w) }
}
pub fn credit_need(n: Need,delta: Int,w: TimeWindow) -> Need {
  let v = n.valuation
  let a = n.authorization
  expect True = within_window(w,v.window) && within_window(w,a.window) && a.valuation_version == v.version && a.valuation_evidence == v.evidence
  expect Some(paid) = debit_budget(v.amount,n.paid,delta)
  expect Some(_) = debit_budget(a.limit,n.paid,delta)
  expect True = n.coverage != FullRequired || paid == v.amount
  Need { ..n,paid }
}
// Vínculo económico estable: no incorpora depósitos ni acumuladores físicos.
pub fn agreement_terms(a: Agreement) -> Agreement { Agreement { ..a,spent:0,categories:list.map(a.categories,fn(c) { LimitRow { ..c,spent:0 } }),needs:list.map(a.needs,fn(n) { RelationRow { ..n,spent:0 } }),deposit:0 } }
pub fn need_terms(n: Need) -> Need { Need { ..n,paid:0,deposit:0 } }
pub fn rate_terms(r: Rate) -> Rate { Rate { ..r,deposit:0 } }
