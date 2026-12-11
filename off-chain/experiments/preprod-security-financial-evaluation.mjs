import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, referenceInput, TxBuilder, spend, mint, guard, collateral, output, resolveScriptHash, deserializeAddress } from '@meshsdk/core';
import { defineSettlement, audit } from './lib/preprod-security-settlement-audit.mjs';
import { financialCase, verifyFinancialContext, labels } from './lib/preprod-financial-cases.mjs';
// P8-C-B: evaluación sin firma, envío, faucet ni lectura de claves privadas.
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
const file = resolve(runs, `preprod-security-financial-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const report = { experiment: 'GF-PREPROD-P8-C-B', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, serializationCalls: [], evaluatorCalls: [] };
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
// Registrar campos diagnósticos acotados, nunca headers ni configuración del proveedor.
function diagnostic(error, depth = 0) {
    const result = {message:clean(error)};
    for (const field of ['name','code','status','statusCode']) {
        const value=error?.[field];
        if (typeof value==='string') result[field]=clean({message:value});
        else if (typeof value==='number') result[field]=value;
    }
    if (depth<2 && error?.cause) result.cause=diagnostic(error.cause,depth+1);
    return result;
}
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2bName = 'preprod-opening-submit-2026-12-11T14-38-43-631Z.json', p2bSha = 'feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const amount = 6000000n;
const p8bName = 'preprod-security-need-submit-2026-12-11T17-11-44-180Z.json', p8bSha = '38137ffe1f37565c7b7bb9de0642e44e60a3ac0d61cce2082fe7959b26164a8b';
const p8aName = 'preprod-security-need-evaluation-2026-12-11T17-06-01-227Z.json', p8aSha = 'b831fac18cd728d1f113a70da6ba5c7343443fa7de51bfedc846bde6b20aa511';
const p7eName = 'preprod-multi-settlement-submit-2026-12-11T16-58-00-665Z.json', p7eSha = 'b32593f80e9262398c5d44243c8f5611dc138e2dd958bbfda622f9b4ea5e0e77';
const p6Name = 'preprod-settlement-submit-2026-12-11T15-56-19-042Z.json', p6Sha = '758393e5535df50e4c07421f21b9dfcd17c788741a33d9d3c5e2fe167d9f3cf8';
function load(name, h) { const b = readFileSync(resolve(runs, name)); check(sha(b) === h, `Evidencia distinta: ${name}`); return JSON.parse(b); }
const equal = (a, b) => stringify(a) === stringify(b);
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
try {
    mkdirSync(runs, { recursive: true });
    check(process.argv.slice(2).join(' ') === '--evaluate-preprod', 'Usar --evaluate-preprod');
    check(key.startsWith('preprod') && key.length > 15, 'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const p3 = load(p3Name,p3Sha), p2b = load(p2bName,p2bSha), p2 = load(p2Name,p2Sha), p1 = load(p1Name,p1Sha);
    const p8b = load(p8bName,p8bSha), p8a = load(p8aName,p8aSha), p7e = load(p7eName,p7eSha), p6 = load(p6Name,p6Sha);
    Object.assign(report,{p3Sha,p2bSha,p2Sha,p1Sha,p8bSha,p8aSha,p7eSha,p6Sha,blueprintSha256:blueprintSha});
    check([p8b,p7e,p6,p3,p2b,p1].every(e=>e.status==='observed_and_checked' && Object.values(e.checks).every(Boolean)), 'Continuidad inválida');
    check(p8b.candidateSha===p8aSha && p8b.p7eSha===p7eSha && p8b.p3Sha===p3Sha && p8b.p2Sha===p2Sha && p8b.p1Sha===p1Sha && p8b.txHash===p8a.txHash, 'Hashes históricos distintos');
    check(sha(readFileSync(resolve(root, 'blueprint/plutus.json'))) === blueprintSha, 'Blueprint distinto');
    const genesis = await get('genesis');
    check(Number(genesis.network_magic) === 1, 'Red distinta de preprod');
    const params = await get('epochs/latest/parameters');
    check(Object.entries(p3.parameters).every(([k, v]) => String(params[k]) === String(v)), 'Parámetros cambiaron');
    check(equal(params.cost_models, p8a.parameters.cost_models) && equal(params.cost_models_raw, p8a.parameters.cost_models_raw), 'Modelos de costo cambiaron');
    report.parameters = params;
    report.costModelsSha256 = sha(stringify(params.cost_models));
    const { address, opener, policyId, scriptAddress } = p2.definition;
    check(deserializeAddress(address).pubKeyHash === opener && deserializeAddress(scriptAddress).scriptHash === policyId && resolveScriptHash(p2.appliedScriptCbor, 'V3') === policyId, 'Identidad distinta');
    const bAddress = p7e.funderWalletAfter[0].address, paymentAddress = p8b.definition.paymentAddress;
    check(deserializeAddress(bAddress).pubKeyHash === p7e.definition.funder, 'Autoridad B distinta');
    const snapshot = async () => ({ wallet: await live(address), project: await live(scriptAddress), funderWallet: await live(bAddress), recipient: await live(paymentAddress) });
    const before = await snapshot();
    report.before = before;
    const expected = { wallet: p8b.walletAfter, project: p8b.projectAfter, funderWallet: p8b.funderWalletAfter, recipient: p8b.recipientAfter };
    check(Object.keys(expected).every(k => equal(normal(before[k]), normal(expected[k]))), 'Estado distinto de P8-B');
    const definition = defineSettlement(before, p8b, p6, p7e, p3, p1);
    report.definition = definition;
    const find = (us, r) => { const u = us.find(x => hasRef(x, r)); check(u, 'UTxO ausente'); return u; };
    const r = find(before.project, definition.root), debit = find(before.project, definition.anchor), second = find(before.project, definition.second), credit = find(before.project, definition.need), pred = find(before.project, definition.predecessor), fund = find(before.wallet, definition.funding), col = find(before.wallet, definition.collateral);
    const source = { reference: definition.reference };
    const stateMesh = u => { const t = asMesh(u); t.output.plutusData = u.inline_datum; return t; };
    const rootUtxo = stateMesh(r);
    const funding = asMesh(fund);
    const parts = scenario => {
        const d = scenario.definition;
        return [referenceInput({utxo:rootUtxo}), spend.pubKey({utxo:funding}), collateral({utxo:asMesh(col)}),
            spend.plutus({utxo:stateMesh(debit),script:source,redeemer:{data:d.batch}}),
            ...[second,credit,pred].map(u=>spend.plutus({utxo:stateMesh(u),script:source,redeemer:{data:d.follow}})),
            ...[opener,definition.funder].map(keyHash=>guard.pubKey({keyHash})),
            mint.plutus({script:source,policyId,redeemer:{data:d.follow},assets:{[d.receiptName]:1n}}),
            ...scenario.outputs.map(([n,value,data])=>output({address:scriptAddress,value:{lovelace:value,[policyId+n]:1n},datum:{type:'inline',data}})),
            output({address:paymentAddress,value:{lovelace:scenario.payment},datum:{type:'inline',data:d.payment}})];
    };
    report.cases = {};
    async function runCase(label, scenario, positive) {
        const record = {scenario,signers:[opener,definition.funder], status:'building', serializationCalls:[], evaluatorCalls:[]};
        report.cases[label] = record;
        save();
        const builder = new TxBuilder({network:'preprod', provider:new BlockfrostProvider(key)});
        const orig = builder.evaluate, ser = builder.serialize;
    check(typeof orig === 'function' && typeof ser === 'function', 'Instrumentación no disponible');
    Object.defineProperty(builder, 'serialize', { value: function (...args) { const start = performance.now(), result = ser.apply(this, args); if (typeof result === 'string' && /^(?:[0-9a-f]{2})+$/i.test(result))
            record.serializationCalls.push({ index: record.serializationCalls.length, bytes: result.length / 2, sha256: sha(Buffer.from(result, 'hex')), elapsedMs: +(performance.now() - start).toFixed(3), cbor: result }); return result; } });
    Object.defineProperty(builder, 'evaluate', { value: async function (...args) { const start = performance.now(), e = { candidateCbors: [...new Set(args.flatMap(a => typeof a === 'string' ? [a] : a && typeof a === 'object' ? ['tx', 'cbor', 'txHex', 'unsignedCbor'].map(k => a[k]) : []).filter(v => typeof v === 'string' && v.length >= 100 && /^(?:[0-9a-f]{2})+$/i.test(v)))] }; record.evaluatorCalls.push(e); try {
            const result = await orig.apply(this, args);
            e.status = 'returned';
            e.result = JSON.parse(stringify(result));
            return result;
        }
        catch (err) {
            e.status = 'error';
            e.error = diagnostic(err);
            throw err;
        }
        finally {
            e.elapsedMs = +(performance.now() - start).toFixed(3);
            save();
        } } });

        const start = performance.now();
        try {
            const built = await builder.build(parts(scenario), {payer:{changeAddress:address,utxos:[funding]}, topUpCollateral:false});
            Object.assign(record,{txHash:built.txHash,unsignedCbor:built.tx,unsignedCborSha256:sha(Buffer.from(built.tx,'hex')),fee:String(built.fee)});
            if (positive) {
                record.cborAudit = audit(built.tx,definition,params,BigInt(built.fee),built.txHash);
                check(record.evaluatorCalls.length===2 && record.evaluatorCalls.every(e=>e.status==='returned' && Object.keys(e.result).length===5 && Object.entries(record.cborAudit.budgets).every(([k,v])=>String(e.result[k]?.mem)===v.mem && String(e.result[k]?.steps)===v.steps)), 'Evaluador y CBOR no coinciden');
                record.status='positive_built';
            } else record.status='unexpected_build_review_required';
        } catch(e) {
            record.error=diagnostic(e);
            record.status=record.evaluatorCalls.some(e=>e.status==='error' && e.candidateCbors.length===1)?'evaluator_error_pending_attribution':'inconclusive';
        } finally {
            record.elapsedMs=+(performance.now()-start).toFixed(3);
            save();
        }
        const observed = await snapshot();
        record.stateUnchanged = Object.keys(before).every(k=>equal(normal(before[k]),normal(observed[k])));
        record.snapshotHashes = Object.fromEntries(Object.entries(observed).map(([k,v])=>[k,sha(stringify(normal(v)))]));
        check(record.stateUnchanged,'Estado cambió durante evaluación');
        save();
        return record;
    }
    report.status='evaluating';
    console.log('P8-C-B: invariantes financieras e identidad (solo evaluación)');
    const historical=load('preprod-security-authorization-2026-12-11T17-19-26-070Z.json','ed47fa8c0454efde8fee856414c2c6b4d2bc32489699f0e05b6cdec9e81beb09');
    report.p8caSha='ed47fa8c0454efde8fee856414c2c6b4d2bc32489699f0e05b6cdec9e81beb09';
    const positive = await runCase('positive',financialCase(definition,'positive'),true);
    check(positive.status==='positive_built' && positive.unsignedCbor===historical.cases.positive.unsignedCbor,'Control positivo distinto de P8-C-A');
    const baseline=positive.evaluatorCalls[0].candidateCbors;
    check(baseline.length===1,'Candidato de control no capturado');
    verifyFinancialContext(baseline[0],baseline[0],financialCase(definition,'positive'));
    for (const label of labels.slice(1,-1)) {
        const scenario=financialCase(definition,label);
        const result=await runCase(label,scenario,false);
        try {
            const variant=result.evaluatorCalls[0]?.candidateCbors;
            check(variant?.length===1,'Candidato no capturado');
            verifyFinancialContext(baseline[0],variant[0],scenario);
            result.contextMatched=true;
        } catch(e) {result.contextMatched=false;result.contextError=clean(e);}
        save();
        if(result.status==='unexpected_build_review_required') break;
    }
    const repeat=await runCase('positive_repeat',financialCase(definition,'positive_repeat'),true);
    report.after=await snapshot();
    report.stateUnchanged=Object.keys(before).every(k=>equal(normal(before[k]),normal(report.after[k])));
    report.positiveRepeatExact=repeat.status==='positive_built'&&repeat.unsignedCbor===positive.unsignedCbor&&equal(repeat.cborAudit,positive.cborAudit);
    check(report.stateUnchanged,'Estado cambiado');
    const variants=labels.slice(1,-1).map(k=>report.cases[k]);
    report.status=variants.some(v=>v?.status==='unexpected_build_review_required')?'unexpected_result_review_required':report.positiveRepeatExact&&variants.every(v=>v?.contextMatched&&v.status==='evaluator_error_pending_attribution')?'differential_observed_pending_independent_audit':'inconclusive';
    if (report.status!=='differential_observed_pending_independent_audit') process.exitCode=1;

}
catch (e) {
    report.error = { stage: report.status, message: clean(e), code: typeof e?.code === 'string' ? e.code : null };
    report.status = 'error';
    process.exitCode = 1;
}
finally {
    report.finishedAt = new Date().toISOString();
    save();
    console.log(stringify({experiment:report.experiment,status:report.status,network:report.network,stateUnchanged:report.stateUnchanged,positiveRepeatExact:report.positiveRepeatExact,signed:false,submitted:false,cases:Object.fromEntries(Object.entries(report.cases??{}).map(([k,v])=>[k,{status:v.status,signers:v.signers,contextMatched:v.contextMatched,contextError:v.contextError,elapsedMs:v.elapsedMs,fee:v.fee,cborAudit:v.cborAudit?{...v.cborAudit,bodyHex:undefined}:undefined,error:v.error,evaluatorCalls:v.evaluatorCalls.map(e=>({status:e.status,elapsedMs:e.elapsedMs,error:e.error}))}])),error:report.error,evidence:file}));
}
