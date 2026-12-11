use aiken/builtin.{length_of_bytearray}
use grantflow/order_identity.{EconomicLine, OrderIdentity, canonical_lines, content_hash, order_id, valid_order_identity}
use grantflow/order_registry.{receipt_token_name}
use grantflow/identity.{need_token_name, registry_node_token_name}
use grantflow/tests/fixtures.{test_agreement, test_opener, test_policy}

fn identity() -> OrderIdentity {
  OrderIdentity { authority_namespace: "UNIVERSITY", order_reference: "ORDER-001" }
}

fn line() -> EconomicLine {
  EconomicLine { commitment_id: test_agreement, obligation_key: #"1111111111111111111111111111111111111111111111111111111111111111",
    amount: 10_000_000, funder: test_opener, commitment_agreement_hash: test_agreement,
    category: "EQUIPMENT", recipient: test_opener, evidence_hash: test_agreement, approved_amount: 100_000_000 }
}

fn digest(lines: List<EconomicLine>) -> ByteArray {
  content_hash(test_policy, test_agreement, order_id(identity()), lines)
}

test accepts_valid_order_identity() { valid_order_identity(identity()) && length_of_bytearray(order_id(identity())) == 32 }

test rejects_empty_order_namespace() {
  valid_order_identity(OrderIdentity { authority_namespace: "", order_reference: "ORDER-001" }) == False
}

test rejects_empty_order_reference() {
  valid_order_identity(OrderIdentity { authority_namespace: "UNIVERSITY", order_reference: "" }) == False
}

test order_identity_distinguishes_namespace() {
  order_id(identity()) != order_id(OrderIdentity { authority_namespace: "OTHER", order_reference: "ORDER-001" })
}

test order_identity_distinguishes_reference() {
  order_id(identity()) != order_id(OrderIdentity { authority_namespace: "UNIVERSITY", order_reference: "ORDER-002" })
}

test order_identity_preserves_field_boundaries() {
  order_id(OrderIdentity { authority_namespace: "AB", order_reference: "C" }) != order_id(OrderIdentity { authority_namespace: "A", order_reference: "BC" })
}

test receipt_domain_is_distinct() {
  let key = order_id(identity())
  receipt_token_name(key) != need_token_name(key) && receipt_token_name(key) != registry_node_token_name(key)
}

test accepts_strictly_ordered_economic_lines() {
  let a = line()
  canonical_lines([a, EconomicLine { ..a, obligation_key: test_agreement }])
}

test rejects_duplicate_economic_pair() {
  let a = line()
  canonical_lines([a, EconomicLine { ..a, amount: 1 }]) == False
}

test rejects_reverse_economic_order() {
  let a = line()
  canonical_lines([EconomicLine { ..a, obligation_key: test_agreement }, a]) == False
}

test rejects_nonpositive_economic_line() {
  let a = line()
  canonical_lines([EconomicLine { ..a, amount: 0 }]) == False
}

test content_binds_amount() {
  let a = line()
  digest([a]) != digest([EconomicLine { ..a, amount: 1 }])
}

test content_binds_recipient() {
  let a = line()
  digest([a]) != digest([EconomicLine { ..a, recipient: test_policy }])
}

test content_binds_agreement() {
  let a = line()
  digest([a]) != digest([EconomicLine { ..a, commitment_agreement_hash: #"0000000000000000000000000000000000000000000000000000000000000000" }])
}

test content_binds_evidence() {
  let a = line()
  digest([a]) != digest([EconomicLine { ..a, evidence_hash: #"0000000000000000000000000000000000000000000000000000000000000000" }])
}

test content_binds_project() {
  digest([line()]) != content_hash(test_opener, test_agreement, order_id(identity()), [line()])
}

test content_binds_order_id() {
  digest([line()]) != content_hash(test_policy, test_agreement, test_agreement, [line()])
}
