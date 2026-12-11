import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, TxBuilder, customNetwork, output } from '@meshsdk/core';

// Laboratorio exclusivamente local: no se cargan .env ni claves existentes.
const base = 'http://localhost:8080/api/v1/';
const admin = 'http://localhost:10000';
const provider = new YaciProvider(base, admin);
const amount = 5_000_000n;
const directory = resolve('../spec/experiments/cardano/runs');
const paramsFile = resolve('../spec/experiments/cardano/devnet-protocol-parameters.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(directory, { recursive: true });
const file = resolve(directory, `baseline-transfer-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x, 2);
const record = { experiment: 'GF-CARDANO-002', startedAt: new Date().toISOString(), endpoint: base,
  amountLovelace: amount.toString(), status: 'preparing', timingsMs: {} };
const save = () => writeFileSync(file, stringify(record) + '\n');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const digest = (s) => createHash('sha256').update(s).digest('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
async function get(path, optional = false) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(10000), redirect: 'error' });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error(`GET ${path}: HTTP ${response.status}`);
  return response.json();
}
async function wallet() {
  const brewed = MeshWallet.brew();
  const words = Array.isArray(brewed) ? brewed : String(brewed).split(' ');
  const w = new MeshWallet({ networkId: 0, fetcher: provider, submitter: provider,
    key: { type: 'mnemonic', words } });
  await w.init();
  return w;
}
function sum(utxos) {
  return utxos.reduce((total, u) => total + (u.output.amount ?? []).reduce((n, a) => {
    check(a.unit === 'lovelace', 'La billetera contiene activos no previstos');
    return n + BigInt(a.quantity);
  }, 0n), 0n);
}
async function waitFunding(address) {
  const deadline = performance.now() + 180000;
  while (performance.now() < deadline) {
    const utxos = await provider.fetchAddressUTxOs(address);
    if (sum(utxos) === 100_000_000n) return utxos;
    await sleep(1000);
  }
  throw new Error('El faucet no produjo el saldo esperado en el plazo previsto');
}
async function timed(name, fn) {
  const t = performance.now();
  try { return await fn(); }
  finally { record.timingsMs[name] = +(performance.now() - t).toFixed(3); }
}
try {
  save();
  const savedParams = readFileSync(paramsFile);
  record.savedParametersSha256 = digest(savedParams);
  const params = await get('epochs/latest/parameters');
  const previous = JSON.parse(savedParams.toString('utf8'));
  const fields = ['protocol_major_ver','protocol_minor_ver','min_fee_a','min_fee_b','max_tx_size',
    'max_tx_ex_mem','max_tx_ex_steps','coins_per_utxo_size','price_mem','price_step'];
  record.parameters = Object.fromEntries(fields.map(k => [k, params[k]]));
  record.parameterDifferences = fields.filter(k => String(params[k]) !== String(previous[k]));
  check(record.parameterDifferences.length === 0, 'Cambiaron parámetros de referencia; revisar antes de transferir');
  const block = await get('blocks/latest');
  const genesis = await get('genesis', true);
  // Mismo criterio de reloj que el scaffold; se registra si hubo valores por defecto.
  const slotLengthMs = Number(genesis?.slot_length) > 0 ? Number(genesis.slot_length) * 1000 : 1000;
  const epochLength = Number(genesis?.epoch_length) > 0 ? Number(genesis.epoch_length) : 432000;
  const magic = Number.isSafeInteger(genesis?.network_magic) ? genesis.network_magic : undefined;
  check(Number.isFinite(Number(block.time)) && Number.isFinite(Number(block.slot)), 'Bloque sin reloj válido');
  const network = customNetwork({ name: 'devnet', magic,
    systemStart: Number(block.time) * 1000 - Number(block.slot) * slotLengthMs,
    slotLengthMs, epochLength });
  record.network = { slotLengthMs, epochLength, magic: magic ?? null, genesisAvailable: genesis !== null,
    initialBlock: { hash: block.hash, height: block.height, slot: block.slot, protocolVersion: block.protocol_version } };
  const a = await wallet(), b = await wallet();
  const sender = await a.getChangeAddress(), recipient = await b.getChangeAddress();
  check(sender.startsWith('addr_test1') && recipient.startsWith('addr_test1') && sender !== recipient,
    'Direcciones de prueba inválidas');
  record.sender = sender; record.recipient = recipient;
  await provider.addressTopup(sender, '100'); // ADA, no lovelace.
  const funded = await timed('faucetObservation', () => waitFunding(sender));
  const initial = sum(funded);
  record.senderInitialLovelace = initial.toString();
  record.initialUtxoCount = funded.length;
  const builder = new TxBuilder({ network, provider });
  const built = await timed('build', () => builder.build(output({ address: recipient, value: { lovelace: amount } }), { payer: a }));
  record.txHash = built.txHash;
  record.unsignedBytes = Buffer.from(built.tx, 'hex').length;
  record.builderFeeLovelace = String(built.fee);
  await timed('sign', () => built.sign());
  const signed = built.signedTx;
  check(typeof signed === 'string' && /^(?:[0-9a-f]{2})+$/i.test(signed), 'No se obtuvo CBOR firmado');
  record.signedBytes = Buffer.from(signed, 'hex').length;
  record.signedCborSha256 = digest(Buffer.from(signed, 'hex'));
  record.status = 'signed_not_submitted'; save();
  console.log(`Transacción preparada: ${record.txHash}`);
  console.log(`Evidencia: ${file}`);
  const beforeSubmit = performance.now();
  record.status = 'submission_started'; save();
  await timed('submit', () => built.submit());
  record.status = 'submitted'; save();
  const tx = await timed('indexerObservationAfterSubmit', async () => {
    const deadline = performance.now() + 180000;
    while (performance.now() < deadline) {
      const found = await get(`txs/${record.txHash}`, true);
      if (found) return found;
      await sleep(1000);
    }
    throw new Error('No se observó la transacción en el indexador; no implica rechazo');
  });
  record.timingsMs.submitToIndexerObservation = +(performance.now() - beforeSubmit).toFixed(3);
  record.indexedTransaction = tx;
  record.status = 'observed'; save();
  const utxos = await get(`txs/${record.txHash}/utxos`);
  record.indexedUtxos = utxos;
  const outputAmount = (address) => utxos.outputs.filter(o => o.address === address)
    .reduce((total, o) => total + o.amount.reduce((n, a) => {
      check(a.unit === 'lovelace', 'Activo inesperado en salida'); return n + BigInt(a.quantity);
    }, 0n), 0n);
  const paid = outputAmount(recipient), change = outputAmount(sender);
  const fee = BigInt(tx.fees);
  record.ledgerFeeLovelace = fee.toString();
  record.recipientLovelace = paid.toString(); record.changeLovelace = change.toString();
  record.baseFeeLovelace = (BigInt(params.min_fee_a) * BigInt(record.signedBytes) + BigInt(params.min_fee_b)).toString();
  record.checks = { recipientExact: paid === amount, conservation: initial === paid + change + fee,
    feeMatchesBuilder: fee === BigInt(built.fee), withinSizeLimit: record.signedBytes <= Number(params.max_tx_size),
    onlyExpectedAddresses: utxos.outputs.every(o => o.address === sender || o.address === recipient) };
  check(Object.values(record.checks).every(Boolean), 'No se cumplen todas las comprobaciones de referencia');
  record.status = 'observed_and_checked';
} catch (error) {
  record.error = { stage: record.status, message: error instanceof Error ? error.message : String(error), code: error?.code ?? null };
  record.status = 'error'; process.exitCode = 1;
} finally {
  record.finishedAt = new Date().toISOString(); save();
  console.log(stringify(record));
}
