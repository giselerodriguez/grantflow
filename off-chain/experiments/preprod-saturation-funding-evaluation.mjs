import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, lstatSync, existsSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, TxBuilder, spend, output, deserializeAddress } from '@meshsdk/core';
import { check } from './lib/preprod-cofunding-audit.mjs';
import { sameSet } from './lib/preprod-security-need-confirmation.mjs';
import { defineFunding, auditFunding } from './lib/preprod-saturation-funding-audit.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const runs=resolve(root,'spec/experiments/cardano/runs');
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const base='https://cardano-preprod.blockfrost.io/api/v0/';
const previousName='preprod-security-financial-2026-12-11T17-27-17-421Z.json';
const previousSha='e0194efec5c63234b55ddbe0bcc90efb74592424efd5250a62b69bbf424ad5cd';
const sha=b=>createHash('sha256').update(b).digest('hex');
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v,2)+'\n';
const file=resolve(runs,`preprod-saturation-funding-evaluation-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const report={experiment:'GF-PREPROD-P9-A1-A',network:'preprod',networkMagic:1,startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},previousSha};
function save(){const temporary=file+'.tmp';writeFileSync(temporary,stringify(report),{mode:0o600});renameSync(temporary,file);}
async function timed(name,fn){const start=performance.now();try{return await fn();}finally{report.timingsMs[name]=+(performance.now()-start).toFixed(3);}}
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
// Sólo se crean/reutilizan las cinco billeteras experimentales, nunca se lee la clave del opener.
async function localFunder(provider,role){
    const path=resolve(privateDir,`funder-${role.toLowerCase()}-p9.json`);
    const reused=existsSync(path);let local;
    if(reused){
        const stat=lstatSync(path);check(stat.isFile()&&(stat.mode&0o077)===0,'Archivo privado inválido');
        local=JSON.parse(readFileSync(path,'utf8'));
        check(local.network==='preprod'&&local.networkMagic===1&&Array.isArray(local.words),'Billetera incompatible');
    }else{
        const brewed=MeshWallet.brew();local={network:'preprod',networkMagic:1,words:Array.isArray(brewed)?brewed:String(brewed).trim().split(/\s+/)};
    }
    const wallet=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words:local.words}});
    await wallet.init();
    const address=await wallet.getChangeAddress(),keyHash=deserializeAddress(address).pubKeyHash;
    check(address.startsWith('addr_test1')&&/^[0-9a-f]{56}$/.test(keyHash),'Billetera inválida');
    if(reused)check(local.address===address,'Dirección privada distinta');
    else writeFileSync(path,stringify({...local,address}),{flag:'wx',mode:0o600});
    return {role,address,keyHash,reused};
}
async function snapshot(d, funders){
    const pairs=[['wallet',d.address],['project',d.scriptAddress],['funderWallet',d.funderAddress],['recipient',d.paymentAddress],...funders.map(f=>[f.role,f.address])];
    // Secuencial y acotado para no provocar picos contra el proveedor.
    const state={};for(const [name,address] of pairs)state[name]=await live(address);
    return state;
}
try{
    mkdirSync(runs,{recursive:true});
    check(process.argv.slice(2).join(' ')==='--evaluate-preprod','Usar --evaluate-preprod');
    check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
    const raw=readFileSync(resolve(runs,previousName));check(sha(raw)===previousSha,'Evidencia P8 distinta');
    const previous=JSON.parse(raw);
    check(previous.network==='preprod'&&previous.networkMagic===1&&previous.status==='differential_observed_pending_independent_audit'&&previous.stateUnchanged&&previous.positiveRepeatExact&&!previous.signed&&!previous.submitted&&previous.after.project.length===13,'P8 incompatible');
    check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===previous.blueprintSha256,'Blueprint distinto');
    const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta');
    const params=await get('epochs/latest/parameters');
    for(const field of ['min_fee_a','min_fee_b','max_tx_size','max_tx_ex_mem','max_tx_ex_steps','protocol_major_ver','protocol_minor_ver','coins_per_utxo_size','price_mem','price_step','min_fee_ref_script_cost_per_byte','collateral_percent'])check(String(params[field])===String(previous.parameters[field]),`Parámetro modificado: ${field}`);
    report.costModelsSha256=sha(stringify(params.cost_models));
    check(report.costModelsSha256===previous.costModelsSha256,'Modelos de costo distintos');
    report.parameters=Object.fromEntries(['min_fee_a','min_fee_b','max_tx_size','protocol_major_ver','protocol_minor_ver'].map(k=>[k,params[k]]));
    const stat=lstatSync(privateDir);check(stat.isDirectory()&&(stat.mode&0o077)===0,'Directorio privado inválido');
    const provider=new BlockfrostProvider(key),funders=[];
    for(const role of ['C','D','E','F','G'])funders.push(await localFunder(provider,role));
    report.definition=defineFunding(previous,funders);
    const d={...previous.definition,funderAddress:previous.after.funderWallet[0].address};
    report.policyId=d.policyId;
    report.before=await snapshot(d,funders);
    for(const name of Object.keys(previous.after))check(sameSet(report.before[name],previous.after[name]),`Estado P8 modificado: ${name}`);
    for(const f of funders)check(report.before[f.role].length===0,`Financiador ${f.role} ya fondeado`);
    const reserve=report.before.wallet.find(u=>u.tx_hash===report.definition.reserve.txHash&&u.output_index===report.definition.reserve.outputIndex);
    const utxo={input:{txHash:reserve.tx_hash,outputIndex:reserve.output_index},output:{address:reserve.address,amount:reserve.amount}};
    const builder=new TxBuilder({network:'preprod',provider});
    const operations=[spend.pubKey({utxo}),...report.definition.outputs.map(o=>output({address:o.address,value:{lovelace:BigInt(o.lovelace)}}))];
    report.status='building';save();
    const built=await timed('build',()=>builder.build(operations,{payer:{changeAddress:d.address,utxos:[utxo]},topUpCollateral:false}));
    report.txHash=built.txHash;report.unsignedCbor=built.tx;report.unsignedCborSha256=sha(Buffer.from(built.tx,'hex'));report.fee=String(built.fee);
    report.cborAudit=auditFunding(built.tx,report.definition,params,BigInt(built.fee),built.txHash);
    report.after=await snapshot(d,funders);
    report.stateUnchanged=Object.keys(report.before).every(k=>sameSet(report.before[k],report.after[k]));
    check(report.stateUnchanged,'Estado modificado durante la construcción');
    report.status='built_pending_independent_audit';
}catch(e){report.status='error';report.error=String(e?.message??'error').replaceAll(key||'\u0000','[redacted]');process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,policyId:report.policyId,funders:report.definition?.funders,txHash:report.txHash,fee:report.fee,cborAudit:report.cborAudit,stateUnchanged:report.stateUnchanged,signed:false,submitted:false,error:report.error,evidence:file}));}
