import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { check, hex, decode, vector, audit } from './lib/preprod-cofunding-audit.mjs';
// P7-B-B: firma del candidato auditado, exclusivamente preprod.
import { mergeSignatures, verifySigned } from './lib/preprod-cofunding-signatures.mjs';
import { blake2b } from '@noble/hashes/blake2b';
const hash = (b, n) => Buffer.from(blake2b(b, { dkLen: n })).toString('hex');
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
let file = resolve(runs, `preprod-cofunding-submit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
let report = { experiment: 'GF-PREPROD-P7-B-B', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, observationAttempts: [] };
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
const clean = e => String(e?.message ?? 'error').replaceAll(key || '\u0000', '[redacted]');
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2bName = 'preprod-opening-submit-2026-12-11T14-38-43-631Z.json', p2bSha = 'feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
function load(name, h) { const b = readFileSync(resolve(runs, name)); check(sha(b) === h, `Evidencia distinta: ${name}`); return JSON.parse(b); }
const equal = (a, b) => stringify(a) === stringify(b);
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
const p6Name = 'preprod-settlement-submit-2026-12-11T15-56-19-042Z.json', p6Sha = '758393e5535df50e4c07421f21b9dfcd17c788741a33d9d3c5e2fe167d9f3cf8';
const p7aName = 'preprod-funder-funding-2026-12-11T16-05-44-114Z.json', p7aSha = 'e053432729fa8950e6f4a5fc111f4c58a342b83678e13886d4fceb135967fe4e';
const p6aName = 'preprod-settlement-evaluation-2026-12-11T15-46-57-964Z.json', p6aSha = '93dce29b7bbd1ad2fa348c3f492632d225748edb76d4171ab683ea7729efff56';
const privateDir = resolve(homedir(), '.local/state/grantflow/preprod');
const marker = resolve(privateDir, 'p7b-commitment-b.submission.json');
const candidateName = 'preprod-cofunding-evaluation-2026-12-11T16-13-40-095Z.json';
const candidateSha = 'd81da7e6e038ec02cfc79587abeb85ca9bbf6794ed9e3b4bf8fe1b05e6867a90';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const stateEqual = (a, b) => equal(normal(a), normal(b));

function auditCandidate(a, p7a, p3, p2) {
    check(a.status === 'built_pending_independent_audit' && a.stateUnchanged && !a.signed && !a.submitted && a.networkMagic === 1, 'Candidato incompatible');
    check(a.p7aSha === p7aSha && a.p6Sha === p6Sha && a.p6aSha === p6aSha && a.p3Sha === p3Sha && a.p2bSha === p2bSha && a.p2Sha === p2Sha && a.p1Sha === p1Sha, 'Cadena de evidencias distinta');
    const d = a.definition;
    check(d.opener === p2.definition.opener && d.funder === p7a.funder.keyHash && d.address === p7a.funder.address && d.openerAddress === p2.definition.address && d.policyId === p7a.policyId && d.scriptAddress === p2.definition.scriptAddress, 'Identidad distinta');
    check(equal(a.before, a.after) && stateEqual(a.before.wallet, p7a.after.funder) && stateEqual(a.before.openerWallet, p7a.after.opener) && stateEqual(a.before.project, p7a.after.project) && stateEqual(a.before.recipient, p7a.after.recipient), 'Continuidad de estados inválida');
    check(equal(vector(d.root), d.vector) && d.vector.hash === d.commitmentId, 'Identidad de compromiso distinta');
    check(a.serializationCalls.length === 9 && a.serializationCalls.every(c => sha(Buffer.from(c.cbor, 'hex')) === c.sha256 && c.cbor.length / 2 === c.bytes) && a.serializationCalls.at(-1).cbor === a.unsignedCbor, 'Serializaciones distintas');
    check(sha(Buffer.from(a.unsignedCbor, 'hex')) === a.unsignedCborSha256, 'CBOR distinto');
    // Los importes del JSON persistido son strings decimales: convertir sólo campos monetarios.
    const restored = structuredClone(d);
    for (const [obj, indexes] of [[restored.nextRoot, [4]], [restored.commitment, [5,6,7,8,9]], [restored.mintRedeemer.fields[0], [3,4]]]) {
        for (const i of indexes) obj.fields[i] = BigInt(obj.fields[i]);
    }
    const result = audit(a.unsignedCbor, restored, a.parameters, BigInt(a.fee), a.txHash);
    check(equal(result, a.cborAudit) && a.evaluatorCalls.length === 2 && a.evaluatorCalls.every(c => c.status === 'returned' && equal(c.result, result.budgets)), 'Auditoría o evaluación distinta');
    check(p3.status === 'observed_and_checked' && p7a.status === 'observed_and_checked' && Object.values(p7a.checks).every(Boolean), 'Evidencia previa no conciliada');
}

async function readStates(a, p6) {
    const d = a.definition;
    return { wallet: await live(d.address), openerWallet: await live(d.openerAddress), project: await live(d.scriptAddress), recipient: await live(p6.definition.paymentAddress) };
}
async function verifyBefore(a, p6) {
    const states = await readStates(a, p6);
    check(Object.keys(states).every(k => stateEqual(states[k], a.before[k])), 'Estado previo distinto; no enviar');
    return states;
}
async function walletLocal(provider, filename, address, authority) {
    const path = resolve(privateDir, filename);
    const st = lstatSync(path);
    check(st.isFile() && (st.mode & 0o077) === 0, 'Archivo privado inválido');
    const local = JSON.parse(readFileSync(path, 'utf8'));
    check(local.network === 'preprod' && local.networkMagic === 1 && local.address === address && Array.isArray(local.words), 'Billetera incompatible');
    const wallet = new MeshWallet({ networkId: 0, fetcher: provider, key: { type: 'mnemonic', words: local.words } });
    await wallet.init();
    check(await wallet.getChangeAddress() === address && deserializeAddress(address).pubKeyHash === authority, 'Autoridad distinta');
    return wallet;
}
const value = u => Object.fromEntries(u.amount.map(x => [x.unit, String(x.quantity)]).sort((a,b) => a[0].localeCompare(b[0])));
function sameOutput(a, b) {
    return a.output_index === b.output_index && a.address === b.address && equal(value(a), value(b)) && (a.inline_datum ?? null) === (b.inline_datum ?? null) && (a.data_hash ?? null) === (b.data_hash ?? null) && (a.reference_script_hash ?? null) === (b.reference_script_hash ?? null);
}
function expectedOutputs(a) {
    return decode(a.unsignedCbor).body.get(1n).map((o, i) => {
        if (i === 2) return { output_index: i, address: a.definition.address, amount: [{ unit: 'lovelace', quantity: a.cborAudit.change }], inline_datum: null, data_hash: null, reference_script_hash: null };
        const datum = o.get(2n)[1].value;
        return { output_index: i, address: a.definition.scriptAddress, amount: [{ unit: 'lovelace', quantity: i === 0 ? '5000000' : '25000000' }, { unit: a.definition.policyId + (i === 0 ? hex('PROJECT') : a.definition.commitmentId), quantity: '1' }], inline_datum: datum.toString('hex'), data_hash: hash(datum, 32), reference_script_hash: null };
    });
}
async function observe(a, p6) {
    const d = a.definition, attempt = { startedAt: new Date().toISOString(), polls: 0 };
    report.observationAttempts.push(attempt);
    const start = performance.now(), deadline = start + 300000;
    const expected = expectedOutputs(a);
    const retainedWallet = a.before.wallet.filter(u => !hasRef(u, d.funding));
    const retainedProject = a.before.project.filter(u => !hasRef(u, d.root));
    const retainedMatch = (us, old) => old.every(e => us.some(u => u.tx_hash === e.tx_hash && sameOutput(u, e)));
    const liveMatch = (u,e) => u.tx_hash === a.txHash && sameOutput(u,e);
    try {
        do {
            attempt.polls++;
            const tx = await get(`txs/${a.txHash}`, true);
            if (tx) {
                report.firstIndexedAt ??= new Date().toISOString();
                report.indexedTransaction = tx;
                check(tx.hash === a.txHash && tx.valid_contract === true && String(tx.fees) === a.fee && Number(tx.redeemer_count) === 2, 'Transacción observada distinta');
                const utxos = await get(`txs/${a.txHash}/utxos`);
                report.indexedUtxos = utxos;
                const ins = utxos.inputs.filter(u => !u.collateral && !u.reference);
                const refs = utxos.inputs.filter(u => u.reference && !u.collateral);
                const cols = utxos.inputs.filter(u => u.collateral && !u.reference);
                const outs = utxos.outputs.filter(u => !u.collateral);
                check(utxos.inputs.length === 4 && ins.length === 2 && retainedMatch(ins, [a.before.project.find(u => hasRef(u,d.root)), a.before.wallet.find(u => hasRef(u,d.funding))]), 'Entradas distintas');
                check(refs.length === 1 && hasRef(refs[0],d.reference) && cols.length === 1 && hasRef(cols[0],d.collateral), 'Referencia o colateral distinto');
                check(outs.length === 3 && expected.every(e => outs.some(o => sameOutput(o,e))), 'Salidas distintas');
                const states = await readStates(a,p6);
                Object.assign(report, { walletAfter: states.wallet, openerWalletAfter: states.openerWallet, projectAfter: states.project, recipientAfter: states.recipient });
                const walletOk = states.wallet.length === retainedWallet.length + 1 && retainedMatch(states.wallet,retainedWallet) && states.wallet.some(u => liveMatch(u,expected[2]));
                const projectOk = states.project.length === retainedProject.length + 2 && retainedMatch(states.project,retainedProject) && expected.slice(0,2).every(e => states.project.some(u => liveMatch(u,e)));
                const openerOk = stateEqual(states.openerWallet,a.before.openerWallet);
                const recipientOk = stateEqual(states.recipient,a.before.recipient);
                report.checks = { valid:true, exactInputs:true, exactOutputs:true, feeExact:true, signaturesVerified:true, funderReconciled:walletOk, openerUnchanged:openerOk, eightStatesLive:projectOk, recipientUnchanged:recipientOk };
                report.status = 'observed_pending_reconciliation';
                save();
                if (Object.values(report.checks).every(Boolean)) {
                    report.status = 'observed_and_checked';
                    report.submitted = true;
                    report.submissionObserved = true;
                    report.roles = Object.fromEntries(['PROJECT','COMMITMENT','change'].map((name,i) => [name,{txHash:a.txHash,outputIndex:i,lovelace:['5000000','25000000',a.cborAudit.change][i]}]));
                    return;
                }
            }
            await sleep(5000);
        } while (performance.now() < deadline);
        throw new Error('Observación o conciliación pendiente; no reenviar');
    } finally {
        attempt.finishedAt = new Date().toISOString();
        attempt.elapsedMs = +(performance.now()-start).toFixed(3);
        save();
    }
}
try {
    mkdirSync(runs,{recursive:true});
    const mode = process.argv.slice(2).join(' ');
    check(['--register-preprod','--observe-preprod'].includes(mode),'Usar --register-preprod o --observe-preprod');
    check(key.startsWith('preprod') && key.length > 15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const a = load(candidateName,candidateSha), p7a = load(p7aName,p7aSha), p3 = load(p3Name,p3Sha), p2 = load(p2Name,p2Sha), p6 = load(p6Name,p6Sha);
    load(p6aName,p6aSha); load(p2bName,p2bSha); load(p1Name,p1Sha);
    auditCandidate(a,p7a,p3,p2);
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json'))) === blueprintSha,'Blueprint distinto');
    const ds = lstatSync(privateDir);
    check(ds.isDirectory() && (ds.mode & 0o077) === 0,'Directorio privado inválido');
    if (mode === '--observe-preprod') {
        const m = JSON.parse(readFileSync(marker,'utf8'));
        check(m.candidateSha === candidateSha && m.txHash === a.txHash && /^preprod-cofunding-submit-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');
        file = resolve(runs,m.evidence);
        report = JSON.parse(readFileSync(file,'utf8'));
        check(report.candidateSha === candidateSha && report.txHash === a.txHash && sha(Buffer.from(report.signedCbor,'hex')) === m.signedSha,'Evidencia de envío distinta');
        verifySigned(report.signedCbor,a);
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        await observe(a,p6);
    } else {
        check(!existsSync(marker),'Existe intento anterior; sólo --observe-preprod');
        Object.assign(report,{ candidateSha,p7aSha,p6Sha,p6aSha,p3Sha,p2bSha,p2Sha,p1Sha,txHash:a.txHash,definition:a.definition,fee:a.fee,exUnits:a.cborAudit.exUnits,unsignedCborSha256:a.unsignedCborSha256 });
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        const params = await get('epochs/latest/parameters');
        check(Object.entries(p3.parameters).every(([k,v]) => String(params[k]) === String(v)) && equal(params.cost_models,a.parameters.cost_models) && equal(params.cost_models_raw,a.parameters.cost_models_raw),'Parámetros o modelos cambiaron');
        report.currentEpoch = params.epoch;
        report.before = await verifyBefore(a,p6);
        const provider = new BlockfrostProvider(key), d = a.definition;
        const opener = await walletLocal(provider,'hackathon-opener.json',d.openerAddress,d.opener);
        const funder = await walletLocal(provider,'funder-b-p7.json',d.address,d.funder);
        const wa = await timed('signA',() => opener.signTx(a.unsignedCbor,true,false));
        const wb = await timed('signB',() => funder.signTx(a.unsignedCbor,true,false));
        const signed = await timed('mergeWitnesses',() => mergeSignatures(a,wa,wb));
        const verified = verifySigned(signed,a);
        Object.assign(report,{signed:true,signatureVerified:true, signedCbor:signed,signedCborSha256:sha(Buffer.from(signed,'hex')),signedBytes:verified.bytes,status:'signed_not_submitted'});
        save();
        await verifyBefore(a,p6);
        check(!(await get(`txs/${a.txHash}`,true)),'Transacción ya observada; no repetir');
        writeFileSync(marker,stringify({candidateSha,txHash:a.txHash,evidence:file.split('/').at(-1),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});
        report.status = 'submission_started';
        report.submissionStartedAt = new Date().toISOString();
        save();
        console.log(`P7-B-B: enviando ${a.txHash}`);
        const r = await timed('submit',() => fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));
        report.submitHttpStatus = r.status;
        check(r.ok,'Envío no confirmado; conciliar sin reenviar');
        report.submitted = true;
        report.submittedAt = new Date().toISOString();
        report.status = 'submitted';
        save();
        check(await r.json() === a.txHash,'Hash de envío distinto; conciliar');
        await observe(a,p6);
    }
} catch(e) {
    (report.errors ??= []).push({at:new Date().toISOString(),stage:report.status,message:clean(e)});
    report.status='error'; process.exitCode=1;
} finally {
    report.finishedAt=new Date().toISOString();
    save();
    console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.definition?.policyId,commitmentId:report.definition?.commitmentId,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,exUnits:report.exUnits,roles:report.roles,checks:report.checks,error:report.errors?.at(-1),evidence:file}));
}
