// Registro de evidencias común a ingresos, revisiones y consentimientos.
// Páginas ordenadas locales, sin estado global ni NFT por evidencia.
// La inducción empieza en una sola página centinela autenticada por P.
use aiken/builtin.{length_of_bytearray, less_than_bytearray}
use aiken/collection/list
use cardano/transaction.{Input, Output, OutputReference, InlineDatum}
use grantflow/core11b_state.{Family, EvidenceIds, identity_key, named_token, valid_id, owner_ok, positive64, uint64, state_output}

pub const evidence_page_limit = 16
pub type EvidencePage {
  lower: Option<ByteArray>,
  next: Option<ByteArray>,
  keys: List<ByteArray>,
  owner: ByteArray,
  deposit: Int,
}
pub type PageDeposit { owner: ByteArray, deposit: Int }
pub type EvidenceGap {
  predecessor: OutputReference,
  ids: List<ByteArray>,
  increase: Int,
  splits: List<PageDeposit>,
}
pub fn page_token(p: EvidencePage) -> ByteArray {
  when p.lower is {
    None -> "GF11B_REG_E"
    Some(k) -> named_token("GRANTFLOW/CORE11B/REGISTRY/V1",k)
  }
}
pub fn page_output(f: Family,p: EvidencePage) -> Output {
  let raw: Data = p
  state_output(f,f.financial_custody,page_token(p),p.deposit,raw)
}
fn key_ok(k: ByteArray) -> Bool { length_of_bytearray(k) == 32 }
fn ordered(xs: List<ByteArray>) -> Bool {
  when xs is {
    [] -> True
    [x] -> key_ok(x)
    [x,y,..rest] -> key_ok(x) && less_than_bytearray(x,y) && ordered([y,..rest])
  }
}
fn before_next(k: ByteArray,next: Option<ByteArray>) -> Bool {
  when next is { None -> True Some(hi) -> less_than_bytearray(k,hi) }
}
pub fn valid_page(p: EvidencePage) -> Bool {
  owner_ok(p.owner) && positive64(p.deposit) && list.length(p.keys) <= evidence_page_limit && ordered(p.keys) &&
  (when p.next is { None -> True Some(k) -> key_ok(k) }) &&
  (when p.lower is { None -> True Some(k) -> list.head(p.keys) == Some(k) }) &&
  list.all(p.keys,fn(k) { before_next(k,p.next) })
}
fn in_interval(k: ByteArray,p: EvidencePage) -> Bool {
  (when p.lower is { None -> True Some(lo) -> less_than_bytearray(lo,k) }) && before_next(k,p.next)
}
// Ambas listas están ordenadas. Igualdad es replay, incluso entre tipos de evidencia.
fn merge_keys(xs: List<ByteArray>,ys: List<ByteArray>) -> List<ByteArray> {
  when (xs,ys) is {
    ([],_) -> ys
    (_,[]) -> xs
    ([x,..rest],[y,..tail]) -> {
      expect True = x != y
      if less_than_bytearray(x,y) { [x,..merge_keys(rest,ys)] }
      else { [y,..merge_keys(xs,tail)] }
    }
  }
}
fn cut(xs: List<ByteArray>,n: Int) -> (List<ByteArray>,List<ByteArray>) {
  if n == 0 { ([],xs) } else {
    when xs is {
      [] -> ([],[])
      [x,..rest] -> {
        let (a,b) = cut(rest,n-1)
        let result = ([x,..a],b)
        result
      }
    }
  }
}
// La primera página retiene titular y TODO su depósito; una división no
// traslada derechos económicos a otro titular. Cada página nueva tiene un
// único depósito técnico, independiente de los autores de las evidencias.
fn partition(p: EvidencePage,keys: List<ByteArray>,splits: List<PageDeposit>,signers: List<ByteArray>) -> List<EvidencePage> {
  let (head,tail) = cut(keys,evidence_page_limit)
  when tail is {
    [] -> {
      expect True = splits == []
      let after = EvidencePage { ..p,keys:head }
      expect True = valid_page(after)
      [after]
    }
    [lo,.._] -> {
      expect [d,..rest] = splits
      expect True = owner_ok(d.owner) && positive64(d.deposit) && list.has(signers,d.owner)
      let after = EvidencePage { ..p,keys:head,next:Some(lo) }
      let new = EvidencePage { lower:Some(lo),next:p.next,keys:[],owner:d.owner,deposit:d.deposit }
      expect True = valid_page(after)
      [after,..partition(new,tail,rest,signers)]
    }
  }
}
pub fn checked_evidence_gap(f: Family,g: EvidenceGap,input: Input,signers: List<ByteArray>) -> List<EvidencePage> {
  expect InlineDatum(raw) = input.output.datum
  expect before: EvidencePage = raw
  expect True = input.output_reference == g.predecessor && valid_page(before) && input.output == page_output(f,before) && g.ids != [] && list.length(g.ids) <= 32 && list.all(g.ids,valid_id) && uint64(g.increase) && positive64(before.deposit+g.increase)
  let keys = list.map(g.ids,fn(id) { identity_key(f.scope,EvidenceIds,id) })
  expect True = ordered(keys) && list.all(keys,fn(k) { in_interval(k,before) })
  let merged = merge_keys(before.keys,keys)
  partition(EvidencePage { ..before,deposit:before.deposit+g.increase },merged,g.splits,signers)
}

// Sólo génesis: parte del espacio vacío precomprometido. No se usa en K/S.
pub fn genesis_evidence_pages(f: Family,ids: List<ByteArray>,first: PageDeposit,splits: List<PageDeposit>,signers: List<ByteArray>) -> List<EvidencePage> {
  expect True = owner_ok(first.owner) && positive64(first.deposit) && list.has(signers,first.owner) && list.all(ids,valid_id)
  let keys = list.map(ids,fn(id) { identity_key(f.scope,EvidenceIds,id) })
  expect True = ordered(keys)
  partition(EvidencePage { lower:None,next:None,keys:[],owner:first.owner,deposit:first.deposit },keys,splits,signers)
}
