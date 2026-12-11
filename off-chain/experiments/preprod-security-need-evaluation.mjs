import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, referenceInput, TxBuilder, spend, mint, guard, collateral, output, resolveScriptHash, deserializeAddress, mConStr0, mConStr1, mConStr2 } from '@meshsdk/core';
import { check, hex, decode, canonical, cdata } from './lib/preprod-cofunding-audit.mjs';
import { vectors, audit } from './lib/preprod-second-need-audit.mjs';
import { chooseRegistryInterval } from './lib/preprod-registry-interval.mjs';
// P8-A: evaluación sin firma, envío, faucet ni lectura de claves privadas.
const base = 'https://cardano-preprod.blockfrost.io/api/v0/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs = resolve(root, 'spec/experiments/cardano/runs');
const key = (process.env.BLOCKFROST_PROJECT_ID || '').trim();
const p1Name = 'preprod-split-2026-12-11T14-17-36-700Z.json';
const p1Sha = '4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a';
const blueprintSha = '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
const sha = b => createHash('sha256').update(b).digest('hex');
const stringify = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v instanceof Map ? Object.fromEntries(v) : v, 2) + '\n';
const same = (a, b) => stringify(a) === stringify(b);
const ref = (h, i) => `${h}#${i}`;
const deposit = 5000000n;
const file = resolve(runs, `preprod-security-need-evaluation-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const report = { experiment: 'GF-PREPROD-P8-A', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, serializationCalls: [], evaluatorCalls: [] };
const save = () => { const t = file + '.tmp'; writeFileSync(t, stringify(report), { mode: 0o600 }); renameSync(t, file); };
async function timed(n, fn) { const t = performance.now(); try {
    return await fn();
}
finally {
    report.timingsMs[n] = +(performance.now() - t).toFixed(3);
} }
async function get(path, optional = false) { const label = path.split('/')[0]; report.reads[label] = (report.reads[label] || 0) + 1; const r = await fetch(base + path, { headers: { project_id: key }, redirect: 'error', signal: AbortSignal.timeout(15000) }); if (optional && r.status === 404)
    return null; check(r.ok, `GET ${label}: HTTP ${r.status}`); return r.json(); }
async function live(address) { const us = []; for (let page = 1; page <= 10; page++) {
    const b = await get(`addresses/${address}/utxos?count=100&page=${page}`, page === 1);
    if (b === null)
        break;
    check(Array.isArray(b), 'UTxOs inválidos');
    us.push(...b);
    if (b.length < 100)
        break;
    check(page < 10, 'Paginación excedida');
} check(new Set(us.map(u => ref(u.tx_hash, u.output_index))).size === us.length, 'UTxO duplicado'); return us; }
const coin = o => { check(o.amount?.length === 1 && o.amount[0].unit === 'lovelace' && /^\d+$/.test(o.amount[0].quantity), 'Se esperaba ADA puro'); return BigInt(o.amount[0].quantity); };
const pure = o => !o.data_hash && !o.inline_datum && !o.reference_script_hash;
const normal = us => us.map(u => ({ txHash: u.tx_hash, outputIndex: u.output_index, address: u.address, amount: [...u.amount].sort((a, b) => a.unit.localeCompare(b.unit)), inlineDatum: u.inline_datum ?? null, referenceScriptHash: u.reference_script_hash ?? null, dataHash: u.data_hash ?? null })).sort((a, b) => ref(a.txHash, a.outputIndex).localeCompare(ref(b.txHash, b.outputIndex)));
const asMesh = u => ({ input: { txHash: u.tx_hash, outputIndex: u.output_index }, output: { address: u.address, amount: u.amount } });
const clean = e => String(e?.message ?? 'error').replaceAll(key || '\u0000', '[redacted]');
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json';
const p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json';
const p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const p7eName = 'preprod-multi-settlement-submit-2026-12-11T16-58-00-665Z.json', p7eSha = 'b32593f80e9262398c5d44243c8f5611dc138e2dd958bbfda622f9b4ea5e0e77';
const p7dName = 'preprod-multi-settlement-evaluation-2026-12-11T16-49-30-503Z.json', p7dSha = '3289d2b8a90e4cdbff9f79756e83bacd93f660c9e28b7910f7de7f0b31b44e6e';
const p5aName = 'preprod-need-evaluation-2026-12-11T15-28-08-038Z.json';
const p5aSha = '8c05e77578b30997d1e8f5e41085382d28484ab1b975569f2731d0f792dd71e8';
const approved = 6000000n;
function load(name, expectedHash) {
    const bytes = readFileSync(resolve(runs, name));
    check(sha(bytes) === expectedHash, `Evidencia distinta: ${name}`);
    return JSON.parse(bytes);
}
const equal = (a, b) => stringify(a) === stringify(b);
const refOf = u => ({ txHash: u.tx_hash, outputIndex: u.output_index });
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
try {
    mkdirSync(runs, { recursive: true });
    check(process.argv.slice(2).join(' ') === '--evaluate-preprod', 'Usar --evaluate-preprod');
    check(key.startsWith('preprod') && key.length > 15, 'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const p3 = load(p3Name, p3Sha), p2 = load(p2Name, p2Sha), p1 = load(p1Name, p1Sha);
    const p7e = load(p7eName, p7eSha), p7d = load(p7dName, p7dSha), p5a = load(p5aName, p5aSha);
    Object.assign(report, { p3Sha, p2Sha, p1Sha, p7eSha, p7dSha, p5aSha, blueprintSha256: blueprintSha });
    check(p7e.status === 'observed_and_checked' && Object.values(p7e.checks).every(Boolean) && p7e.candidateSha === p7dSha && p7e.txHash === p7d.txHash && p7e.p3Sha === p3Sha && p7e.p2Sha === p2Sha && p7e.p1Sha === p1Sha, 'Continuidad histórica inválida');
    check(sha(readFileSync(resolve(root, 'blueprint/plutus.json'))) === blueprintSha, 'Blueprint distinto');
    const genesis = await get('genesis');
    check(Number(genesis.network_magic) === 1, 'Red distinta de preprod');
    const params = await get('epochs/latest/parameters');
    check(Object.entries(p3.parameters).every(([k, v]) => String(params[k]) === String(v)), 'Parámetros cambiaron');
    check(equal(params.cost_models, p7d.parameters.cost_models) && equal(params.cost_models_raw, p7d.parameters.cost_models_raw), 'Modelos de costo cambiaron');
    check(Number(params.price_mem) === 0.0577 && Number(params.price_step) === 0.0000721, 'Precios de ejecución distintos');
    report.parameters = params;
    report.costModelsSha256 = sha(stringify(params.cost_models ?? null));
    const { address, opener, policyId, scriptAddress, agreementHash } = p2.definition;
    const { recipient, paymentAddress } = p7e.definition;
    const funderAddress = p7e.funderWalletAfter[0].address;
    check(deserializeAddress(address).pubKeyHash === opener && deserializeAddress(scriptAddress).scriptHash === policyId && resolveScriptHash(p2.appliedScriptCbor, 'V3') === policyId && deserializeAddress(paymentAddress).pubKeyHash === recipient && recipient !== opener && recipient !== p7e.definition.funder && deserializeAddress(funderAddress).pubKeyHash === p7e.definition.funder, 'Identidad distinta');
    const snapshot = async () => ({ wallet: await live(address), project: await live(scriptAddress), funderWallet: await live(funderAddress), recipient: await live(paymentAddress) });
    const before = await snapshot();
    report.before = before;
    check(equal(normal(before.wallet), normal(p7e.walletAfter)) && equal(normal(before.project), normal(p7e.projectAfter)) && equal(normal(before.funderWallet), normal(p7e.funderWalletAfter)) && equal(normal(before.recipient), normal(p7e.recipientAfter)), 'Estado distinto de P7-E');
    const r = before.project.find(u => hasRef(u, p7e.definition.root));
    const fund = before.wallet.find(u => hasRef(u, p7e.roles.change));
    const col = before.wallet.find(u => hasRef(u, p1.roles.collateral));
    const holder = before.wallet.find(u => hasRef(u, p3.reference));
    check(r && fund && col && holder && pure(fund) && pure(col) && coin(fund) === 26518529n && coin(col) === 10000000n && holder.reference_script_hash === policyId && coin(holder) === 49383980n, 'Roles inválidos');
    check(canonical(decode(r.inline_datum, true)) === canonical(cdata(mConStr0([1, agreementHash, mConStr0([]), 2, deposit]))), 'Raíz distinta de dos compromisos activos');
    const name = 'EQUIPMENT-003', namespace = hex('GRANTFLOW-PREPROD'), category = hex('EQUIPMENT');
    const evidenceHash = sha('GRANTFLOW/PREPROD/EQUIPMENT-003/EVIDENCE');
    const v = vectors(namespace, name), obligationKey = v.obligation.hash, nodeName = v.registry.hash, needName = v.need.hash;
    const firstKey = p5a.definition.obligationKey;
    const secondKey = p7e.definition.obligationKey;
    const { interval, predecessorName, predecessor: pred, nextPred, nextNode } = chooseRegistryInterval(before.project, policyId, [firstKey, secondKey], obligationKey, scriptAddress);
    check(!before.project.some(u => u.amount.some(a => [policyId + needName, policyId + nodeName].includes(a.unit))), 'NFT ya existente');
    const nextNeed = mConStr0([policyId, obligationKey, category, approved, 0, recipient, evidenceHash, deposit]);
    const terms = mConStr0([namespace, hex(name), category, approved, recipient, evidenceHash, deposit, deposit]);
    const spendRedeemer = mConStr1([obligationKey]), mintRedeemer = mConStr2([terms]);
    const definition = { address, opener, policyId, scriptAddress, agreementHash, category, approved: String(approved), deposit: String(deposit), name, namespace, recipient, paymentAddress, evidenceHash, root: refOf(r), predecessor: refOf(pred), predecessorName, interval, firstKey, secondKey, funding: refOf(fund), fundingLovelace: String(coin(fund)), collateral: refOf(col), reference: refOf(holder), vectors: v, obligationKey, nodeName, needName, nextPred, nextNode, nextNeed, spendRedeemer, mintRedeemer };
    report.definition = definition;
    const provider = new BlockfrostProvider(key);
    const builder = new TxBuilder({ network: 'preprod', provider }), source = { reference: definition.reference };
    const rootUtxo = asMesh(r);
    rootUtxo.output.plutusData = r.inline_datum;
    const predUtxo = asMesh(pred);
    predUtxo.output.plutusData = pred.inline_datum;
    const orig = builder.evaluate, ser = builder.serialize;
    check(typeof orig === 'function' && typeof ser === 'function', 'Instrumentación no disponible');
    Object.defineProperty(builder, 'serialize', { value: function (...args) { const start = performance.now(), result = ser.apply(this, args); if (typeof result === 'string' && /^(?:[0-9a-f]{2})+$/i.test(result))
            report.serializationCalls.push({ index: report.serializationCalls.length, bytes: result.length / 2, sha256: sha(Buffer.from(result, 'hex')), elapsedMs: +(performance.now() - start).toFixed(3), cbor: result }); return result; } });
    Object.defineProperty(builder, 'evaluate', { value: async function (...args) { const start = performance.now(), e = { candidateCbors: [...new Set(args.flatMap(a => typeof a === 'string' ? [a] : a && typeof a === 'object' ? ['tx', 'cbor', 'txHex', 'unsignedCbor'].map(k => a[k]) : []).filter(v => typeof v === 'string' && v.length >= 100 && /^(?:[0-9a-f]{2})+$/i.test(v)))] }; report.evaluatorCalls.push(e); try {
            const result = await orig.apply(this, args);
            e.status = 'returned';
            e.result = JSON.parse(stringify(result));
            return result;
        }
        catch (err) {
            e.status = 'error';
            e.error = clean(err);
            throw err;
        }
        finally {
            e.elapsedMs = +(performance.now() - start).toFixed(3);
            save();
        } } });
    const funding = asMesh(fund), parts = [referenceInput({ utxo: rootUtxo }), spend.pubKey({ utxo: funding }), collateral({ utxo: asMesh(col) }), spend.plutus({ utxo: predUtxo, script: source, redeemer: { data: spendRedeemer } }), guard.pubKey({ keyHash: opener }), mint.plutus({ script: source, policyId, redeemer: { data: mintRedeemer }, assets: { [nodeName]: 1n, [needName]: 1n } }), ...[[predecessorName, nextPred], [nodeName, nextNode], [needName, nextNeed]].map(([n, data]) => output({ address: scriptAddress, value: { lovelace: deposit, [policyId + n]: 1n }, datum: { type: 'inline', data } }))];
    report.status = 'building';
    save();
    console.log('P8-A: evaluando necesidad de control de 6 ADA (sin firma ni envío)');
    const built = await timed('build', () => builder.build(parts, { payer: { changeAddress: address, utxos: [funding] }, topUpCollateral: false }));
    report.txHash = built.txHash;
    report.unsignedCbor = built.tx;
    report.unsignedCborSha256 = sha(Buffer.from(built.tx, 'hex'));
    report.fee = String(built.fee);
    report.builderExUnits = built.exUnits ?? null;
    save();
    report.cborAudit = audit(built.tx, definition, params, BigInt(built.fee), built.txHash);
    check(report.evaluatorCalls.length === 2 && report.evaluatorCalls.every(e => e.status === 'returned' && Object.keys(e.result).length === 2 && Object.entries(report.cborAudit.budgets).every(([k, v]) => String(e.result[k]?.mem) === v.mem && String(e.result[k]?.steps) === v.steps)), 'Evaluador y CBOR no coinciden');
    report.after = await snapshot();
    report.stateUnchanged = Object.keys(before).every(k => equal(normal(before[k]), normal(report.after[k])));
    check(report.stateUnchanged, 'Estado cambiado durante evaluación');
    report.status = 'built_pending_independent_audit';
}
catch (e) {
    report.error = { stage: report.status, message: clean(e), code: typeof e?.code === 'string' ? e.code : null };
    report.status = 'error';
    process.exitCode = 1;
}
finally {
    report.finishedAt = new Date().toISOString();
    save();
    console.log(stringify({ experiment: report.experiment, status: report.status, network: report.network, policyId: report.definition?.policyId, obligationKey: report.definition?.obligationKey, recipient: report.definition?.recipient, interval: report.definition?.interval, needName: report.definition?.needName, txHash: report.txHash, fee: report.fee, cborAudit: report.cborAudit ? { ...report.cborAudit, bodyHex: undefined } : undefined, stateUnchanged: report.stateUnchanged, signed: false, submitted: false, evaluatorCalls: report.evaluatorCalls.map(e => ({ status: e.status, elapsedMs: e.elapsedMs })), error: report.error, evidence: file }));
}
