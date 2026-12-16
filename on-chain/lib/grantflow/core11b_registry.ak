// Registro local ordenado. Reutiliza valid_insertion, no escanea el historial.
// EvidenceIds es un único espacio para ingresos, consentimientos y evidencias
// de revisión: Reference v2 también verifica colisiones entre esos usos.
use aiken/collection/list
use aiken/collection/dict
use aiken/builtin.{length_of_bytearray, less_than_bytearray}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction, InlineDatum}
use grantflow/obligation_registry.{RegistryNode, valid_insertion}
use grantflow/core11b_state.{Family, RegistryKind, CommitmentIds, EvidenceIds, OrderIds, valid_family, valid_id, identity_key, named_token, owner_ok, positive64, uint64, state_output}

pub type IdentityNode {
  family: Family,
  kind: RegistryKind,
  id: Option<ByteArray>,
  next: Option<ByteArray>,
  owner: ByteArray,
  deposit: Int,
}
// Datum físico: la instancia se obtiene del token/dirección y raíz.
pub type IdentityNodeDatum {
  kind: RegistryKind,
  id: Option<ByteArray>,
  next: Option<ByteArray>,
  owner: ByteArray,
  deposit: Int,
}
pub fn identity_node_datum(x: IdentityNode) -> IdentityNodeDatum {
  IdentityNodeDatum { kind:x.kind,id:x.id,next:x.next,owner:x.owner,deposit:x.deposit }
}
pub fn decode_identity_node(f: Family,raw: Data) -> IdentityNode {
  expect x: IdentityNodeDatum = raw
  IdentityNode { family:f,kind:x.kind,id:x.id,next:x.next,owner:x.owner,deposit:x.deposit }
}

pub type NewIdentity {
  id: ByteArray,
  owner: ByteArray,
  deposit: Int,
}
pub fn node_key(n: IdentityNode) -> Option<ByteArray> {
  when n.id is { None -> None Some(id) -> Some(identity_key(n.family.scope,n.kind,id)) }
}
pub fn node_token(n: IdentityNode) -> ByteArray {
  when node_key(n) is {
    None -> when n.kind is {
      CommitmentIds -> "GF11B_REG_C"
      EvidenceIds -> "GF11B_REG_E"
      OrderIds -> "GF11B_REG_O"
    }
    Some(key) -> named_token("GRANTFLOW/CORE11B/REGISTRY/V1",key)
  }
}
pub fn node_output(n: IdentityNode) -> Output {
  let raw: Data = n |> identity_node_datum
  state_output(n.family,n.family.financial_custody,node_token(n),n.deposit,raw)
}
fn valid_optional_id(id: Option<ByteArray>) -> Bool { when id is { None -> True Some(x) -> valid_id(x) } }
pub fn valid_node(n: IdentityNode) -> Bool {
  n.kind != EvidenceIds && valid_family(n.family) && valid_optional_id(n.id) && owner_ok(n.owner) && positive64(n.deposit) &&
  when n.next is {
    None -> True
    Some(key) -> length_of_bytearray(key) == 32 && when node_key(n) is { None -> True Some(lo) -> less_than_bytearray(lo,key) }
  }
}
fn abstract_node(n: IdentityNode) -> RegistryNode { RegistryNode { key:node_key(n),next_key:n.next } }
// El sucesor conserva NFT, identidad, titular y depósito (o incremento explícito).
// El nuevo nodo debe ir entre el predecesor auténtico y su siguiente anterior.
pub fn insertion(before: IdentityNode, entry: NewIdentity, increase: Int) -> Option<(IdentityNode,IdentityNode)> {
  if !valid_node(before) || !valid_id(entry.id) || !owner_ok(entry.owner) || !positive64(entry.deposit) || !uint64(increase) {
    None
  } else {
    let k = identity_key(before.family.scope,before.kind,entry.id)
    let after = IdentityNode { ..before,next:Some(k),deposit:before.deposit+increase }
    let inserted = IdentityNode { family:before.family,kind:before.kind,id:Some(entry.id),next:before.next,owner:entry.owner,deposit:entry.deposit }
    if valid_node(after) && valid_node(inserted) && valid_insertion(abstract_node(before),abstract_node(after),abstract_node(inserted)) {
      Some((after,inserted))
    } else { None }
  }
}
// Una brecha puede recibir varios IDs ordenados por hash en una operación.
// Sólo recorre entradas nuevas por brecha, no la longitud del historial.
// El integrador debe agrupar todas las inserciones requeridas, autenticar P,
// consumir el input auténtico y exigir mint/outputs EXACTOS, sin extras.
fn chain(before: IdentityNode, entries: List<NewIdentity>, increase: Int) -> Option<List<IdentityNode>> {
  when entries is {
    [] -> Some([before])
    [entry,..rest] -> when insertion(before,entry,increase) is {
      None -> None
      Some((after,inserted)) -> when chain(inserted,rest,0) is {
        None -> None
        Some(nodes) -> Some([after,..nodes])
      }
    }
  }
}
pub fn checked_gap(f: Family, kind: RegistryKind, input: Input, entries: List<NewIdentity>, increase: Int, signers: List<ByteArray>) -> Option<List<IdentityNode>> {
  expect InlineDatum(raw) = input.output.datum
  let before = decode_identity_node(f,raw)
  if before.family != f || before.kind != kind || !valid_node(before) || input.output != node_output(before) || entries == [] || !list.all(entries,fn(e) { list.has(signers,e.owner) }) {
    None
  } else { chain(before,entries,increase) }
}

// Pata local de IO: el predecesor se consume, su NFT permanece, cada nodo
// nuevo se acuña una vez y tiene una salida única exacta. El agregador debe
// comparar todo el mint y todos los efectos protegidos; esta función no basta
// para descartar una emisión adicional fuera de la brecha.
pub fn checked_gap_io(f: Family,kind: RegistryKind,ref: OutputReference,entries: List<NewIdentity>,increase: Int,tx: Transaction) -> Option<List<IdentityNode>> {
  expect [input] = list.filter(tx.inputs,fn(i) { i.output_reference == ref })
  expect Some(nodes) = checked_gap(f,kind,input,entries,increase,tx.extra_signatories)
  expect [first,..new_nodes] = nodes
  let prev_token = node_token(first)
  let valid = assets.quantity_of(tx.mint,f.policy,prev_token) == 0 &&
    list.all(new_nodes,fn(n) { assets.quantity_of(tx.mint,f.policy,node_token(n)) == 1 && !list.any(tx.inputs,fn(i) { assets.quantity_of(i.output.value,f.policy,node_token(n)) != 0 }) }) &&
    list.all(nodes,fn(n) {
      let token = node_token(n)
      list.filter(tx.outputs,fn(o) { assets.quantity_of(o.value,f.policy,token) != 0 }) == [node_output(n)]
    })
  if valid { Some(nodes) } else { None }
}

// El agregador ya autenticó cada estado por su datum, dirección y valor exacto.
// Reemplaza los barridos locales de IO de cada brecha por una prueba global
// de unicidad de tokens y frescura; NO sustituye mint exacto ni outputs exactos.
fn state_name(f: Family,o: Output) -> ByteArray {
  expect [Pair(name,quantity)] = dict.to_pairs(assets.tokens(o.value,f.policy))
  expect True = quantity == 1
  name
}
fn unique_names(xs: List<ByteArray>) -> Bool {
  when xs is {
    [] -> True
    [x,..tail] -> !list.has(tail,x) && unique_names(tail)
  }
}
pub fn exact_state_names(f: Family,ins: List<Input>,outs: List<Output>,fresh: List<ByteArray>,forbidden: List<ByteArray>) -> Bool {
  let before = list.map(ins,fn(i) { state_name(f,i.output) })
  let after = list.map(outs,fn(o) { state_name(f,o) })
  unique_names(before) && unique_names(after) && unique_names(fresh) &&
  !list.any(forbidden,fn(name) { list.has(before,name) || list.has(after,name) || list.has(fresh,name) }) &&
  list.all(fresh,fn(name) { !list.has(before,name) && list.has(after,name) }) &&
  list.length(after) == list.length(before)+list.length(fresh) &&
  list.all(before,fn(name) { list.has(after,name) })
}
