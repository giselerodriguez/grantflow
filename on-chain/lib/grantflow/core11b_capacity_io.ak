// Pata local de capacidad Atomic. S debe exigir exactamente un estado de
// capacidad entre TODOS los efectos protegidos y cerrar el mint de orden.
use aiken/collection/list
use cardano/assets
use cardano/transaction.{Input, OutputReference, Transaction, InlineDatum}
use grantflow/core11b_state.{Family, OrderCapacity, valid_lane, lane_token, lane_output, lane_successor, lane_evidence_only, decode_order_capacity}

// Sólo derivación. El integrador cierra todos los IO y mint exactos.
pub fn read_lane(f: Family,i: Input) -> OrderCapacity {
  expect InlineDatum(raw) = i.output.datum
  let before = decode_order_capacity(f,raw)
  expect True = valid_lane(before) && i.output == lane_output(before)
  before
}
pub fn derive_order_lanes(f: Family,i: Input,increase: Int,other: Option<(Input,Int)>,evidence: Int) -> List<OrderCapacity> {
  let before = read_lane(f,i)
  expect True = evidence > 0 && evidence <= 32
  if evidence <= before.evidence_left {
    expect True = other == None
    expect Some(after) = lane_successor(before,increase,evidence)
    [after]
  } else {
    expect Some((j,other_increase)) = other
    let second = read_lane(f,j)
    expect True = second.lane != before.lane && j.output_reference != i.output_reference
    expect Some(after) = lane_successor(before,increase,before.evidence_left)
    expect Some(remaining) = lane_evidence_only(second,other_increase,evidence-before.evidence_left)
    [after,remaining]
  }
}
pub fn checked_order_capacity(f: Family,ref: OutputReference,increase: Int,evidence: Int,tx: Transaction) -> Option<OrderCapacity> {
  expect [i] = list.filter(tx.inputs,fn(x) { x.output_reference == ref })
  expect [after] = derive_order_lanes(f,i,increase,None,evidence)
  let name = lane_token(after.lane)
  let other = lane_token(1-after.lane)
  let has_lane = fn(v) { assets.quantity_of(v,f.policy,name) != 0 }
  let has_other = fn(v) { assets.quantity_of(v,f.policy,other) != 0 }
  if list.filter(tx.inputs,fn(x) { has_lane(x.output.value) }) == [i] &&
    !list.any(tx.inputs,fn(x) { has_other(x.output.value) }) &&
    list.filter(tx.outputs,fn(o) { has_lane(o.value) }) == [lane_output(after)] &&
    !list.any(tx.outputs,fn(o) { has_other(o.value) }) &&
    assets.quantity_of(tx.mint,f.policy,name) == 0 && assets.quantity_of(tx.mint,f.policy,other) == 0 {
    Some(after)
  } else { None }
}
