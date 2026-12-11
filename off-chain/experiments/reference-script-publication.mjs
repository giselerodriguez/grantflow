import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import * as mesh from '@meshsdk/core';

// 011A: publicación auxiliar en devnet local; no consume estados financieros.
const base = 'http://localhost:8080/api/v1/';
const provider = new mesh.YaciProvider(base, 'http://localhost:10000');
const dir = resolve('../spec/experiments/cardano/runs');
const path = resolve(dir, `reference-script-publication-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const stringify = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const report = { experiment: 'GF-CARDANO-011A', status: 'preparing', startedAt: new Date().toISOString(), endpoint: base, signed: false, submitted: false, faucetRequested: false, timingsMs: {}, reads: {} };
mkdirSync(dir,{recursive:true});
const save = () => writeFileSync(path, stringify(report)+'\n');
async function timed(name, fn) { const start=performance.now(); try { return await fn(); } finally { report.timingsMs[name]=+(performance.now()-start).toFixed(3); } }
async function get(endpoint, optional=false) { report.reads[endpoint]=(report.reads[endpoint]??0)+1; const res=await fetch(base+endpoint,{signal:AbortSignal.timeout(10000),redirect:'error'}); if(optional && res.status===404)return null; check(res.ok,`GET ${endpoint}: HTTP ${res.status}`); return res.json(); }
function load(file, expected) { const bytes=readFileSync(file); check(sha(bytes)===expected,`Hash diferente: ${file}`); return JSON.parse(bytes); }
const fingerprint=us=>sha(stringify(us.map(u=>({input:u.input,output:{address:u.output.address,amount:[...u.output.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),plutusData:u.output.plutusData??null,scriptRef:u.output.scriptRef??null}})).sort((a,b)=>a.input.txHash.localeCompare(b.input.txHash)||a.input.outputIndex-b.input.outputIndex)));
try {
  save();
  check(process.argv.length===3 && process.argv[2]==='--publish-devnet','Se requiere --publish-devnet');
  for (const name of ['output','minCoin','applyParamsToScript','resolveScriptHash','mConStr0']) check(typeof mesh[name]==='function',`Export no disponible: ${name}`);
  const baseline=load(resolve(dir,'multi-party-evaluation-r2-2026-12-11T12-07-07-540Z.json'),'79a291802c5dcc880795e4e46c22189aa75b5f503e03ff1880d9878cc2dfdb8b');
  const opening=load(resolve(dir,'project-opening-2026-12-11T02-08-12-311Z.json'),baseline.openingEvidenceSha256);
  const b=load(resolve(dir,'cofunding-commitment-2026-12-11T11-31-13-363Z.json'),baseline.registrationSha256);
  const c=load(resolve(dir,'third-funder-commitment-2026-12-11T11-44-18-377Z.json'),baseline.thirdFunderSha256);
  const last=load(resolve(dir,'multiple-needs-2026-12-11T11-50-52-584Z.json'),baseline.multipleNeedsSha256);
  check(baseline.stateUnchanged && !baseline.signed && !baseline.submitted && baseline.buildError.code==='TX_TOO_LARGE' && last.status==='observed_and_checked','Línea base incompatible');
  const preflight=load(resolve(dir,'reference-script-preflight-2026-12-11T12-26-34-631Z.json'),'f874cacae2a2d524f07b75add0e792b3e2c4d2496804db0ee8068072a67c28e1');
  report.preflightSha256='f874cacae2a2d524f07b75add0e792b3e2c4d2496804db0ee8068072a67c28e1';
  check(preflight.status==='minimum_measured_pending_publication' && preflight.stateUnchanged && !preflight.signed && !preflight.submitted && !preflight.faucetRequested,'P0 incompatible');
  report.baselineSha256='79a291802c5dcc880795e4e46c22189aa75b5f503e03ff1880d9878cc2dfdb8b';
  const genesis=await get('genesis'); check(Number(genesis.network_magic)===42,'Red distinta de devnet magic 42');
  const raw=await get('epochs/latest/parameters');
  report.parameters=Object.fromEntries(Object.keys(baseline.parameters).map(k=>[k,raw[k]]));
  check(Object.keys(baseline.parameters).every(k=>String(raw[k])===String(baseline.parameters[k])),'Parámetros diferentes de 010C');
  const block=await get('blocks/latest'); report.network={magic:42,block:{hash:block.hash,height:block.height,slot:block.slot,protocolVersion:block.protocol_version}};
  report.reads.fetchProtocolParameters=1;
  const params=await timed('fetchProtocolParameters',()=>provider.fetchProtocolParameters());
  report.meshParameters={coinsPerUtxoSize:params.coinsPerUtxoSize??params.coinsPerUTxOSize,maxTxSize:params.maxTxSize,minFeeA:params.minFeeA,minFeeB:params.minFeeB};
  check(String(report.meshParameters.coinsPerUtxoSize)===String(raw.coins_per_utxo_size)&&String(params.maxTxSize)===String(raw.max_tx_size)&&String(params.minFeeA)===String(raw.min_fee_a)&&String(params.minFeeB)===String(raw.min_fee_b),'Conversión de parámetros Mesh incompatible');
  const blueprint=load(resolve('../blueprint/plutus.json'),baseline.blueprintSha256);
  const validator=blueprint.validators.find(v=>v.title==='project.project.mint');
  check(blueprint.preamble.plutusVersion==='v3' && validator?.parameters?.map(p=>p.title).join(',')==='seed,opener,agreement_hash','Blueprint incompatible');
  const code=await timed('parameterize',()=>mesh.applyParamsToScript(validator.compiledCode,[mesh.mConStr0([opening.seed.txHash,opening.seed.outputIndex]),opening.opener,opening.agreementHash]));
  const script={code,version:'V3'};
  report.appliedScriptCborSha256=sha(Buffer.from(code,'hex')); report.appliedScriptBytes=code.length/2; report.policyId=mesh.resolveScriptHash(code,'V3');
  check(report.appliedScriptCborSha256===baseline.appliedScriptCborSha256&&report.policyId===baseline.policyId&&report.appliedScriptBytes===baseline.appliedScriptBytes,'Script distinto de 010C');
  // La dirección A es solo una plantilla pública del formato base; no se utiliza su billetera.
  const address=opening.openerAddress;
  const snapshot=async()=>{const entries=[['project',baseline.scriptAddress],['walletA',address],['walletB',b.funderAddress],['walletC',c.funderAddress]]; const all=await Promise.all(entries.map(async ([key,addr])=>{report.reads.fetchAddressUTxOs=(report.reads.fetchAddressUTxOs??0)+1;return [key,await provider.fetchAddressUTxOs(addr)];})); return {hashes:Object.fromEntries(all.map(([key,us])=>[key,fingerprint(us)])),projectCount:all[0][1].length,projectCustody:all[0][1].reduce((n,u)=>n+BigInt(u.output.amount.find(x=>x.unit==='lovelace').quantity),0n).toString()};};
  report.before=await timed('readBefore',snapshot);
  check(Object.keys(baseline.snapshots.after).every(k=>baseline.snapshots.after[k]===report.before.hashes[k])&&report.before.projectCount===21&&report.before.projectCustody==='137000000','Estado distinto de 010C');
  check(stringify(report.before)===stringify(preflight.after),'Estado distinto de P0');
  const slotLengthMs=Number(genesis.slot_length)*1000, epochLength=Number(genesis.epoch_length);
  check(slotLengthMs>0 && epochLength>0 && Number.isFinite(Number(block.time)) && Number.isFinite(Number(block.slot)),'Reloj de red inválido');
  const network=mesh.customNetwork({name:'devnet',magic:42,systemStart:Number(block.time)*1000-Number(block.slot)*slotLengthMs,slotLengthMs,epochLength});
  const builder=new mesh.TxBuilder({network,provider});
  const privateDir=resolve(homedir(),'.local/state/grantflow/devnet');
  mkdirSync(privateDir,{recursive:true,mode:0o700});
  const id='reference-infrastructure-011a-'+report.policyId;
  const walletPath=resolve(privateDir,id+'.json'), attemptPath=resolve(privateDir,id+'.submission.json');
  report.infrastructureWalletId=id;
  check(!existsSync(attemptPath),'Existe un envío anterior o incierto; conciliar antes de repetir');
  const isNew=!existsSync(walletPath);
  let local;
  if(isNew){const brewed=mesh.MeshWallet.brew();local={networkMagic:42,words:Array.isArray(brewed)?brewed:String(brewed).split(' ')};}
  else local=JSON.parse(readFileSync(walletPath,'utf8'));
  check(local.networkMagic===42,'Wallet fuera de devnet');
  const wallet=new mesh.MeshWallet({networkId:0,fetcher:provider,submitter:provider,key:{type:'mnemonic',words:local.words}});
  await wallet.init();
  const infrastructureAddress=await wallet.getChangeAddress();
  const keyHash=mesh.deserializeAddress(infrastructureAddress).pubKeyHash;
  check(infrastructureAddress.startsWith('addr_test1q') && /^[0-9a-f]{56}$/.test(keyHash) && ![opening.opener,b.funder,c.funder].includes(keyHash),'Dirección o rol auxiliar incompatible');
  if(isNew)writeFileSync(walletPath,stringify({...local,address:infrastructureAddress})+'\n',{mode:0o600,flag:'wx'});
  else check(local.address===infrastructureAddress,'Identidad auxiliar diferente');
  report.infrastructureAddress=infrastructureAddress; report.infrastructureKeyHash=keyHash;
  const deposit=BigInt(preflight.reference.minimumLovelace);
  const referenceOutput=mesh.output({address:infrastructureAddress,value:{lovelace:deposit},scriptRef:script});
  const minimum=BigInt(mesh.minCoin(referenceOutput,params));
  check(minimum===deposit && deposit===49383980n,'Mínimo de D no coincide con P0');
  report.depositLovelace=deposit.toString();
  const readD=async()=>{report.reads.fetchAddressUTxOs=(report.reads.fetchAddressUTxOs??0)+1;return provider.fetchAddressUTxOs(infrastructureAddress);};
  const coin=u=>{check(u.output.amount.length===1&&u.output.amount[0].unit==='lovelace','Activos auxiliares inesperados');return BigInt(u.output.amount[0].quantity);};
  const sameRef=(a,b)=>a.txHash===b.txHash&&a.outputIndex===b.outputIndex;
  report.status='funding'; save();
  if(isNew){check((await readD()).length===0,'Wallet nueva no vacía');report.faucetRequested=true;save();console.log('011A: solicitando 100 ADA de prueba para infraestructura');await provider.addressTopup(infrastructureAddress,'100');}
  const funding=await timed('fundingObservation',async()=>{
    const deadline=performance.now()+180000;report.fundingObservations=[];
    do{const us=await readD();check(us.every(u=>!u.output.scriptRef&&!u.output.scriptHash&&!u.output.plutusData),'D ya contiene una referencia o datum; conciliar');
      const obs={at:new Date().toISOString(),count:us.length,total:us.reduce((n,u)=>n+coin(u),0n).toString()};report.fundingObservations.push(obs);save();
      if(report.fundingObservations.length===1||report.fundingObservations.length%10===0)console.log(`011A: fondeo observado ${obs.total} lovelace`);
      const found=us.find(u=>coin(u)>=deposit+2_000_000n);if(found)return {utxo:found,all:us};
      if(!isNew)throw new Error('Fondeo anterior no conciliado; no repetir faucet automáticamente');
      await new Promise(r=>setTimeout(r,1000));
    }while(performance.now()<deadline);throw new Error('Fondeo no observado; no repetir faucet automáticamente');
  });
  report.fundingInput=funding.utxo.input;report.fundedLovelace=coin(funding.utxo).toString();
  const unchanged=async()=>check(stringify(await snapshot())===stringify(report.before),'Estado financiero cambió');
  await unchanged();
  report.status='building';save();console.log('011A: construyendo publicación sin ejecución Plutus');
  const built=await timed('build',()=>builder.build([mesh.spend.pubKey({utxo:funding.utxo}),referenceOutput],{payer:wallet,topUpCollateral:false}));
  report.txHash=built.txHash;report.unsignedCbor=built.tx;report.unsignedBytes=built.tx.length/2;report.builderFeeLovelace=String(built.fee);report.builderExUnits=built.exUnits??null;
  check(BigInt(built.fee)>0n&&BigInt(built.fee)<2_000_000n,'Comisión auxiliar fuera de presupuesto');
  check(!built.exUnits||(BigInt(built.exUnits.mem)===0n&&BigInt(built.exUnits.steps)===0n),'Publicación contiene ejecución inesperada');
  report.status='signing';save();await timed('sign',()=>built.sign());
  const signed=built.signedTx;check(typeof signed==='string'&&/^(?:[0-9a-f]{2})+$/i.test(signed)&&signed.length/2<=Number(raw.max_tx_size),'CBOR firmado inválido o demasiado grande');
  report.signed=true;report.signedBytes=signed.length/2;report.signedCborSha256=sha(Buffer.from(signed,'hex'));report.status='signed_not_submitted';save();
  await unchanged();
  writeFileSync(attemptPath,stringify({txHash:report.txHash,evidence:path,startedAt:new Date().toISOString()})+'\n',{mode:0o600,flag:'wx'});
  report.status='submission_started';save();console.log(`011A: enviando ${report.txHash}`);
  const start=performance.now();await timed('submit',()=>built.submit());report.submitted=true;report.status='submitted';save();
  const tx=await timed('indexerObservation',async()=>{const deadline=performance.now()+180000;do{const t=await get(`txs/${report.txHash}`,true);if(t)return t;await new Promise(r=>setTimeout(r,1000));}while(performance.now()<deadline);throw new Error('Envío no observado; conciliar hash antes de repetir');});
  report.timingsMs.submitToIndexerObservation=+(performance.now()-start).toFixed(3);report.indexedTransaction=tx;report.signedCbor=signed;save();
  const indexed=await get(`txs/${report.txHash}/utxos`);report.indexedUtxos=indexed;
  const ada=o=>{check(o.amount.length===1&&o.amount[0].unit==='lovelace','Activos inesperados');return BigInt(o.amount[0].quantity);};
  const candidates=indexed.outputs.filter(o=>o.address===infrastructureAddress&&ada(o)===deposit);
  check(candidates.length===1,'Salida auxiliar no identificada unívocamente');
  const ref=candidates[0];report.reference={txHash:report.txHash,outputIndex:ref.output_index,reportedScriptHash:ref.reference_script_hash??null};
  const dAfter=await readD(); const live=dAfter.find(u=>sameRef(u.input,report.reference));
  report.reference.liveOutput=live?.output??null;
  const fee=BigInt(tx.fees);report.ledgerFeeLovelace=fee.toString();report.baseFeeLovelace=(BigInt(raw.min_fee_a)*BigInt(report.signedBytes)+BigInt(raw.min_fee_b)).toString();
  report.after=await snapshot();report.stateUnchanged=stringify(report.before)===stringify(report.after);
  report.checks={valid:tx.invalid===false,onlyFundingInput:indexed.inputs.length===1&&indexed.inputs[0].tx_hash===funding.utxo.input.txHash&&indexed.inputs[0].output_index===funding.utxo.input.outputIndex,onlyDOutputs:indexed.outputs.every(o=>o.address===infrastructureAddress),referenceDeposit:ada(ref)===deposit,referenceLive:!!live&&coin(live)===deposit,noCollateral:!(tx.collateral_inputs?.length),noMint:indexed.outputs.every(o=>o.amount.length===1),conservation:indexed.inputs.reduce((n,o)=>n+ada(o),0n)===indexed.outputs.reduce((n,o)=>n+ada(o),0n)+fee,feeMatchesBuilder:fee===BigInt(built.fee),financialStateUnchanged:report.stateUnchanged};
  // La recuperación del código depende del proveedor. No asumir que un hash ausente significa que no hay referencia.
  const reportedHashes=[ref.reference_script_hash,live?.output.scriptHash].filter(Boolean);
  report.referenceHashObservation=reportedHashes.length?reportedHashes.every(h=>h===report.policyId)?'matches':'mismatch':'not_exposed';
  check(Object.values(report.checks).every(Boolean)&&report.referenceHashObservation!=='mismatch','Publicación observada requiere revisión');
  report.status='publication_observed_pending_reference_audit';
} catch(e){report.error={stage:report.status,name:e.name,message:e.message,code:e.code??null};report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,infrastructureAddress:report.infrastructureAddress,depositLovelace:report.depositLovelace,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.ledgerFeeLovelace??report.builderFeeLovelace,reference:report.reference&&{txHash:report.reference.txHash,outputIndex:report.reference.outputIndex,reportedScriptHash:report.reference.reportedScriptHash},referenceHashObservation:report.referenceHashObservation,stateUnchanged:report.stateUnchanged,checks:report.checks,error:report.error,evidence:path}));}
