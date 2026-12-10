use grantflow/obligation_registry.{RegistryNode, empty_registry, valid_insertion}

// Claves de longitud fija; el primer byte determina el orden en estos casos.
const key_zero = #"0000000000000000000000000000000000000000000000000000000000000000"
const key_a = #"1010101010101010101010101010101010101010101010101010101010101010"
const key_b = #"3030303030303030303030303030303030303030303030303030303030303030"
const key_c = #"4545454545454545454545454545454545454545454545454545454545454545"
const key_d = #"7070707070707070707070707070707070707070707070707070707070707070"
const key_max = #"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"

fn node(key: ByteArray, next_key: Option<ByteArray>) -> RegistryNode {
  RegistryNode { key: Some(key), next_key }
}

fn head(next_key: Option<ByteArray>) -> RegistryNode {
  RegistryNode { key: None, next_key }
}

// Construcción de transiciones válidas candidatas, sin autenticar nodos.
fn insert(before: RegistryNode, key: ByteArray) -> Bool {
  valid_insertion(
    before,
    RegistryNode { key: before.key, next_key: Some(key) },
    node(key, before.next_key),
  )
}

test accepts_empty_registry() {
  insert(empty_registry, key_b)
}

test accepts_first_position() {
  insert(head(Some(key_b)), key_a)
}

test accepts_middle_position() {
  insert(node(key_b, Some(key_d)), key_c)
}

test accepts_last_position() {
  insert(node(key_d, None), key_max)
}

test accepts_zero_key() {
  insert(head(Some(key_a)), key_zero)
}

test accepts_max_key_in_empty_registry() {
  insert(empty_registry, key_max)
}

test accepts_zero_key_in_empty_registry() {
  insert(empty_registry, key_zero)
}

test rejects_equal_lower_bound() {
  insert(node(key_b, Some(key_d)), key_b) == False
}

test rejects_equal_upper_bound() {
  insert(node(key_b, Some(key_d)), key_d) == False
}

test rejects_duplicate_first_key() {
  insert(head(Some(key_b)), key_b) == False
}

test rejects_duplicate_last_key() {
  insert(node(key_d, None), key_d) == False
}

test rejects_key_below_lower_bound() {
  insert(node(key_b, Some(key_d)), key_a) == False
}

test rejects_key_above_upper_bound() {
  insert(node(key_a, Some(key_b)), key_d) == False
}

test rejects_inverted_existing_interval() {
  insert(node(key_d, Some(key_b)), key_c) == False
}

test rejects_equal_existing_bounds() {
  insert(node(key_b, Some(key_b)), key_c) == False
}

test rejects_empty_new_key() {
  insert(empty_registry, #"") == False
}

test rejects_short_new_key() {
  insert(empty_registry, #"30") == False
}

test rejects_long_new_key() {
  insert(empty_registry, #"303030303030303030303030303030303030303030303030303030303030303030") == False
}

test rejects_malformed_lower_key() {
  insert(node(#"10", Some(key_d)), key_c) == False
}

test rejects_malformed_upper_key() {
  insert(head(Some(#"ff")), key_b) == False
}

test rejects_second_sentinel() {
  valid_insertion(empty_registry, empty_registry, empty_registry) == False
}

test rejects_changed_predecessor_key() {
  valid_insertion(
    node(key_a, Some(key_d)),
    node(key_b, Some(key_c)),
    node(key_c, Some(key_d)),
  ) == False
}

test rejects_unchanged_predecessor_link() {
  valid_insertion(
    node(key_b, Some(key_d)),
    node(key_b, Some(key_d)),
    node(key_c, Some(key_d)),
  ) == False
}

test rejects_dropped_successor() {
  valid_insertion(
    node(key_b, Some(key_d)),
    node(key_b, Some(key_c)),
    node(key_c, None),
  ) == False
}

test rejects_replaced_successor() {
  valid_insertion(
    node(key_a, Some(key_d)),
    node(key_a, Some(key_b)),
    node(key_b, Some(key_c)),
  ) == False
}

test rejects_fabricated_tail_link() {
  valid_insertion(
    node(key_a, None),
    node(key_a, Some(key_b)),
    node(key_b, Some(key_c)),
  ) == False
}

test rejects_sentinel_replaced_by_key() {
  valid_insertion(
    empty_registry,
    node(key_a, Some(key_b)),
    node(key_b, None),
  ) == False
}

test rejects_wrong_link_to_new_node() {
  valid_insertion(
    node(key_a, Some(key_d)),
    node(key_a, Some(key_c)),
    node(key_b, Some(key_d)),
  ) == False
}

// Tras insertar B entre A y D, ambos intervalos permiten nuevas altas,
// pero ninguno admite volver a insertar B.
test accepts_successive_disjoint_insertions() {
  and {
    insert(node(key_a, Some(key_d)), key_b),
    insert(node(key_a, Some(key_b)), key_zero) == False,
    insert(node(key_b, Some(key_d)), key_c),
    insert(head(Some(key_a)), key_zero),
  }
}

test rejects_reinsertion_after_link_update() {
  and {
    insert(node(key_a, Some(key_d)), key_b),
    insert(node(key_a, Some(key_b)), key_b) == False,
    insert(node(key_b, Some(key_d)), key_b) == False,
  }
}
