use aiken/builtin.{length_of_bytearray, less_than_bytearray}

// None en key identifica al centinela; None en next_key indica fin.
// La autenticidad del nodo y su pertenencia al proyecto se verifican
// en la futura integración con mint/spend, no en estos predicados puros.
pub type RegistryNode {
  key: Option<ByteArray>,
  next_key: Option<ByteArray>,
}

pub const empty_registry = RegistryNode { key: None, next_key: None }

fn valid_key(key: ByteArray) -> Bool {
  length_of_bytearray(key) == 32
}

fn valid_optional_key(key: Option<ByteArray>) -> Bool {
  when key is {
    None -> True
    Some(bytes) -> valid_key(bytes)
  }
}

// Los extremos ausentes no son claves reservadas: incluso 00..00 y
// ff..ff son claves económicas válidas. El orden es lexicográfico binario.
fn in_open_interval(
  lower: Option<ByteArray>,
  key: ByteArray,
  upper: Option<ByteArray>,
) -> Bool {
  let above = when lower is {
    None -> True
    Some(bytes) -> less_than_bytearray(bytes, key)
  }
  let below = when upper is {
    None -> True
    Some(bytes) -> less_than_bytearray(key, bytes)
  }
  above && below
}

// Comprueba la transición local completa A -> B a A -> K -> B.
// PRECONDICIÓN de la integración: A debe ser el nodo auténtico consumido
// de un registro válido. Este predicado no autentica tokens ni UTxOs.
// No lee el historial ni recibe una lista de nodos.
pub fn valid_insertion(
  before: RegistryNode,
  after: RegistryNode,
  inserted: RegistryNode,
) -> Bool {
  when inserted.key is {
    None -> False
    Some(key) -> and {
      valid_key(key),
      valid_optional_key(before.key),
      valid_optional_key(before.next_key),
      in_open_interval(before.key, key, before.next_key),
      after == RegistryNode { key: before.key, next_key: Some(key) },
      inserted.next_key == before.next_key,
    }
  }
}
