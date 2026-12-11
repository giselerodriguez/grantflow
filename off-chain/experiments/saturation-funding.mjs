import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, deserializeAddress } from '@meshsdk/core';

// 012B-P0: solo fondeo de cinco billeteras nuevas en Yaci local. No se construye ni envía una orden GrantFlow.
const base='http://localhost:8080/api/v1/';
const provider=new YaciProvider(base,'http://localhost:10000');
const dir=resolve('../spec/experiments/cardano/runs');
const file=resolve(dir,`saturation-funding-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const localDir=resolve(homedir(),'.local/state/grantflow/devnet');
const stringify=v=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?x.toString():x,2);
const sha=x=>createHash('sha256').update(x).digest('hex');
const check=(ok,message)=>{if(!ok)throw new Error(message);};
const report={experiment:'GF-CARDANO-012B-P0',status:'preparing',startedAt:new Date().toISOString(),endpoint:base,signed:false,submitted:false,faucetRequested:false,reads:{},wallets:[],stateUnchanged:null};
mkdirSync(dir,{recursive:true});
const save=()=>{writeFileSync(file+'.tmp',stringify(report)+'\n');renameSync(file+'.tmp',file);};
const load=(name,hash)=>{const bytes=readFileSync(resolve(dir,name));check(sha(bytes)===hash,`Evidencia diferente: ${name}`);return JSON.parse(bytes);};
const count=k=>report.reads[k]=(report.reads[k]??0)+1;
async function get(path){count(path);const r=await fetch(base+path,{signal:AbortSignal.timeout(10000),redirect:'error'});check(r.ok,`GET ${path}: HTTP ${r.status}`);return r.json();}
const read=async address=>{count('fetchAddressUTxOs');return provider.fetchAddressUTxOs(address);};
const fp=us=>sha(stringify(us.map(u=>({input:u.input,output:{address:u.output.address,amount:[...u.output.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),plutusData:u.output.plutusData??null,scriptRef:u.output.scriptRef??null}})).sort((a,b)=>a.input.txHash.localeCompare(b.input.txHash)||a.input.outputIndex-b.input.outputIndex)));
const refKey=u=>`${u.input.txHash}#${u.input.outputIndex}`;
const coin=u=>{check(u.output.amount.length===1&&u.output.amount[0].unit==='lovelace'&&!u.output.scriptRef&&!u.output.plutusData,'UTxO de fondeo inesperado');return BigInt(u.output.amount[0].quantity);};
const publicUtxos=us=>us.map(u=>({input:u.input,address:u.output.address,amount:u.output.amount}));
let snapshot=null;
try {
 save();
 check(process.argv.length===3&&process.argv[2]==='--fund-devnet','Se requiere --fund-devnet: autoriza exclusivamente faucet local de 640 ADA de prueba');
 const last=load('reference-script-settlement-2026-12-11T12-52-55-781Z.json','ad96deed23cab171bec307088dd4f39aa30d49e6b7af44008eaa4a5906185973');
 report.settlementSha256='ad96deed23cab171bec307088dd4f39aa30d49e6b7af44008eaa4a5906185973';
 const log=readFileSync(resolve(dir,'saturation-aiken-20261211T125904Z.log'));
 report.saturationLogSha256=sha(log);check(report.saturationLogSha256==='1ffb2e9b6e4cbbc5f5a4d9aa0ad4d989d5c4ac8ccb8aa3e1a44455d28ae2392b','Log 012A diferente');
 check(last.status==='observed_and_checked'&&last.signed&&last.submitted&&Object.values(last.checks).every(Boolean),'011D no verificada');
 const b=load('cofunding-commitment-2026-12-11T11-31-13-363Z.json',last.registrationSha256);
 const pub=load('reference-script-publication-2026-12-11T12-32-42-449Z.json',last.publicationSha256);
 const genesis=await get('genesis');check(Number(genesis.network_magic)===42,'No es el devnet magic 42');
 const params=await get('epochs/latest/parameters');check(Object.keys(last.parameters).every(k=>String(params[k])===String(last.parameters[k])),'Parámetros distintos de 011D');
 report.parameters=Object.fromEntries(Object.keys(last.parameters).map(k=>[k,params[k]]));
 const block=await get('blocks/latest');report.network={magic:42,block:{hash:block.hash,height:block.height,slot:block.slot,protocolVersion:block.protocol_version}};
 check(sha(readFileSync(resolve('../blueprint/plutus.json')))===last.blueprintSha256,'Blueprint distinto de 011D');
 const addresses={project:last.scriptAddress,walletA:last.openerAddress,walletB:b.funderAddress,walletC:last.definition.payer,walletD:last.reference.address};
 snapshot=async()=>{const pairs=await Promise.all(Object.entries(addresses).map(async ([k,a])=>[k,await read(a)]));const us=Object.fromEntries(pairs);const holder=us.walletD.find(u=>refKey(u)===`${last.reference.input.txHash}#${last.reference.input.outputIndex}`);check(holder&&holder.output.scriptRef===pub.reference.liveOutput.scriptRef&&BigInt(holder.output.amount.find(x=>x.unit==='lovelace').quantity)===49383980n,'Reference script ausente o distinto');return {hashes:Object.fromEntries(pairs.map(([k,v])=>[k,fp(v)])),projectCount:us.project.length,projectCustody:us.project.reduce((s,u)=>s+BigInt(u.output.amount.find(x=>x.unit==='lovelace').quantity),0n).toString()};};
 report.before=await snapshot();check(Object.keys(last.snapshots.after).every(k=>last.snapshots.after[k]===report.before.hashes[k])&&report.before.projectCount===22&&report.before.projectCustody==='124000000','Estado distinto de 011D');
 const plans=[...['E','F','G','H'].map(label=>({label,role:'funder',amounts:['100','10'],futurePrincipalLovelace:'40000000'})),{label:'T',role:'technical_payer',amounts:['100','90','10'],futurePrincipalLovelace:'0'}];
 report.plannedFaucetLovelace='640000000';report.policyId=last.policyId;
 mkdirSync(localDir,{recursive:true,mode:0o700});
 const lock=resolve(localDir,`saturation-012b-funding-${last.policyId}.json`);
 check(!existsSync(lock),'Existe intento de fondeo; conciliar el JSON anterior antes de repetir');
 for(const p of plans){p.walletId=`saturation-012b-${p.label}-${last.policyId}`;check(!existsSync(resolve(localDir,p.walletId+'.json')),'Billetera preexistente; detener y conciliar');}
 writeFileSync(lock,stringify({evidence:file,createdAt:new Date().toISOString(),walletIds:plans.map(p=>p.walletId)})+'\n',{mode:0o600,flag:'wx'});
 const usedKeys=new Set([...last.definition.requiredSigners,deserializeAddress(last.reference.address).pubKeyHash,deserializeAddress(last.definition.paymentAddress).pubKeyHash]);
 const totalStart=performance.now();
 for(const p of plans){
  const brewed=MeshWallet.brew();const words=Array.isArray(brewed)?brewed:String(brewed).split(' ');
  const w=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words}});await w.init();
  const address=await w.getChangeAddress(),keyHash=deserializeAddress(address).pubKeyHash;
  check(address.startsWith('addr_test1q')&&/^[0-9a-f]{56}$/.test(keyHash)&&!usedKeys.has(keyHash),'Rol de wallet no independiente');usedKeys.add(keyHash);
  check((await read(address)).length===0,'Wallet nueva no vacía');
  writeFileSync(resolve(localDir,p.walletId+'.json'),stringify({networkMagic:42,words,address})+'\n',{mode:0o600,flag:'wx'});
  const entry={...p,address,keyHash,requests:[],status:'created'};report.wallets.push(entry);save();
  let previous=[];
  for(const amount of p.amounts){
   const step={amountAda:amount,status:'request_started',startedAt:new Date().toISOString()};entry.requests.push(step);report.status='funding';report.faucetRequested=true;save();
   console.log(`012B-P0: ${p.label} solicita ${amount} ADA de prueba`);
   const start=performance.now();await provider.addressTopup(address,amount);step.status='request_returned';save();
   const deadline=performance.now()+180000;let observed=null;
   do {const us=await read(address);step.polls=(step.polls??0)+1;const old=new Set(previous.map(refKey));const added=us.filter(u=>!old.has(refKey(u)));step.lastObserved=publicUtxos(us);save();
    check(previous.every(u=>us.some(v=>refKey(v)===refKey(u)&&fp([v])===fp([u]))),'Se consumió una entrada de fondeo');
    check(added.length<=1,'Fondeo adicional inesperado');
    if(added.length===1){check(coin(added[0])===BigInt(amount)*1000000n,'Importe de faucet diferente');observed=us;step.utxo=publicUtxos(added)[0];break;}
    await new Promise(r=>setTimeout(r,1000));
   } while(performance.now()<deadline);
   check(observed,'Faucet no observado; no repetir automáticamente');previous=observed;step.status='observed';step.elapsedMs=+(performance.now()-start).toFixed(3);save();
  }
  entry.utxos=publicUtxos(previous);entry.fingerprint=fp(previous);entry.totalLovelace=previous.reduce((s,u)=>s+coin(u),0n).toString();entry.collateral=previous.find(u=>coin(u)===10000000n)?.input;check(entry.collateral,'No se observó colateral separado');entry.status='funded';save();
 }
 report.fundingElapsedMs=+(performance.now()-totalStart).toFixed(3);
 for(const w of report.wallets)check(fp(await read(w.address))===w.fingerprint,'Fondeo cambió antes del cierre');
 report.after=await snapshot();report.stateUnchanged=stringify(report.before)===stringify(report.after);check(report.stateUnchanged,'Estado previo cambió');
 report.observedFaucetLovelace=report.wallets.reduce((s,w)=>s+BigInt(w.totalLovelace),0n).toString();check(report.observedFaucetLovelace===report.plannedFaucetLovelace,'Fondeo total inesperado');
 report.status='funded_pending_state_registration';
} catch(e){report.error={stage:report.status,name:e.name,message:e.message};report.status='stopped_pending_reconciliation';process.exitCode=1;}
finally {if(snapshot&&report.before&&!report.after){try{report.after=await snapshot();report.stateUnchanged=stringify(report.before)===stringify(report.after);}catch(e){report.snapshotError=e.message;}}report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,stateUnchanged:report.stateUnchanged,signed:report.signed,submitted:report.submitted,faucetRequested:report.faucetRequested,observedFaucetLovelace:report.observedFaucetLovelace,wallets:report.wallets.map(w=>({label:w.label,address:w.address,status:w.status,totalLovelace:w.totalLovelace,requests:w.requests.map(s=>({amountAda:s.amountAda,status:s.status}))})),error:report.error,evidence:file}));}
