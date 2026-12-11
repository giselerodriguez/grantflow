import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
// P7-E: firma del candidato auditado, exclusivamente preprod.
import { mergeSignatures, verifySigned } from './lib/preprod-cofunding-signatures.mjs';
import { sameOutput, retainedMatch } from './lib/preprod-second-need-confirmation.mjs';
import { auditCandidate, expectedOutputs, reconcile } from './lib/preprod-multi-settlement-confirmation.mjs';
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
let file = resolve(runs, `preprod-multi-settlement-submit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
let report = { experiment: 'GF-PREPROD-P7-E', network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, observationAttempts: [] };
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
const privateDir = resolve(homedir(), '.local/state/grantflow/preprod');
const marker = resolve(privateDir, 'p7e-multi-settlement.submission.json');
const candidateName = 'preprod-multi-settlement-evaluation-2026-12-11T16-49-30-503Z.json';
const candidateSha = '3289d2b8a90e4cdbff9f79756e83bacd93f660c9e28b7910f7de7f0b31b44e6e';
const p7cbName = 'preprod-second-need-submit-2026-12-11T16-40-25-890Z.json', p7cbSha = 'dadc0411dff375738d06acefadc8c29da12eb4edf3903b6d218b6d44569f830d';
const p7caName = 'preprod-second-need-evaluation-2026-12-11T16-32-41-744Z.json', p7caSha = 'e1860d4d6db867182dd4d7cddd4be66b23094c48ad32e9aa352ba0c4715f4aaf';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const stateEqual = (a, b) => equal(normal(a), normal(b));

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
                check(tx.hash === a.txHash && tx.valid_contract === true && String(tx.fees) === a.fee && Number(tx.redeemer_count) === 5, 'Transacción observada distinta');
                const utxos = await get(`txs/${a.txHash}/utxos`);
                report.indexedUtxos = utxos;
                const ins = utxos.inputs.filter(u => !u.collateral && !u.reference);
                const refs = utxos.inputs.filter(u => u.reference && !u.collateral);
                const cols = utxos.inputs.filter(u => u.collateral && !u.reference);
                const outs = utxos.outputs.filter(u => !u.collateral);
                check(utxos.inputs.length === 8 && ins.length === 5 && retainedMatch(ins, [...[d.anchor,d.second,d.need,d.predecessor].map(r => a.before.project.find(u => hasRef(u,r))), a.before.wallet.find(u => hasRef(u,d.funding))]), 'Entradas distintas');
                check(refs.length === 2 && cols.length === 1 && retainedMatch(refs,[a.before.project.find(u => hasRef(u,d.root)),a.before.wallet.find(u => hasRef(u,d.reference))]) && retainedMatch(cols,[a.before.wallet.find(u => hasRef(u,d.collateral))]), 'Referencia o colateral distinto');
                check(outs.length === 7 && expected.every(e => outs.some(o => sameOutput(o,e))), 'Salidas distintas');
                const states = await readStates(a,p7bb);
                Object.assign(report,{walletAfter:states.wallet,projectAfter:states.project,funderWalletAfter:states.funderWallet,recipientAfter:states.recipient});
                report.checks = {valid:true, exactInputs:true, exactOutputs:true, feeExact:true, signaturesVerified:true, ...reconcile(a,states)};
                report.status = 'observed_pending_reconciliation';
                save();
                if (Object.values(report.checks).every(Boolean)) {
                    report.status = 'observed_and_checked';
                    report.submitted = true;
                    report.submissionObserved = true;
                    report.roles = Object.fromEntries(['COMMITMENT_A','COMMITMENT_B','NEED','ORDERS','RECEIPT','payment','change'].map((name,i) => [name,{txHash:a.txHash,outputIndex:i,lovelace:['9000000','17000000','5000000','5000000','5000000','12000000',a.cborAudit.change][i]}]));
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
    check(['--settle-preprod','--observe-preprod'].includes(mode),'Usar --settle-preprod o --observe-preprod');
    check(key.startsWith('preprod') && key.length > 15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const a = load(candidateName,candidateSha), p7bb = load(p7bbName,p7bbSha), p3 = load(p3Name,p3Sha), p2 = load(p2Name,p2Sha);
    const p6 = load(p6Name,p6Sha), p7cb = load(p7cbName,p7cbSha), p7ca = load(p7caName,p7caSha), p1 = load(p1Name,p1Sha), p2b = load(p2bName,p2bSha);
    check([p7cb,p7bb,p6,p3,p2b,p1].every(e=>e.status==='observed_and_checked' && Object.values(e.checks).every(Boolean)), 'Evidencia previa no conciliada');
    check(a.p7cbSha===p7cbSha && a.p7caSha===p7caSha && a.p7bbSha===p7bbSha && a.p6Sha===p6Sha && a.p3Sha===p3Sha && a.p2bSha===p2bSha && a.p2Sha===p2Sha && a.p1Sha===p1Sha, 'Cadena de evidencias distinta');
    check(a.definition.policyId===p2.definition.policyId && a.definition.opener===p2.definition.opener && a.definition.address===p2.definition.address && a.definition.scriptAddress===p2.definition.scriptAddress,'Identidad distinta');
    check(a.serializationCalls.length===9 && a.serializationCalls.every(c=>sha(Buffer.from(c.cbor,'hex'))===c.sha256 && c.cbor.length/2===c.bytes) && a.serializationCalls.at(-1).cbor===a.unsignedCbor && sha(Buffer.from(a.unsignedCbor,'hex'))===a.unsignedCborSha256,'Serializaciones distintas');
    auditCandidate(a,p7cb,p6,p7bb,p3,p1);
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json'))) === blueprintSha,'Blueprint distinto');
    const ds = lstatSync(privateDir);
    check(ds.isDirectory() && (ds.mode & 0o077) === 0,'Directorio privado inválido');
    if (mode === '--observe-preprod') {
        const m = JSON.parse(readFileSync(marker,'utf8'));
        check(m.candidateSha === candidateSha && m.txHash === a.txHash && /^preprod-multi-settlement-submit-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');
        file = resolve(runs,m.evidence);
        report = JSON.parse(readFileSync(file,'utf8'));
        check(report.experiment === 'GF-PREPROD-P7-E' && report.candidateSha === candidateSha && report.txHash === a.txHash && sha(Buffer.from(report.signedCbor,'hex')) === m.signedSha,'Evidencia de envío distinta');
        verifySigned(report.signedCbor,a);
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        await observe(a,p7bb);
    } else {
        check(!existsSync(marker),'Existe intento anterior; sólo --observe-preprod');
        Object.assign(report,{ candidateSha,p7cbSha,p7caSha,p7bbSha,p6Sha,p3Sha,p2bSha,p2Sha,p1Sha,txHash:a.txHash,definition:a.definition,fee:a.fee,exUnits:a.cborAudit.exUnits,unsignedCborSha256:a.unsignedCborSha256 });
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        const params = await get('epochs/latest/parameters');
        check(Object.entries(p3.parameters).every(([k,v]) => String(params[k]) === String(v)) && ['price_mem','price_step','max_tx_ex_mem','max_tx_ex_steps','max_tx_size','min_fee_a','min_fee_b','collateral_percent','min_fee_ref_script_cost_per_byte','coins_per_utxo_size','protocol_major_ver','protocol_minor_ver'].every(k=>String(params[k])===String(a.parameters[k])) && equal(params.cost_models,a.parameters.cost_models) && equal(params.cost_models_raw,a.parameters.cost_models_raw),'Parámetros o modelos cambiaron');
        report.currentEpoch = params.epoch;
        report.before = await verifyBefore(a,p7bb);
        const provider = new BlockfrostProvider(key), d = a.definition;
        const opener = await walletLocal(provider,'hackathon-opener.json',d.address,d.opener);
        const funder = await walletLocal(provider,'funder-b-p7.json',p7bb.definition.address,d.funder);
        const wa = await timed('signA',()=>opener.signTx(a.unsignedCbor,true,false));
        const wb = await timed('signB',()=>funder.signTx(a.unsignedCbor,true,false));
        const signed = await timed('mergeWitnesses',()=>mergeSignatures(a,wa,wb));
        const verified = verifySigned(signed,a);
        Object.assign(report,{signed:true,signaturesVerified:true, signedCbor:signed,signedCborSha256:sha(Buffer.from(signed,'hex')),signedBytes:verified.bytes,status:'signed_not_submitted'});
        save();
        await verifyBefore(a,p7bb);
        check(!(await get(`txs/${a.txHash}`,true)),'Transacción ya observada; no repetir');
        writeFileSync(marker,stringify({candidateSha,txHash:a.txHash,evidence:file.split('/').at(-1),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});
        report.status = 'submission_started';
        report.submissionStartedAt = new Date().toISOString();
        save();
        console.log(`P7-E: enviando ${a.txHash}`);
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
    console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.definition?.policyId,orderId:report.definition?.orderId,receiptName:report.definition?.receiptName,contentHash:report.definition?.contentHash,paymentAddress:report.definition?.paymentAddress,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,exUnits:report.exUnits,roles:report.roles,checks:report.checks,error:report.errors?.at(-1),evidence:file}));
}
