import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, TxBuilder, customNetwork, output, mint, spend, guard, referenceInput, mConStr2, applyParamsToScript, mConStr0, mConStr1, deserializeAddress, resolveScriptHash } from '@meshsdk/core';

// Laboratorio exclusivamente local: no se cargan .env ni claves existentes.
const base = 'http://localhost:8080/api/v1/';
const admin = 'http://localhost:10000';
const provider = new YaciProvider(base, admin);
const deposit = 5_000_000n;
const directory = resolve('../spec/experiments/cardano/runs');
const paramsFile = resolve('../spec/experiments/cardano/devnet-protocol-parameters.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(directory, { recursive: true });
const file = resolve(directory, `replay-setup-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-007A', startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'inline_witness', technicalDeposit: deposit.toString(), approvedAmountLovelace: '6000000', roleMode: 'reuse_verified_recipient', status: 'preparing', timingsMs: {} };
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
  record.opener = opener; record.openerAddress = address; record.localWalletId = opening.localWalletId;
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
  const registryUnit = policy + hex('REGISTRY');
  const commitmentPath = resolve(directory, 'project-commitment-2026-12-11T02-14-52-208Z.json');
  const commitmentBytes = readFileSync(commitmentPath);
  const commitment = JSON.parse(commitmentBytes);
  record.commitmentEvidenceSha256 = digest(commitmentBytes);
  check(commitment.status === 'observed_and_checked' && Object.values(commitment.checks).every(Boolean), 'Compromiso no verificado');
  check(commitment.txHash === '7ec25b44c790977cf73d5a33f171b54a992112cf52790a20b539aa81f0b09663' && commitment.policyId === policy && commitment.blueprintSha256 === record.blueprintSha256 && commitment.openingEvidenceSha256 === record.openingEvidenceSha256, 'Compromiso fuera de la línea base');
  // Continuar exclusivamente el estado confirmado por GF-CARDANO-006.
  const oldNeedBytes = readFileSync(resolve(directory, 'project-need-2026-12-11T02-21-50-815Z.json'));
  const oldNeed = JSON.parse(oldNeedBytes);
  const settlementBytes = readFileSync(resolve(directory, 'project-settlement-2026-12-11T02-27-04-601Z.json'));
  const settlement = JSON.parse(settlementBytes);
  record.needEvidenceSha256 = digest(oldNeedBytes);
  record.settlementEvidenceSha256 = digest(settlementBytes);
  for (const e of [oldNeed, settlement]) {
    check(e.status === 'observed_and_checked' && Object.values(e.checks).every(Boolean) && e.policyId === policy && e.blueprintSha256 === record.blueprintSha256 && e.openingEvidenceSha256 === record.openingEvidenceSha256 && e.commitmentEvidenceSha256 === record.commitmentEvidenceSha256, 'Evidencia anterior no válida');
  }
  check(settlement.txHash === 'd7bd96b00781f29ff8f87a0b332e80283ced288ae240511c35a308e187806fc3' && settlement.needEvidenceSha256 === record.needEvidenceSha256, 'Liquidación anterior incompatible');
  check(BigInt(settlement.financial.balance) === 8_000_000n && BigInt(settlement.financial.paid) === 12_000_000n, 'Saldos previos inesperados');
  const previousRefs = settlement.stateReferences;
  const rootRef = previousRefs.PROJECT[0], registryRef = previousRefs.REGISTRY[0], oldNodeRef = previousRefs.REGISTRY_NODE[0], orderRef = previousRefs.ORDERS[0], commitmentRef = previousRefs.COMMITMENT[0], oldNeedRef = previousRefs.NEED[0], receiptRef = previousRefs.RECEIPT[0];
  record.rootReference = rootRef; record.predecessorBefore = registryRef; record.commitmentReference = commitmentRef;
  const sameRef = (u,r) => u.input.txHash === r.txHash && u.input.outputIndex === r.outputIndex;
  const current = await timed('readProject', () => provider.fetchAddressUTxOs(scriptAddress));
  check(current.length === 7, 'Estado del proyecto distinto de GF-CARDANO-006; no reintentar a ciegas');
  const expected = [
    ['PROJECT',rootRef,commitment,projectUnit,deposit],
    ['REGISTRY',registryRef,oldNeed,registryUnit,deposit],
    ['REGISTRY_NODE',oldNodeRef,oldNeed,policy+oldNeed.registryNodeTokenName,deposit],
    ['ORDERS',orderRef,settlement,policy+hex('ORDERS'),deposit],
    ['COMMITMENT',commitmentRef,settlement,policy+commitment.commitmentId,13_000_000n],
    ['NEED_PAID',oldNeedRef,settlement,policy+oldNeed.needTokenName,deposit],
    ['RECEIPT',receiptRef,settlement,policy+settlement.receiptTokenName,deposit]
  ];
  for (const [label,r,evidence,unit,ada] of expected) {
    const u = current.find(x => sameRef(x,r));
    const original = evidence.indexedUtxos.outputs.find(x => x.tx_hash === r.txHash && x.output_index === r.outputIndex);
    check(u && original && u.output.address === scriptAddress && u.output.amount.length === 2 && u.output.amount.some(a => a.unit === unit && BigInt(a.quantity) === 1n) && u.output.amount.some(a => a.unit === 'lovelace' && BigInt(a.quantity) === ada) && u.output.plutusData === original.inline_datum, `Estado ${label} no coincide`);
  }
  const root = current.find(u => sameRef(u,rootRef));
  const predecessor = current.find(u => sameRef(u,registryRef));
  // Reutilizar el destinatario ya verificado, sin generar claves ni financiar otra billetera.
  const recipient = oldNeed.recipient, recipientAddress = oldNeed.recipientAddress, recipientWalletId = oldNeed.recipientWalletId;
  check(deserializeAddress(recipientAddress).pubKeyHash === recipient && recipient !== opener, 'Destinatario incompatible');
  record.recipient = recipient; record.recipientAddress = recipientAddress; record.recipientWalletId = recipientWalletId;
  const namespace = hex('GRANTFLOW-DEVNET'), obligationReference = hex('EQUIPMENT-008');
  const key = '2f77f3b0febc5237087d1853bb98636be0c93954b0d4a178efdf576227b35f54', nodeName = '86548f74507a9c699be08b02cf949614076b48b90549003ba3e7c63e9f20c51b', needName = '9c7d388e521040cb14af1387234a20f4c99e96fa187d1d67f5b76e9cc076bfc7';
  record.identityVectors = {"obligation": {"cbor": "d8799f574752414e54464c4f572f4f424c49474154494f4e2f5631504752414e54464c4f572d4445564e45544d45515549504d454e542d303038ff", "hash": "2f77f3b0febc5237087d1853bb98636be0c93954b0d4a178efdf576227b35f54"}, "registry": {"cbor": "d8799f554752414e54464c4f572f52454749535452592f563158202f77f3b0febc5237087d1853bb98636be0c93954b0d4a178efdf576227b35f54ff", "hash": "86548f74507a9c699be08b02cf949614076b48b90549003ba3e7c63e9f20c51b"}, "need": {"cbor": "d8799f514752414e54464c4f572f4e4545442f563158202f77f3b0febc5237087d1853bb98636be0c93954b0d4a178efdf576227b35f54ff", "hash": "9c7d388e521040cb14af1387234a20f4c99e96fa187d1d67f5b76e9cc076bfc7"}};
  check(key < oldNeed.obligationKey, 'La clave debe caer antes de la obligación existente');
  const category = hex('EQUIPMENT');
  check(category === commitment.category, 'Categoría no coincide con el compromiso');
  const approved = 6_000_000n;
  const evidenceHash = digest('GRANTFLOW/DEVNET/EQUIPMENT-008/EVIDENCE');
  record.authorityNamespace = namespace; record.obligationReference = obligationReference; record.obligationKey = key; record.registryNodeTokenName = nodeName; record.needTokenName = needName; record.category = category; record.evidenceHash = evidenceHash;
  const terms = mConStr0([namespace, obligationReference, category, approved, recipient, evidenceHash, deposit, deposit]);
  const none = mConStr1([]), some = mConStr0([key]);
  const nextRegistry = mConStr0([policy, mConStr0([none,some]), deposit]);
  const newRegistry = mConStr0([policy, mConStr0([some,mConStr0([oldNeed.obligationKey])]), deposit]);
  const needState = mConStr0([policy,key,category,approved,0,recipient,evidenceHash,deposit]);
  const parts = [referenceInput({ utxo: root }), spend.plutus({ utxo: predecessor, script, redeemer: { data: mConStr1([key]) } }), guard.pubKey({ keyHash: opener }),
    mint.plutus({ script, redeemer: { data: mConStr2([terms]) }, assets: { [nodeName]: 1n, [needName]: 1n } }),
    output({ address: scriptAddress, value: { lovelace: deposit, [registryUnit]: 1n }, datum: { type: 'inline', data: nextRegistry } }),
    output({ address: scriptAddress, value: { lovelace: deposit, [policy+nodeName]: 1n }, datum: { type: 'inline', data: newRegistry } }),
    output({ address: scriptAddress, value: { lovelace: deposit, [policy+needName]: 1n }, datum: { type: 'inline', data: needState } })];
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
  check(record.builderExUnits && BigInt(record.builderExUnits.mem) <= BigInt(params.max_tx_ex_mem) && BigInt(record.builderExUnits.steps) <= BigInt(params.max_tx_ex_steps), 'Presupuesto declarado supera el límite o no está disponible');
  record.status = 'signed_not_submitted'; save();
  console.log(`Transacción de necesidad preparada: ${record.txHash}`);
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
  const registries = locate(registryUnit), nodes = locate(policy+nodeName), needs = locate(policy+needName);
  const expectedData = d => typeof d === 'bigint' || typeof d === 'number' ? { int: String(d) } : typeof d === 'string' ? { bytes: d } : { constructor: d.alternative, fields: d.fields.map(expectedData) };
  const normalize = d => d && ('int' in d ? {int:String(d.int)} : 'bytes' in d ? {bytes:d.bytes} : {constructor:d.constructor, fields:d.fields.map(normalize)});
  const datumMatches = (o,d) => o?.inline_datum_json && JSON.stringify(normalize(o.inline_datum_json)) === JSON.stringify(expectedData(d));
  const refOf = o => ({txHash:o.tx_hash, outputIndex:o.output_index});
  record.stateReferences = { PROJECT:[rootRef], REGISTRY:registries.map(refOf), REGISTRY_NODE:nodes.map(refOf), NEED:needs.map(refOf), ORDERS:[orderRef], COMMITMENT:[commitmentRef], PREVIOUS_NEED:[oldNeedRef], PREVIOUS_REGISTRY_NODE:[oldNodeRef], PREVIOUS_RECEIPT:[receiptRef] };
  const exactState = (o, amount, data) => !!o && coin(o) === amount && o.amount.length === 2 && datumMatches(o,data) && !o.reference_script_hash && !o.script_ref;
  const matchesRef = (o,r) => (o.tx_hash ?? o.txHash ?? o.input?.txHash) === r.txHash && (o.output_index ?? o.outputIndex ?? o.input?.outputIndex) === r.outputIndex;
  const consumed = r => utxos.inputs.some(i => matchesRef(i,r));
  const refs = tx.reference_inputs ?? [];
  record.checks = { valid: tx.invalid === false, predecessorConsumed: consumed(registryRef), rootReadOnly: Array.isArray(refs) && refs.length === 1 && refs.some(i => matchesRef(i,rootRef)) && !consumed(rootRef),
    threeSuccessorStates: states.length === 3 && registries.length === 1 && nodes.length === 1 && needs.length === 1,
    registrySuccessorExact: registries.length === 1 && exactState(registries[0],deposit,nextRegistry),
    registryNodeExact: nodes.length === 1 && exactState(nodes[0],deposit,newRegistry),
    needExact: needs.length === 1 && exactState(needs[0],deposit,needState),
    otherStatesNotConsumed: [commitmentRef,orderRef,oldNeedRef,oldNodeRef,receiptRef].every(r=>!consumed(r)),
    conservation: inputCoin === outputCoin + fee, feeMatchesBuilder: fee === BigInt(built.fee),
    onlyExpectedAddresses: utxos.inputs.every(o => o.address === address || matchesRef(o,registryRef)) && utxos.outputs.every(o => o.address === address || o.address === scriptAddress) };
  // El endpoint puede no estar implementado por esta versión del indexador.
  try { record.indexedRedeemers = await get(`txs/${record.txHash}/redeemers`, true); }
  catch (error) { record.redeemerObservationError = error.message; }
  check(Object.values(record.checks).every(Boolean), 'La necesidad observada requiere revisión de comprobaciones');
  record.status = 'observed_and_checked';
} catch (error) {
  record.error = { stage: record.status, message: error instanceof Error ? error.message : String(error), code: error?.code ?? null, details: error?.details ?? null };
  record.status = 'error'; process.exitCode = 1;
} finally {
  record.finishedAt = new Date().toISOString(); save();
  console.log(stringify({experiment:record.experiment,status:record.status,txHash:record.txHash,checks:record.checks,fee:record.ledgerFeeLovelace,signedBytes:record.signedBytes,timingsMs:record.timingsMs,error:record.error && {stage:record.error.stage,code:record.error.code,message:String(record.error.message).slice(0,600)},evidence:file}));
}
