import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress, TxBuilder, spend, output, minCoin, resolveScriptHash } from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';
// P3: publicar el script auditado sin ejecución Plutus.
const base='https://cardano-preprod.blockfrost.io/api/v0/';
const root=resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs=resolve(root,'spec/experiments/cardano/runs');
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const marker=resolve(privateDir,'p3-reference.submission.json');
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const p2Name='preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json';
const p2Sha='57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const p1Name='preprod-split-2026-12-11T14-17-36-700Z.json';
const p1Sha='4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a';
const blueprintSha='81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
let file=resolve(runs,`preprod-reference-publication-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
let report={experiment:'GF-PREPROD-P3',network:'preprod',networkMagic:1,startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},observationAttempts:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const hash=(b,n)=>Buffer.from(blake2b(b,{dkLen:n})).toString('hex');
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v instanceof Map?Object.fromEntries(v):v,2)+'\n';
const same=(a,b)=>stringify(a)===stringify(b);
const ref=(h,i)=>`${h}#${i}`;
const hex=s=>Buffer.from(s,'utf8').toString('hex');
const deposit=49_383_980n;
const p2bName="preprod-opening-submit-2026-12-11T14-38-43-631Z.json";
const p2bSha="feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc";
const save=()=>{const t=file+'.tmp';writeFileSync(t,stringify(report),{mode:0o600});renameSync(t,file);};
async function timed(n,fn){const t=performance.now();try{return await fn();}finally{report.timingsMs[n]=+(performance.now()-t).toFixed(3);}}
async function get(path,optional=false){const label=path.split('/')[0];report.reads[label]=(report.reads[label]||0)+1;const r=await fetch(base+path,{headers:{project_id:key},redirect:'error',signal:AbortSignal.timeout(15000)});if(optional&&r.status===404)return null;check(r.ok,`GET ${label}: HTTP ${r.status}`);return r.json();}
async function live(address){const us=[];for(let page=1;page<=10;page++){const b=await get(`addresses/${address}/utxos?count=100&page=${page}`,page===1);if(b===null)break;check(Array.isArray(b),'UTxOs inválidos');us.push(...b);if(b.length<100)break;check(page<10,'Paginación excedida');}check(new Set(us.map(u=>ref(u.tx_hash,u.output_index))).size===us.length,'UTxO duplicado');return us;}
const coin=o=>{check(o.amount?.length===1&&o.amount[0].unit==='lovelace'&&/^\d+$/.test(o.amount[0].quantity),'Se esperaba ADA puro');return BigInt(o.amount[0].quantity);};
const pure=o=>!o.data_hash&&!o.inline_datum&&!o.reference_script_hash&&!o.collateral&&!o.reference;
const normal=us=>us.map(u=>({txHash:u.tx_hash,outputIndex:u.output_index,address:u.address,amount:[...u.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),inlineDatum:u.inline_datum??null,referenceScriptHash:u.reference_script_hash??null,dataHash:u.data_hash??null})).sort((a,b)=>ref(a.txHash,a.outputIndex).localeCompare(ref(b.txHash,b.outputIndex)));
const asMesh=u=>({input:{txHash:u.tx_hash,outputIndex:u.output_index},output:{address:u.address,amount:u.amount}});
const clean=e=>String(e?.message??'error').replaceAll(key||'\u0000','[redacted]');
function decode(hex, dataOnly=false){
  check(typeof hex==='string'&&/^(?:[0-9a-f]{2})+$/i.test(hex),'CBOR inválido');const b=Buffer.from(hex,'hex');let p=0;
  function take(n){check(Number.isSafeInteger(n)&&n>=0&&p+n<=b.length,'CBOR truncado');const q=b.subarray(p,p+n);p+=n;return q;}
  function item(){const h=take(1)[0],m=h>>5,a=h&31;let n;
    if(a<24)n=BigInt(a);else if(a<=27){n=0n;for(const x of take(1<<(a-24)))n=n*256n+BigInt(x);}else if(a===31)n=null;else throw new Error('CBOR adicional no permitido');
    if(m===0||m===1){check(n!==null,'Entero indefinido');return m===0?n:-1n-n;}
    if(m===2||m===3){check(n!==null,'Cadena indefinida no prevista');const q=take(Number(n));return m===2?q:q.toString('utf8');}
    if(m===4||m===5){const v=m===4?[]:new Map();let i=0;while(n===null?b[p]!==255:BigInt(i)<n){check(i<10000,'CBOR demasiado extenso');const k=item();if(m===4)v.push(k);else{check(!v.has(k),'Clave CBOR duplicada');v.set(k,item());}i++;}if(n===null)take(1);return v;}
    if(m===6){const v=item();return n===258n?v:{tag:n,value:v};}
    if(m===7&&a===20)return false;if(m===7&&a===21)return true;if(m===7&&a===22)return null;throw new Error('CBOR no previsto');}
  if(dataOnly){const data=item();check(p===b.length,'Datum con bytes sobrantes');return data;}
  check(take(1)[0]===0x84,'Se esperaba transacción de cuatro campos');const start=p,body=item(),bodyBytes=b.subarray(start,p),witness=item(),valid=item(),aux=item();check(p===b.length&&body instanceof Map&&witness instanceof Map&&valid===true&&aux===null,'Envoltorio no previsto');return {body,bodyBytes,witness,bytes:b.length};
}
function addressBytes(address){const abc='qpzry9x8gf2tvdw0s3jn54khce6mua7l';const i=address.lastIndexOf('1');check(address.slice(0,i)==='addr_test','Dirección fuera de testnet');let acc=0,bits=0;const bytes=[];for(const ch of address.slice(i+1,-6)){const v=abc.indexOf(ch);check(v>=0,'Bech32 inválido');acc=(acc<<5)|v;bits+=5;if(bits>=8){bits-=8;bytes.push((acc>>bits)&255);}}check(bits<5&&(acc&((1<<bits)-1))===0,'Padding inválido');return Buffer.from(bytes);}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function load(name,expected){const b=readFileSync(resolve(runs,name));check(sha(b)===expected,`Evidencia distinta: ${name}`);return JSON.parse(b);}
function normalized(x){if(Buffer.isBuffer(x))return ['bytes',x.toString('hex')];if(typeof x==='bigint')return ['integer',String(x)];if(x instanceof Map)return ['map',[...x].map(([k,v])=>[normalized(k),normalized(v)]).sort((a,b)=>JSON.stringify(a[0]).localeCompare(JSON.stringify(b[0])))];if(Array.isArray(x))return x.map(normalized);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,normalized(x[k])]));return x;}
const equivalent=(a,b)=>JSON.stringify(normalized(a))===JSON.stringify(normalized(b));
function valueOf(u){return Object.fromEntries(u.amount.map(x=>[x.unit,String(x.quantity)]).sort((a,b)=>a[0].localeCompare(b[0])));}
function sameOutput(a,b){return a.output_index===b.output_index&&a.address===b.address&&equivalent(valueOf(a),valueOf(b))&&(a.inline_datum??null)===(b.inline_datum??null)&&((a.data_hash??null)===(b.data_hash??null)||(b.inline_datum&&a.data_hash==null))&&(a.reference_script_hash??null)===(b.reference_script_hash??null);}
function audit(tx,a,funding,txHash,fee,signed){
 const t=decode(tx),b=t.body,w=t.witness;
 check(hash(t.bodyBytes,32)===txHash,'Hash del cuerpo distinto');
 check(b.size===3&&[0n,1n,2n].every(k=>b.has(k)),'Campos del cuerpo inesperados');
 const ins=b.get(0n);check(ins.length===1&&ins[0][0].toString('hex')===funding.tx_hash&&ins[0][1]===BigInt(funding.output_index),'Entrada distinta de infraestructura');
 check(b.get(2n)===fee&&fee>0n&&fee<1_000_000n,'Comisión no prevista');
 const outs=b.get(1n),addr=addressBytes(a.definition.address);check(outs.length===2,'Cantidad de salidas distinta');
 const expectedRef=Buffer.concat([Buffer.from('8203','hex'),Buffer.from(a.appliedScriptCbor,'hex')]);
 const expected=[];let references=0;
 for(const [i,o] of outs.entries()){
  let address,value,scriptHash=null;
  if(o instanceof Map){check(o.has(0n)&&o.has(1n)&&[...o.keys()].every(k=>[0n,1n,3n].includes(k)),'Salida no prevista');address=o.get(0n);value=o.get(1n);if(o.has(3n)){const r=o.get(3n);check(r.tag===24n&&Buffer.isBuffer(r.value)&&r.value.equals(expectedRef),'Script de referencia distinto');references++;scriptHash=a.definition.policyId;}}
  else{check(Array.isArray(o)&&o.length===2,'Salida no prevista');[address,value]=o;}
  check(Buffer.isBuffer(address)&&address.equals(addr)&&typeof value==='bigint','Dirección o activos distintos');
  check(value===(scriptHash?deposit:80_000_000n-deposit-fee),'Importe distinto');
  expected.push({output_index:i,address:a.definition.address,amount:[{unit:'lovelace',quantity:String(value)}],inline_datum:null,data_hash:null,reference_script_hash:scriptHash});
 }
 check(references===1,'Referencia única requerida');
 if(!signed)check(w.size===0,'Testigos inesperados');else{check(w.size===1&&w.has(0n)&&w.get(0n).length===1,'Testigos distintos de una firma');const [pub,sig]=w.get(0n)[0];check(pub.length===32&&sig.length===64&&hash(pub,28)===a.definition.opener,'Autoridad distinta');const pk=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),pub]),format:'der',type:'spki'});check(verify(null,Buffer.from(txHash,'hex'),pk,sig),'Firma inválida');check(t.bytes<=Number(a.parameters.max_tx_size)&&fee===BigInt(a.parameters.min_fee_b)+BigInt(a.parameters.min_fee_a)*BigInt(t.bytes),'Tamaño o comisión distinta');}
 return {bodyHex:t.bodyBytes.toString('hex'),bytes:t.bytes,expected};
}
async function before(a,b){const wallet=await live(a.definition.address),project=await live(a.definition.scriptAddress);check(equivalent(normal(wallet),normal(b.walletAfter))&&equivalent(normal(project),normal(b.projectAfter)),'Estado previo diferente de P2-B');return {wallet,project};}
async function observe(a,b,funding){
 const audited=audit(report.signedCbor,a,funding,report.txHash,BigInt(report.fee),true),expected=audited.expected;
 const attempt={startedAt:new Date().toISOString(),polls:0};report.observationAttempts.push(attempt);const start=performance.now();
 try{do{attempt.polls++;const tx=await get(`txs/${report.txHash}`,true);if(tx){
  if(!report.firstIndexedAt)report.firstIndexedAt=new Date().toISOString();report.indexedTransaction=tx;
  check(tx.hash===report.txHash&&tx.valid_contract===true&&String(tx.fees)===report.fee&&tx.redeemer_count===0&&tx.asset_mint_or_burn_count===0,'Transacción indexada distinta');
  const indexed=await get(`txs/${report.txHash}/utxos`);report.indexedUtxos=indexed;
  check(indexed.inputs.length===1&&indexed.inputs[0].tx_hash===funding.tx_hash&&sameOutput(indexed.inputs[0],funding)&&pure(indexed.inputs[0]),'Entrada indexada distinta');
  check(indexed.outputs.length===2&&expected.every(e=>indexed.outputs.some(u=>sameOutput(u,e)&&!u.collateral)),'Salidas indexadas distintas');
  const wallet=await live(a.definition.address),project=await live(a.definition.scriptAddress);report.walletAfter=wallet;report.projectAfter=project;
  const retained=b.walletAfter.filter(u=>ref(u.tx_hash,u.output_index)!==ref(funding.tx_hash,funding.output_index));
  const walletOk=wallet.length===retained.length+2&&retained.every(e=>wallet.some(u=>u.tx_hash===e.tx_hash&&sameOutput(u,e)))&&expected.every(e=>wallet.some(u=>u.tx_hash===report.txHash&&sameOutput(u,e)));
  const projectOk=equivalent(normal(project),normal(b.projectAfter));
  report.checks={valid:true,exactInput:true,exactOutputs:true,feeExact:true,signatureVerified:true,noPlutus:true,conservation:true,walletReconciled:walletOk,projectUnchanged:projectOk};report.status='observed_pending_reconciliation';save();
  if(walletOk&&projectOk){const reference=expected.find(o=>o.reference_script_hash);report.reference={txHash:report.txHash,outputIndex:reference.output_index,scriptHash:reference.reference_script_hash,lovelace:String(deposit)};report.change={txHash:report.txHash,outputIndex:expected.find(o=>!o.reference_script_hash).output_index,lovelace:String(80_000_000n-deposit-BigInt(report.fee))};report.stateUnchanged=true;report.submitted=true;report.status='observed_and_checked';return;}
 }await sleep(5000);}while(performance.now()-start<300000);throw new Error('Observación pendiente; no reenviar');}
 finally{attempt.finishedAt=new Date().toISOString();attempt.elapsedMs=+(performance.now()-start).toFixed(3);save();}
}
try{
 mkdirSync(runs,{recursive:true});const mode=process.argv.slice(2).join(' ');check(['--publish-preprod','--observe-preprod'].includes(mode),'Usar --publish-preprod o --observe-preprod');check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
 const a=load(p2Name,p2Sha),b=load(p2bName,p2bSha),p1=load(p1Name,p1Sha);check(b.status==='observed_and_checked'&&b.p2Sha===p2Sha&&b.p1Sha===p1Sha&&b.networkMagic===1&&b.txHash===a.txHash&&Object.values(b.checks).every(Boolean),'P2-B incompatible');check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===blueprintSha,'Blueprint distinto');
 check(sha(Buffer.from(a.appliedScriptCbor,'hex'))===a.appliedScriptCborSha256&&resolveScriptHash(a.appliedScriptCbor,'V3')===a.definition.policyId,'Script distinto');
 const funding=b.walletAfter.find(u=>u.tx_hash===p1.roles.infrastructure.txHash&&u.output_index===p1.roles.infrastructure.outputIndex);check(funding&&pure(funding)&&coin(funding)===80_000_000n,'Infraestructura no válida');
 const ds=lstatSync(privateDir);check(ds.isDirectory()&&(ds.mode&0o077)===0,'Directorio privado inválido');const g=await get('genesis');check(Number(g.network_magic)===1,'Red distinta de preprod');
 if(mode==='--observe-preprod'){
  const m=JSON.parse(readFileSync(marker,'utf8'));check(m.p2bSha===p2bSha&&/^preprod-reference-publication-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');file=resolve(runs,m.evidence);report=JSON.parse(readFileSync(file,'utf8'));check(report.p2bSha===p2bSha&&report.txHash===m.txHash&&sha(Buffer.from(report.signedCbor,'hex'))===m.signedSha,'Evidencia distinta');await observe(a,b,funding);
 }else{
  check(!existsSync(marker),'Intento previo; sólo --observe-preprod');report.p2bSha=p2bSha;report.p2Sha=p2Sha;report.policyId=a.definition.policyId;report.infrastructureAddress=a.definition.address;report.appliedScriptCborSha256=a.appliedScriptCborSha256;report.fundingInput=funding;report.depositLovelace=String(deposit);
  const raw=await get('epochs/latest/parameters');check(Object.entries(p1.parameters).every(([k,v])=>String(raw[k])===String(v)),'Parámetros distintos');report.parameters=p1.parameters;report.before=await before(a,b);save();
  const provider=new BlockfrostProvider(key);report.reads.fetchProtocolParameters=1;const params=await provider.fetchProtocolParameters();check(String(params.coinsPerUtxoSize??params.coinsPerUTxOSize)===String(raw.coins_per_utxo_size)&&String(params.minFeeA)===String(raw.min_fee_a)&&String(params.minFeeB)===String(raw.min_fee_b),'Parámetros Mesh distintos');
  const script={code:a.appliedScriptCbor,version:'V3'},out=output({address:a.definition.address,value:{lovelace:deposit},scriptRef:script});check(BigInt(minCoin(out,params))===deposit,'Mínimo del reference script distinto');
  const utxo=asMesh(funding),builder=new TxBuilder({network:'preprod',provider});report.status='building';save();const built=await timed('build',()=>builder.build([spend.pubKey({utxo}),out],{payer:{changeAddress:a.definition.address,utxos:[utxo]},topUpCollateral:false}));report.txHash=built.txHash;report.fee=String(built.fee);report.unsignedCbor=built.tx;report.unsignedCborSha256=sha(Buffer.from(built.tx,'hex'));const unsigned=audit(built.tx,a,funding,built.txHash,BigInt(built.fee),false);report.unsignedBytes=unsigned.bytes;save();
  const wf=resolve(privateDir,'hackathon-opener.json'),st=lstatSync(wf);check(st.isFile()&&(st.mode&0o077)===0,'Archivo privado inválido');const local=JSON.parse(readFileSync(wf,'utf8'));check(local.network==='preprod'&&local.networkMagic===1&&local.address===a.definition.address&&Array.isArray(local.words),'Billetera incompatible');const wallet=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words:local.words}});await wallet.init();const addr=await wallet.getChangeAddress();check(addr===a.definition.address&&deserializeAddress(addr).pubKeyHash===a.definition.opener,'Autoridad distinta');
  const signed=await timed('sign',()=>wallet.signTx(built.tx,false,true)),sa=audit(signed,a,funding,built.txHash,BigInt(built.fee),true);check(sa.bodyHex===unsigned.bodyHex,'Firma modificó el cuerpo');report.signed=true;report.signedCbor=signed;report.signedBytes=sa.bytes;report.signedCborSha256=sha(Buffer.from(signed,'hex'));report.signatureVerified=true;report.status='signed_not_submitted';save();await before(a,b);
  writeFileSync(marker,stringify({p2bSha,txHash:report.txHash,evidence:file.split('/').at(-1),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});report.status='submission_started';report.submissionStartedAt=new Date().toISOString();save();console.log(`P3: enviando ${report.txHash}`);
  const r=await timed('submit',()=>fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));report.submitHttpStatus=r.status;save();check(r.ok,`Envío HTTP ${r.status}; conciliar`);check(await r.json()===report.txHash,'Hash de respuesta distinto; conciliar');report.submitted=true;report.submittedAt=new Date().toISOString();report.status='submitted';save();await observe(a,b,funding);
 }
}catch(e){(report.errors??=[]).push({at:new Date().toISOString(),stage:report.status,message:clean(e)});report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.policyId,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,reference:report.reference,change:report.change,stateUnchanged:report.stateUnchanged,checks:report.checks,errors:report.errors,evidence:file}));}
