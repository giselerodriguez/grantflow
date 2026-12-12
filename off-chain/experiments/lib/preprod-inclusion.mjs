// Coherencia de inclusión observada, no prueba de finalidad ni de atomicidad
// de las respuestas REST. La conciliación financiera es independiente.
const HASH = /^[0-9a-f]{64}$/;
const isHash = value => typeof value === 'string' && HASH.test(value);
const isIndex = value => Number.isSafeInteger(value) && value >= 0;

function inclusionOf(tx) {
    if (!tx || !isHash(tx.hash) || !isHash(tx.block) ||
        ![tx.block_height, tx.slot, tx.index].every(isIndex) ||
        tx.valid_contract !== true) {
        return null;
    }
    return {
        txHash: tx.hash,
        block: tx.block,
        height: tx.block_height,
        slot: tx.slot,
        index: tx.index,
    };
}

export function inspectInclusion(tx, indexedUtxos, states) {
    const inclusion = inclusionOf(tx);
    if (!inclusion || indexedUtxos?.hash !== inclusion.txHash ||
        !Array.isArray(indexedUtxos.outputs)) {
        throw new Error('Metadatos de inclusión inválidos');
    }

    const expected = new Set();
    const allIndexes = new Set();
    for (const output of indexedUtxos.outputs) {
        if (!isIndex(output.output_index) || allIndexes.has(output.output_index) ||
            typeof output.collateral !== 'boolean') {
            throw new Error('Salida indexada inválida o duplicada');
        }
        allIndexes.add(output.output_index);
        if (!output.collateral) expected.add(output.output_index);
    }
    if (expected.size === 0) throw new Error('No hay salidas normales indexadas');

    const seen = new Set();
    const observed = [];
    const issues = [];
    for (const [name, utxos] of Object.entries(states)) {
        if (!Array.isArray(utxos)) throw new Error('Snapshot inválido');
        for (const utxo of utxos) {
            if (utxo.tx_hash !== inclusion.txHash) continue;
            const index = utxo.output_index;
            if (!isIndex(index)) throw new Error('Índice de salida inválido');
            if (seen.has(index)) issues.push({ code: 'duplicate_output', index });
            seen.add(index);
            observed.push({ set: name, index, block: isHash(utxo.block) ? utxo.block : null });
            if (!expected.has(index)) issues.push({ code: 'unexpected_output', index });
            if (!isHash(utxo.block)) {
                issues.push({ code: 'missing_block', index });
            } else if (utxo.block !== inclusion.block) {
                issues.push({ code: 'block_mismatch', index });
            }
        }
    }
    for (const index of expected) {
        if (!seen.has(index)) issues.push({ code: 'missing_output', index });
    }

    return { inclusion, expectedCount: expected.size, observed, issues, coherent: issues.length === 0 };
}

// Segunda lectura sólo después de conciliación financiera y coherencia inicial.
// Una respuesta ausente, inválida o desplazada nunca autoriza el cierre.
export function compareInclusion(first, second) {
    const current = inclusionOf(second);
    const stable = current !== null && first !== null && first !== undefined &&
        current.txHash === first.txHash && current.block === first.block &&
        current.height === first.height && current.slot === first.slot &&
        current.index === first.index;
    return { current, stable };
}
