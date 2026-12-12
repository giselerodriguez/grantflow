import { writeEvidenceReport, readVerifiedEvidence } from './lib/experiment-evidence.mjs';
import { pollObservation } from './lib/preprod-observation.mjs';
import { inspectInclusion, compareInclusion } from './lib/preprod-inclusion.mjs';
import {
  formatOutputRef as ref,
} from './lib/preprod-utxo.mjs';
import {
  sha256Hex as sha,
  stringifyMapReport as stringify,
} from './lib/experiment-serialization.mjs';
import {
  readPreprodProjectId,
  isPreprodProjectId,
  PREPROD_API_BASE as base,
  REPOSITORY_ROOT as root,
  RUNS_DIRECTORY as runs,
  preprodPrivateDirectory,
  redactProjectId,
} from './lib/preprod-context.mjs';
import { createPreprodReader } from './lib/preprod-reader.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
// P9-B: registro parametrizado de necesidades, exclusivamente preprod.
import { verifySigned } from './lib/preprod-second-need-confirmation.mjs';
import { auditCandidate, reconcile, verifyIndexed, parseSubmitArgs } from './lib/preprod-saturation-need-confirmation.mjs';
import {sameSnapshot, baselineName, baselineSha} from './lib/preprod-saturation-need-plan.mjs';
const args=parseSubmitArgs(process.argv.slice(2));
const {id,mode,candidateName,candidateSha,previousName,previousSha}=args;
const key = readPreprodProjectId();
const blueprintSha = '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
let file = resolve(runs, `preprod-saturation-need-${id}-submit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
let report = { experiment: `GF-PREPROD-P9-B-${id}-B`, network: 'preprod', networkMagic: 1, scriptMode: 'reference_only', startedAt: new Date().toISOString(), status: 'preparing', signed: false, submitted: false, faucetRequested: false, reads: {}, timingsMs: {}, observationAttempts: [] };
function save() {
    writeEvidenceReport(file, stringify(report));
}
async function timed(name, operation) {
    const start = performance.now();
    try {
        return await operation();
    } finally {
        report.timingsMs[name] = +(performance.now()-start).toFixed(3);
    }
}
const { get, live } = createPreprodReader({
  base,
  projectId: key,
  getReads: () => report.reads,
});
const clean = e => redactProjectId(String(e?.message ?? 'error'), key);
const p3Name = 'preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha = '0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2Name = 'preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha = '57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
function load(name, h) {
    return readVerifiedEvidence(runs, name, h);
}
const equal = (a, b) => stringify(a) === stringify(b);
const fundingName='preprod-saturation-funding-submit-2026-12-11T17-52-26-859Z.json';
const fundingSha='849d2a6281d14f88f210e0c4cf3c52363dfd30f11625c10300863a8acaad5290';
const privateDir = preprodPrivateDirectory();
const marker=resolve(privateDir,`p9-saturation-need-${id}.submission.json`);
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
    const d = a.definition, attempt = {
        startedAt: new Date().toISOString(),
        polls: 0,
        inclusionObservations: [],
        confirmationDepth: null,
    };
    // Conserva la última inclusión histórica al reanudar un informe anterior.
    if (report.indexedTransaction && report.indexedUtxos && report.after) {
        try {
            attempt.previousInclusion = inspectInclusion(
                report.indexedTransaction, report.indexedUtxos, report.after,
            );
        } catch {
            // Una observación parcial anterior no impide recuperar el hash conocido.
            attempt.previousInclusion = { coherent: false, incomplete: true };
        }
    }
    report.status = 'observed_pending_reconciliation';
    report.submissionObserved = false;
    delete report.roles;
    report.observationAttempts.push(attempt);
    const start = performance.now(), deadline = start + 300000;

    try {
        await pollObservation({
          attempt,
          readTransaction: () => get(`txs/${a.txHash}`, true),
          hasTimeRemaining: () => performance.now() < deadline,
          timeoutMessage: 'Observación o conciliación pendiente; no reenviar',
          onTransaction: async tx => {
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
            const inclusion = inspectInclusion(tx, utxos, states);
            const observation = { poll: attempt.polls, ...inclusion, confirmation: null };
            attempt.inclusionObservations.push(observation);
            const financialChecksPassed = Object.values(report.checks).every(Boolean);
            report.checks.inclusionCoherent = inclusion.coherent;
            report.checks.inclusionStable = false;
            save();
            if (!financialChecksPassed || !inclusion.coherent) return false;

            // Acota el costo: una lectura adicional sólo si el resto coincide.
            const confirmation = compareInclusion(
                inclusion.inclusion, await get(`txs/${a.txHash}`, true),
            );
            observation.confirmation = confirmation;
            report.checks.inclusionStable = confirmation.stable;
            save();
            if (confirmation.stable) {
                report.status = 'observed_and_checked';
                report.submitted = true;
                report.submissionObserved = true;
                report.roles = Object.fromEntries(['REGISTRY_PREDECESSOR','REGISTRY_NODE','NEED','change'].map((name,i) => [name,{txHash:a.txHash,outputIndex:i,lovelace:['5000000','5000000','5000000',a.cborAudit.change][i]}]));
                return true;
            }
          },
        });
    } finally {
        attempt.finishedAt = new Date().toISOString();
        attempt.elapsedMs = +(performance.now()-start).toFixed(3);
        save();
    }
}
try {
    mkdirSync(runs,{recursive:true});
    check(isPreprodProjectId(key),'Configurar BLOCKFROST_PROJECT_ID de preprod');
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
