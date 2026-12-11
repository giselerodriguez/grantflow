import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, referenceInput, TxBuilder, spend, mint, guard, collateral, output, resolveScriptHash, deserializeAddress } from '@meshsdk/core';
import { defineSettlement, audit } from './lib/preprod-multi-settlement-audit.mjs';
// P7-D: evaluación sin firma, envío, faucet ni lectura de claves privadas.
const base = 'https://cardano-preprod.blockfrost.io/api/v0/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs = resolve(root, 'spec/experiments/cardano/runs');
const key = (process.env.BLOCKFROST_PROJECT_ID || '').trim();
const p1Name = 'preprod-split-2026-12-11T14-17-36-700Z.json';
const p1Sha = '4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a';
const blueprintSha = '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
const sha = b => createHash('sha256').update(b).digest('hex');
const check = (ok, msg) => { if (!ok)
    throw new Error(msg); };
const stringify = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v instanceof Map ? Object.fromEntries(v) : v, 2) + '\n';
const ref = (h, i) => `${h}#${i}`;
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const deposit = 5000000n;
const file = resolve(runs, `preprod-multi-settlement-evaluation-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const report = { experiment: 'GF-PREPROD-P7-D', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, serializationCalls: [], evaluatorCalls: [] };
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
const normal = us => us.map(u => ({ txHash: u.tx_hash, outputIndex: u.output_index, address: u.address, amount: [...u.amount].sort((a, b) => a.unit.localeCompare(b.unit)), inlineDatum: u.inline_datum ?? null, referenceScriptHash: u.reference_script_hash ?? null, dataHash: u.data_hash ?? null })).sort((a, b) => ref(a.txHash, a.outputIndex).localeCompare(ref(b.txHash, b.outputIndex)));
const asMesh = u => ({ input: { txHash: u.tx_hash, outputIndex: u.output_index }, output: { address: u.address, amount: u.amount } });
const clean = e => String(e?.message ?? 'error').replaceAll(key || '\u0000', '[redacted]');
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2bName = 'preprod-opening-submit-2026-12-11T14-38-43-631Z.json', p2bSha = 'feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const amount = 12000000n;
const p7cbName = 'preprod-second-need-submit-2026-12-11T16-40-25-890Z.json', p7cbSha = 'dadc0411dff375738d06acefadc8c29da12eb4edf3903b6d218b6d44569f830d';
const p7caName = 'preprod-second-need-evaluation-2026-12-11T16-32-41-744Z.json', p7caSha = 'e1860d4d6db867182dd4d7cddd4be66b23094c48ad32e9aa352ba0c4715f4aaf';
const p7bbName = 'preprod-cofunding-submit-2026-12-11T16-22-13-721Z.json', p7bbSha = '0ba0f39207d553e098ddc604ba6ac9e92aca68ee496c3a830c69763df0d13785';
const p6Name = 'preprod-settlement-submit-2026-12-11T15-56-19-042Z.json', p6Sha = '758393e5535df50e4c07421f21b9dfcd17c788741a33d9d3c5e2fe167d9f3cf8';
function load(name, h) { const b = readFileSync(resolve(runs, name)); check(sha(b) === h, `Evidencia distinta: ${name}`); return JSON.parse(b); }
const equal = (a, b) => stringify(a) === stringify(b);
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
try {
    mkdirSync(runs, { recursive: true });
    check(process.argv.slice(2).join(' ') === '--evaluate-preprod', 'Usar --evaluate-preprod');
    check(key.startsWith('preprod') && key.length > 15, 'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const p3 = load(p3Name, p3Sha), p2b = load(p2bName, p2bSha), p2 = load(p2Name, p2Sha), p1 = load(p1Name, p1Sha), p7cb = load(p7cbName, p7cbSha), p7ca = load(p7caName, p7caSha), p7bb = load(p7bbName, p7bbSha), p6 = load(p6Name, p6Sha);
    Object.assign(report, { p3Sha, p2bSha, p2Sha, p1Sha, p7cbSha, p7caSha, p7bbSha, p6Sha, blueprintSha256: blueprintSha });
    check([p7cb, p7bb, p6, p3, p2b, p1].every(e => e.status === 'observed_and_checked' && Object.values(e.checks).every(Boolean)), 'Continuidad inválida');
    check(p7cb.candidateSha === p7caSha && p7cb.p7bbSha === p7bbSha && p7cb.p6Sha === p6Sha && p7cb.p3Sha === p3Sha && p7cb.p2bSha === p2bSha && p7cb.p2Sha === p2Sha && p7cb.p1Sha === p1Sha, 'Hashes históricos distintos');
    check(sha(readFileSync(resolve(root, 'blueprint/plutus.json'))) === blueprintSha, 'Blueprint distinto');
    const genesis = await get('genesis');
    check(Number(genesis.network_magic) === 1, 'Red distinta de preprod');
    const params = await get('epochs/latest/parameters');
    check(Object.entries(p3.parameters).every(([k, v]) => String(params[k]) === String(v)), 'Parámetros cambiaron');
    check(equal(params.cost_models, p7ca.parameters.cost_models) && equal(params.cost_models_raw, p7ca.parameters.cost_models_raw), 'Modelos de costo cambiaron');
    report.parameters = params;
    report.costModelsSha256 = sha(stringify(params.cost_models));
    const { address, opener, policyId, scriptAddress } = p2.definition;
    check(deserializeAddress(address).pubKeyHash === opener && deserializeAddress(scriptAddress).scriptHash === policyId && resolveScriptHash(p2.appliedScriptCbor, 'V3') === policyId, 'Identidad distinta');
    const bAddress = p7bb.definition.address, paymentAddress = p7cb.definition.paymentAddress;
    check(deserializeAddress(bAddress).pubKeyHash === p7bb.definition.funder, 'Autoridad B distinta');
    const snapshot = async () => ({ wallet: await live(address), project: await live(scriptAddress), funderWallet: await live(bAddress), recipient: await live(paymentAddress) });
    const before = await snapshot();
    report.before = before;
    const expected = { wallet: p7cb.walletAfter, project: p7cb.projectAfter, funderWallet: p7cb.funderWalletAfter, recipient: p7cb.recipientAfter };
    check(Object.keys(expected).every(k => equal(normal(before[k]), normal(expected[k]))), 'Estado distinto de P7-C-B');
    const definition = defineSettlement(before, p7cb, p6, p7bb, p3, p1);
    report.definition = definition;
    const find = (us, r) => { const u = us.find(x => hasRef(x, r)); check(u, 'UTxO ausente'); return u; };
    const r = find(before.project, definition.root), debit = find(before.project, definition.anchor), second = find(before.project, definition.second), credit = find(before.project, definition.need), pred = find(before.project, definition.predecessor), fund = find(before.wallet, definition.funding), col = find(before.wallet, definition.collateral);
    const { receiptName, nextCommitment, nextSecondCommitment, nextNeed, nextOrder, receipt, payment, batch, follow } = definition;
    const builder = new TxBuilder({ network: 'preprod', provider: new BlockfrostProvider(key) }), source = { reference: definition.reference };
    const stateMesh = u => { const t = asMesh(u); t.output.plutusData = u.inline_datum; return t; };
    const rootUtxo = stateMesh(r);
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
    const funding = asMesh(fund), parts = [referenceInput({ utxo: rootUtxo }), spend.pubKey({ utxo: funding }), collateral({ utxo: asMesh(col) }), spend.plutus({ utxo: stateMesh(debit), script: source, redeemer: { data: batch } }), ...[second, credit, pred].map(u => spend.plutus({ utxo: stateMesh(u), script: source, redeemer: { data: follow } })), guard.pubKey({ keyHash: opener }), guard.pubKey({ keyHash: definition.funder }), mint.plutus({ script: source, policyId, redeemer: { data: follow }, assets: { [receiptName]: 1n } }), ...[[definition.commitmentId, 9000000n, nextCommitment], [definition.secondCommitmentId, 17000000n, nextSecondCommitment], [definition.needName, deposit, nextNeed], [hex('ORDERS'), deposit, nextOrder], [receiptName, deposit, receipt]].map(([n, value, data]) => output({ address: scriptAddress, value: { lovelace: value, [policyId + n]: 1n }, datum: { type: 'inline', data } })), output({ address: paymentAddress, value: { lovelace: amount }, datum: { type: 'inline', data: payment } })];
    report.status = 'building';
    save();
    console.log('P7-D: evaluando liquidación de 4 + 8 ADA (sin firma ni envío)');
    const built = await timed('build', () => builder.build(parts, { payer: { changeAddress: address, utxos: [funding] }, topUpCollateral: false }));
    report.txHash = built.txHash;
    report.unsignedCbor = built.tx;
    report.unsignedCborSha256 = sha(Buffer.from(built.tx, 'hex'));
    report.fee = String(built.fee);
    report.builderExUnits = built.exUnits ?? null;
    save();
    report.cborAudit = audit(built.tx, definition, params, BigInt(built.fee), built.txHash);
    check(report.evaluatorCalls.length === 2 && report.evaluatorCalls.every(e => e.status === 'returned' && Object.keys(e.result).length === 5 && Object.entries(report.cborAudit.budgets).every(([k, v]) => String(e.result[k]?.mem) === v.mem && String(e.result[k]?.steps) === v.steps)), 'Evaluador y CBOR no coinciden');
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
    console.log(stringify({ experiment: report.experiment, status: report.status, network: report.network, policyId: report.definition?.policyId, orderId: report.definition?.orderId, receiptName: report.definition?.receiptName, contentHash: report.definition?.contentHash, paymentAddress: report.definition?.paymentAddress, txHash: report.txHash, fee: report.fee, cborAudit: report.cborAudit ? { ...report.cborAudit, bodyHex: undefined } : undefined, stateUnchanged: report.stateUnchanged, signed: false, submitted: false, evaluatorCalls: report.evaluatorCalls.map(e => ({ status: e.status, elapsedMs: e.elapsedMs })), error: report.error, evidence: file }));
}
