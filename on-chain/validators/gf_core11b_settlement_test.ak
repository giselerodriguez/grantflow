// Fixture multiparte con principal 5, reconocimiento 30; IO de S completo.
// No simula fase 1, ni autentica la génesis de los estados sintéticos.
use aiken/builtin.{less_than_bytearray, cons_bytearray, length_of_bytearray}
use aiken/cbor
use aiken/collection/list
use aiken/collection/pairs
use grantflow/core11b_auth.{FamilyPins, ActionEnvelope, validate_policy, validate_custody}
use aiken/interval.{Interval, IntervalBound, Finite}
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum, Mint, Spend, Withdraw, placeholder}
use grantflow/core11b_state.{Scope, Family, Root, Capital, CapitalControl, OrderCapacity, CommitmentIds, OrderIds, EvidenceIds, identity_key, root_output, capital_output, lane_output, control_output, root_token, control_token, lane_token}
use grantflow/core11b_registry.{IdentityNode, NewIdentity, insertion, node_output, node_token}
use grantflow/core11b_evidence.{EvidencePage, EvidenceGap, PageDeposit, page_output, page_token}
use grantflow/core11b_genesis.{GenesisAgreement, GenesisNeed, GenesisDefinition, GenesisPlan, MintGenesis, ExecuteGenesis, genesis_tag, genesis_hash, definition_hash, validate_genesis}
use grantflow/core11b_financial.{Rate, Agreement, Need, Rule, LimitRow, RelationRow, AgreementScope, CategoryScope, Fixed, Percentage, ContributionObligation, AuthorizationMaximum, Valuation, Authorization, rate_output, agreement_output, need_output, agreement_conditions_output, need_conditions_output, rule_amount, rate_datum, rate_token, agreement_accounting, agreement_conditions, need_accounting, need_conditions, AgreementConditionsState, NeedConditionsState, agreement_token, need_token, agreement_conditions_token, need_conditions_token}
use grantflow/core11b_settlement.{Position, Line, Consent, Gap, Supplement, OrderPlan, intent_hash, payment_output, validate_settlement}
use grantflow/core11b_order_link.{OrderBinding, order_tag, RecordOrder, FollowOrder, ExecuteOrder, binding_hash, outputs_hash}
use grantflow/core11b_recovery.{cash, protected}
use grantflow/dual_time.{TimeWindow}
use grantflow/dual_valuation.{PartialAllowed, FullRequired}
use grantflow/types.{Open}

const policy = #"01010101010101010101010101010101010101010101010101010101"
const c_hash = #"02020202020202020202020202020202020202020202020202020202"
const f_hash = #"03030303030303030303030303030303030303030303030303030303"
const i_hash = #"04040404040404040404040404040404040404040404040404040404"
const k_hash = #"05050505050505050505050505050505050505050505050505050505"
const s_hash = #"06060606060606060606060606060606060606060606060606060606"
const payer = #"11111111111111111111111111111111111111111111111111111111"
const funder = #"33333333333333333333333333333333333333333333333333333333"
const authority = #"44444444444444444444444444444444444444444444444444444444"
const recipient = #"55555555555555555555555555555555555555555555555555555555"
const txid = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const deposit = 5000000
fn family() -> Family { Family { policy,capital_custody:c_hash,financial_custody:f_hash,issuance:i_hash,capital:k_hash,settlement:s_hash,scope:Scope { scenario:"core09c",project:"P-DUAL",unit:"ARS-quanta" } } }
fn window() -> TimeWindow { TimeWindow { valid_from:0,valid_until:100 } }
fn execution() -> TimeWindow { TimeWindow { valid_from:10,valid_until:11 } }
fn range() -> Interval { Interval { lower_bound:IntervalBound { bound_type:Finite(10),is_inclusive:True },upper_bound:IntervalBound { bound_type:Finite(11),is_inclusive:False } } }
fn ref(i: Int) -> OutputReference { OutputReference { transaction_id:txid,output_index:i } }
fn input(i: Int,o: Output) -> Input { Input { output_reference:ref(i),output:o } }
fn pos(i: Int) -> Position { Position { ref:ref(i),increase:0 } }
fn root() -> Root { Root { family:family(),phase:Open,window:window(),closing_keys:[authority],version:1,owner:payer,deposit } }
fn rate() -> Rate { Rate { family:family(),currency:"ARS",quantum:10,id:"rate",source:"source",authority_id:"rate-auth",authority_key:authority,evidence:"rate-v1",version:1,p:3,q:5,window:window(),owner:payer,deposit } }
fn capital(id: ByteArray) -> Capital { Capital { family:family(),id,agreement:"A",funder_id:"uni",refund_id:"refund",funder,refund_owner:authority,technical_id:"payer",technical_owner:payer,version:1,contributed:10,disbursed:0,refunded:0,balance:10,recognized:0,deposit,window:window() } }
fn rule() -> Rule { Rule { id:"cap",version:1,evidence:"rule-cap",scope:AgreementScope,target:"A",authority_id:"uni",base_id:"base",base_version:1,base_amount:100,formula:Percentage(3,10),effect:AuthorizationMaximum,window:window() } }
fn agreement(limit: Int) -> Agreement { Agreement { family:family(),id:"A",funder_id:"uni",funder_key:funder,version:1,evidence:"a-v1",window:window(),limit,spent:0,categories:[LimitRow { id:"cat",limit:100,spent:0 }],needs:[RelationRow { id:"N",category:"cat",limit:100,spent:0 }],rules:[rule(),Rule { ..rule(),id:"obligation",evidence:"rule-obligation",formula:Fixed(90),effect:ContributionObligation("condition",50,70,False) }],revision_policy:None,owner:payer,deposit } }
fn need(amount: Int,full: Bool) -> Need { Need { family:family(),id:"N",category:"cat",beneficiary_id:"uni",recipient_id:"recipient",recipient_key:recipient,valuation_authority_id:"val",valuation_authority_key:authority,authorization_authority_id:"auth",authorization_authority_key:authority,coverage:if full { FullRequired } else { PartialAllowed },valuation:Valuation { version:1,evidence:"v-v1",amount,window:window() },authorization:Authorization { version:1,evidence:"u-v1",valuation_version:1,valuation_evidence:"v-v1",limit:100,window:window() },paid:0,owner:payer,deposit } }
fn lane(n: Int,used: Int) -> OrderCapacity { OrderCapacity { family:family(),lane:n,used,evidence_left:32768-used,owner:payer,deposit } }
fn entry(id: ByteArray) -> NewIdentity { NewIdentity { id,owner:payer,deposit } }
fn line(id: ByteArray,amount: Int) -> Line { Line { commitment:id,need:"N",recipient:"recipient",amount,recognized:6*amount,commitment_version:1,agreement_version:1,agreement_evidence:"a-v1",valuation_version:1,valuation_evidence:"v-v1",authorization_version:1,authorization_evidence:"u-v1" } }
fn linked(b: OrderBinding,tx: Transaction) -> (OrderBinding,Transaction) {
  let b = OrderBinding { ..b,outputs_hash:outputs_hash(tx) }
  let m: Data = RecordOrder(order_tag,binding_hash(b))
  let s: Data = ExecuteOrder(b)
  let follow: Data = FollowOrder(order_tag,binding_hash(b))
  (b,Transaction { ..tx,redeemers:[Pair(Mint(policy),m),Pair(Withdraw(Script(s_hash)),s),..list.map(b.inputs,fn(r) { Pair(Spend(r),follow) })] })
}
fn fixture(a: Agreement,n: Need,l: Int,used: Int) -> (OrderBinding,Transaction) {
  let f = family()
  let c1 = capital("C1")
  let c2 = capital("C2")
  let lines = [line("C1",3),line("C2",2)]
  let h = intent_hash(root(),rate(),"O1",execution(),[c1,c2],[a],[n],lines)
  let o = IdentityNode { family:f,kind:OrderIds,id:None,next:None,owner:payer,deposit }
  let e = EvidencePage { lower:None,next:None,keys:[],owner:payer,deposit }
  let first = entry("consent-auth")
  let second = entry("consent-uni")
  let (first,second) = if less_than_bytearray(identity_key(f.scope,EvidenceIds,first.id),identity_key(f.scope,EvidenceIds,second.id)) { (first,second) } else { (second,first) }
  expect Some((o0,o1)) = insertion(o,entry("O1"),0)
  let e0 = EvidencePage { ..e,keys:list.map([first,second],fn(x) { identity_key(f.scope,EvidenceIds,x.id) }) }
  let p = OrderPlan { root:ref(0),rate:ref(1),lane:pos(2),overflow_lane:None,commitments:[pos(3),pos(4)],agreements:[pos(5)],agreement_conditions:[ref(10)],needs:[pos(6)],need_conditions:[ref(11)],gaps:[Gap { kind:OrderIds,predecessor:ref(7),entries:[entry("O1")],increase:0 }],evidence_gaps:[EvidenceGap { predecessor:ref(8),ids:[first.id,second.id],increase:0,splits:[] }],lines,rate_version:1,rate_evidence:"rate-v1",window:execution(),consents:[Consent { actor:"auth",evidence:"consent-auth",intent:h },Consent { actor:"uni",evidence:"consent-uni",intent:h }],supplements:[Supplement { recipient:"recipient",amount:1000000 }],payer }
  let plan: Data = p
  // Resultados independientes del sucesor de S. También admite el fixture extenso.
  let a_after = Agreement { ..a,spent:a.spent+30,categories:list.map(a.categories,fn(cat) { if cat.id == "cat" { LimitRow { ..cat,spent:cat.spent+30 } } else { cat } }),needs:list.map(a.needs,fn(rel) { if rel.id == "N" { RelationRow { ..rel,spent:rel.spent+30 } } else { rel } }) }
  let outs = [lane_output(OrderCapacity { ..lane(l,used),used:used+1,evidence_left:32768-used-2 }),capital_output(Capital { ..c1,version:2,disbursed:3,balance:7,recognized:18 }),capital_output(Capital { ..c2,version:2,disbursed:2,balance:8,recognized:12 }),agreement_output(a_after),need_output(Need { ..n,paid:n.paid+30 }),node_output(o0),node_output(o1),page_output(f,e0),payment_output(f,"O1",h,"recipient",recipient,5,1000000),cash(payer,13000000)]
  let t = Transaction { ..placeholder,inputs:[input(2,lane_output(lane(l,used))),input(3,capital_output(c1)),input(4,capital_output(c2)),input(5,agreement_output(a)),input(6,need_output(n)),input(7,node_output(o)),input(8,page_output(f,e)),input(9,cash(payer,20000000))],reference_inputs:[input(0,root_output(root())),input(1,rate_output(rate())),input(10,agreement_conditions_output(a,payer,deposit)),input(11,need_conditions_output(n,payer,deposit))],outputs:outs,mint:assets.from_asset(policy,node_token(o1),1),fee:1000000,extra_signatories:[payer,authority,funder],withdrawals:[Pair(Script(s_hash),0)],validity_range:range() }
  let b = OrderBinding { family:f,order_id:"O1",intent_hash:h,inputs:[ref(2),ref(3),ref(4),ref(5),ref(6),ref(7),ref(8)],references:[ref(0),ref(1),ref(10),ref(11)],outputs_hash:outputs_hash(t),plan }
  linked(b,t)
}
fn run(b: OrderBinding,t: Transaction) -> Bool { validate_settlement(b,t) }
test atomic_two_commitments_one_need() { let (b,t) = fixture(agreement(100),need(30,True),0,0) run(b,t) }
test lane_alternative_same_intent() { let (b1,t1) = fixture(agreement(100),need(30,True),0,0) let (b2,t2) = fixture(agreement(100),need(30,True),1,0) b1.intent_hash == b2.intent_hash && run(b1,t1) && run(b2,t2) }
test aggregate_absolute_limit_rejects() fail { let (b,t) = fixture(agreement(29),need(30,True),0,0) expect True = run(b,t) }
test aggregate_rule_limit_rejects() fail { let a = agreement(100) expect [r,ob] = a.rules let (b,t) = fixture(Agreement { ..a,rules:[Rule { ..r,formula:Fixed(29) },ob] },need(30,True),0,0) expect True = run(b,t) }
test full_required_residual_rejects() fail { let (b,t) = fixture(agreement(100),need(31,True),0,0) expect True = run(b,t) }
test missing_authority_signature_rejects() fail { let (b,t) = fixture(agreement(100),need(30,True),0,0) expect True = run(b,Transaction { ..t,extra_signatories:[payer,funder] }) }
test extra_mint_even_with_correct_binding_rejects() fail { let (b,t) = fixture(agreement(100),need(30,True),0,0) expect True = run(b,Transaction { ..t,mint:assets.add(t.mint,policy,"EXTRA",1) }) }
test changed_outputs_with_rebound_hash_rejects() fail { let (b,t) = fixture(agreement(100),need(30,True),0,0) let (b,t) = linked(b,Transaction { ..t,outputs:[cash(payer,1),..t.outputs] }) expect True = run(b,t) }
test extra_protected_input_rejects() fail { let (b,t) = fixture(agreement(100),need(30,True),0,0) let (b,t) = linked(OrderBinding { ..b,inputs:[ref(11),..b.inputs] },Transaction { ..t,inputs:[input(11,lane_output(lane(1,0))),..t.inputs] }) expect True = run(b,t) }
test bad_conversion_rejects() fail { let (b,t) = fixture(agreement(100),need(30,True),0,0) expect p: OrderPlan = b.plan expect [l,..rest] = p.lines let raw: Data = OrderPlan { ..p,lines:[Line { ..l,recognized:19 },..rest] } let (b,t) = linked(OrderBinding { ..b,plan:raw },t) expect True = run(b,t) }
test expired_maximum_rejects() fail { let a = agreement(100) expect [r,ob] = a.rules let (b,t) = fixture(Agreement { ..a,rules:[Rule { ..r,window:TimeWindow { valid_from:0,valid_until:10 } },ob] },need(30,True),0,0) expect True = run(b,t) }
test saturated_lane_rejects() fail { let (b,t) = fixture(agreement(100),need(30,True),0,2048) expect True = run(b,t) }
test obligation_formula_is_not_authorization() { let r = Rule { ..rule(),base_amount:101,formula:Percentage(1,2),effect:ContributionObligation("condition",50,70,True) } rule_amount(r) == Some(51) && rule_amount(rule()) == Some(30) }

// Sampler determinista: el generador construye el mismo fixture que el caso
// positivo, fuera de la ejecución medida del benchmark. No añade dependencias.
// Mide S (sin wrapper del handler, P, seguidores ni fase 1), no una transacción.
fn sample_isolated_settlement(_size: Int) -> Fuzzer<(OrderBinding,Transaction)> {
  fn(seed) { Some((seed,fixture(agreement(100),need(30,True),0,0))) }
}
bench isolated_settlement(sample via sample_isolated_settlement) {
  let (b,t) = sample
  expect True = run(b,t)
}

// Matriz dirigida. Los tamaños de sampler 0/1 no cambian el fixture.
// 1,4,8,16 líneas: estados y autoridades distintos por línea. El caso de dos
// líneas conserva EXACTAMENTE los estados, los importes y el orden de outputs
// históricos, modificando sólo la codificación de RecordMint.
const zero27 = #"000000000000000000000000000000000000000000000000000000"
fn tag(i: Int,suffix: ByteArray) -> ByteArray { cons_bytearray(65+i,suffix) }
fn actor_key(i: Int,offset: Int) -> ByteArray { cons_bytearray(offset+i,zero27) }
fn wide_capital(i: Int) -> Capital {
  Capital { ..capital(tag(i,"-C")),agreement:tag(i,"-A"),funder_id:tag(i,"-funder"),funder:actor_key(i,32) }
}
fn wide_agreement(i: Int) -> Agreement {
  let a = agreement(100)
  let id = tag(i,"-A")
  let funder_id = tag(i,"-funder")
  Agreement { ..a,id,funder_id,funder_key:actor_key(i,32),evidence:tag(i,"-agreement-v1"),needs:[RelationRow { id:tag(i,"-N"),category:"cat",limit:100,spent:0 }],rules:[Rule { ..rule(),id:tag(i,"-rule"),evidence:tag(i,"-rule-v1"),base_id:tag(i,"-base"),target:id,authority_id:funder_id }] }
}
fn wide_need(i: Int) -> Need {
  let n = need(12,True)
  Need { ..n,id:tag(i,"-N"),recipient_id:tag(i,"-recipient"),recipient_key:actor_key(i,96),authorization_authority_id:tag(i,"-auth"),authorization_authority_key:actor_key(i,64),valuation:Valuation { ..n.valuation,evidence:tag(i,"-valuation-v1") },authorization:Authorization { ..n.authorization,evidence:tag(i,"-authorization-v1"),valuation_evidence:tag(i,"-valuation-v1") } }
}
fn wide_line(i: Int) -> Line {
  let l = line(tag(i,"-C"),2)
  Line { ..l,need:tag(i,"-N"),recipient:tag(i,"-recipient"),agreement_evidence:tag(i,"-agreement-v1"),valuation_evidence:tag(i,"-valuation-v1"),authorization_evidence:tag(i,"-authorization-v1") }
}
fn wide_consents(is_: List<Int>,h: ByteArray) -> List<Consent> {
  list.flat_map(is_,fn(i) {
    [Consent { actor:tag(i,"-auth"),evidence:tag(i,"-consent-auth"),intent:h },Consent { actor:tag(i,"-funder"),evidence:tag(i,"-consent-funder"),intent:h }]
  })
}
fn sorted_insert(f: Family,e: NewIdentity,xs: List<NewIdentity>) -> List<NewIdentity> {
  when xs is {
    [] -> [e]
    [x,..rest] -> if less_than_bytearray(identity_key(f.scope,EvidenceIds,e.id),identity_key(f.scope,EvidenceIds,x.id)) { [e,..xs] } else { [x,..sorted_insert(f,e,rest)] }
  }
}
// Oráculo de forma de nodos: no llama al predicado de inserción de producción.
fn expected_chain(before: IdentityNode,es: List<NewIdentity>) -> List<IdentityNode> {
  when es is {
    [] -> [before]
    [e,..rest] -> {
      let next = identity_key(before.family.scope,before.kind,e.id)
      let first = IdentityNode { ..before,next:Some(next) }
      let node = IdentityNode { ..before,id:Some(e.id),owner:e.owner,deposit:e.deposit }
      [first,..expected_chain(node,rest)]
    }
  }
}
fn wide_fixture(count: Int) -> (OrderBinding,Transaction) {
  let f = family()
  let is_ = list.range(0,count-1)
  let cs = list.map(is_,wide_capital)
  let ags = list.map(is_,wide_agreement)
  let ns = list.map(is_,wide_need)
  let lines = list.map(is_,wide_line)
  let h = intent_hash(root(),rate(),"O1",execution(),cs,ags,ns,lines)
  let consents = wide_consents(is_,h)
  let es = list.foldl(list.map(consents,fn(c) { entry(c.evidence) }),[],fn(e: NewIdentity,acc: List<NewIdentity>) { sorted_insert(f,e,acc) })
  let o = IdentityNode { family:f,kind:OrderIds,id:None,next:None,owner:payer,deposit }
  let e = EvidencePage { lower:None,next:None,keys:[],owner:payer,deposit }
  let onodes = expected_chain(o,[entry("O1")])
  let keys = list.map(es,fn(x) { identity_key(f.scope,EvidenceIds,x.id) })
  let (first,tail) = list.span(keys,16)
  let pages = when tail is {
    [] -> [EvidencePage { ..e,keys:first }]
    [lo,.._] -> [EvidencePage { ..e,keys:first,next:Some(lo) },EvidencePage { ..e,lower:Some(lo),keys:tail }]
  }
  expect [_,..omint] = onodes
  expect [_,..emint] = pages
  let splits = list.map(emint,fn(_) { PageDeposit { owner:payer,deposit } })
  let base = 3+3*count
  let cp = list.map(is_,fn(i) { pos(3+i) })
  let ap = list.map(is_,fn(i) { pos(3+count+i) })
  let np = list.map(is_,fn(i) { pos(3+2*count+i) })
  let gaps = [Gap { kind:OrderIds,predecessor:ref(base),entries:[entry("O1")],increase:0 }]
  let evidence_gaps = [EvidenceGap { predecessor:ref(base+1),ids:list.map(es,fn(x) { x.id }),increase:0,splits }]
  let supplements = list.map(is_,fn(i) { Supplement { recipient:tag(i,"-recipient"),amount:1000000 } })
  let p = OrderPlan { root:ref(0),rate:ref(1),lane:pos(2),overflow_lane:None,commitments:cp,agreements:ap,agreement_conditions:list.map(is_,fn(i) { ref(base+3+i) }),needs:np,need_conditions:list.map(is_,fn(i) { ref(base+3+count+i) }),gaps,evidence_gaps,lines,rate_version:1,rate_evidence:"rate-v1",window:execution(),consents,supplements,payer }
  let plan: Data = p
  let ci = list.map(is_,fn(i) { input(3+i,capital_output(wide_capital(i))) })
  let ai = list.map(is_,fn(i) { input(3+count+i,agreement_output(wide_agreement(i))) })
  let ni = list.map(is_,fn(i) { input(3+2*count+i,need_output(wide_need(i))) })
  let ins = [input(2,lane_output(lane(0,0))),..list.concat(ci,list.concat(ai,list.concat(ni,[input(base,node_output(o)),input(base+1,page_output(f,e))])))]
  let co = list.map(cs,fn(c) { capital_output(Capital { ..c,version:2,disbursed:2,balance:8,recognized:12 }) })
  let ao = list.map(ags,fn(a) {
    expect [cat] = a.categories
    expect [rel] = a.needs
    agreement_output(Agreement { ..a,spent:12,categories:[LimitRow { ..cat,spent:12 }],needs:[RelationRow { ..rel,spent:12 }] })
  })
  let no = list.map(ns,fn(n) { need_output(Need { ..n,paid:12 }) })
  let po = list.map(ns,fn(n) { payment_output(f,"O1",h,n.recipient_id,n.recipient_key,2,1000000) })
  let outs = [lane_output(OrderCapacity { ..lane(0,0),used:1,evidence_left:32768-2*count }),..list.concat(co,list.concat(ao,list.concat(no,list.concat(list.concat(list.map(onodes,node_output),list.map(pages,fn(p) { page_output(f,p) })),list.concat(po,[cash(payer,3000000)])))))]
  let minted = list.foldl(emint,list.foldl(omint,assets.zero,fn(n,m) { assets.add(m,policy,node_token(n),1) }),fn(p,m) { assets.add(m,policy,page_token(p),1) })
  let external = (1+list.length(emint))*deposit+count*1000000+4000000
  let term_refs = list.concat(list.map(is_,fn(i) { input(base+3+i,agreement_conditions_output(wide_agreement(i),payer,deposit)) }),list.map(is_,fn(i) { input(base+3+count+i,need_conditions_output(wide_need(i),payer,deposit)) }))
  let t = Transaction { ..placeholder,inputs:list.concat(ins,[input(base+2,cash(payer,external))]),reference_inputs:[input(0,root_output(root())),input(1,rate_output(rate())),..term_refs],outputs:outs,mint:minted,fee:1000000,extra_signatories:[payer,..list.concat(list.map(cs,fn(c) { c.funder }),list.map(ns,fn(n) { n.authorization_authority_key }))],withdrawals:[Pair(Script(s_hash),0)],validity_range:range() }
  let b = OrderBinding { family:f,order_id:"O1",intent_hash:h,inputs:list.map(ins,fn(i) { i.output_reference }),references:list.map(t.reference_inputs,fn(i) { i.output_reference }),outputs_hash:outputs_hash(t),plan }
  linked(b,t)
}
// Eje independiente de estado: 2 líneas, 17 categorías, 17 relaciones,
// 18 reglas (incluidas las 2 originales). Se preservan los acumulados ajenos.
fn extensive_agreement() -> Agreement {
  let a = agreement(100)
  let is_ = list.range(0,15)
  let cats = list.map(is_,fn(i) { LimitRow { id:tag(i,"-cat"),limit:100,spent:0 } })
  let rels = list.map(is_,fn(i) { RelationRow { id:cons_bytearray(97+i,"-need"),category:tag(i,"-cat"),limit:100,spent:0 } })
  let rules = list.map(is_,fn(i) { Rule { ..rule(),id:tag(i,"-rule"),evidence:tag(i,"-rule-v1"),scope:CategoryScope,target:tag(i,"-cat") } })
  Agreement { ..a,categories:list.concat(cats,a.categories),needs:list.concat(a.needs,rels),rules:list.concat(rules,a.rules) }
}
fn extensive_fixture() -> (OrderBinding,Transaction) { fixture(extensive_agreement(),need(30,True),0,0) }
fn sample_one(_size: Int) -> Fuzzer<(OrderBinding,Transaction)> { fn(seed) { Some((seed,wide_fixture(1))) } }
fn sample_four(_size: Int) -> Fuzzer<(OrderBinding,Transaction)> { fn(seed) { Some((seed,wide_fixture(4))) } }
fn sample_eight(_size: Int) -> Fuzzer<(OrderBinding,Transaction)> { fn(seed) { Some((seed,wide_fixture(8))) } }
fn sample_sixteen(_size: Int) -> Fuzzer<(OrderBinding,Transaction)> { fn(seed) { Some((seed,wide_fixture(16))) } }
fn sample_extensive(_size: Int) -> Fuzzer<(OrderBinding,Transaction)> { fn(seed) { Some((seed,extensive_fixture())) } }
bench isolated_one(sample via sample_one) { let (b,t) = sample expect True = run(b,t) }
bench isolated_four(sample via sample_four) { let (b,t) = sample expect True = run(b,t) }
bench isolated_eight(sample via sample_eight) { let (b,t) = sample expect True = run(b,t) }
bench isolated_sixteen(sample via sample_sixteen) { let (b,t) = sample expect True = run(b,t) }
bench isolated_extensive(sample via sample_extensive) { let (b,t) = sample expect True = run(b,t) }

// Estos tests observan tamaños de Data; NO son tamaños CBOR de una tx ledger.
// No se ejecutan dentro de los benchmarks aislados.
fn datum_bytes(o: Output) -> Int {
  when o.datum is { InlineDatum(raw) -> length_of_bytearray(cbor.serialise(raw)) _ -> 0 }
}
fn observe_sizes(b: OrderBinding,t: Transaction) -> Bool {
  expect p: OrderPlan = b.plan
  let redeemers = list.foldl(t.redeemers,0,fn(pair,n) { let Pair(_,raw) = pair n+length_of_bytearray(cbor.serialise(raw)) })
  let in_datums = list.foldl(list.concat(t.inputs,t.reference_inputs),0,fn(i,n) { n+datum_bytes(i.output) })
  let out_datums = list.foldl(t.outputs,0,fn(o,n) { n+datum_bytes(o) })
  let old_mint: Data = ExecuteOrder(b)
  // RecordOrder anterior y ExecuteOrder tienen el mismo constructor físico 0.
  let old_full = length_of_bytearray(cbor.serialise(old_mint))
  let compact: Data = RecordOrder(order_tag,binding_hash(b))
  let compact_bytes = length_of_bytearray(cbor.serialise(compact))
  trace @"GF11B_SIZE": list.length(p.lines),list.length(p.agreements),list.length(t.inputs),list.length(t.outputs),list.length(t.redeemers),redeemers,in_datums,out_datums,old_full,compact_bytes
  old_full > compact_bytes && redeemers > 0 && in_datums > 0 && out_datums > 0
}
test size_one() { let (b,t) = wide_fixture(1) observe_sizes(b,t) }
test size_two() { let (b,t) = fixture(agreement(100),need(30,True),0,0) observe_sizes(b,t) }
test size_four() { let (b,t) = wide_fixture(4) observe_sizes(b,t) }
test size_eight() { let (b,t) = wide_fixture(8) observe_sizes(b,t) }
test size_sixteen() { let (b,t) = wide_fixture(16) observe_sizes(b,t) }
test size_extensive() { let (b,t) = extensive_fixture() observe_sizes(b,t) }
// Adversariales nuevos: el atacante vuelve a enlazar la transacción alterada.
test perf_reject_noncanonical_outputs() fail {
  let (b,t) = fixture(agreement(100),need(30,True),0,0)
  let (b,t) = linked(b,Transaction { ..t,outputs:list.reverse(t.outputs) })
  expect True = run(b,t)
}
test perf_reject_duplicate_output_rebound() fail {
  let (b,t) = fixture(agreement(100),need(30,True),0,0)
  expect [first,_,..tail] = t.outputs
  let (b,t) = linked(b,Transaction { ..t,outputs:[first,first,..tail] })
  expect True = run(b,t)
}
test perf_reject_registry_mint_absent() fail {
  let (b,t) = fixture(agreement(100),need(30,True),0,0)
  expect True = run(b,Transaction { ..t,mint:assets.zero })
}

// Mutaciones del contenido, no sólo de la referencia física. Se vuelve a
// enlazar el binding; debe fallar la correspondencia con la contabilidad.
test structural_reject_stale_agreement_conditions() fail {
  let a = agreement(100)
  let current = Agreement { ..a,version:2,evidence:"a-v2" }
  let (b,t) = fixture(a,need(30,True),0,0)
  let ins = list.map(t.inputs,fn(i) { if i.output_reference == ref(5) { input(5,agreement_output(current)) } else { i } })
  let (b,t) = linked(b,Transaction { ..t,inputs:ins })
  expect True = run(b,t)
}
test structural_reject_same_version_changed_terms() fail {
  let a = agreement(100)
  let (b,t) = fixture(a,need(30,True),0,0)
  let rs = list.map(t.reference_inputs,fn(i) { if i.output_reference == ref(10) { input(10,agreement_conditions_output(Agreement { ..a,limit:200 },payer,deposit)) } else { i } })
  let (b,t) = linked(b,Transaction { ..t,reference_inputs:rs })
  expect True = run(b,t)
}
test structural_reject_stale_need_conditions() fail {
  let n = need(30,True)
  let current = Need { ..n,valuation:Valuation { ..n.valuation,version:2,evidence:"v-v2" },authorization:Authorization { ..n.authorization,version:2,evidence:"u-v2",valuation_version:2,valuation_evidence:"v-v2" } }
  let (b,t) = fixture(agreement(100),n,0,0)
  let ins = list.map(t.inputs,fn(i) { if i.output_reference == ref(6) { input(6,need_output(current)) } else { i } })
  let (b,t) = linked(b,Transaction { ..t,inputs:ins })
  expect True = run(b,t)
}
test structural_reject_conditions_of_foreign_policy() fail {
  let a = agreement(100)
  let f = family()
  let foreign = Agreement { ..a,family:Family { ..f,policy:#"07070707070707070707070707070707070707070707070707070707" } }
  let (b,t) = fixture(a,need(30,True),0,0)
  let rs = list.map(t.reference_inputs,fn(i) { if i.output_reference == ref(10) { input(10,agreement_conditions_output(foreign,payer,deposit)) } else { i } })
  let (b,t) = linked(b,Transaction { ..t,reference_inputs:rs })
  expect True = run(b,t)
}

fn pins() -> FamilyPins { FamilyPins { capital_custody:c_hash,financial_custody:f_hash,issuance:i_hash,capital:k_hash,settlement:s_hash } }
fn follower(i: Input,t: Transaction) -> Bool {
  expect InlineDatum(raw) = i.output.datum
  expect Some(rd) = pairs.get_first(t.redeemers,Spend(i.output_reference))
  expect action: ActionEnvelope = rd
  validate_custody(i.output.address.payment_credential == Script(c_hash),Some(raw),action,i.output_reference,t)
}
fn all_followers(t: Transaction) -> Bool {
  list.all(list.filter(t.inputs,fn(i) { protected(family(),i.output) }),fn(i) { follower(i,t) })
}
fn policy_purpose(t: Transaction) -> Bool {
  expect Some(raw) = pairs.get_first(t.redeemers,Mint(policy))
  expect action: ActionEnvelope = raw
  validate_policy(pins(),ref(99),txid,action,policy,t)
}

fn full_synthetic(b: OrderBinding,t: Transaction) -> Bool { run(b,t) && policy_purpose(t) && all_followers(t) }
test structural_settlement_all_purposes() { let (b,t) = fixture(agreement(100),need(30,True),0,0) full_synthetic(b,t) }
bench isolated_family_one(sample via sample_one) { let (b,t) = sample expect True = full_synthetic(b,t) }
bench isolated_family_two(sample via sample_isolated_settlement) { let (b,t) = sample expect True = full_synthetic(b,t) }

fn genesis_fixture() -> (GenesisPlan,Transaction) {
  let f = family()
  let a = agreement(100)
  let n = need(30,True)
  let d = PageDeposit { owner:payer,deposit }
  let ids = ["genesis-v1",rate().evidence,a.evidence,n.valuation.evidence,n.authorization.evidence,"rule-cap","rule-obligation"]
  let sorted = list.foldl(list.map(ids,entry),[],fn(e: NewIdentity,acc: List<NewIdentity>) { sorted_insert(f,e,acc) })
  let evidence_ids = list.map(sorted,fn(x) { x.id })
  let definition = GenesisDefinition { scope:f.scope,window:window(),opener_id:"opener",opener_key:authority,genesis_evidence:"genesis-v1",closing_keys:[authority],root_deposit:d,control_deposit:d,lane_a:d,lane_b:d,commitment_registry:d,order_registry:d,evidence_registry:d,evidence_splits:[],evidence_ids,rate:rate_datum(rate()),agreements:[GenesisAgreement { account:agreement_accounting(a),conditions:AgreementConditionsState { terms:agreement_conditions(a),owner:payer,deposit } }],needs:[GenesisNeed { account:need_accounting(n),conditions:NeedConditionsState { terms:need_conditions(n),owner:payer,deposit } }],payer }
  let p = GenesisPlan { family:f,seed:ref(0),definition }
  let ctrl = CapitalControl { family:f,live:0,created:0,incomes:0,owner:payer,deposit }
  let c = IdentityNode { family:f,kind:CommitmentIds,id:None,next:None,owner:payer,deposit }
  let o = IdentityNode { ..c,kind:OrderIds }
  let e = EvidencePage { lower:None,next:None,keys:list.map(evidence_ids,fn(id) { identity_key(f.scope,EvidenceIds,id) }),owner:payer,deposit }
  let names = [root_token,control_token,lane_token(0),lane_token(1),node_token(c),node_token(o),rate_token,agreement_token(a),agreement_conditions_token(a.id),need_token(n),need_conditions_token(n.id),page_token(e)]
  let mint = list.foldl(names,assets.zero,fn(name,m) { assets.add(m,policy,name,1) })
  let m: Data = MintGenesis(genesis_tag,genesis_hash(p))
  let i: Data = ExecuteGenesis(p)
  let t = Transaction { ..placeholder,inputs:[input(0,cash(payer,70000000))],outputs:[root_output(root()),control_output(ctrl),lane_output(lane(0,0)),lane_output(lane(1,0)),node_output(c),node_output(o),rate_output(rate()),agreement_output(a),agreement_conditions_output(a,payer,deposit),need_output(n),need_conditions_output(n,payer,deposit),page_output(f,e),cash(payer,9000000)],mint,fee:1000000,extra_signatories:[payer,authority],withdrawals:[Pair(Script(i_hash),0)],redeemers:[Pair(Mint(policy),m),Pair(Withdraw(Script(i_hash)),i)],validity_range:range() }
  (p,t)
}
fn genesis_p(p: GenesisPlan,t: Transaction,seed: OutputReference,h: ByteArray) -> Bool {
  expect Some(raw) = pairs.get_first(t.redeemers,Mint(policy))
  expect a: ActionEnvelope = raw
  validate_policy(pins(),seed,h,a,p.family.policy,t)
}
test structural_genesis_all_purposes() { let (p,t) = genesis_fixture() genesis_p(p,t,p.seed,definition_hash(p.definition)) && validate_genesis(p,t) }
test structural_genesis_wrong_seed() { let (p,t) = genesis_fixture() !genesis_p(p,t,ref(99),definition_hash(p.definition)) }
test structural_genesis_wrong_definition() { let (p,t) = genesis_fixture() !genesis_p(p,t,p.seed,txid) }
test structural_genesis_missing_issuance() fail { let (p,t) = genesis_fixture() expect True = genesis_p(p,Transaction { ..t,withdrawals:[] },p.seed,definition_hash(p.definition)) }
test structural_genesis_reject_extra_mint() fail { let (p,t) = genesis_fixture() expect True = validate_genesis(p,Transaction { ..t,mint:assets.add(t.mint,policy,"UNAUTHORIZED",1) }) }

test structural_policy_rejects_missing_root() fail {
  let (_,t) = fixture(agreement(100),need(30,True),0,0)
  expect True = policy_purpose(Transaction { ..t,reference_inputs:list.filter(t.reference_inputs,fn(i) { i.output_reference != ref(0) }) })
}
test structural_policy_rejects_alternative_specialist() fail {
  let (_,t) = fixture(agreement(100),need(30,True),0,0)
  expect True = policy_purpose(Transaction { ..t,withdrawals:[Pair(Script(k_hash),0)] })
}
bench isolated_policy_two(sample via sample_isolated_settlement) { let (_,t) = sample expect True = policy_purpose(t) }
bench isolated_capital_follower_two(sample via sample_isolated_settlement) { let (_,t) = sample expect Some(i) = list.find(t.inputs,fn(i) { i.output_reference == ref(3) }) expect True = follower(i,t) }
bench isolated_financial_follower_two(sample via sample_isolated_settlement) { let (_,t) = sample expect Some(i) = list.find(t.inputs,fn(i) { i.output_reference == ref(5) }) expect True = follower(i,t) }
