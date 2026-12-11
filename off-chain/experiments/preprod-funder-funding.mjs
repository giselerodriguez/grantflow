import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, lstatSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, TxBuilder, spend, output, deserializeAddress } from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';

// P7-A: fondeo explícito de un segundo financiador, sólo preprod.
const base='https://cardano-preprod.blockfrost.io/api/v0/';
const root=resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs=resolve(root,'spec/experiments/cardano/runs');
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const marker=resolve(privateDir,'p7a-funder.submission.json');
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const hash=(b,n)=>Buffer.from(blake2b(b,{dkLen:n})).toString('hex');
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v instanceof Map?Object.fromEntries(v):v,2)+'\n';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ref=(h,i)=>`${h}#${i}`;
const coin=o=>{check(o.amount?.length===1&&o.amount[0].unit==='lovelace'&&/^\d+$/.test(o.amount[0].quantity),'Se esperaba ADA puro');return BigInt(o.amount[0].quantity);};
const pure=o=>!o.data_hash&&!o.inline_datum&&!o.reference_script_hash&&!o.collateral&&!o.reference;
const p6Name='preprod-settlement-submit-2026-12-11T15-56-19-042Z.json',p6Sha='758393e5535df50e4c07421f21b9dfcd17c788741a33d9d3c5e2fe167d9f3cf8';
const p6aName='preprod-settlement-evaluation-2026-12-11T15-46-57-964Z.json',p6aSha='93dce29b7bbd1ad2fa348c3f492632d225748edb76d4171ab683ea7729efff56';
const reserveRef='7bfae219b704241a49912e783ada4ecc68473457354d711b1edddfd4e98dafb8#3';
const initial=9809825963n,operating=100000000n,collateral=10000000n;
let file=resolve(runs,`preprod-funder-funding-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
let report={experiment:'GF-PREPROD-P7-A',network:'preprod',networkMagic:1,startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},observationAttempts:[]};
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
const norm=u=>({ref:ref(u.tx_hash,u.output_index),address:u.address,amount:[...u.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),datum:u.inline_datum??null,dataHash:u.data_hash??null,script:u.reference_script_hash??null});
const snapshot=us=>us.map(norm).sort((a,b)=>a.ref.localeCompare(b.ref));
const sameState=(a,b)=>same(snapshot(a),snapshot(b));
const isReserve=u=>ref(u.tx_hash,u.output_index)===reserveRef;
function audit(cbor,p6,funder,fee,txHash,signed,params){
 const t=decode(cbor),b=t.body,w=t.witness,d=p6.definition;
 check(hash(t.bodyBytes,32)===txHash,'Hash del cuerpo distinto');check([...b.keys()].every(k=>[0n,1n,2n,3n,8n,15n].includes(k)),'Campos inesperados');if(b.has(15n))check(b.get(15n)===0n,'Red distinta');
 const ins=b.get(0n);check(ins?.length===1&&ref(ins[0][0].toString('hex'),Number(ins[0][1]))===reserveRef,'Entrada distinta');
 check(b.get(2n)===fee&&fee>0n&&fee<1000000n,'Comisión fuera del presupuesto');const outs=b.get(1n);check(outs?.length===3,'Cantidad de salidas distinta');
 const roles={};const a=addressBytes(d.address),f=addressBytes(funder.address);check(!a.equals(f)&&f.subarray(1,29).toString('hex')===funder.keyHash,'Financiador inválido');
 for(const [i,o] of outs.entries()){const [addr,v]=o instanceof Map?[o.get(0n),o.get(1n)]:o;check((o instanceof Map?o.size===2:o.length===2)&&Buffer.isBuffer(addr)&&typeof v==='bigint','Salida inesperada');const role=addr.equals(f)&&v===operating?'operating':addr.equals(f)&&v===collateral?'collateral':addr.equals(a)&&v===initial-operating-collateral-fee?'reserve':null;check(role&&!roles[role],'Destino o importe distinto');roles[role]={txHash,outputIndex:i,lovelace:String(v),address:addr.equals(f)?funder.address:d.address};}
 check(Object.keys(roles).length===3,'Roles incompletos');
 if(!signed)check(w.size===0,'Testigos inesperados');else{check(w.size===1&&w.get(0n)?.length===1,'Testigos inesperados');const [pub,sig]=w.get(0n)[0];check(pub.length===32&&sig.length===64&&hash(pub,28)===d.opener,'Firmante incorrecto');const pk=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),pub]),format:'der',type:'spki'});check(verify(null,Buffer.from(txHash,'hex'),pk,sig),'Firma inválida');check(fee===BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(t.bytes)&&t.bytes<=Number(params.max_tx_size),'Comisión o tamaño distinto');}
 return {bodyHex:t.bodyBytes.toString('hex'),bytes:t.bytes,roles};
}
async function walletLocal(provider,name,create=false){
 const path=resolve(privateDir,name),reused=existsSync(path);let local;
 if(reused){const st=lstatSync(path);check(st.isFile()&&(st.mode&0o077)===0,'Archivo privado inválido');local=JSON.parse(readFileSync(path,'utf8'));check(local.network==='preprod'&&local.networkMagic===1&&Array.isArray(local.words),'Billetera incompatible');}else{check(create,'Billetera local no encontrada');const brewed=MeshWallet.brew();local={network:'preprod',networkMagic:1,words:Array.isArray(brewed)?brewed:String(brewed).trim().split(/\s+/)};}
 const wallet=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words:local.words}});await wallet.init();const address=await wallet.getChangeAddress(),keyHash=deserializeAddress(address).pubKeyHash;check(address.startsWith('addr_test1')&&/^[0-9a-f]{56}$/.test(keyHash),'Billetera inválida');if(reused)check(local.address===address,'Dirección privada distinta');else writeFileSync(path,stringify({...local,address}),{flag:'wx',mode:0o600});return {wallet,address,keyHash,reused};
}
async function states(p6,funder){const d=p6.definition;return {opener:await live(d.address),project:await live(d.scriptAddress),recipient:await live(d.paymentAddress),funder:await live(funder.address)};}
async function before(p6,funder){const s=await states(p6,funder);check(sameState(s.opener,p6.walletAfter)&&sameState(s.project,p6.projectAfter)&&sameState(s.recipient,p6.recipientAfter)&&s.funder.length===0,'Estado P6-B distinto o financiador previamente fondeado');const u=s.opener.find(isReserve);check(u&&pure(u)&&coin(u)===initial,'Reserva no disponible');return s;}
const matches=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex&&u.address===r.address&&pure(u)&&coin(u)===BigInt(r.lovelace);
async function observe(p6,params){
 const a=audit(report.signedCbor,p6,report.funder,BigInt(report.fee),report.txHash,true,params);const roles=a.roles;const attempt={startedAt:new Date().toISOString(),polls:0};report.observationAttempts.push(attempt);const start=performance.now();
 try{while(performance.now()-start<300000){attempt.polls++;const tx=await get(`txs/${report.txHash}`,true);if(tx){report.firstIndexedAt??=new Date().toISOString();report.indexedTransaction=tx;check(tx.hash===report.txHash&&tx.valid_contract===true&&tx.redeemer_count===0&&BigInt(tx.fees)===BigInt(report.fee),'Transacción indexada distinta');const ix=await get(`txs/${report.txHash}/utxos`);report.indexedUtxos=ix;check(ix.inputs.length===1&&isReserve(ix.inputs[0])&&ix.inputs[0].address===p6.definition.address&&pure(ix.inputs[0])&&coin(ix.inputs[0])===initial,'Entrada indexada distinta');check(ix.outputs.length===3&&Object.values(roles).every(r=>ix.outputs.some(u=>matches({...u,tx_hash:report.txHash},r))),'Salidas indexadas distintas');const s=await states(p6,report.funder);report.after=s;
 const openerOk=s.opener.length===p6.walletAfter.length&&sameState(s.opener.filter(u=>!matches(u,roles.reserve)),p6.walletAfter.filter(u=>!isReserve(u)))&&s.opener.some(u=>matches(u,roles.reserve));const funderOk=s.funder.length===2&&['operating','collateral'].every(k=>s.funder.some(u=>matches(u,roles[k])));const projectOk=sameState(s.project,p6.projectAfter),recipientOk=sameState(s.recipient,p6.recipientAfter);
 report.checks={valid:true,exactInput:true,exactOutputs:true,feeExact:true,signatureVerified:true,noPlutus:true,conservation:true,openerReconciled:openerOk,funderReconciled:funderOk,projectUnchanged:projectOk,recipientUnchanged:recipientOk};report.roles=roles;report.status='observed_pending_reconciliation';save();if(Object.values(report.checks).every(Boolean)){report.status='observed_and_checked';report.submitted=true;report.submissionObserved=true;return;}}
 await sleep(5000);}throw new Error('Conciliación pendiente; no reenviar');}finally{attempt.finishedAt=new Date().toISOString();attempt.elapsedMs=+(performance.now()-start).toFixed(3);save();}
}
try{
 mkdirSync(runs,{recursive:true});check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');const mode=process.argv.slice(2).join(' ');check(['--fund-preprod','--observe-preprod'].includes(mode),'Usar --fund-preprod o --observe-preprod');
 const p6=load(p6Name,p6Sha),a=load(p6aName,p6aSha);check(p6.status==='observed_and_checked'&&p6.networkMagic===1&&Object.values(p6.checks).every(Boolean)&&p6.p6Sha===p6aSha&&p6.txHash===a.txHash,'P6 incompatible');check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===a.blueprintSha256,'Blueprint distinto');
 const ds=lstatSync(privateDir);check(ds.isDirectory()&&(ds.mode&0o077)===0,'Directorio privado inválido');const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta');const params=await get('epochs/latest/parameters');
 if(mode==='--observe-preprod'){const m=JSON.parse(readFileSync(marker,'utf8'));check(m.p6Sha===p6Sha&&/^preprod-funder-funding-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');file=resolve(runs,m.evidence);report=JSON.parse(readFileSync(file,'utf8'));check(report.p6Sha===p6Sha&&report.txHash===m.txHash&&sha(Buffer.from(report.signedCbor,'hex'))===m.signedSha,'Evidencia distinta');await observe(p6,report.parameters);}
 else{
 check(!existsSync(marker),'Intento previo; sólo --observe-preprod');check(['min_fee_a','min_fee_b','max_tx_size','protocol_major_ver','protocol_minor_ver'].every(k=>String(params[k])===String(a.parameters[k])),'Parámetros cambiaron');report.parameters=Object.fromEntries(['min_fee_a','min_fee_b','max_tx_size','protocol_major_ver','protocol_minor_ver'].map(k=>[k,params[k]]));report.p6Sha=p6Sha;report.p6aSha=p6aSha;report.policyId=p6.definition.policyId;
 const provider=new BlockfrostProvider(key),opener=await walletLocal(provider,'hackathon-opener.json'),f=await walletLocal(provider,'funder-b-p7.json',true);check(opener.address===p6.definition.address&&opener.keyHash===p6.definition.opener,'Opener distinto');check(f.keyHash!==opener.keyHash&&f.keyHash!==p6.definition.recipient,'Autoridad no independiente');report.funder={address:f.address,keyHash:f.keyHash,reused:f.reused};report.before=await before(p6,report.funder);save();
 const u=report.before.opener.find(isReserve),utxo={input:{txHash:u.tx_hash,outputIndex:u.output_index},output:{address:u.address,amount:u.amount}};const builder=new TxBuilder({network:'preprod',provider});report.status='building';save();const built=await timed('build',()=>builder.build([spend.pubKey({utxo}),output({address:f.address,value:{lovelace:operating}}),output({address:f.address,value:{lovelace:collateral}})],{payer:{changeAddress:opener.address,utxos:[utxo]},topUpCollateral:false}));
 report.txHash=built.txHash;report.unsignedCbor=built.tx;report.unsignedCborSha256=sha(Buffer.from(built.tx,'hex'));report.fee=String(built.fee);const ua=audit(built.tx,p6,report.funder,BigInt(report.fee),report.txHash,false,params);const signed=await timed('sign',()=>opener.wallet.signTx(built.tx,false,true));const sa=audit(signed,p6,report.funder,BigInt(report.fee),report.txHash,true,params);check(sa.bodyHex===ua.bodyHex,'Firma modificó el cuerpo');report.signed=true;report.signatureVerified=true;report.signedCbor=signed;report.signedCborSha256=sha(Buffer.from(signed,'hex'));report.signedBytes=sa.bytes;report.roles=sa.roles;report.status='signed_not_submitted';save();await before(p6,report.funder);
 writeFileSync(marker,stringify({p6Sha,txHash:report.txHash,evidence:file.split('/').at(-1),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});report.status='submission_started';report.submissionStartedAt=new Date().toISOString();save();console.log(`P7-A: enviando ${report.txHash}`);const response=await timed('submit',()=>fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));report.submitHttpStatus=response.status;save();check(response.ok,`Envío HTTP ${response.status}; conciliar`);check(await response.json()===report.txHash,'Respuesta distinta; conciliar');report.submitted=true;report.submittedAt=new Date().toISOString();report.status='submitted';save();await observe(p6,params);
 }
}catch(e){(report.errors??=[]).push({at:new Date().toISOString(),stage:report.status,message:String(e?.message??'error').replaceAll(key||'\u0000','[redacted]')});report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,policyId:report.policyId,txHash:report.txHash,funder:report.funder,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,roles:report.roles,checks:report.checks,errors:report.errors,evidence:file}));}
