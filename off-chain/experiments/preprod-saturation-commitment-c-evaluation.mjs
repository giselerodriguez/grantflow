import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, TxBuilder, spend, mint, guard, collateral, output, resolveScriptHash, deserializeAddress } from '@meshsdk/core';
import { check, hex } from './lib/preprod-cofunding-audit.mjs';
import { defineCommitment, auditCommitment } from './lib/preprod-saturation-commitment-audit.mjs';
import { sameSet } from './lib/preprod-security-need-confirmation.mjs';
// P9-A2-C-A: candidato sin firmar; no se leen claves privadas, no se envía nada.
const base = 'https://cardano-preprod.blockfrost.io/api/v0/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs = resolve(root, 'spec/experiments/cardano/runs');
const key = (process.env.BLOCKFROST_PROJECT_ID || '').trim();
const previousSha='e0194efec5c63234b55ddbe0bcc90efb74592424efd5250a62b69bbf424ad5cd';
const blueprintSha = '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
const sha = b => createHash('sha256').update(b).digest('hex');
const stringify = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v instanceof Map ? Object.fromEntries(v) : v, 2) + '\n';
const ref = (h, i) => `${h}#${i}`;
const deposit = 5000000n;
const file = resolve(runs, `preprod-saturation-commitment-c-evaluation-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const report = { experiment: 'GF-PREPROD-P9-A2-C-A', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, serializationCalls: [], evaluatorCalls: [] };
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
const asMesh = u => ({ input: { txHash: u.tx_hash, outputIndex: u.output_index }, output: { address: u.address, amount: u.amount } });
const clean = e => String(e?.message ?? 'error').replaceAll(key || '\u0000', '[redacted]');
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const principal = 40000000n;
function load(name, h) { const b = readFileSync(resolve(runs, name)); check(sha(b) === h, `Evidencia distinta: ${name}`); return JSON.parse(b); }
const equal = (a, b) => stringify(a) === stringify(b);
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
try {
    mkdirSync(runs, { recursive: true });
    check(process.argv.slice(2).join(' ') === '--evaluate-preprod', 'Usar --evaluate-preprod');
    check(key.startsWith('preprod') && key.length > 15, 'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const p3=load(p3Name,p3Sha), p2=load(p2Name,p2Sha);
    const funded=load('preprod-saturation-funding-submit-2026-12-11T17-52-26-859Z.json','849d2a6281d14f88f210e0c4cf3c52363dfd30f11625c10300863a8acaad5290');
    const previous=load('preprod-security-financial-2026-12-11T17-27-17-421Z.json','e0194efec5c63234b55ddbe0bcc90efb74592424efd5250a62b69bbf424ad5cd');
    check(funded.status==='observed_and_checked'&&funded.networkMagic===1&&Object.values(funded.checks).every(Boolean)&&funded.previousSha===previousSha,'Fondeo no conciliado');
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===blueprintSha,'Blueprint distinto');
    const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta');
    const params=await get('epochs/latest/parameters');
    check(Object.entries(p3.parameters).every(([k,v])=>String(params[k])===String(v))&&equal(params.cost_models,p2.parameters.cost_models)&&equal(params.cost_models_raw,p2.parameters.cost_models_raw),'Parámetros distintos');
    report.parameters=params;report.costModelsSha256=sha(stringify(params.cost_models??null));
    Object.assign(report,{fundingSha:'849d2a6281d14f88f210e0c4cf3c52363dfd30f11625c10300863a8acaad5290',previousSha,p3Sha,p2Sha,blueprintSha256:blueprintSha});
    const {address:openerAddress,opener,policyId,scriptAddress}=p2.definition;
    const {address,keyHash:funder}=funded.definition.funders.find(f=>f.role==='C');
    check(funded.policyId===policyId&&deserializeAddress(scriptAddress).scriptHash===policyId&&resolveScriptHash(p2.appliedScriptCbor,'V3')===policyId,'Política distinta');
    const pairs=[['wallet',openerAddress],['project',scriptAddress],['funderWallet',funded.after.funderWallet[0].address],['recipient',previous.definition.paymentAddress],...funded.definition.funders.map(f=>[f.role,f.address])];
    const snapshot=async()=>{const state={};for(const [k,a] of pairs)state[k]=await live(a);return state;};
    check(pairs.every(([k,a])=>typeof a==='string'&&a.startsWith('addr_test1')&&funded.after[k]?.every(u=>u.address===a)), 'Dirección de snapshot distinta');
    const before=await snapshot();report.before=before;
    check(Object.keys(before).every(k=>sameSet(before[k],funded.after[k]))&&before.project.length===13,'Estado distinto de P9-A1-B');
    const definition=defineCommitment(before,p2,p3,funded,'C',2);report.definition=definition;
    const {commitmentId:name,nextRoot,commitment,spendRedeemer,mintRedeemer}=definition;
    const r=before.project.find(u=>hasRef(u,definition.root)),fund=before.C.find(u=>hasRef(u,definition.funding)),col=before.C.find(u=>hasRef(u,definition.collateral));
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
    console.log('P9-A2-C-A: evaluando compromiso C de 40 ADA con reference script (sin firma ni envío)');
    const built = await timed('build', () => builder.build(parts, { payer: { changeAddress: address, utxos: [funding] }, topUpCollateral: false }));
    report.txHash = built.txHash;
    report.unsignedCbor = built.tx;
    report.unsignedCborSha256 = sha(Buffer.from(built.tx, 'hex'));
    report.fee = String(built.fee);
    report.builderExUnits = built.exUnits ?? null;
    save();
    report.cborAudit = auditCommitment(built.tx, definition, params, BigInt(built.fee), built.txHash);
    check(report.evaluatorCalls.length === 2 && report.evaluatorCalls.every(e => e.status === 'returned' && Object.keys(e.result).length === 2 && Object.entries(report.cborAudit.budgets).every(([k, v]) => String(e.result[k]?.mem) === v.mem && String(e.result[k]?.steps) === v.steps)), 'Evaluador y CBOR no coinciden');
    check(report.serializationCalls.length > 0 && report.serializationCalls.at(-1).cbor === built.tx, "Serialización final distinta");
    report.after = await snapshot();
    report.stateUnchanged = Object.keys(before).every(k => sameSet(before[k], report.after[k]));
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
