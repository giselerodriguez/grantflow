import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, lstatSync, existsSync, renameSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
import { sameSet } from './lib/preprod-security-need-confirmation.mjs';
import { auditCandidate, verifySigned, reconcile, verifyIndexed } from './lib/preprod-saturation-funding-confirmation.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const runs=resolve(root,'spec/experiments/cardano/runs');
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const marker=resolve(privateDir,'p9-saturation-funding.submission.json');
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const base='https://cardano-preprod.blockfrost.io/api/v0/';
const candidateName='preprod-saturation-funding-evaluation-2026-12-11T17-44-49-187Z.json';
const candidateSha='1f2a5258cb32d7d256e3e0a886dfee62d693e980a855d08d4c48e541656a040e';
const previousName='preprod-security-financial-2026-12-11T17-27-17-421Z.json';
const previousSha='e0194efec5c63234b55ddbe0bcc90efb74592424efd5250a62b69bbf424ad5cd';
const sha=b=>createHash('sha256').update(b).digest('hex');
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v,2)+'\n';
let file=resolve(runs,`preprod-saturation-funding-submit-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
let report={experiment:'GF-PREPROD-P9-A1-B',network:'preprod',networkMagic:1,startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},observationAttempts:[],candidateSha,previousSha};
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
async function snapshot(a,previous){
    const d=previous.definition;
    const pairs=[['wallet',d.address],['project',d.scriptAddress],['funderWallet',previous.after.funderWallet[0].address],['recipient',d.paymentAddress],...a.definition.funders.map(f=>[f.role,f.address])];
    const state={};for(const [name,address] of pairs)state[name]=await live(address);return state;
}
async function verifyBefore(a,previous){
    const state=await snapshot(a,previous);
    check(Object.keys(state).every(k=>sameSet(state[k],a.before[k])),'Estado previo distinto; no enviar');return state;
}
async function openerWallet(provider,a){
    const path=resolve(privateDir,'hackathon-opener.json'), st=lstatSync(path);
    check(st.isFile()&&(st.mode&0o077)===0,'Archivo privado inválido');
    const local=JSON.parse(readFileSync(path,'utf8'));
    check(local.network==='preprod'&&local.networkMagic===1&&local.address===a.definition.address&&Array.isArray(local.words),'Billetera incompatible');
    const wallet=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words:local.words}});
    await wallet.init();check(await wallet.getChangeAddress()===a.definition.address&&deserializeAddress(a.definition.address).pubKeyHash===a.definition.opener,'Autoridad distinta');return wallet;
}
async function observe(a,previous){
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
                report.after=await snapshot(a,previous);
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
    const mode=process.argv.slice(2).join(' ');
    check(['--fund-preprod','--observe-preprod'].includes(mode),'Usar --fund-preprod o --observe-preprod');
    check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const a=load(candidateName,candidateSha), previous=load(previousName,previousSha);
    check(a.previousSha===previousSha,'Cadena de evidencias distinta');auditCandidate(a,previous);
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===previous.blueprintSha256,'Blueprint distinto');
    const ds=lstatSync(privateDir);check(ds.isDirectory()&&(ds.mode&0o077)===0,'Directorio privado inválido');
    if(mode==='--observe-preprod'){
        const m=JSON.parse(readFileSync(marker,'utf8'));
        check(m.candidateSha===candidateSha&&m.txHash===a.txHash&&/^preprod-saturation-funding-submit-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');
        file=resolve(runs,m.evidence);report=JSON.parse(readFileSync(file,'utf8'));
        check(report.experiment==='GF-PREPROD-P9-A1-B'&&report.candidateSha===candidateSha&&report.txHash===a.txHash&&sha(Buffer.from(report.signedCbor,'hex'))===m.signedSha,'Evidencia distinta');
        verifySigned(report.signedCbor,a);
        check(Number((await get('genesis')).network_magic)===1,'Red distinta');await observe(a,previous);
    }else{
        check(!existsSync(marker),'Existe intento anterior; sólo --observe-preprod');
        Object.assign(report,{txHash:a.txHash,policyId:a.policyId,definition:a.definition,fee:a.fee,unsignedCborSha256:a.unsignedCborSha256,roles:a.cborAudit.roles});
        check(Number((await get('genesis')).network_magic)===1,'Red distinta');
        const params=await get('epochs/latest/parameters');
        for(const field of ['min_fee_a','min_fee_b','max_tx_size','max_tx_ex_mem','max_tx_ex_steps','protocol_major_ver','protocol_minor_ver','coins_per_utxo_size','price_mem','price_step','min_fee_ref_script_cost_per_byte','collateral_percent'])check(String(params[field])===String(previous.parameters[field]),`Parámetro modificado: ${field}`);
        check(sha(stringify(params.cost_models))===a.costModelsSha256,'Modelo de costo distinto');report.currentEpoch=params.epoch;
        report.before=await verifyBefore(a,previous);
        const wallet=await openerWallet(new BlockfrostProvider(key),a);
        const signed=await timed('sign',()=>wallet.signTx(a.unsignedCbor,false,true));
        const verified=verifySigned(signed,a);
        Object.assign(report,{signed:true,signatureVerified:true,signedCbor:signed,signedCborSha256:sha(Buffer.from(signed,'hex')),signedBytes:verified.bytes,status:'signed_not_submitted'});save();
        await verifyBefore(a,previous);check(!(await get(`txs/${a.txHash}`,true)),'Transacción ya observada; no repetir');
        writeFileSync(marker,stringify({candidateSha,txHash:a.txHash,evidence:basename(file),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});
        report.status='submission_started';report.submissionStartedAt=new Date().toISOString();save();
        console.log(`P9-A1-B: enviando ${a.txHash}`);
        const r=await timed('submit',()=>fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));
        report.submitHttpStatus=r.status;check(r.ok,'Envío no confirmado; conciliar sin reenviar');
        report.submitted=true;report.submittedAt=new Date().toISOString();report.status='submitted';save();
        check(await r.json()===a.txHash,'Hash de envío distinto; conciliar');await observe(a,previous);
    }
}catch(e){(report.errors??=[]).push({stage:report.status,message:String(e?.message??'error').replaceAll(key||'\u0000','[redacted]')});report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.policyId,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,roles:report.roles,checks:report.checks,error:report.errors?.at(-1),evidence:file}));}
