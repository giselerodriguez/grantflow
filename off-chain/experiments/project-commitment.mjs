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
const file = resolve(directory, `project-commitment-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-004', startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'inline_witness', technicalDeposit: deposit.toString(), principalLovelace: '20000000', roleMode: 'same_opener_and_funder', status: 'preparing', timingsMs: {} };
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
  // Se continúa exactamente la apertura exitosa. No se crean nuevas billeteras.
  const openingPath = resolve(directory, 'project-opening-2026-12-11T02-08-12-311Z.json');
  const openingBytes = readFileSync(openingPath);
  const opening = JSON.parse(openingBytes);
  record.openingEvidenceSha256 = digest(openingBytes);
  check(opening.status === 'observed_and_checked' && Object.values(opening.checks).every(Boolean), 'Apertura no verificada');
  check(opening.txHash === 'd7e6ec068b80536221a73bbebe0ec08531e35a4d2cc543360910796ff61131c7' && opening.blueprintSha256 === record.blueprintSha256, 'Apertura distinta de la referencia');
  const privatePath = resolve(homedir(), '.local/state/grantflow/devnet', `${opening.localWalletId}.json`);
  const local = JSON.parse(readFileSync(privatePath, 'utf8'));
  check(local.networkMagic === 42 && local.address === opening.openerAddress, 'Billetera experimental incompatible');
  const w = new MeshWallet({ networkId: 0, fetcher: provider, submitter: provider, key: { type: 'mnemonic', words: local.words } });
  await w.init();
  const address = await w.getChangeAddress();
  const opener = deserializeAddress(address).pubKeyHash;
  check(address === opening.openerAddress && opener === opening.opener && address.startsWith('addr_test1'), 'Identidad de la billetera no coincide');
  record.opener = opener; record.funder = opener; record.openerAddress = address; record.localWalletId = opening.localWalletId;
  const agreement = opening.agreementHash;
  const seed = opening.seed;
  const code = await timed('parameterize', async () => applyParamsToScript(validator.compiledCode, [mConStr0([seed.txHash, seed.outputIndex]), opener, agreement]));
  const script = { code, version: 'V3' };
  const policy = resolveScriptHash(code, 'V3');
  const builder = new TxBuilder({ network, provider });
  const scriptAddress = builder.scriptAddress(script);
  check(policy === opening.policyId && scriptAddress === opening.scriptAddress && digest(Buffer.from(code,'hex')) === opening.appliedScriptCborSha256, 'Script parametrizado diferente');
  record.policyId = policy; record.scriptAddress = scriptAddress; record.appliedScriptBytes = code.length / 2;
  record.appliedScriptCborSha256 = digest(Buffer.from(code,'hex'));
  const hex = n => Buffer.from(n,'utf8').toString('hex');
  const projectUnit = policy + hex('PROJECT');
  const ref = opening.stateReferences.PROJECT[0];
  record.rootBefore = ref;
  const sameRef = (u, r) => u.input.txHash === r.txHash && u.input.outputIndex === r.outputIndex;
  const current = await timed('readProject', () => provider.fetchAddressUTxOs(scriptAddress));
  const root = current.find(u => sameRef(u, ref));
  check(root && current.length === 3, 'El proyecto ya cambió o la apertura no está disponible: no reintentar a ciegas');
  for (const n of ['PROJECT','REGISTRY','ORDERS']) {
    const r = opening.stateReferences[n][0];
    const u = current.find(x => sameRef(x,r));
    const original = opening.indexedUtxos.outputs.find(x => x.output_index === r.outputIndex);
    check(u && u.output.address === scriptAddress && u.output.amount.length === 2 && u.output.amount.some(a => a.unit === policy+hex(n) && BigInt(a.quantity) === 1n) && u.output.amount.some(a => a.unit === 'lovelace' && BigInt(a.quantity) === deposit) && u.output.plutusData === original.inline_datum, `Estado inicial ${n} no coincide`);
  }
  // Vector independiente para la raíz observada: Blake2b-256 del CBOR Plutus Data.
  // No se usa SHA-256 ni un truncado de Blake2b-512 para el identificador.
  check(ref.txHash === opening.txHash && ref.outputIndex === 0, 'Vector de identidad fuera de su ámbito');
  const name = '591304bfc2ddfc503923cf8e12f4df7645af5624163e82a85a612d62f9a4a112';
  record.commitmentSeedCbor = 'd8799f574752414e54464c4f572f434f4d4d49544d454e542f5631d8799f5820'+ref.txHash+'00ffff';
  record.commitmentId = name;
  const principal = 20_000_000n;
  const category = hex('EQUIPMENT');
  const commitmentAgreement = digest('GRANTFLOW/DEVNET/COMMITMENT/001');
  record.commitmentAgreementHash = commitmentAgreement; record.category = category;
  const terms = mConStr0([opener, commitmentAgreement, category, principal, deposit]);
  const nextRoot = mConStr0([1, agreement, mConStr0([]), 1, deposit]);
  const commitmentState = mConStr0([policy, name, opener, commitmentAgreement, category, principal, 0, 0, principal, deposit]);
  const parts = [spend.plutus({ utxo: root, script, redeemer: { data: mConStr0([]) } }), guard.pubKey({ keyHash: opener }),
    mint.plutus({ script, redeemer: { data: mConStr1([terms]) }, assets: { [name]: 1n } }),
    output({ address: scriptAddress, value: { lovelace: deposit, [projectUnit]: 1n }, datum: { type: 'inline', data: nextRoot } }),
    output({ address: scriptAddress, value: { lovelace: principal + deposit, [policy+name]: 1n }, datum: { type: 'inline', data: commitmentState } })];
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
  console.log(`Transacción de compromiso preparada: ${record.txHash}`);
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
  const states = utxos.outputs.filter(o => o.address === scriptAddress);
  const fee = BigInt(tx.fees);
  record.ledgerFeeLovelace = fee.toString();
  const inputCoin = utxos.inputs.reduce((n,o) => n + coin(o),0n);
  const outputCoin = utxos.outputs.reduce((n,o) => n + coin(o),0n);
  record.baseFeeLovelace = (BigInt(params.min_fee_a) * BigInt(record.signedBytes) + BigInt(params.min_fee_b)).toString();
  record.feeAboveBaseLovelace = (fee - BigInt(record.baseFeeLovelace)).toString();
  const locate = unit => states.filter(o => o.amount.some(a => a.unit === unit && BigInt(a.quantity) === 1n));
  const roots = locate(projectUnit), commitments = locate(policy+name);
  const expectedData = d => typeof d === 'bigint' || typeof d === 'number' ? { int: String(d) } : typeof d === 'string' ? { bytes: d } : { constructor: d.alternative, fields: d.fields.map(expectedData) };
  const normalize = d => d && ('int' in d ? {int:String(d.int)} : 'bytes' in d ? {bytes:d.bytes} : {constructor:d.constructor, fields:d.fields.map(normalize)});
  const datumMatches = (o,d) => o?.inline_datum_json && JSON.stringify(normalize(o.inline_datum_json)) === JSON.stringify(expectedData(d));
  const refOf = o => ({txHash:o.tx_hash, outputIndex:o.output_index});
  record.stateReferences = { PROJECT: roots.map(refOf), COMMITMENT: commitments.map(refOf) };
  const exactState = (o, amount, data) => !!o && coin(o) === amount && o.amount.length === 2 && datumMatches(o,data) && !o.reference_script_hash && !o.script_ref;
  record.checks = { valid: tx.invalid === false, rootConsumed: utxos.inputs.some(i => i.tx_hash === ref.txHash && i.output_index === ref.outputIndex),
    twoSuccessorStates: states.length === 2 && roots.length === 1 && commitments.length === 1,
    rootSuccessorExact: roots.length === 1 && exactState(roots[0],deposit,nextRoot),
    commitmentExact: commitments.length === 1 && exactState(commitments[0],principal+deposit,commitmentState),
    otherRegistriesNotConsumed: ['REGISTRY','ORDERS'].every(n => !utxos.inputs.some(i => opening.stateReferences[n].some(r => r.txHash === i.tx_hash && r.outputIndex === i.output_index))),
    conservation: inputCoin === outputCoin + fee, feeMatchesBuilder: fee === BigInt(built.fee),
    onlyExpectedAddresses: utxos.inputs.every(o => o.address === address || (o.tx_hash === ref.txHash && o.output_index === ref.outputIndex)) && utxos.outputs.every(o => o.address === address || o.address === scriptAddress) };
  // El endpoint puede no estar implementado por esta versión del indexador.
  try { record.indexedRedeemers = await get(`txs/${record.txHash}/redeemers`, true); }
  catch (error) { record.redeemerObservationError = error.message; }
  check(Object.values(record.checks).every(Boolean), 'El compromiso observado requiere revisión de comprobaciones');
  record.status = 'observed_and_checked';
} catch (error) {
  record.error = { stage: record.status, message: error instanceof Error ? error.message : String(error), code: error?.code ?? null, details: error?.details ?? null };
  record.status = 'error'; process.exitCode = 1;
} finally {
  record.finishedAt = new Date().toISOString(); save(); console.log(stringify(record));
}
