import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, referenceInput, TxBuilder, spend, mint, guard, collateral, output, resolveScriptHash, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
import { audit } from './lib/preprod-second-need-audit.mjs';
import { parseArgs, defineNeed, sameSnapshot, baselineName, baselineSha } from './lib/preprod-saturation-need-plan.mjs';
const {id,index,previousName,previousSha}=parseArgs(process.argv.slice(2));
// P9-B: evaluación sin firma, envío, faucet ni lectura de claves privadas.
const base = 'https://cardano-preprod.blockfrost.io/api/v0/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs = resolve(root, 'spec/experiments/cardano/runs');
const key = (process.env.BLOCKFROST_PROJECT_ID || '').trim();
const blueprintSha = '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
const sha = b => createHash('sha256').update(b).digest('hex');
const stringify = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v instanceof Map ? Object.fromEntries(v) : v, 2) + '\n';
const same = (a, b) => stringify(a) === stringify(b);
const ref = (h, i) => `${h}#${i}`;
const deposit = 5000000n;
const file = resolve(runs, `preprod-saturation-need-${id}-evaluation-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const report = { experiment: `GF-PREPROD-P9-B-${id}-A`, network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, serializationCalls: [], evaluatorCalls: [] };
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
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json';
const p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json';
const p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const fundingName='preprod-saturation-funding-submit-2026-12-11T17-52-26-859Z.json';
const fundingSha='849d2a6281d14f88f210e0c4cf3c52363dfd30f11625c10300863a8acaad5290';
function load(name,h){const bytes=readFileSync(resolve(runs,name));check(sha(bytes)===h,`Evidencia distinta: ${name}`);return JSON.parse(bytes);}
const hasRef=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
try {
    mkdirSync(runs,{recursive:true});
    check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const p3=load(p3Name,p3Sha),p2=load(p2Name,p2Sha),baseG=load(baselineName,baselineSha),previous=load(previousName,previousSha),funded=load(fundingName,fundingSha);
    Object.assign(report,{p3Sha,p2Sha,baselineSha,previousName,previousSha,fundingSha,blueprintSha256:blueprintSha});
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===blueprintSha,'Blueprint distinto');
    const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta');
    const params=await get('epochs/latest/parameters');
    check(Object.entries(p3.parameters).every(([k,v])=>String(params[k])===String(v))&&same(params.cost_models,p2.parameters.cost_models)&&same(params.cost_models_raw,p2.parameters.cost_models_raw),'Parámetros distintos');
    report.parameters=params;report.costModelsSha256=sha(stringify(params.cost_models??null));
    const {address,opener,policyId,scriptAddress}=p2.definition;
    check(deserializeAddress(address).pubKeyHash===opener&&deserializeAddress(scriptAddress).scriptHash===policyId&&resolveScriptHash(p2.appliedScriptCbor,'V3')===policyId,'Identidad distinta');
    const snapshot=async()=>{const result={};for(const [k,us] of Object.entries(baseG.after)){const a=us[0]?.address;check(a?.startsWith('addr_test1')&&us.every(u=>u.address===a),'Dirección de snapshot distinta');result[k]=await live(a);check(result[k].every(u=>u.address===a),'Dirección de respuesta distinta');}return result;};
    const before=await snapshot();report.before=before;
    const definition=defineNeed(before,p2,p3,funded,baseG,previous,index);report.definition=definition;
    const {predecessorName,nextPred,nextNode,nextNeed,spendRedeemer,mintRedeemer,nodeName,needName,recipient,paymentAddress}=definition;
    check(deserializeAddress(paymentAddress).pubKeyHash===recipient,'Beneficiario distinto');
    const r=before.project.find(u=>hasRef(u,definition.root)),pred=before.project.find(u=>hasRef(u,definition.predecessor)),fund=before.wallet.find(u=>hasRef(u,definition.funding)),col=before.wallet.find(u=>hasRef(u,definition.collateral));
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
    console.log(`P9-B-${id}-A: evaluando ${definition.name} de 10 ADA (sin firma ni envío)`);
    const built = await timed('build', () => builder.build(parts, { payer: { changeAddress: address, utxos: [funding] }, topUpCollateral: false }));
    report.txHash = built.txHash;
    report.unsignedCbor = built.tx;
    report.unsignedCborSha256 = sha(Buffer.from(built.tx, 'hex'));
    report.fee = String(built.fee);
    report.builderExUnits = built.exUnits ?? null;
    save();
    report.cborAudit = audit(built.tx, definition, params, BigInt(built.fee), built.txHash);
    check(report.evaluatorCalls.length === 2 && same(report.evaluatorCalls[1].candidateCbors,[built.tx]) && report.evaluatorCalls.every(e => e.status === 'returned' && Object.keys(e.result).length === 2 && Object.entries(report.cborAudit.budgets).every(([k, v]) => String(e.result[k]?.mem) === v.mem && String(e.result[k]?.steps) === v.steps)), 'Evaluador y CBOR no coinciden');
    report.after = await snapshot();
    report.stateUnchanged = sameSnapshot(before,report.after);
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
