import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, TxBuilder, customNetwork, output, mint, spend, guard, applyParamsToScript, mConStr0, mConStr1, deserializeAddress, resolveScriptHash } from '@meshsdk/core';

// Laboratorio exclusivamente local: no se cargan .env ni claves existentes.
const base = 'http://localhost:8080/api/v1/';
const admin = 'http://localhost:10000';
const provider = new YaciProvider(base, admin);
const deposit = 5_000_000n;
const directory = resolve('../spec/experiments/cardano/runs');
const paramsFile = resolve('../spec/experiments/cardano/devnet-protocol-parameters.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(directory, { recursive: true });
const file = resolve(directory, `project-opening-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-003', startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'inline_witness', technicalDepositPerState: deposit.toString(), status: 'preparing', timingsMs: {} };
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
  return { w, words };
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
    if (sum(utxos) === 110_000_000n && utxos.length >= 2) return utxos;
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
    'max_tx_ex_mem','max_tx_ex_steps','coins_per_utxo_size','price_mem','price_step',
    'collateral_percent','max_collateral_inputs','min_fee_ref_script_cost_per_byte'];
  record.parameters = Object.fromEntries(fields.map(k => [k, params[k]]));
  record.parameterDifferences = fields.filter(k => String(params[k]) !== String(previous[k]));
  check(record.parameterDifferences.length === 0, 'Cambiaron los parámetros de referencia');
  const block = await get('blocks/latest');
  const genesis = await get('genesis');
  check(Number(genesis.network_magic) === 42, 'Se requiere el devnet experimental magic 42');
  const slotLengthMs = Number(genesis.slot_length) * 1000;
  const epochLength = Number(genesis.epoch_length);
  check(slotLengthMs > 0 && epochLength > 0 && Number.isFinite(Number(block.time)) && Number.isFinite(Number(block.slot)), 'Reloj de red inválido');
  const network = customNetwork({ name: 'devnet', magic: 42,
    systemStart: Number(block.time) * 1000 - Number(block.slot) * slotLengthMs, slotLengthMs, epochLength });
  record.network = { magic: 42, slotLengthMs, epochLength, initialBlock: { hash: block.hash, height: block.height, slot: block.slot, protocolVersion: block.protocol_version } };
  const blueprintBytes = readFileSync(resolve('../blueprint/plutus.json'));
  record.blueprintSha256 = digest(blueprintBytes);
  check(record.blueprintSha256 === '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4', 'Blueprint diferente de la línea base 04-F');
  const blueprint = JSON.parse(blueprintBytes);
  const validator = blueprint.validators.find(v => v.title === 'project.project.mint');
  check(blueprint.preamble.plutusVersion === 'v3' && validator?.parameters?.map(p => p.title).join(',') === 'seed,opener,agreement_hash', 'Esquema inesperado del blueprint');
  record.unappliedScriptBytes = validator.compiledCode.length / 2;
  record.unappliedScriptHash = validator.hash;
  const { w, words } = await wallet();
  const address = await w.getChangeAddress();
  const opener = deserializeAddress(address).pubKeyHash;
  check(address.startsWith('addr_test1') && /^[0-9a-f]{56}$/.test(opener), 'Billetera de prueba inválida');
  record.openerAddress = address; record.opener = opener;
  // La clave se conserva exclusivamente fuera del repositorio, para continuar el experimento.
  const privateDir = resolve(homedir(), '.local/state/grantflow/devnet');
  mkdirSync(privateDir, { recursive: true, mode: 0o700 });
  const privateFile = resolve(privateDir, `opening-${stamp}.json`);
  writeFileSync(privateFile, stringify({ networkMagic: 42, address, words }) + '\n', { mode: 0o600, flag: 'wx' });
  record.localWalletId = `opening-${stamp}`; // identificador, no palabras de recuperación.
  record.status = 'funding'; save();
  await provider.addressTopup(address, '100');
  await provider.addressTopup(address, '10');
  const funded = await timed('faucetObservation', () => waitFunding(address));
  const seed = funded.find(u => sum([u]) === 100_000_000n);
  check(seed !== undefined, 'No se encontró una semilla de 100 ADA separada del colateral');
  record.fundedUtxos = funded.map(u => ({ input: u.input, amount: u.output.amount }));
  record.seed = seed.input;
  const agreement = digest('GRANTFLOW/DEVNET/OPENING/04-F');
  record.agreementHash = agreement;
  // Aiken stdlib v4: OutputReference = Constr(0, [ByteArray, Int]).
  // mTxOutRef añade un constructor alrededor del hash en Mesh 2.0.1.
  const seedData = mConStr0([seed.input.txHash, seed.input.outputIndex]);
  record.seedEncoding = 'aiken-v4-output-reference-flat';
  record.seedParameter = seedData;
  const code = await timed('parameterize', async () => applyParamsToScript(validator.compiledCode, [seedData, opener, agreement]));
  const script = { code, version: 'V3' };
  const policy = resolveScriptHash(code, 'V3');
  const builder = new TxBuilder({ network, provider });
  const scriptAddress = builder.scriptAddress(script);
  check(deserializeAddress(scriptAddress).scriptHash === policy && scriptAddress.startsWith('addr_test1'), 'Dirección de contrato incompatible');
  record.policyId = policy; record.scriptAddress = scriptAddress; record.appliedScriptBytes = code.length / 2;
  record.appliedScriptCborSha256 = digest(Buffer.from(code, 'hex'));
  const names = ['PROJECT','REGISTRY','ORDERS'];
  const hex = n => Buffer.from(n, 'utf8').toString('hex');
  const none = mConStr1([]);
  const empty = mConStr0([none, none]);
  const datums = [mConStr0([1, agreement, mConStr0([]), 0, deposit]),
    mConStr0([policy, empty, deposit]), mConStr0([policy, empty, none, deposit])];
  const parts = [spend.pubKey({ utxo: seed }), guard.pubKey({ keyHash: opener }),
    mint.plutus({ script, redeemer: { data: mConStr0([]) }, assets: Object.fromEntries(names.map(n => [hex(n), 1n])) }),
    ...names.map((n,i) => output({ address: scriptAddress, value: { lovelace: deposit, [policy+hex(n)]: 1n }, datum: { type: 'inline', data: datums[i] } }))];
  record.status = 'building'; save();
  const built = await timed('build', () => builder.build(parts, { payer: w, topUpCollateral: false }));
  record.txHash = built.txHash;
  record.unsignedBytes = Buffer.from(built.tx, 'hex').length;
  record.builderFeeLovelace = String(built.fee);
  record.builderExUnits = built.exUnits ?? null;
  record.status = 'signing'; save();
  await timed('sign', () => built.sign());
  const signed = built.signedTx;
  check(typeof signed === 'string' && /^(?:[0-9a-f]{2})+$/i.test(signed), 'No se obtuvo CBOR firmado');
  record.signedBytes = signed.length / 2;
  record.signedCborSha256 = digest(Buffer.from(signed, 'hex'));
  check(record.signedBytes <= Number(params.max_tx_size), 'Tamaño firmado supera el límite reportado');
  record.status = 'signed_not_submitted'; save();
  console.log(`Transacción de apertura preparada: ${record.txHash}`);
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
    throw new Error('No se observó la transacción; no implica rechazo');
  });
  record.timingsMs.submitToIndexerObservation = +(performance.now() - beforeSubmit).toFixed(3);
  record.indexedTransaction = tx; record.status = 'observed'; save();
  const utxos = await get(`txs/${record.txHash}/utxos`);
  record.indexedUtxos = utxos;
  const coin = o => (o.amount ?? []).filter(a => a.unit === 'lovelace').reduce((n,a) => n + BigInt(a.quantity),0n);
  const hasToken = (o, n) => o.amount.some(a => a.unit === policy + hex(n) && BigInt(a.quantity) === 1n);
  const states = utxos.outputs.filter(o => o.address === scriptAddress);
  const fee = BigInt(tx.fees);
  record.ledgerFeeLovelace = fee.toString();
  const inputCoin = utxos.inputs.reduce((n,o) => n + coin(o),0n);
  const outputCoin = utxos.outputs.reduce((n,o) => n + coin(o),0n);
  record.technicalLockedLovelace = states.reduce((n,o) => n + coin(o),0n).toString();
  record.baseFeeLovelace = (BigInt(params.min_fee_a) * BigInt(record.signedBytes) + BigInt(params.min_fee_b)).toString();
  record.feeAboveBaseLovelace = (fee - BigInt(record.baseFeeLovelace)).toString();
  record.stateReferences = Object.fromEntries(names.map(n => [n, states.filter(o => hasToken(o,n)).map(o => ({ txHash: o.tx_hash, outputIndex: o.output_index }))]));
  record.checks = { valid: tx.invalid === false, seedConsumed: utxos.inputs.some(i => i.tx_hash === seed.input.txHash && i.output_index === seed.input.outputIndex),
    threeStates: states.length === 3, expectedTokens: names.every(n => states.filter(o => hasToken(o,n)).length === 1),
    exactDeposits: states.every(o => coin(o) === deposit && o.amount.length === 2),
    inlineDatums: states.every(o => typeof o.inline_datum === 'string' && o.inline_datum.length > 0),
    noReferenceScriptsOnStates: states.every(o => !o.reference_script_hash && !o.script_ref),
    conservation: inputCoin === outputCoin + fee, feeMatchesBuilder: fee === BigInt(built.fee),
    onlyExpectedAddresses: utxos.outputs.every(o => o.address === address || o.address === scriptAddress) };
  // El endpoint puede no estar implementado por esta versión del indexador.
  try { record.indexedRedeemers = await get(`txs/${record.txHash}/redeemers`, true); }
  catch (error) { record.redeemerObservationError = error.message; }
  check(Object.values(record.checks).every(Boolean), 'La apertura observada requiere revisión de comprobaciones');
  record.status = 'observed_and_checked';
} catch (error) {
  record.error = { stage: record.status, message: error instanceof Error ? error.message : String(error), code: error?.code ?? null, details: error?.details ?? null };
  record.status = 'error'; process.exitCode = 1;
} finally {
  record.finishedAt = new Date().toISOString(); save(); console.log(stringify(record));
}
