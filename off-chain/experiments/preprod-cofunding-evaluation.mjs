import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, TxBuilder, spend, mint, guard, collateral, output, resolveScriptHash, deserializeAddress, mConStr0, mConStr1 } from '@meshsdk/core';
import { check, hex, decode, canonical, cdata, vector, audit } from './lib/preprod-cofunding-audit.mjs';
// P7-B-A: candidato sin firmar; no se leen claves privadas, no se envía nada.
const base = 'https://cardano-preprod.blockfrost.io/api/v0/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs = resolve(root, 'spec/experiments/cardano/runs');
const key = (process.env.BLOCKFROST_PROJECT_ID || '').trim();
const p1Name = 'preprod-split-2026-12-11T14-17-36-700Z.json';
const p1Sha = '4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a';
const blueprintSha = '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
const sha = b => createHash('sha256').update(b).digest('hex');
const stringify = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v instanceof Map ? Object.fromEntries(v) : v, 2) + '\n';
const ref = (h, i) => `${h}#${i}`;
const deposit = 5000000n;
const file = resolve(runs, `preprod-cofunding-evaluation-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const report = { experiment: 'GF-PREPROD-P7-B-A', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, serializationCalls: [], evaluatorCalls: [] };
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
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2bName = 'preprod-opening-submit-2026-12-11T14-38-43-631Z.json', p2bSha = 'feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const principal = 20000000n;
function load(name, h) { const b = readFileSync(resolve(runs, name)); check(sha(b) === h, `Evidencia distinta: ${name}`); return JSON.parse(b); }
const equal = (a, b) => stringify(a) === stringify(b);
const refOf = u => ({ txHash: u.tx_hash, outputIndex: u.output_index });
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
const p6Name = 'preprod-settlement-submit-2026-12-11T15-56-19-042Z.json', p6Sha = '758393e5535df50e4c07421f21b9dfcd17c788741a33d9d3c5e2fe167d9f3cf8';
const p7aName = 'preprod-funder-funding-2026-12-11T16-05-44-114Z.json', p7aSha = 'e053432729fa8950e6f4a5fc111f4c58a342b83678e13886d4fceb135967fe4e';
const p6aName = 'preprod-settlement-evaluation-2026-12-11T15-46-57-964Z.json', p6aSha = '93dce29b7bbd1ad2fa348c3f492632d225748edb76d4171ab683ea7729efff56';
try {
    mkdirSync(runs, { recursive: true });
    check(process.argv.slice(2).join(' ') === '--evaluate-preprod', 'Usar --evaluate-preprod');
    check(key.startsWith('preprod') && key.length > 15, 'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const p3 = load(p3Name, p3Sha), p2b = load(p2bName, p2bSha), p2 = load(p2Name, p2Sha), p1 = load(p1Name, p1Sha);
    const p6 = load(p6Name, p6Sha), p6a = load(p6aName, p6aSha), p7a = load(p7aName, p7aSha);
    Object.assign(report, { p3Sha, p2bSha, p2Sha, p1Sha, p6Sha, p6aSha, p7aSha, blueprintSha256: blueprintSha });
    check(p7a.status === 'observed_and_checked' && p7a.networkMagic === 1 && p7a.p6Sha === p6Sha && p7a.p6aSha === p6aSha && p6.p6Sha === p6aSha && p6.status === 'observed_and_checked' && Object.values(p7a.checks).every(Boolean) && Object.values(p6.checks).every(Boolean) && equal(p7a.before.project, p6.projectAfter) && equal(p7a.after.project, p6.projectAfter) && equal(p7a.after.recipient, p6.recipientAfter), 'Continuidad P6/P7 inválida');
    check(p3.status === 'observed_and_checked' && p3.stateUnchanged && Object.values(p3.checks).every(Boolean) && p2b.status === 'observed_and_checked' && p3.p2bSha === p2bSha && p3.p2Sha === p2Sha && p2b.p2Sha === p2Sha && p2b.p1Sha === p1Sha, 'Continuidad histórica inválida');
    check(sha(readFileSync(resolve(root, 'blueprint/plutus.json'))) === blueprintSha, 'Blueprint distinto');
    const genesis = await get('genesis');
    check(Number(genesis.network_magic) === 1, 'Red distinta de preprod');
    const params = await get('epochs/latest/parameters');
    check(Object.entries(p3.parameters).every(([k, v]) => String(params[k]) === String(v)), 'Parámetros cambiaron');
    check(equal(params.cost_models, p2.parameters.cost_models) && equal(params.cost_models_raw, p2.parameters.cost_models_raw), 'Modelos de costo cambiaron');
    report.parameters = params;
    report.costModelsSha256 = sha(stringify(params.cost_models ?? null));
    const { address: openerAddress, opener, policyId, scriptAddress, agreementHash } = p2.definition;
    const { address, keyHash: funder } = p7a.funder;
    check(p7a.policyId === policyId && funder !== opener && funder !== p6.definition.recipient && deserializeAddress(address).pubKeyHash === funder && deserializeAddress(openerAddress).pubKeyHash === opener && deserializeAddress(scriptAddress).scriptHash === policyId && resolveScriptHash(p2.appliedScriptCbor, 'V3') === policyId, 'Identidad distinta');
    const snapshot = async () => ({ wallet: await live(address), openerWallet: await live(openerAddress), project: await live(scriptAddress), recipient: await live(p6.definition.paymentAddress) });
    const before = await snapshot();
    report.before = before;
    check(equal(normal(before.wallet), normal(p7a.after.funder)) && equal(normal(before.openerWallet), normal(p7a.after.opener)) && equal(normal(before.project), normal(p7a.after.project)) && equal(normal(before.recipient), normal(p7a.after.recipient)), 'Estado distinto de P7-A');
    const r = before.project.find(u => hasRef(u, p6.definition.root)), fund = before.wallet.find(u => hasRef(u, p7a.roles.operating)), col = before.wallet.find(u => hasRef(u, p7a.roles.collateral)), holder = before.openerWallet.find(u => hasRef(u, p3.reference));
    check(r && fund && col && holder && pure(fund) && pure(col) && coin(fund) === 100000000n && coin(col) === 10000000n && holder.reference_script_hash === policyId && coin(holder) === 49383980n, 'Roles inválidos');
    check(canonical(decode(r.inline_datum, true)) === canonical(cdata(mConStr0([1, agreementHash, mConStr0([]), 1, deposit]))), 'Raíz distinta de un compromiso activo');
    const v = vector(refOf(r)), name = v.hash, category = hex('EQUIPMENT'), commitmentAgreement = sha('GRANTFLOW/PREPROD/COMMITMENT/B/001');
    check(vector({ txHash: 'b86d5245bde69d8852c02a0bf42819988a4fd429dac9d65a8f2e4cde22186f04', outputIndex: 0 }).hash === '06d9d23b66224d629ac281d5eaf9703cb5193ebc3420358793dc1df5ff9328c6', 'Vector histórico distinto');
    const nextRoot = mConStr0([1, agreementHash, mConStr0([]), 2, deposit]), commitment = mConStr0([policyId, name, funder, commitmentAgreement, category, principal, 0, 0, principal, deposit]), spendRedeemer = mConStr0([]), mintRedeemer = mConStr1([mConStr0([funder, commitmentAgreement, category, principal, deposit])]);
    const definition = { address, openerAddress, opener, funder, policyId, scriptAddress, agreementHash, commitmentAgreement, category, principal: String(principal), deposit: String(deposit), root: refOf(r), funding: refOf(fund), fundingLovelace: String(coin(fund)), collateral: refOf(col), reference: refOf(holder), vector: v, commitmentId: name, nextRoot, commitment, spendRedeemer, mintRedeemer };
    report.definition = definition;
    const provider = new BlockfrostProvider(key), builder = new TxBuilder({ network: 'preprod', provider });
    const source = { reference: definition.reference };
    const rootUtxo = asMesh(r);
    rootUtxo.output.plutusData = r.inline_datum;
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
    const funding = asMesh(fund), parts = [spend.pubKey({ utxo: funding }), collateral({ utxo: asMesh(col) }), spend.plutus({ utxo: rootUtxo, script: source, redeemer: { data: spendRedeemer } }), guard.pubKey({ keyHash: opener }), guard.pubKey({ keyHash: funder }), mint.plutus({ script: source, policyId, redeemer: { data: mintRedeemer }, assets: { [name]: 1n } }), output({ address: scriptAddress, value: { lovelace: deposit, [policyId + hex('PROJECT')]: 1n }, datum: { type: 'inline', data: nextRoot } }), output({ address: scriptAddress, value: { lovelace: principal + deposit, [policyId + name]: 1n }, datum: { type: 'inline', data: commitment } })];
    report.status = 'building';
    save();
    console.log('P7-B-A: evaluando segundo compromiso de 20 ADA con reference script (sin firma ni envío)');
    const built = await timed('build', () => builder.build(parts, { payer: { changeAddress: address, utxos: [funding] }, topUpCollateral: false }));
    report.txHash = built.txHash;
    report.unsignedCbor = built.tx;
    report.unsignedCborSha256 = sha(Buffer.from(built.tx, 'hex'));
    report.fee = String(built.fee);
    report.builderExUnits = built.exUnits ?? null;
    save();
    report.cborAudit = audit(built.tx, definition, params, BigInt(built.fee), built.txHash);
    check(report.evaluatorCalls.length >= 1 && report.evaluatorCalls.every(e => e.status === 'returned' && Object.keys(e.result).length === 2 && Object.entries(report.cborAudit.budgets).every(([k, v]) => String(e.result[k]?.mem) === v.mem && String(e.result[k]?.steps) === v.steps)), 'Evaluador y CBOR no coinciden');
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
    console.log(stringify({ experiment: report.experiment, status: report.status, network: report.network, policyId: report.definition?.policyId, commitmentId: report.definition?.commitmentId, txHash: report.txHash, fee: report.fee, cborAudit: report.cborAudit ? { ...report.cborAudit, bodyHex: undefined } : undefined, stateUnchanged: report.stateUnchanged, signed: false, submitted: false, evaluatorCalls: report.evaluatorCalls.map(e => ({ status: e.status, elapsedMs: e.elapsedMs })), error: report.error, evidence: file }));
}
