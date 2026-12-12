// Lecturas REST instrumentadas de los experimentos preprod.
// El informe vigente pertenece al driver, que puede reemplazarlo al reanudar.
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const REQUEST_TIMEOUT_MS = 15_000;

export function createPreprodReader({
  base,
  projectId,
  getReads,
  requireMatchingAddress = false,
  invalidUtxosMessage = 'UTxOs inválidos',
  onResponseBytes,
  fetchImpl = globalThis.fetch,
}) {
  async function get(path, optional = false) {
    const label = path.split('/')[0];
    const reads = getReads();
    reads[label] = (reads[label] || 0) + 1;

    const response = await fetchImpl(base + path, {
      headers: { project_id: projectId },
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (optional && response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`GET ${label}: HTTP ${response.status}`);
    }
    // El sweep contabiliza el cuerpo decodificado incluso si el JSON es inválido.
    if (onResponseBytes !== undefined) {
      const body = await response.text();
      onResponseBytes(Buffer.byteLength(body));
      return JSON.parse(body);
    }
    return response.json();
  }

  async function live(address) {
    const utxos = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const batch = await get(
        `addresses/${address}/utxos?count=${PAGE_SIZE}&page=${page}`,
        page === 1,
      );
      if (batch === null) {
        break;
      }
      if (!Array.isArray(batch) ||
          (requireMatchingAddress && !batch.every(utxo => utxo.address === address))) {
        throw new Error(invalidUtxosMessage);
      }
      utxos.push(...batch);
      if (batch.length < PAGE_SIZE) {
        break;
      }
      if (page === MAX_PAGES) {
        throw new Error('Paginación excedida');
      }
    }

    const refs = new Set(utxos.map(utxo => `${utxo.tx_hash}#${utxo.output_index}`));
    if (refs.size !== utxos.length) {
      throw new Error('UTxO duplicado');
    }
    return utxos;
  }

  return { get, live };
}
