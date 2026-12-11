import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, lstatSync, existsSync, renameSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
import { sameSnapshot } from './lib/preprod-saturation-commitment-chain.mjs';
import { parseSubmissionArgs, auditCandidate, expectedOutputs, reconcile, verifyIndexed } from './lib/preprod-saturation-commitment-chain-confirmation.mjs';
import { mergeSignatures, verifySigned } from './lib/preprod-cofunding-signatures.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const runs=resolve(root,'spec/experiments/cardano/runs');
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const options=parseSubmissionArgs(process.argv.slice(2));
const {role,mode,candidateName,candidateSha,previousName,previousSha}=options;
const slug=role.toLowerCase();
const experiment=`GF-PREPROD-P9-A2-${role}-B`;
const marker=resolve(privateDir,`p9-saturation-commitment-${slug}.submission.json`);
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const base='https://cardano-preprod.blockfrost.io/api/v0/';
const securityName='preprod-security-financial-2026-12-11T17-27-17-421Z.json';
const securitySha='e0194efec5c63234b55ddbe0bcc90efb74592424efd5250a62b69bbf424ad5cd';
const fundingName='preprod-saturation-funding-submit-2026-12-11T17-52-26-859Z.json', fundingSha='849d2a6281d14f88f210e0c4cf3c52363dfd30f11625c10300863a8acaad5290';
const p3Name='preprod-reference-publication-2026-12-11T14-45-25-768Z.json', p3Sha='0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2Name='preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json', p2Sha='57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const sha=b=>createHash('sha256').update(b).digest('hex');
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v,2)+'\n';
let file=resolve(runs,`preprod-saturation-commitment-${slug}-submit-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
let report={experiment,network:'preprod',networkMagic:1,startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},observationAttempts:[],candidateName,candidateSha,previousName,previousSha};
function save(){const tmp=file+'.tmp';writeFileSync(tmp,stringify(report),{mode:0o600});renameSync(tmp,file);}
function load(name,digest){const raw=readFileSync(resolve(runs,name));check(sha(raw)===digest,`Evidencia distinta: ${name}`);return JSON.parse(raw);}
async function timed(name,fn){const t=performance.now();try{return await fn();}finally{report.timingsMs[name]=+(performance.now()-t).toFixed(3);}}
async function get(path,optional=false){
    const group=path.split('/')[0];report.reads[group]=(report.reads[group]||0)+1;
    const r=await fetch(base+path,{headers:{project_id:key},redirect:'error',signal:AbortSignal.timeout(15000)});
    if(optional&&r.status===404)return null;
    check(r.ok,`GET ${group}: HTTP ${r.status}`);return r.json();
}
async function live(address){
    const rows=[];
    for(let page=1;page<=10;page++){
        const batch=await get(`addresses/${address}/utxos?count=100&page=${page}`,page===1);
        if(batch===null)break;
        check(Array.isArray(batch)&&batch.every(u=>u.address===address),'Respuesta UTxO inválida');
        rows.push(...batch);if(batch.length<100)break;check(page<10,'Paginación excedida');
    }
    check(new Set(rows.map(u=>`${u.tx_hash}#${u.output_index}`)).size===rows.length,'UTxO duplicado');return rows;
}
async function snapshot(a,funding){
    const d=a.definition;
    const pairs=[['wallet',d.openerAddress],['project',d.scriptAddress],['funderWallet',a.before.funderWallet[0].address],['recipient',a.before.recipient[0].address],...funding.definition.funders.map(f=>[f.role,f.address])];
    const state={};for(const [name,address] of pairs)state[name]=await live(address);return state;
}
async function verifyBefore(a,funding){
    const state=await snapshot(a,funding);
    check(sameSnapshot(state,a.before),'Estado previo distinto; no enviar');return state;
}
async function walletLocal(provider,filename,address,authority){
    const path=resolve(privateDir,filename), st=lstatSync(path);
    check(st.isFile()&&(st.mode&0o077)===0,'Archivo privado inválido');
    const local=JSON.parse(readFileSync(path,'utf8'));
    check(local.network==='preprod'&&local.networkMagic===1&&local.address===address&&Array.isArray(local.words),'Billetera incompatible');
    const wallet=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words:local.words}});
    await wallet.init();check(await wallet.getChangeAddress()===address&&deserializeAddress(address).pubKeyHash===authority,'Autoridad distinta');return wallet;
}
async function observe(a,funding){
    const attempt={startedAt:new Date().toISOString(),polls:0};report.observationAttempts.push(attempt);
    const start=performance.now();
    try{
        do{
            attempt.polls++;
            const tx=await get(`txs/${a.txHash}`,true);
            if(tx){
                report.firstIndexedAt??=new Date().toISOString();report.indexedTransaction=tx;
                const utxos=await get(`txs/${a.txHash}/utxos`);report.indexedUtxos=utxos;
                verifyIndexed(a,tx,utxos);
                report.after=await snapshot(a,funding);
                report.checks={valid:true,exactInputs:true,exactOutputs:true,feeExact:true,signatureVerified:true,...reconcile(a,report.after)};
                report.status='observed_pending_reconciliation';save();
                if(Object.values(report.checks).every(Boolean)){
                    report.status='observed_and_checked';report.submitted=true;report.submissionObserved=true;return;
                }
            }
            await new Promise(r=>setTimeout(r,5000));
        }while(performance.now()-start<300000);
        throw new Error('Observación pendiente; no reenviar');
    }finally{attempt.finishedAt=new Date().toISOString();attempt.elapsedMs=+(performance.now()-start).toFixed(3);save();}
}
try{
    mkdirSync(runs,{recursive:true});
    check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const a=load(candidateName,candidateSha), previous=load(previousName,previousSha), funding=load(fundingName,fundingSha), publication=load(p3Name,p3Sha), opening=load(p2Name,p2Sha), security=load(securityName,securitySha);
    check(a.previousSha===previousSha && a.fundingSha===fundingSha && a.p3Sha===p3Sha && a.p2Sha===p2Sha && funding.previousSha===securitySha && a.securitySha===securitySha,'Cadena de evidencias distinta');
    auditCandidate(a,funding,publication,opening,previous,options);
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===security.blueprintSha256 && a.blueprintSha256===security.blueprintSha256,'Blueprint distinto');
    const ds=lstatSync(privateDir);check(ds.isDirectory()&&(ds.mode&0o077)===0,'Directorio privado inválido');
    if(mode==='--observe-preprod'){
        const m=JSON.parse(readFileSync(marker,'utf8'));
        check(m.candidateSha===candidateSha&&m.txHash===a.txHash&&new RegExp(`^preprod-saturation-commitment-${slug}-submit-[0-9TZ-]+\\.json$`).test(m.evidence),'Marcador inválido');
        const observedFile=resolve(runs,m.evidence), stored=JSON.parse(readFileSync(observedFile,'utf8'));
        check(stored.experiment===experiment && stored.previousSha===previousSha && stored.previousName===previousName&&stored.candidateSha===candidateSha&&stored.txHash===a.txHash&&sha(Buffer.from(stored.signedCbor,'hex'))===m.signedSha,'Evidencia distinta');
        verifySigned(stored.signedCbor,a);
        file=observedFile;report=stored;
        check(Number((await get('genesis')).network_magic)===1,'Red distinta');await observe(a,funding);
    }else{
        check(!existsSync(marker),'Existe intento anterior; sólo --observe-preprod');
        Object.assign(report,{txHash:a.txHash,policyId:a.definition.policyId,definition:a.definition,fee:a.fee,unsignedCborSha256:a.unsignedCborSha256,fundingSha,p3Sha,p2Sha,exUnits:a.cborAudit.exUnits,roles:Object.fromEntries(expectedOutputs(a).map((u,i)=>[["PROJECT","COMMITMENT","change"][i],{txHash:a.txHash,outputIndex:i,lovelace:u.amount[0].quantity}]))});
        check(Number((await get('genesis')).network_magic)===1,'Red distinta');
        const params=await get('epochs/latest/parameters');
        for(const field of ['min_fee_a','min_fee_b','max_tx_size','max_tx_ex_mem','max_tx_ex_steps','protocol_major_ver','protocol_minor_ver','coins_per_utxo_size','price_mem','price_step','min_fee_ref_script_cost_per_byte','collateral_percent'])check(String(params[field])===String(a.parameters[field]),`Parámetro modificado: ${field}`);
        check(sha(stringify(params.cost_models))===a.costModelsSha256 && stringify(params.cost_models_raw)===stringify(a.parameters.cost_models_raw),'Modelo de costo distinto');report.currentEpoch=params.epoch;
        report.before=await verifyBefore(a,funding);
        const provider=new BlockfrostProvider(key), d=a.definition;
        const opener=await walletLocal(provider,'hackathon-opener.json',d.openerAddress,d.opener);
        const funder=await walletLocal(provider,`funder-${slug}-p9.json`,d.address,d.funder);
        const wa=await timed('signA',()=>opener.signTx(a.unsignedCbor,true,false));
        const wc=await timed(`sign${role}`,()=>funder.signTx(a.unsignedCbor,true,false));
        const signed=await timed('mergeWitnesses',()=>mergeSignatures(a,wa,wc));
        const verified=verifySigned(signed,a);
        Object.assign(report,{signed:true,signatureVerified:true,signedCbor:signed,signedCborSha256:sha(Buffer.from(signed,'hex')),signedBytes:verified.bytes,status:'signed_not_submitted'});save();
        await verifyBefore(a,funding);check(!(await get(`txs/${a.txHash}`,true)),'Transacción ya observada; no repetir');
        writeFileSync(marker,stringify({candidateSha,txHash:a.txHash,evidence:basename(file),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});
        report.status='submission_started';report.submissionStartedAt=new Date().toISOString();save();
        console.log(`P9-A2-${role}-B: enviando ${a.txHash}`);
        const r=await timed('submit',()=>fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));
        report.submitHttpStatus=r.status;check(r.ok,'Envío no confirmado; conciliar sin reenviar');
        report.submitted=true;report.submittedAt=new Date().toISOString();report.status='submitted';save();
        check(await r.json()===a.txHash,'Hash de envío distinto; conciliar');await observe(a,funding);
    }
}catch(e){(report.errors??=[]).push({stage:report.status,message:String(e?.message??'error').replaceAll(key||'\u0000','[redacted]')});report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.policyId,commitmentId:report.definition?.commitmentId,exUnits:report.exUnits,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,roles:report.roles,checks:report.checks,error:report.errors?.at(-1),evidence:file}));}
