// Adaptación de UTxOs de Blockfrost para los drivers experimentales.
// Una referencia física no equivale a una identidad económica de GrantFlow.
export function formatOutputRef(txHash, outputIndex) {
  return `${txHash}#${outputIndex}`;
}

export function outputRefOf(utxo) {
  return { txHash: utxo.tx_hash, outputIndex: utxo.output_index };
}

export function matchesOutputRef(utxo, reference) {
  return utxo.tx_hash === reference.txHash &&
    utxo.output_index === reference.outputIndex;
}

export function matchesDecodedOutputRef(decoded, reference) {
  return Array.isArray(decoded) &&
    decoded.length === 2 &&
    Buffer.isBuffer(decoded[0]) &&
    decoded[0].toString('hex') === reference.txHash &&
    decoded[1] === BigInt(reference.outputIndex);
}

export function toMeshUtxo(utxo) {
  return {
    input: outputRefOf(utxo),
    output: { address: utxo.address, amount: utxo.amount },
  };
}

// Sólo verifica la composición del valor; no determina si el UTxO es gastable.
export function pureAdaQuantity(utxo) {
  if (!(utxo.amount?.length === 1 &&
      utxo.amount[0].unit === 'lovelace' &&
      /^\d+$/.test(utxo.amount[0].quantity))) {
    throw new Error('Se esperaba ADA puro');
  }
  return BigInt(utxo.amount[0].quantity);
}

export function hasNoDatumOrReferenceScript(utxo) {
  return !utxo.data_hash && !utxo.inline_datum && !utxo.reference_script_hash;
}

// Variante histórica que además excluye los indicadores del proveedor.
export function hasNoDatumScriptOrSpecialFlags(utxo) {
  return hasNoDatumOrReferenceScript(utxo) && !utxo.collateral && !utxo.reference;
}

function normalizeSnapshot(utxos, sortAssets) {
  return utxos.map(utxo => ({
    txHash: utxo.tx_hash,
    outputIndex: utxo.output_index,
    address: utxo.address,
    amount: sortAssets
      ? [...utxo.amount].sort((a, b) => a.unit.localeCompare(b.unit))
      : utxo.amount,
    inlineDatum: utxo.inline_datum ?? null,
    referenceScriptHash: utxo.reference_script_hash ?? null,
    dataHash: utxo.data_hash ?? null,
  })).sort((a, b) => formatOutputRef(a.txHash, a.outputIndex)
    .localeCompare(formatOutputRef(b.txHash, b.outputIndex)));
}

export function normalizeSortedAssetSnapshot(utxos) {
  return normalizeSnapshot(utxos, true);
}

// P2 conserva el orden de activos registrado por el proveedor.
export function normalizeOriginalAssetSnapshot(utxos) {
  return normalizeSnapshot(utxos, false);
}
