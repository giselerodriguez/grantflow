// S: composición transaccional Atomic. Requiere génesis e inducción de P/C/F.
// Plan completo sólo en S; P y seguidores llevan el digest de binding.
use aiken/builtin.{blake2b_256, less_than_bytearray}
use aiken/cbor
use aiken/collection/list
use cardano/address
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum}
use grantflow/core11b_state.{Family, Root, Capital, RegistryKind, OrderIds, valid_root, valid_capital, root_output, capital_output, valid_id, owner_ok, uint64, positive64, lane_output, lane_token, decode_capital}
use grantflow/core11b_financial.{Rate, Agreement, Need, Charge, valid_rate, read_agreement, read_need, rate_output, agreement_output, need_output, agreement_terms, need_terms, rate_terms, ordered_ids, charge_agreement, credit_need, decode_rate}
use grantflow/core11b_registry.{NewIdentity, IdentityNode, node_output, node_token, checked_gap, exact_state_names}
use grantflow/core11b_evidence.{EvidenceGap, EvidencePage, checked_evidence_gap, page_output, page_token}
use grantflow/core11b_capacity_io.{derive_order_lanes}
use grantflow/core11b_order_link.{OrderBinding, order_envelope}
use grantflow/core11b_recovery.{protected, cash}
use grantflow/dual_arithmetic.{derive_rate, recognize, add_quanta, max_quanta}
use grantflow/dual_time.{TimeWindow, ledger_window, within_window}
use grantflow/dual_split_identity.{key_funding}
use grantflow/dual_lifecycle_identity.{valid_lifecycle_seed}
use grantflow/types.{Open}

pub type Position { ref: OutputReference, increase: Int }
pub type Line {
  commitment: ByteArray,
  need: ByteArray,
  recipient: ByteArray,
  amount: Int,
  recognized: Int,
  commitment_version: Int,
  agreement_version: Int,
  agreement_evidence: ByteArray,
  valuation_version: Int,
  valuation_evidence: ByteArray,
  authorization_version: Int,
  authorization_evidence: ByteArray,
}
pub type Consent { actor: ByteArray, evidence: ByteArray, intent: ByteArray }
pub type Actor { id: ByteArray, key: ByteArray }
pub type Gap { kind: RegistryKind, predecessor: OutputReference, entries: List<NewIdentity>, increase: Int }
pub type Supplement { recipient: ByteArray, amount: Int }
pub type OrderPlan {
  root: OutputReference,
  rate: OutputReference,
  lane: Position,
  overflow_lane: Option<Position>,
  commitments: List<Position>,
  agreements: List<Position>,
  agreement_conditions: List<OutputReference>,
  needs: List<Position>,
  need_conditions: List<OutputReference>,
  gaps: List<Gap>,
  evidence_gaps: List<EvidenceGap>,
  lines: List<Line>,
  rate_version: Int,
  rate_evidence: ByteArray,
  window: TimeWindow,
  consents: List<Consent>,
  supplements: List<Supplement>,
  payer: ByteArray,
}
type Intent {
  domain: ByteArray,
  family: Family,
  project_window: TimeWindow,
  order_id: ByteArray,
  window: TimeWindow,
  rate: Rate,
  commitments: List<Capital>,
  agreements: List<Agreement>,
  needs: List<Need>,
  lines: List<Line>,
}
pub type Payment {
  domain: ByteArray,
  policy: ByteArray,
  order_id: ByteArray,
  intent: ByteArray,
  recipient: ByteArray,
  principal: Int,
  supplement: Int,
}
fn capital_terms(c: Capital) -> Capital {
  Capital { ..c,disbursed:0,refunded:0,balance:0,recognized:0,deposit:0 }
}
pub fn intent_hash(r: Root,rate: Rate,id: ByteArray,w: TimeWindow,cs: List<Capital>,ags: List<Agreement>,ns: List<Need>,lines: List<Line>) -> ByteArray {
  Intent { domain:"GRANTFLOW/CORE11B/INTENT/V1",family:r.family,project_window:r.window,order_id:id,window:w,rate:rate_terms(rate),commitments:list.map(cs,capital_terms),agreements:list.map(ags,agreement_terms),needs:list.map(ns,need_terms),lines } |> cbor.serialise |> blake2b_256
}
fn get_input(xs: List<Input>,ref: OutputReference) -> Input {
  expect Some(i) = list.find(xs,fn(x) { x.output_reference == ref })
  i
}
fn capital_at(f: Family,tx: Transaction,p: Position) -> Capital {
  let i = get_input(tx.inputs,p.ref)
  expect InlineDatum(raw) = i.output.datum
  let c = decode_capital(f,raw)
  expect True = valid_capital(c) && c.family == f && i.output == capital_output(c) && uint64(p.increase)
  c
}
fn agreements_at(f: Family,tx: Transaction,ps: List<Position>,rs: List<OutputReference>) -> List<Agreement> {
  when (ps,rs) is {
    ([],[]) -> []
    ([p,..rest],[r,..tail]) -> {
      expect True = uint64(p.increase)
      let a = read_agreement(f,get_input(tx.inputs,p.ref).output,get_input(tx.reference_inputs,r).output)
      [a,..agreements_at(f,tx,rest,tail)]
    }
    _ -> fail
  }
}
fn needs_at(f: Family,tx: Transaction,ps: List<Position>,rs: List<OutputReference>) -> List<Need> {
  when (ps,rs) is {
    ([],[]) -> []
    ([p,..rest],[r,..tail]) -> {
      expect True = uint64(p.increase)
      let n = read_need(f,get_input(tx.inputs,p.ref).output,get_input(tx.reference_inputs,r).output)
      [n,..needs_at(f,tx,rest,tail)]
    }
    _ -> fail
  }
}
fn find_capital(xs: List<Capital>,id: ByteArray) -> Capital { expect Some(x) = list.find(xs,fn(c) { c.id == id }) x }
fn find_agreement(xs: List<Agreement>,id: ByteArray) -> Agreement { expect Some(x) = list.find(xs,fn(c) { c.id == id }) x }
fn find_need(xs: List<Need>,id: ByteArray) -> Need { expect Some(x) = list.find(xs,fn(c) { c.id == id }) x }
fn ordered_lines(xs: List<Line>) -> Bool {
  when xs is {
    [] -> True
    [_] -> True
    [x,y,..rest] -> (less_than_bytearray(x.commitment,y.commitment) || (x.commitment == y.commitment && less_than_bytearray(x.need,y.need))) && ordered_lines([y,..rest])
  }
}
// Proyección mínima de una línea después de resolver sus tres estados.
// No copia datums extensos ni modifica el digest económico.
type ResolvedLine {
  commitment: ByteArray,
  agreement: ByteArray,
  need: ByteArray,
  category: ByteArray,
  recipient: ByteArray,
  amount: Int,
  recognized: Int,
}
fn nominal(xs: List<ResolvedLine>) -> Int { list.foldl(xs,0,fn(l,n) { n+l.amount }) }
fn recognized(xs: List<ResolvedLine>) -> Int { list.foldl(xs,0,fn(l,n) { n+l.recognized }) }
fn unique_keys(xs: List<a>) -> Bool {
  when xs is {
    [] -> True
    [x,..rest] -> !list.has(rest,x) && unique_keys(rest)
  }
}
fn same_set(a: List<a>,b: List<a>) -> Bool {
  list.length(a) == list.length(b) && unique_keys(a) && list.all(a,fn(x) { list.has(b,x) })
}
fn resolve_line(l: Line,cs: List<Capital>,ags: List<Agreement>,ns: List<Need>,k: Int,w: TimeWindow) -> ResolvedLine {
  let c = find_capital(cs,l.commitment)
  let a = find_agreement(ags,c.agreement)
  let n = find_need(ns,l.need)
  expect True = c.funder_id == a.funder_id && c.funder == a.funder_key && l.recipient == n.recipient_id &&
  positive64(l.amount) && recognize(k,l.amount) == Some(l.recognized) && within_window(w,c.window) && within_window(w,a.window) &&
  l.commitment_version == c.version && l.agreement_version == a.version && l.agreement_evidence == a.evidence &&
  l.valuation_version == n.valuation.version && l.valuation_evidence == n.valuation.evidence && l.authorization_version == n.authorization.version && l.authorization_evidence == n.authorization.evidence
  ResolvedLine { commitment:c.id,agreement:a.id,need:n.id,category:n.category,recipient:n.recipient_id,amount:l.amount,recognized:l.recognized }
}
fn capital_successors(cs: List<Capital>,ps: List<Position>,lines: List<ResolvedLine>) -> List<Output> {
  when (cs,ps) is {
    ([],[]) -> []
    ([c,..rest],[p,..tail]) -> {
      let selected = list.filter(lines,fn(l) { l.commitment == c.id })
      let debit = nominal(selected)
      expect Some(q) = add_quanta(c.recognized,recognized(selected))
      expect True = debit > 0 && debit <= c.balance && c.version < max_quanta
      let next = Capital { ..c,version:c.version+1,balance:c.balance-debit,disbursed:c.disbursed+debit,recognized:q,deposit:c.deposit+p.increase }
      expect True = valid_capital(next)
      [capital_output(next),..capital_successors(rest,tail,lines)]
    }
    _ -> fail
  }
}
fn agreement_successors(ags: List<Agreement>,ps: List<Position>,lines: List<ResolvedLine>,w: TimeWindow) -> List<Output> {
  when (ags,ps) is {
    ([],[]) -> []
    ([a,..rest],[p,..tail]) -> {
      let selected = list.filter(lines,fn(l) { l.agreement == a.id })
      let charges = list.map(selected,fn(l) { Charge { need:l.need,category:l.category,amount:l.recognized } })
      let charged = charge_agreement(a,charges,w)
      let next = Agreement { ..charged,deposit:a.deposit+p.increase }
      expect True = positive64(next.deposit)
      [agreement_output(next),..agreement_successors(rest,tail,lines,w)]
    }
    _ -> fail
  }
}
fn need_successors(ns: List<Need>,ps: List<Position>,lines: List<ResolvedLine>,w: TimeWindow) -> List<Output> {
  when (ns,ps) is {
    ([],[]) -> []
    ([n,..rest],[p,..tail]) -> {
      let credit = recognized(list.filter(lines,fn(l) { l.need == n.id }))
      let charged = credit_need(n,credit,w)
      let next = Need { ..charged,deposit:n.deposit+p.increase }
      expect True = positive64(next.deposit)
      [need_output(next),..need_successors(rest,tail,lines,w)]
    }
    _ -> fail
  }
}
fn unique_actors(xs: List<Actor>) -> List<Actor> {
  list.foldl(xs,[],fn(a: Actor,acc: List<Actor>) {
    let matching = list.filter(acc,fn(x: Actor) { x.id == a.id })
    when matching is {
      [] -> [a,..acc]
      [x] -> { expect True = x.key == a.key acc }
      _ -> fail
    }
  })
}
fn actors(ags: List<Agreement>,ns: List<Need>) -> List<Actor> {
  unique_actors(list.concat(list.map(ags,fn(a) { Actor { id:a.funder_id,key:a.funder_key } }),list.map(ns,fn(n) { Actor { id:n.authorization_authority_id,key:n.authorization_authority_key } })))
}
fn valid_consents(xs: List<Consent>,required: List<Actor>,intent: ByteArray,tx: Transaction) -> Bool {
  ordered_ids(list.map(xs,fn(c) { c.actor })) && list.length(xs) == list.length(required) && list.all(xs,fn(c) {
    valid_id(c.evidence) && c.intent == intent && list.any(required,fn(a) { a.id == c.actor && list.has(tx.extra_signatories,a.key) })
  })
}
fn gap_effects(f: Family,gs: List<Gap>,tx: Transaction) -> (List<IdentityNode>,List<IdentityNode>) {
  list.foldl(gs,([],[]),fn(g: Gap,acc: (List<IdentityNode>,List<IdentityNode>)) {
    expect Some(nodes) = checked_gap(f,g.kind,get_input(tx.inputs,g.predecessor),g.entries,g.increase,tx.extra_signatories)
    expect [_,..inserted] = nodes
    let (all_nodes,new_nodes) = acc
    (list.concat(all_nodes,nodes),list.concat(new_nodes,inserted))
  })
}
fn evidence_effects(f: Family,gs: List<EvidenceGap>,tx: Transaction) -> (List<EvidencePage>,List<EvidencePage>) {
  list.foldl(gs,([],[]),fn(g: EvidenceGap,acc: (List<EvidencePage>,List<EvidencePage>)) {
    expect [first,..new] = checked_evidence_gap(f,g,get_input(tx.inputs,g.predecessor),tx.extra_signatories)
    let (all_pages,new_pages) = acc
    (list.concat(all_pages,[first,..new]),list.concat(new_pages,new))
  })
}
// Cada pago es agregado por identidad económica; un mismo ID no puede cambiar
// de credencial dentro de la orden. El suplemento tiene pagador explícito.
pub fn payment_output(f: Family,id: ByteArray,h: ByteArray,recipient: ByteArray,key: ByteArray,principal: Int,supplement: Int) -> Output {
  expect True = positive64(principal) && uint64(supplement) && positive64(principal+supplement)
  let raw: Data = Payment { domain:"GRANTFLOW/CORE11B/PAYMENT/V1",policy:f.policy,order_id:id,intent:h,recipient,principal,supplement }
  Output { address:address.from_verification_key(key),value:assets.from_lovelace(principal+supplement),datum:InlineDatum(raw),reference_script:None }
}
fn payments(f: Family,id: ByteArray,h: ByteArray,ns: List<Need>,ls: List<ResolvedLine>,ss: List<Supplement>) -> List<Output> {
  let recipients = unique_actors(list.map(ns,fn(n) { Actor { id:n.recipient_id,key:n.recipient_key } }))
  expect True = ordered_ids(list.map(ss,fn(s) { s.recipient })) && same_set(list.map(recipients,fn(a) { a.id }),list.map(ss,fn(s) { s.recipient }))
  list.map(ss,fn(s) {
    expect [recipient] = list.filter(recipients,fn(a) { a.id == s.recipient })
    payment_output(f,id,h,s.recipient,recipient.key,nominal(list.filter(ls,fn(l) { l.recipient == s.recipient })),s.amount)
  })
}
fn sum_outputs(xs: List<Output>) -> Int { list.foldl(xs,0,fn(o,n) { n+assets.lovelace_of(o.value) }) }
fn funded(f: Family,tx: Transaction,payer: ByteArray,wanted: List<Output>) -> Bool {
  let external = list.filter(tx.inputs,fn(i) { !protected(f,i.output) })
  let internal = list.filter(tx.inputs,fn(i) { protected(f,i.output) })
  let cost = sum_outputs(wanted)+tx.fee-sum_outputs(list.map(internal,fn(i) { i.output }))
  let change = sum_outputs(list.map(external,fn(i) { i.output }))-cost
  owner_ok(payer) && uint64(tx.fee) && cost >= 0 && uint64(change) && list.all(external,fn(i) { key_funding(i,tx) && i.output.address == address.from_verification_key(payer) }) &&
  tx.outputs == (if change == 0 { wanted } else { list.concat(wanted,[cash(payer,change)]) })
}
// Ejecutar UNA vez desde S. No es todavía una familia publicada; P/C/F deben
// acreditar autenticidad inductiva. Consentimiento es firma del cuerpo físico
// (fase 1) con ID y digest económico estable; rearmar exige nueva firma física.
pub fn validate_settlement(b: OrderBinding,tx: Transaction) -> Bool {
  let f = b.family
  expect p: OrderPlan = b.plan
  expect Some(physical) = ledger_window(tx.validity_range)
  let w = p.window
  expect True = order_envelope(f,b,tx) && within_window(physical,w) && p.lines != [] && list.length(p.lines) <= 16 && ordered_lines(p.lines) && list.all(list.concat(tx.inputs,tx.reference_inputs),fn(i) { valid_lifecycle_seed(i.output_reference) })
  let holders = list.filter(tx.reference_inputs,fn(i) { !protected(f,i.output) })
  let hashes = [f.policy,f.capital_custody,f.financial_custody,f.issuance,f.capital,f.settlement]
  expect True = list.length(holders) <= 6 && list.all(holders,fn(i) {
    when i.output.reference_script is {
      None -> False
      Some(h) -> list.has(hashes,h) && list.length(list.filter(holders,fn(j) { j.output.reference_script == Some(h) })) == 1
    }
  })
  let ri = get_input(tx.reference_inputs,p.root)
  let ti = get_input(tx.reference_inputs,p.rate)
  expect InlineDatum(root_raw) = ri.output.datum
  expect r: Root = root_raw
  expect InlineDatum(rate_raw) = ti.output.datum
  let rate = decode_rate(f,rate_raw)
  expect True = r.family == f && rate.family == f && valid_root(r) && valid_rate(rate) && ri.output == root_output(r) && ti.output == rate_output(rate) && r.phase == Open && within_window(w,r.window) && within_window(w,rate.window) && p.rate_version == rate.version && p.rate_evidence == rate.evidence && same_set(b.references,[p.root,p.rate,..list.concat(p.agreement_conditions,p.need_conditions)])
  expect Some(k) = derive_rate(rate.quantum,rate.p,rate.q)
  let overflow = when p.overflow_lane is { None -> [] Some(pos) -> [pos.ref] }
  let refs = [p.lane.ref,..list.concat(overflow,list.concat(list.concat(list.map(p.gaps,fn(g) { g.predecessor }),list.map(p.evidence_gaps,fn(g) { g.predecessor })),list.map(list.concat(p.commitments,list.concat(p.agreements,p.needs)),fn(pos) { pos.ref })))]
  expect True = list.length(p.commitments) <= 16 && list.length(p.agreements) <= 16 && list.length(p.needs) <= 16 && list.length(p.gaps) == 1 && list.length(p.evidence_gaps) <= 32 && same_set(b.inputs,refs)
  let cs = list.map(p.commitments,fn(pos) { capital_at(f,tx,pos) })
  let ags = agreements_at(f,tx,p.agreements,p.agreement_conditions)
  let ns = needs_at(f,tx,p.needs,p.need_conditions)
  expect True = ordered_ids(list.map(cs,fn(c) { c.id })) && ordered_ids(list.map(ags,fn(a) { a.id })) && ordered_ids(list.map(ns,fn(n) { n.id }))
  let resolved = list.map(p.lines,fn(l) { resolve_line(l,cs,ags,ns,k,w) })
  let h = intent_hash(r,rate,b.order_id,w,cs,ags,ns,p.lines)
  expect True = h == b.intent_hash && valid_consents(p.consents,actors(ags,ns),h,tx)
  let order_entries = list.foldl(p.gaps,[],fn(g: Gap,acc: List<NewIdentity>) { if g.kind == OrderIds { list.concat(acc,g.entries) } else { acc } })
  let evidence_ids = list.flat_map(p.evidence_gaps,fn(g) { g.ids })
  expect True = list.all(p.gaps,fn(g) { g.kind == OrderIds }) && list.map(order_entries,fn(e) { e.id }) == [b.order_id] && same_set(evidence_ids,list.map(p.consents,fn(c) { c.evidence }))
  let other = when p.overflow_lane is { None -> None Some(pos) -> Some((get_input(tx.inputs,pos.ref),pos.increase)) }
  let lanes = derive_order_lanes(f,get_input(tx.inputs,p.lane.ref),p.lane.increase,other,list.length(p.consents))
  expect [lane,.._] = lanes
  let (nodes,minted) = gap_effects(f,p.gaps,tx)
  let (pages,new_pages) = evidence_effects(f,p.evidence_gaps,tx)
  let fresh = list.concat(list.map(minted,node_token),list.map(new_pages,page_token))
  let expected_mint = list.foldl(fresh,assets.zero,fn(name,m) { assets.add(m,f.policy,name,1) })
  expect True = tx.mint == expected_mint
  // Orden físico: lane, compromisos, acuerdos, necesidades, registros,
  // pagos por ID de destinatario, cambio final. La lista esperada es derivada
  // de estados auténticos y validaciones; no del orden declarado de outputs.
  let states = list.concat(list.map(lanes,lane_output),list.concat(capital_successors(cs,p.commitments,resolved),list.concat(agreement_successors(ags,p.agreements,resolved,w),list.concat(need_successors(ns,p.needs,resolved,w),list.concat(list.map(nodes,node_output),list.map(pages,fn(p) { page_output(f,p) }))))))
  expect True = exact_state_names(f,list.filter(tx.inputs,fn(i) { protected(f,i.output) }),states,fresh,if other == None { [lane_token(1-lane.lane)] } else { [] })
  let wanted = list.concat(states,payments(f,b.order_id,h,ns,resolved,p.supplements))
  funded(f,tx,p.payer,wanted)
}
