import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
// P7-C-B: firma del candidato auditado, exclusivamente preprod.
import { audit, vectors, registryInsertion } from './lib/preprod-second-need-audit.mjs';
import { verifySigned, expectedOutputs, reconcile, sameOutput, retainedMatch } from './lib/preprod-second-need-confirmation.mjs';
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
let file = resolve(runs, `preprod-second-need-submit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
let report = { experiment: 'GF-PREPROD-P7-C-B', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, observationAttempts: [] };
function save() {
    const temporary = file + '.tmp';
    writeFileSync(temporary, stringify(report), {mode:0o600});
    renameSync(temporary,file);
}
async function timed(name, operation) {
    const start = performance.now();
    try {
        return await operation();
    } finally {
        report.timingsMs[name] = +(performance.now()-start).toFixed(3);
    }
}
async function get(path, optional = false) {
    const label = path.split('/')[0];
    report.reads[label] = (report.reads[label] || 0) + 1;
    const response = await fetch(base+path, {
        headers:{project_id:key}, redirect:'error', signal:AbortSignal.timeout(15000)
    });
    if (optional && response.status === 404) return null;
    check(response.ok, `GET ${label}: HTTP ${response.status}`);
    return response.json();
}
async function live(address) {
    const utxos = [];
    for (let page=1; page<=10; page++) {
        const batch = await get(`addresses/${address}/utxos?count=100&page=${page}`,page===1);
        if (batch === null) break;
        check(Array.isArray(batch),'UTxOs inválidos');
        utxos.push(...batch);
        if (batch.length<100) break;
        check(page<10,'Paginación excedida');
    }
    check(new Set(utxos.map(u=>ref(u.tx_hash,u.output_index))).size===utxos.length,'UTxO duplicado');
    return utxos;
}
const normal = us => us.map(u => ({ txHash: u.tx_hash, outputIndex: u.output_index, address: u.address, amount: [...u.amount].sort((a, b) => a.unit.localeCompare(b.unit)), inlineDatum: u.inline_datum ?? null, referenceScriptHash: u.reference_script_hash ?? null, dataHash: u.data_hash ?? null })).sort((a, b) => ref(a.txHash, a.outputIndex).localeCompare(ref(b.txHash, b.outputIndex)));
const clean = e => String(e?.message ?? 'error').replaceAll(key || '\u0000', '[redacted]');
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2bName = 'preprod-opening-submit-2026-12-11T14-38-43-631Z.json', p2bSha = 'feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
function load(name, h) { const b = readFileSync(resolve(runs, name)); check(sha(b) === h, `Evidencia distinta: ${name}`); return JSON.parse(b); }
const equal = (a, b) => stringify(a) === stringify(b);
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
const p6Name = 'preprod-settlement-submit-2026-12-11T15-56-19-042Z.json', p6Sha = '758393e5535df50e4c07421f21b9dfcd17c788741a33d9d3c5e2fe167d9f3cf8';
const p7bbName = 'preprod-cofunding-submit-2026-12-11T16-22-13-721Z.json', p7bbSha = '0ba0f39207d553e098ddc604ba6ac9e92aca68ee496c3a830c69763df0d13785';
const p7baName = 'preprod-cofunding-evaluation-2026-12-11T16-13-40-095Z.json', p7baSha = 'd81da7e6e038ec02cfc79587abeb85ca9bbf6794ed9e3b4bf8fe1b05e6867a90';
const p5aName = 'preprod-need-evaluation-2026-12-11T15-28-08-038Z.json', p5aSha = '8c05e77578b30997d1e8f5e41085382d28484ab1b975569f2731d0f792dd71e8';
const privateDir = resolve(homedir(), '.local/state/grantflow/preprod');
const marker = resolve(privateDir, 'p7c-second-need.submission.json');
const candidateName = 'preprod-second-need-evaluation-2026-12-11T16-32-41-744Z.json';
const candidateSha = 'e1860d4d6db867182dd4d7cddd4be66b23094c48ad32e9aa352ba0c4715f4aaf';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const stateEqual = (a, b) => equal(normal(a), normal(b));

function auditCandidate(a, p7bb, p3, p2, p5a) {
    check(a.experiment === 'GF-PREPROD-P7-C-A' && a.status === 'built_pending_independent_audit' && a.stateUnchanged && !a.signed && !a.submitted && a.networkMagic === 1, 'Candidato incompatible');
    check(a.p7bbSha === p7bbSha && a.p7baSha === p7baSha && a.p5aSha === p5aSha && a.p6Sha === p6Sha && a.p3Sha === p3Sha && a.p2Sha === p2Sha && a.p1Sha === p1Sha, 'Cadena de evidencias distinta');
    const d = a.definition;
    check(d.opener === p2.definition.opener && d.address === p2.definition.address && d.policyId === p7bb.definition.policyId && d.scriptAddress === p2.definition.scriptAddress, 'Identidad distinta');
    check(equal(a.before,a.after) && stateEqual(a.before.wallet,p7bb.openerWalletAfter) && stateEqual(a.before.project,p7bb.projectAfter) && stateEqual(a.before.funderWallet,p7bb.walletAfter) && stateEqual(a.before.recipient,p7bb.recipientAfter), 'Continuidad de estados inválida');
    const v = vectors(d.namespace,d.name);
    check(equal(v,d.vectors) && v.obligation.hash === d.obligationKey && v.registry.hash === d.nodeName && v.need.hash === d.needName, 'Identidad distinta');
    check(d.firstKey === p5a.definition.obligationKey, 'Sucesor distinto');
    const insertion = registryInsertion(d.policyId,d.firstKey,p5a.definition.nodeName,d.obligationKey);
    check(Object.entries(insertion).every(([k,v]) => equal(v,d[k])), 'Inserción distinta');
    check(a.serializationCalls.length === 9 && a.serializationCalls.every(c => sha(Buffer.from(c.cbor,'hex')) === c.sha256 && c.cbor.length / 2 === c.bytes) && a.serializationCalls.at(-1).cbor === a.unsignedCbor, 'Serializaciones distintas');
    check(sha(Buffer.from(a.unsignedCbor,'hex')) === a.unsignedCborSha256, 'CBOR distinto');
    const restored = structuredClone(d);
    for (const [obj, indexes] of [[restored.nextPred,[2]], [restored.nextNode,[2]], [restored.nextNeed,[3,4,7]], [restored.mintRedeemer.fields[0],[3,6,7]]]) {
        for (const i of indexes) obj.fields[i] = BigInt(obj.fields[i]);
    }
    check(String(a.parameters.price_mem) === '0.0577' && String(a.parameters.price_step) === '0.0000721', 'Precios distintos');
    const result = audit(a.unsignedCbor, restored, a.parameters, BigInt(a.fee), a.txHash);
    check(equal(result,a.cborAudit) && a.evaluatorCalls.length === 2 && a.evaluatorCalls.every(c => c.status === 'returned' && equal(c.result,result.budgets)), 'Auditoría o evaluación distinta');
    check(p3.status === 'observed_and_checked' && p7bb.status === 'observed_and_checked' && Object.values(p7bb.checks).every(Boolean), 'Evidencia previa no conciliada');
}
async function readStates(a, p7bb) {
    const d = a.definition;
    return {wallet:await live(d.address), project:await live(d.scriptAddress), funderWallet:await live(p7bb.definition.address), recipient:await live(d.paymentAddress)};
}
async function verifyBefore(a,p7bb) {
    const states = await readStates(a,p7bb);
    check(Object.keys(states).every(k => stateEqual(states[k],a.before[k])), 'Estado previo distinto; no enviar');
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
async function observe(a, p7bb) {
    const d = a.definition, attempt = { startedAt: new Date().toISOString(), polls: 0 };
    report.observationAttempts.push(attempt);
    const start = performance.now(), deadline = start + 300000;
    const expected = expectedOutputs(a);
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
                check(utxos.inputs.length === 5 && ins.length === 2 && retainedMatch(ins, [a.before.project.find(u => hasRef(u,d.predecessor)), a.before.wallet.find(u => hasRef(u,d.funding))]), 'Entradas distintas');
                check(refs.length === 2 && cols.length === 1 && retainedMatch(refs,[a.before.project.find(u => hasRef(u,d.root)),a.before.wallet.find(u => hasRef(u,d.reference))]) && retainedMatch(cols,[a.before.wallet.find(u => hasRef(u,d.collateral))]), 'Referencia o colateral distinto');
                check(outs.length === 4 && expected.every(e => outs.some(o => sameOutput(o,e))), 'Salidas distintas');
                const states = await readStates(a,p7bb);
                Object.assign(report,{walletAfter:states.wallet,projectAfter:states.project,funderWalletAfter:states.funderWallet,recipientAfter:states.recipient});
                report.checks = {valid:true, exactInputs:true, exactOutputs:true, feeExact:true, signatureVerified:true, ...reconcile(a,states)};
                report.status = 'observed_pending_reconciliation';
                save();
                if (Object.values(report.checks).every(Boolean)) {
                    report.status = 'observed_and_checked';
                    report.submitted = true;
                    report.submissionObserved = true;
                    report.roles = Object.fromEntries(['REGISTRY','REGISTRY_NODE','NEED','change'].map((name,i) => [name,{txHash:a.txHash,outputIndex:i,lovelace:['5000000','5000000','5000000',a.cborAudit.change][i]}]));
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
    const a = load(candidateName,candidateSha), p7bb = load(p7bbName,p7bbSha), p3 = load(p3Name,p3Sha), p2 = load(p2Name,p2Sha), p5a = load(p5aName,p5aSha);
    load(p6Name,p6Sha); load(p7baName,p7baSha); load(p2bName,p2bSha); load(p1Name,p1Sha);
    auditCandidate(a,p7bb,p3,p2,p5a);
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json'))) === blueprintSha,'Blueprint distinto');
    const ds = lstatSync(privateDir);
    check(ds.isDirectory() && (ds.mode & 0o077) === 0,'Directorio privado inválido');
    if (mode === '--observe-preprod') {
        const m = JSON.parse(readFileSync(marker,'utf8'));
        check(m.candidateSha === candidateSha && m.txHash === a.txHash && /^preprod-second-need-submit-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');
        file = resolve(runs,m.evidence);
        report = JSON.parse(readFileSync(file,'utf8'));
        check(report.experiment === 'GF-PREPROD-P7-C-B' && report.candidateSha === candidateSha && report.txHash === a.txHash && sha(Buffer.from(report.signedCbor,'hex')) === m.signedSha,'Evidencia de envío distinta');
        verifySigned(report.signedCbor,a);
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        await observe(a,p7bb);
    } else {
        check(!existsSync(marker),'Existe intento anterior; sólo --observe-preprod');
        Object.assign(report,{ candidateSha,p7bbSha,p7baSha,p5aSha,p6Sha,p3Sha,p2bSha,p2Sha,p1Sha,txHash:a.txHash,definition:a.definition,fee:a.fee,exUnits:a.cborAudit.exUnits,unsignedCborSha256:a.unsignedCborSha256 });
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        const params = await get('epochs/latest/parameters');
        check(Object.entries(p3.parameters).every(([k,v]) => String(params[k]) === String(v)) && ['price_mem','price_step','max_tx_ex_mem','max_tx_ex_steps','max_tx_size','min_fee_a','min_fee_b','collateral_percent','min_fee_ref_script_cost_per_byte','coins_per_utxo_size','protocol_major_ver','protocol_minor_ver'].every(k=>String(params[k])===String(a.parameters[k])) && equal(params.cost_models,a.parameters.cost_models) && equal(params.cost_models_raw,a.parameters.cost_models_raw),'Parámetros o modelos cambiaron');
        report.currentEpoch = params.epoch;
        report.before = await verifyBefore(a,p7bb);
        const provider = new BlockfrostProvider(key), d = a.definition;
        const opener = await walletLocal(provider,'hackathon-opener.json',d.address,d.opener);
        const signed = await timed('sign',() => opener.signTx(a.unsignedCbor,false,true));
        const verified = verifySigned(signed,a);
        Object.assign(report,{signed:true,signatureVerified:true, signedCbor:signed,signedCborSha256:sha(Buffer.from(signed,'hex')),signedBytes:verified.bytes,status:'signed_not_submitted'});
        save();
        await verifyBefore(a,p7bb);
        check(!(await get(`txs/${a.txHash}`,true)),'Transacción ya observada; no repetir');
        writeFileSync(marker,stringify({candidateSha,txHash:a.txHash,evidence:file.split('/').at(-1),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});
        report.status = 'submission_started';
        report.submissionStartedAt = new Date().toISOString();
        save();
        console.log(`P7-C-B: enviando ${a.txHash}`);
        const r = await timed('submit',() => fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));
        report.submitHttpStatus = r.status;
        check(r.ok,'Envío no confirmado; conciliar sin reenviar');
        report.submitted = true;
        report.submittedAt = new Date().toISOString();
        report.status = 'submitted';
        save();
        check(await r.json() === a.txHash,'Hash de envío distinto; conciliar');
        await observe(a,p7bb);
    }
} catch(e) {
    (report.errors ??= []).push({at:new Date().toISOString(),stage:report.status,message:clean(e)});
    report.status='error'; process.exitCode=1;
} finally {
    report.finishedAt=new Date().toISOString();
    save();
    console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.definition?.policyId,obligationKey:report.definition?.obligationKey,needName:report.definition?.needName,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,exUnits:report.exUnits,roles:report.roles,checks:report.checks,error:report.errors?.at(-1),evidence:file}));
}
