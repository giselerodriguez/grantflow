import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
// P9-B: registro parametrizado de necesidades, exclusivamente preprod.
import { verifySigned } from './lib/preprod-second-need-confirmation.mjs';
import { auditCandidate, reconcile, verifyIndexed, parseSubmitArgs } from './lib/preprod-saturation-need-confirmation.mjs';
import {sameSnapshot, baselineName, baselineSha} from './lib/preprod-saturation-need-plan.mjs';
const args=parseSubmitArgs(process.argv.slice(2));
const {id,mode,candidateName,candidateSha,previousName,previousSha}=args;
const base = 'https://cardano-preprod.blockfrost.io/api/v0/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs = resolve(root, 'spec/experiments/cardano/runs');
const key = (process.env.BLOCKFROST_PROJECT_ID || '').trim();
const blueprintSha = '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
const sha = b => createHash('sha256').update(b).digest('hex');
const stringify = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v instanceof Map ? Object.fromEntries(v) : v, 2) + '\n';
const ref = (h, i) => `${h}#${i}`;
let file = resolve(runs, `preprod-saturation-need-${id}-submit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
let report = { experiment: `GF-PREPROD-P9-B-${id}-B`, network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, observationAttempts: [] };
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
const clean = e => String(e?.message ?? 'error').replaceAll(key || '\u0000', '[redacted]');
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
function load(name, h) { const b = readFileSync(resolve(runs, name)); check(sha(b) === h, `Evidencia distinta: ${name}`); return JSON.parse(b); }
const equal = (a, b) => stringify(a) === stringify(b);
const fundingName='preprod-saturation-funding-submit-2026-12-11T17-52-26-859Z.json';
const fundingSha='849d2a6281d14f88f210e0c4cf3c52363dfd30f11625c10300863a8acaad5290';
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const marker=resolve(privateDir,`p9-saturation-need-${id}.submission.json`);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function readStates(a){
 const states={};
 for(const [k,us] of Object.entries(a.before)){
  const address=us[0]?.address;check(address?.startsWith('addr_test1')&&us.every(u=>u.address===address),'Dirección inválida');
  states[k]=await live(address);check(states[k].every(u=>u.address===address),'Dirección de respuesta distinta');
 }
 return states;
}
async function verifyBefore(a){const states=await readStates(a);check(sameSnapshot(states,a.before),'Estado previo distinto; no enviar');return states;}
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
async function observe(a) {
    const d = a.definition, attempt = { startedAt: new Date().toISOString(), polls: 0 };
    report.observationAttempts.push(attempt);
    const start = performance.now(), deadline = start + 300000;

    try {
        do {
            attempt.polls++;
            const tx = await get(`txs/${a.txHash}`, true);
            if (tx) {
                report.firstIndexedAt ??= new Date().toISOString();
                report.indexedTransaction = tx;
                check(tx.hash === a.txHash && tx.valid_contract === true && String(tx.fees) === a.fee && Number(tx.redeemer_count) === 2 && [report.signedBytes,report.signedBytes-1].includes(Number(tx.size)), 'Transacción observada distinta');
                const utxos = await get(`txs/${a.txHash}/utxos`);
                report.indexedUtxos = utxos;
                verifyIndexed(a,utxos);
                const states=await readStates(a);
                report.after=states;
                report.checks={valid:true,exactInputs:true,exactOutputs:true,feeExact:true,signatureVerified:true,...reconcile(a,states)};
                report.status = 'observed_pending_reconciliation';
                save();
                if (Object.values(report.checks).every(Boolean)) {
                    report.status = 'observed_and_checked';
                    report.submitted = true;
                    report.submissionObserved = true;
                    report.roles = Object.fromEntries(['REGISTRY_PREDECESSOR','REGISTRY_NODE','NEED','change'].map((name,i) => [name,{txHash:a.txHash,outputIndex:i,lovelace:['5000000','5000000','5000000',a.cborAudit.change][i]}]));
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
    check(key.startsWith('preprod') && key.length > 15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const a=load(candidateName,candidateSha),previous=load(previousName,previousSha),baseG=load(baselineName,baselineSha),p3=load(p3Name,p3Sha),p2=load(p2Name,p2Sha),funding=load(fundingName,fundingSha);
    check(a.p3Sha===p3Sha&&a.p2Sha===p2Sha&&a.baselineSha===baselineSha&&a.fundingSha===fundingSha&&a.blueprintSha256===blueprintSha,'Cadena de evidencias distinta');
    auditCandidate(a,p2,p3,funding,baseG,previous,args);
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json'))) === blueprintSha,'Blueprint distinto');
    const ds = lstatSync(privateDir);
    check(ds.isDirectory() && (ds.mode & 0o077) === 0,'Directorio privado inválido');
    if (mode === '--observe-preprod') {
        const m = JSON.parse(readFileSync(marker,'utf8'));
        check(m.candidateSha===candidateSha&&m.previousSha===previousSha&&m.txHash===a.txHash&&new RegExp(`^preprod-saturation-need-${id}-submit-[0-9TZ-]+\\.json$`).test(m.evidence),'Marcador inválido');
        const existing=resolve(runs,m.evidence),saved=JSON.parse(readFileSync(existing,'utf8'));
        check(saved.experiment===`GF-PREPROD-P9-B-${id}-B`&&saved.candidateSha===candidateSha&&saved.previousSha===previousSha&&saved.txHash===a.txHash&&sha(Buffer.from(saved.signedCbor,'hex'))===m.signedSha&&sameSnapshot(saved.before,a.before),'Evidencia de envío distinta');
        verifySigned(saved.signedCbor,a);
        file=existing;report=saved;
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        await observe(a);
    } else {
        check(!existsSync(marker),'Existe intento anterior; sólo --observe-preprod');
        Object.assign(report,{ candidateName,candidateSha,previousName,previousSha,baselineSha,fundingSha,p3Sha,p2Sha,policyId:a.definition.policyId,txHash:a.txHash,definition:a.definition,fee:a.fee,exUnits:a.cborAudit.exUnits,unsignedCborSha256:a.unsignedCborSha256 });
        check(Number((await get('genesis')).network_magic) === 1,'Red distinta');
        const params = await get('epochs/latest/parameters');
        check(Object.entries(p3.parameters).every(([k,v]) => String(params[k]) === String(v)) && ['price_mem','price_step','max_tx_ex_mem','max_tx_ex_steps','max_tx_size','min_fee_a','min_fee_b','collateral_percent','min_fee_ref_script_cost_per_byte','coins_per_utxo_size','protocol_major_ver','protocol_minor_ver'].every(k=>String(params[k])===String(a.parameters[k])) && equal(params.cost_models,a.parameters.cost_models) && equal(params.cost_models_raw,a.parameters.cost_models_raw),'Parámetros o modelos cambiaron');
        report.currentEpoch = params.epoch;
        report.before = await verifyBefore(a);
        const provider = new BlockfrostProvider(key), d = a.definition;
        const opener = await walletLocal(provider,'hackathon-opener.json',d.address,d.opener);
        const signed = await timed('sign',() => opener.signTx(a.unsignedCbor,false,true));
        const verified = verifySigned(signed,a);
        Object.assign(report,{signed:true,signatureVerified:true, signedCbor:signed,signedCborSha256:sha(Buffer.from(signed,'hex')),signedBytes:verified.bytes,status:'signed_not_submitted'});
        save();
        await verifyBefore(a);
        check(!(await get(`txs/${a.txHash}`,true)),'Transacción ya observada; no repetir');
        writeFileSync(marker,stringify({candidateSha,previousSha,txHash:a.txHash,evidence:file.split('/').at(-1),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});
        report.status = 'submission_started';
        report.submissionStartedAt = new Date().toISOString();
        save();
        console.log(`P9-B-${id}-B: enviando ${a.txHash}`);
        const r = await timed('submit',() => fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));
        report.submitHttpStatus = r.status;
        check(r.ok,'Envío no confirmado; conciliar sin reenviar');
        report.submitted = true;
        report.submittedAt = new Date().toISOString();
        report.status = 'submitted';
        save();
        check(await r.json() === a.txHash,'Hash de envío distinto; conciliar');
        await observe(a);
    }
} catch(e) {
    (report.errors ??= []).push({at:new Date().toISOString(),stage:report.status,message:clean(e)});
    report.status='error'; process.exitCode=1;
} finally {
    report.finishedAt=new Date().toISOString();
    save();
    console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.definition?.policyId,obligationKey:report.definition?.obligationKey,needName:report.definition?.needName,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,exUnits:report.exUnits,roles:report.roles,checks:report.checks,error:report.errors?.at(-1),evidence:file}));
}
