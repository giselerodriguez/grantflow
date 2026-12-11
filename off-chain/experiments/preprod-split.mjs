import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, lstatSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, TxBuilder, spend, output, deserializeAddress } from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';

// P1: sólo una división de ADA de prueba, sin ejecución Plutus ni cambios de contrato.
const base='https://cardano-preprod.blockfrost.io/api/v0/';
const root=resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs=resolve(root,'spec/experiments/cardano/runs');
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const marker=resolve(privateDir,'p1-split.submission.json');
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const p0Name='preprod-preflight-2026-12-11T14-11-54-292Z.json';
const p0Sha='8fe3c8dc281beee2895e6e208d69c312d97b512aa0d176722a655d514bd8a5f5';
const originalSha='70b9f490324abf7aa3a31340204915ce826462a043eb7d57ed65dcdbcbf479f0';
const sha=b=>createHash('sha256').update(b).digest('hex');
const hash=(b,n)=>Buffer.from(blake2b(b,{dkLen:n})).toString('hex');
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v instanceof Map?Object.fromEntries(v):v,2)+'\n';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ref=(h,i)=>`${h}#${i}`;
const coin=o=>{check(o.amount?.length===1&&o.amount[0].unit==='lovelace'&&/^\d+$/.test(o.amount[0].quantity),'Se esperaba ADA puro');return BigInt(o.amount[0].quantity);};
const pure=o=>!o.data_hash&&!o.inline_datum&&!o.reference_script_hash&&!o.collateral&&!o.reference;
const fixed={seed:100_000_000n,infrastructure:80_000_000n,collateral:10_000_000n};
const initial=10_000_000_000n;
let file=resolve(runs,`preprod-split-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
let report={experiment:'GF-PREPROD-P1',network:'preprod',networkMagic:1,startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{}};
const save=()=>{const tmp=file+'.tmp';writeFileSync(tmp,stringify(report),{mode:0o600});renameSync(tmp,file);};
async function timed(n,fn){const t=performance.now();try{return await fn();}finally{report.timingsMs[n]=+(performance.now()-t).toFixed(3);}}
async function get(path,optional=false){const label=path.split('/')[0];report.reads[label]=(report.reads[label]||0)+1;const r=await fetch(base+path,{headers:{project_id:key},redirect:'error',signal:AbortSignal.timeout(15000)});if(optional&&r.status===404)return null;check(r.ok,`GET ${label}: HTTP ${r.status}`);return r.json();}
async function live(address){const us=[];for(let page=1;page<=10;page++){const b=await get(`addresses/${address}/utxos?count=100&page=${page}`,page===1);if(b===null)break;check(Array.isArray(b),'UTxOs inválidos');us.push(...b);if(b.length<100)break;check(page<10,'Paginación excedida');}check(new Set(us.map(u=>ref(u.tx_hash,u.output_index))).size===us.length,'UTxO duplicado');return us;}
function load(name,digest){const b=readFileSync(resolve(runs,name));check(sha(b)===digest,`Evidencia distinta: ${name}`);return JSON.parse(b);}

// Decodificador pequeño y deliberadamente limitado a transacciones sin scripts.
// Rechaza formatos no contemplados en lugar de autorizar una transacción desconocida.
function decode(hex){
  check(typeof hex==='string'&&/^(?:[0-9a-f]{2})+$/i.test(hex),'CBOR inválido');const b=Buffer.from(hex,'hex');let p=0;
  function take(n){check(Number.isSafeInteger(n)&&n>=0&&p+n<=b.length,'CBOR truncado');const q=b.subarray(p,p+n);p+=n;return q;}
  function item(){const h=take(1)[0],m=h>>5,a=h&31;let n;
    if(a<24)n=BigInt(a);else if(a<=27){n=0n;for(const x of take(1<<(a-24)))n=n*256n+BigInt(x);}else if(a===31)n=null;else throw new Error('CBOR adicional no permitido');
    if(m===0||m===1){check(n!==null,'Entero indefinido');return m===0?n:-1n-n;}
    if(m===2||m===3){check(n!==null,'Cadena indefinida no prevista');const q=take(Number(n));return m===2?q:q.toString('utf8');}
    if(m===4||m===5){const v=m===4?[]:new Map();let i=0;while(n===null?b[p]!==255:BigInt(i)<n){check(i<10000,'CBOR demasiado extenso');const k=item();if(m===4)v.push(k);else{check(!v.has(k),'Clave CBOR duplicada');v.set(k,item());}i++;}if(n===null)take(1);return v;}
    if(m===6){check(n===258n,'Tag CBOR no previsto');return item();}
    if(m===7&&a===20)return false;if(m===7&&a===21)return true;if(m===7&&a===22)return null;throw new Error('CBOR no previsto');}
  check(take(1)[0]===0x84,'Se esperaba transacción de cuatro campos');const start=p,body=item(),bodyBytes=b.subarray(start,p),witness=item(),valid=item(),aux=item();check(p===b.length&&body instanceof Map&&witness instanceof Map&&valid===true&&aux===null,'Envoltorio no previsto');return {body,bodyBytes,witness,bytes:b.length};
}
function addressBytes(address){const abc='qpzry9x8gf2tvdw0s3jn54khce6mua7l';const i=address.lastIndexOf('1');check(address.slice(0,i)==='addr_test','Dirección fuera de testnet');let acc=0,bits=0;const bytes=[];for(const ch of address.slice(i+1,-6)){const v=abc.indexOf(ch);check(v>=0,'Bech32 inválido');acc=(acc<<5)|v;bits+=5;if(bits>=8){bits-=8;bytes.push((acc>>bits)&255);}}check(bits<5&&(acc&((1<<bits)-1))===0,'Padding inválido');return Buffer.from(bytes);}
function audit(hex,p0,fee,txHash,signed){const t=decode(hex),b=t.body,w=t.witness;
  check(hash(t.bodyBytes,32)===txHash,'Hash del cuerpo distinto');check([...b.keys()].every(k=>[0n,1n,2n,3n,8n,15n].includes(k)),'Campo del cuerpo inesperado');
  if(b.has(15n))check(b.get(15n)===0n,'Network id inesperado');const ins=b.get(0n);check(Array.isArray(ins)&&ins.length===1&&ins[0][0].toString('hex')===p0.pureAdaUtxos[0].txHash&&ins[0][1]===BigInt(p0.pureAdaUtxos[0].outputIndex),'Entrada inesperada');
  check(b.get(2n)===fee&&fee>0n&&fee<1_000_000n,'Comisión inesperada');const outs=b.get(1n);check(Array.isArray(outs)&&outs.length===4,'Cantidad de salidas distinta');const addr=addressBytes(p0.address);
  const amounts=outs.map(o=>{let a,v;if(o instanceof Map){check(o.size===2&&o.has(0n)&&o.has(1n),'Salida con dato o script');a=o.get(0n);v=o.get(1n);}else{check(Array.isArray(o)&&o.length===2,'Salida no prevista');[a,v]=o;}check(Buffer.isBuffer(a)&&a.equals(addr)&&typeof v==='bigint','Dirección o activos inesperados');return v;});
  const reserve=initial-fixed.seed-fixed.infrastructure-fixed.collateral-fee;
  check(same(amounts.map(String).sort(),[...Object.values(fixed),reserve].map(String).sort()),'Distribución distinta');
  check(amounts.reduce((a,v)=>a+v,0n)+fee===initial,'No conserva ADA');
  if(!signed)check(w.size===0,'Testigos inesperados en candidato sin firmar');else{check(w.size===1&&w.has(0n)&&w.get(0n).length===1,'Testigos distintos de una firma');const [pub,sig]=w.get(0n)[0];check(pub.length===32&&sig.length===64&&hash(pub,28)===p0.opener,'Clave firmante distinta');const publicKey=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),pub]),format:'der',type:'spki'});check(verify(null,Buffer.from(txHash,'hex'),publicKey,sig),'Firma Ed25519 inválida');}
  return {bodyHex:t.bodyBytes.toString('hex'),amounts:amounts.map(String),reserve:String(reserve),bytes:t.bytes};}

async function observe(p0){const start=performance.now();const tx=await timed('indexerObservation',async()=>{const end=performance.now()+300000;do{const t=await get(`txs/${report.txHash}`,true);if(t)return t;await sleep(3000);}while(performance.now()<end);throw new Error('Envío no observado; conciliar sin reenviar');});report.timingsMs.observationWindow=+(performance.now()-start).toFixed(3);report.indexedTransaction=tx;save();
  const indexed=await get(`txs/${report.txHash}/utxos`);report.indexedUtxos=indexed;const us=await live(p0.address);report.liveUtxos=us;
  const fee=BigInt(report.fee);const expected=report.cborAudit.amounts;
  const inputs=indexed.inputs,outs=indexed.outputs;const roles={...fixed,reserve:BigInt(report.cborAudit.reserve)};
  report.roles=Object.fromEntries(Object.entries(roles).map(([k,v])=>{const hits=outs.filter(o=>coin(o)===v);check(hits.length===1,`Rol ${k} ambiguo`);return [k,{txHash:report.txHash,outputIndex:hits[0].output_index,lovelace:String(v)}];}));
  report.checks={valid:tx.valid_contract===true&&tx.hash===report.txHash,onlyFaucetInput:inputs.length===1&&ref(inputs[0].tx_hash,inputs[0].output_index)===ref(p0.pureAdaUtxos[0].txHash,p0.pureAdaUtxos[0].outputIndex)&&coin(inputs[0])===initial&&inputs[0].address===p0.address&&pure(inputs[0]),outputsExact:outs.length===4&&outs.every(o=>o.address===p0.address&&pure(o)&&String(coin(o))===expected[o.output_index])&&new Set(outs.map(o=>o.output_index)).size===4,feeExact:BigInt(tx.fees)===fee,conservation:outs.reduce((a,o)=>a+coin(o),0n)+fee===initial,allOutputsLive:us.length===4&&outs.every(o=>us.some(u=>u.tx_hash===report.txHash&&u.output_index===o.output_index&&coin(u)===coin(o)&&pure(u))),noPlutus:tx.redeemer_count===0,signatureVerified:report.signatureVerified===true};
  check(Object.values(report.checks).every(Boolean),'Transacción observada requiere conciliación');report.submitted=true;report.status='observed_and_checked';save();}
try{
  mkdirSync(runs,{recursive:true});check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
  const mode=process.argv.slice(2).join(' ');check(['--split-preprod','--observe-preprod'].includes(mode),'Usar --split-preprod o --observe-preprod');
  const p0=load(p0Name,p0Sha),original=load('preprod-preflight-2026-12-11T14-06-50-767Z.json',originalSha);
  check(p0.networkMagic===1&&p0.status==='funding_observed_pending_selection'&&p0.walletReused&&p0.address===original.address&&p0.opener===original.opener&&same(p0.parameters,original.parameters)&&p0.pureAdaUtxos.length===1&&BigInt(p0.pureAdaUtxos[0].lovelace)===initial,'P0 incompatible');
  check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===p0.blueprintSha256,'Blueprint distinto');
  const ds=lstatSync(privateDir);check(ds.isDirectory()&&(ds.mode&0o077)===0,'Directorio privado inválido');
  const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta de preprod');
  const raw=await get('epochs/latest/parameters');check(Object.entries(p0.parameters).every(([k,v])=>String(raw[k])===String(v)),'Parámetros cambiaron; revisar');
  if(mode==='--observe-preprod'){
    const m=JSON.parse(readFileSync(marker,'utf8'));check(m.p0Sha===p0Sha&&/^preprod-split-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');file=resolve(runs,m.evidence);report=JSON.parse(readFileSync(file,'utf8'));check(report.txHash===m.txHash&&report.p0Sha===p0Sha&&report.signed===true&&sha(Buffer.from(report.signedCbor,'hex'))===m.signedCborSha256,'Evidencia de envío distinta');
    const a=audit(report.signedCbor,p0,BigInt(report.fee),report.txHash,true);check(same(a,report.cborAudit),'Auditoría persistida distinta');await observe(p0);
  }else{
    check(!existsSync(marker),'Existe un intento anterior; utilizar sólo --observe-preprod');report.p0Sha=p0Sha;report.address=p0.address;report.opener=p0.opener;report.parameters=p0.parameters;report.blueprintSha256=p0.blueprintSha256;save();
    const wf=resolve(privateDir,'hackathon-opener.json'),st=lstatSync(wf);check(st.isFile()&&(st.mode&0o077)===0,'Archivo privado inválido');const local=JSON.parse(readFileSync(wf,'utf8'));check(local.network==='preprod'&&local.networkMagic===1&&local.address===p0.address&&Array.isArray(local.words),'Billetera incompatible');
    const provider=new BlockfrostProvider(key);const wallet=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words:local.words}});await wallet.init();const address=await wallet.getChangeAddress();check(address===p0.address&&deserializeAddress(address).pubKeyHash===p0.opener,'Billetera distinta');
    async function checkFunding(){const us=await live(address);check(us.length===1&&ref(us[0].tx_hash,us[0].output_index)===ref(p0.pureAdaUtxos[0].txHash,p0.pureAdaUtxos[0].outputIndex)&&coin(us[0])===initial&&pure(us[0]),'El UTxO del faucet ya no es el único saldo vivo');return us[0];}
    const u=await checkFunding();report.fundingInput=u;const utxo={input:{txHash:u.tx_hash,outputIndex:u.output_index},output:{address,amount:u.amount}};
    const builder=new TxBuilder({network:'preprod',provider});report.status='building';save();
    const built=await timed('build',()=>builder.build([spend.pubKey({utxo}),...Object.values(fixed).map(lovelace=>output({address,value:{lovelace}}))],{payer:wallet,topUpCollateral:false}));
    report.txHash=built.txHash;report.unsignedCbor=built.tx;report.fee=String(built.fee);report.unsignedCborSha256=sha(Buffer.from(built.tx,'hex'));const unsigned=audit(built.tx,p0,BigInt(built.fee),built.txHash,false);report.unsignedBytes=unsigned.bytes;report.status='signing';save();
    await timed('sign',()=>built.sign());const signed=built.signedTx;const a=audit(signed,p0,BigInt(built.fee),built.txHash,true);check(a.bodyHex===unsigned.bodyHex,'La firma modificó el cuerpo');check(a.bytes<=Number(raw.max_tx_size)&&BigInt(built.fee)===BigInt(raw.min_fee_b)+BigInt(raw.min_fee_a)*BigInt(a.bytes),'Comisión o tamaño firmado distinto');
    report.signed=true;report.signatureVerified=true;report.signedCbor=signed;report.signedBytes=a.bytes;report.signedCborSha256=sha(Buffer.from(signed,'hex'));report.cborAudit=a;report.status='signed_not_submitted';save();await checkFunding();
    writeFileSync(marker,stringify({txHash:report.txHash,p0Sha,evidence:file.split('/').at(-1),signedCborSha256:report.signedCborSha256}),{flag:'wx',mode:0o600});report.status='submission_started';save();console.log(`P1: enviando ${report.txHash}`);
    // Una sola solicitud POST, sin reintentos automáticos. No utilizar el proveedor para reenvío.
    const response=await timed('submit',()=>fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));report.submitHttpStatus=response.status;save();check(response.ok,`Envío HTTP ${response.status}; conciliar`);const returned=await response.json();check(returned===report.txHash,'Hash de respuesta distinto; conciliar');report.submitted=true;report.status='submitted';save();await observe(p0);
  }
}catch(e){report.error={stage:report.status,message:String(e?.message??'error').replaceAll(key||'\u0000','[redacted]')};report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,roles:report.roles,checks:report.checks,error:report.error,evidence:file}));}
