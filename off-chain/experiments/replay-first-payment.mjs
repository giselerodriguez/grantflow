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
const file = resolve(directory, `replay-first-payment-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-007B', startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'inline_witness', technicalDeposit: deposit.toString(), amountLovelace: '3000000', roleMode: 'same_opener_and_funder_distinct_recipient', status: 'preparing', timingsMs: {} };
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
  const needBytes = readFileSync(resolve(directory, 'project-need-2026-12-11T02-21-50-815Z.json'));
  const oldNeed = JSON.parse(needBytes);
  record.needEvidenceSha256 = digest(needBytes);
  check(oldNeed.status === 'observed_and_checked' && Object.values(oldNeed.checks).every(Boolean) && oldNeed.txHash === 'a197c99774f2110226affad98f4d6c40f6cf7309eea72bb086b0dca3a4302a5b' && oldNeed.policyId === policy && oldNeed.blueprintSha256 === record.blueprintSha256 && oldNeed.commitmentEvidenceSha256 === record.commitmentEvidenceSha256 && oldNeed.openingEvidenceSha256 === record.openingEvidenceSha256, 'Necesidad fuera de la línea base');
  const settlementBytes = readFileSync(resolve(directory, 'project-settlement-2026-12-11T02-27-04-601Z.json'));
  const settlement = JSON.parse(settlementBytes);
  record.settlementEvidenceSha256 = digest(settlementBytes);
  check(settlement.status === 'observed_and_checked' && Object.values(settlement.checks).every(Boolean) && settlement.txHash === 'd7bd96b00781f29ff8f87a0b332e80283ced288ae240511c35a308e187806fc3' && settlement.policyId === policy && settlement.needEvidenceSha256 === record.needEvidenceSha256 && settlement.commitmentEvidenceSha256 === record.commitmentEvidenceSha256 && settlement.openingEvidenceSha256 === record.openingEvidenceSha256 && settlement.blueprintSha256 === record.blueprintSha256, 'Liquidación anterior no verificada');
  const setupBytes = readFileSync(resolve(directory, 'replay-setup-2026-12-11T02-40-09-869Z.json'));
  const need = JSON.parse(setupBytes);
  record.setupEvidenceSha256 = digest(setupBytes);
  check(record.setupEvidenceSha256 === '03c2388597e2dba6a456270485f13f5ad1d9eba77329808f432b5d4b1ff1416d' && need.status === 'observed_and_checked' && Object.values(need.checks).every(Boolean) && need.policyId === policy && need.blueprintSha256 === record.blueprintSha256 && need.settlementEvidenceSha256 === record.settlementEvidenceSha256 && need.needEvidenceSha256 === record.needEvidenceSha256 && need.commitmentEvidenceSha256 === record.commitmentEvidenceSha256 && need.openingEvidenceSha256 === record.openingEvidenceSha256, 'Escenario de replay no verificado');
  const refs = need.stateReferences;
  const rootRef = refs.PROJECT[0], registryRef = refs.REGISTRY[0], nodeRef = refs.REGISTRY_NODE[0], orderRef = refs.PREVIOUS_RECEIPT[0], commitmentRef = refs.COMMITMENT[0], needRef = refs.NEED[0];
  const sentinelRef = refs.ORDERS[0], previousNeedRef = refs.PREVIOUS_NEED[0], previousNodeRef = refs.PREVIOUS_REGISTRY_NODE[0];
  record.rootReference = rootRef; record.predecessorBefore = orderRef; record.commitmentReference = commitmentRef; record.needReference = needRef;
  const sameRef = (u,r) => u.input.txHash === r.txHash && u.input.outputIndex === r.outputIndex;
  const current = await timed('readProject', () => provider.fetchAddressUTxOs(scriptAddress));
  check(current.length === 9, 'Estado del proyecto distinto al esperado: no reintentar a ciegas');
  const orderUnit = policy + settlement.receiptTokenName, commitmentUnit = policy + commitment.commitmentId, needUnit = policy + need.needTokenName;
  const expected = [['PROJECT',rootRef,commitment,projectUnit,deposit],['REGISTRY',registryRef,need,registryUnit,deposit],['REGISTRY_NODE',nodeRef,need,policy+need.registryNodeTokenName,deposit],['ORDERS',sentinelRef,settlement,policy+hex('ORDERS'),deposit],['PREVIOUS_RECEIPT',orderRef,settlement,orderUnit,deposit],['COMMITMENT',commitmentRef,settlement,commitmentUnit,13_000_000n],['NEED',needRef,need,needUnit,deposit],['PREVIOUS_NEED',previousNeedRef,settlement,policy+oldNeed.needTokenName,deposit],['PREVIOUS_REGISTRY_NODE',previousNodeRef,oldNeed,policy+oldNeed.registryNodeTokenName,deposit]];
  for (const [label,r,evidence,unit,ada] of expected) {
    const u = current.find(x => sameRef(x,r));
    const original = evidence.indexedUtxos.outputs.find(x => x.tx_hash === r.txHash && x.output_index === r.outputIndex);
    check(u && original && u.output.address === scriptAddress && u.output.amount.length === 2 && u.output.amount.some(a => a.unit === unit && BigInt(a.quantity) === 1n) && u.output.amount.some(a => a.unit === 'lovelace' && BigInt(a.quantity) === ada) && u.output.plutusData === original.inline_datum, `Estado ${label} no coincide`);
  }
  const root = current.find(u => sameRef(u,rootRef)), predecessor = current.find(u => sameRef(u,orderRef)), debit = current.find(u => sameRef(u,commitmentRef)), credit = current.find(u => sameRef(u,needRef));
  const amount = 3_000_000n, principal = 20_000_000n, priorDisbursed = 12_000_000n, priorBalance = 8_000_000n, approved = 6_000_000n;
  check(commitment.funder === opener && commitment.category === need.category && BigInt(need.approvedAmountLovelace) === approved && BigInt(commitment.principalLovelace) === principal && BigInt(settlement.financial.balance) === priorBalance && BigInt(settlement.financial.disbursed) === priorDisbursed && priorBalance >= amount && approved >= 2n*amount, 'Términos financieros distintos del escenario');
  const namespace = hex('GRANTFLOW-DEVNET'), orderReference = hex('ORDER-003');
  const orderId = 'ec4866edfaecec85fcfb8266ac0a8e93aa3933eb3b381e26e98410bb817e94cc', receiptName = 'b800e94ff05fa6ec1cfbe70b9a13eedb2e549f52b300501b3593670526663ef4', contentHash = '22a873583d8c4dd93dc18ab57ea44f0a8cd6024fb28133432909784b689691d2';
  check(settlement.orderId < orderId, 'Orden fuera del intervalo previsto');
  record.identityVectors = {"order": {"cbor": "d8799f524752414e54464c4f572f4f524445522f5631d8799f504752414e54464c4f572d4445564e4554494f524445522d303033ffff", "hash": "ec4866edfaecec85fcfb8266ac0a8e93aa3933eb3b381e26e98410bb817e94cc"}, "receipt": {"cbor": "d8799f581a4752414e54464c4f572f4f524445522d524543454950542f56315820ec4866edfaecec85fcfb8266ac0a8e93aa3933eb3b381e26e98410bb817e94ccff", "hash": "b800e94ff05fa6ec1cfbe70b9a13eedb2e549f52b300501b3593670526663ef4"}, "content": {"cbor": "d8799f581a4752414e54464c4f572f4f524445522d434f4e54454e542f5631581c7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42582062a946e161a48cdc536290f658847e1f1e384112683bf8f55528d29f92b1dcde434144415820ec4866edfaecec85fcfb8266ac0a8e93aa3933eb3b381e26e98410bb817e94cc9fd8799f5820591304bfc2ddfc503923cf8e12f4df7645af5624163e82a85a612d62f9a4a11258202f77f3b0febc5237087d1853bb98636be0c93954b0d4a178efdf576227b35f541a002dc6c0581c56f50e6b09ed92a538af4408fa146d760bc6c1694f42f2e424b64a7f58207ee38882dc483235c28ddcc66b3524c6ce765c9a652d3e364b923765e810ade64945515549504d454e54581caa7f32e6c5d26b483d4dc9d6904e3a41af56dd565c651b4f5a4a2d395820d388eb05e4a8137306915f62ad12fb3472fa9cfa159db33051b408d1d22f06151a005b8d80ffffff", "hash": "22a873583d8c4dd93dc18ab57ea44f0a8cd6024fb28133432909784b689691d2"}};
  record.orderId = orderId; record.receiptTokenName = receiptName; record.contentHash = contentHash;
  record.recipient = need.recipient; record.recipientWalletId = need.recipientWalletId;
  // El contrato exige una dirección enterprise sin credencial de stake.
  const paymentAddress = 'addr_test1vz487vhxchfxkjpafhyadyzw8fq674ka2ewx2x60tf9z6wgtkwe88';
  check(deserializeAddress(paymentAddress).pubKeyHash === need.recipient, 'Dirección de pago no coincide con destinatario');
  record.paymentAddress = paymentAddress;
  const flat = r => mConStr0([r.txHash,r.outputIndex]);
  const con3 = fields => ({ alternative:3, fields });
  const terms = mConStr0([mConStr0([namespace,orderReference]),flat(orderRef),deposit]);
  const line = mConStr0([flat(commitmentRef),flat(needRef),amount]);
  const batch = mConStr2([terms,[line]]), follow = con3([flat(commitmentRef)]);
  const none = mConStr1([]), some = x => mConStr0([x]);
  const nextOrder = mConStr0([policy,mConStr0([some(settlement.orderId),some(orderId)]),some(settlement.contentHash),deposit]);
  const receipt = mConStr0([policy,mConStr0([some(orderId),none]),some(contentHash),deposit]);
  const nextCommitment = mConStr0([policy,commitment.commitmentId,commitment.funder,commitment.commitmentAgreementHash,commitment.category,principal,priorDisbursed+amount,0,priorBalance-amount,deposit]);
  const nextNeed = mConStr0([policy,need.obligationKey,need.category,approved,amount,need.recipient,need.evidenceHash,deposit]);
  const payment = mConStr0([hex('GRANTFLOW/PAYMENT/V1'),policy,flat(commitmentRef),orderId,need.obligationKey]);
  const stateOutput = (unit,value,data) => output({address:scriptAddress,value:{lovelace:value,[unit]:1n},datum:{type:'inline',data}});
  const parts = [referenceInput({utxo:root}),spend.plutus({utxo:debit,script,redeemer:{data:batch}}),spend.plutus({utxo:credit,script,redeemer:{data:follow}}),spend.plutus({utxo:predecessor,script,redeemer:{data:follow}}),guard.pubKey({keyHash:opener}),mint.plutus({script,redeemer:{data:con3([flat(commitmentRef)])},assets:{[receiptName]:1n}}),stateOutput(commitmentUnit,priorBalance-amount+deposit,nextCommitment),stateOutput(needUnit,deposit,nextNeed),stateOutput(orderUnit,deposit,nextOrder),stateOutput(policy+receiptName,deposit,receipt),output({address:paymentAddress,value:{lovelace:amount},datum:{type:'inline',data:payment}})];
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
  console.log(`Transacción de liquidación preparada: ${record.txHash}`);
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
  const commitments = locate(commitmentUnit), needs = locate(needUnit), orders = locate(orderUnit), receipts = locate(policy+receiptName);
  const expectedData = d => typeof d === 'bigint' || typeof d === 'number' ? { int: String(d) } : typeof d === 'string' ? { bytes: d } : { constructor: d.alternative, fields: d.fields.map(expectedData) };
  const normalize = d => d && ('int' in d ? {int:String(d.int)} : 'bytes' in d ? {bytes:d.bytes} : {constructor:d.constructor,fields:d.fields.map(normalize)});
  const datumMatches = (o,d) => o?.inline_datum_json && JSON.stringify(normalize(o.inline_datum_json)) === JSON.stringify(expectedData(d));
  const exactState = (o,value,data) => !!o && coin(o) === value && o.amount.length === 2 && datumMatches(o,data) && !o.reference_script_hash && !o.script_ref;
  const refOf = o => ({txHash:o.tx_hash,outputIndex:o.output_index});
  const matchesRef = (o,r) => (o.tx_hash ?? o.txHash ?? o.input?.txHash) === r.txHash && (o.output_index ?? o.outputIndex ?? o.input?.outputIndex) === r.outputIndex;
  const consumed = r => utxos.inputs.some(i => matchesRef(i,r));
  const referenceInputs = tx.reference_inputs ?? [];
  const payments = utxos.outputs.filter(o=>o.address===paymentAddress);
  record.stateReferences = {PROJECT:[rootRef],REGISTRY:[registryRef],REGISTRY_NODE:[nodeRef],COMMITMENT:commitments.map(refOf),NEED:needs.map(refOf),ORDERS:[sentinelRef],PREVIOUS_RECEIPT:orders.map(refOf),RECEIPT:receipts.map(refOf),PREVIOUS_NEED:[previousNeedRef],PREVIOUS_REGISTRY_NODE:[previousNodeRef],PAYMENT:payments.map(refOf)};
  record.financial = {contributed:principal,disbursed:priorDisbursed+amount,refunded:0,balance:priorBalance-amount,approved,paid:amount,technicalLocked:10n*deposit};
  record.checks = {valid:tx.invalid===false,allThreeConsumed:[commitmentRef,needRef,orderRef].every(consumed),rootReadOnly:referenceInputs.length===1&&referenceInputs.some(i=>matchesRef(i,rootRef))&&!consumed(rootRef),otherRegistriesNotConsumed:[registryRef,nodeRef,sentinelRef,previousNeedRef,previousNodeRef].every(r=>!consumed(r)),fourSuccessorStates:states.length===4&&[commitments,needs,orders,receipts].every(x=>x.length===1),commitmentExact:exactState(commitments[0],priorBalance-amount+deposit,nextCommitment),needExact:exactState(needs[0],deposit,nextNeed),orderSuccessorExact:exactState(orders[0],deposit,nextOrder),receiptExact:exactState(receipts[0],deposit,receipt),paymentExact:payments.length===1&&coin(payments[0])===amount&&payments[0].amount.length===1&&datumMatches(payments[0],payment)&&!payments[0].script_ref&&!payments[0].reference_script_hash,conservation:inputCoin===outputCoin+fee,feeMatchesBuilder:fee===BigInt(built.fee),onlyExpectedAddresses:utxos.inputs.every(o=>o.address===address||[commitmentRef,needRef,orderRef].some(r=>matchesRef(o,r)))&&utxos.outputs.every(o=>[address,scriptAddress,paymentAddress].includes(o.address))};
  // El endpoint puede no estar implementado por esta versión del indexador.
  try { record.indexedRedeemers = await get(`txs/${record.txHash}/redeemers`, true); }
  catch (error) { record.redeemerObservationError = error.message; }
  check(Object.values(record.checks).every(Boolean), 'La liquidación observada requiere revisión de comprobaciones');
  record.status = 'observed_and_checked';
} catch (error) {
  record.error = { stage: record.status, message: error instanceof Error ? error.message : String(error), code: error?.code ?? null, details: error?.details ?? null };
  record.status = 'error'; process.exitCode = 1;
} finally {
  record.finishedAt = new Date().toISOString(); save(); console.log(stringify({experiment:record.experiment,status:record.status,txHash:record.txHash,checks:record.checks,financial:record.financial,fee:record.ledgerFeeLovelace,signedBytes:record.signedBytes,timingsMs:record.timingsMs,error:record.error?{stage:record.error.stage,message:record.error.message.slice(0,500),code:record.error.code}:undefined,evidence:file}));
}
