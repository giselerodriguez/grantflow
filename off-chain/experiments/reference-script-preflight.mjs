import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import * as mesh from '@meshsdk/core';

// 011A-P0: medición de salida auxiliar, sin billeteras privadas ni operaciones mutantes.
const base = 'http://localhost:8080/api/v1/';
const provider = new mesh.YaciProvider(base, 'http://localhost:10000');
const dir = resolve('../spec/experiments/cardano/runs');
const path = resolve(dir, `reference-script-preflight-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const stringify = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const report = { experiment: 'GF-CARDANO-011A-P0', status: 'preparing', startedAt: new Date().toISOString(), endpoint: base, signed: false, submitted: false, faucetRequested: false, timingsMs: {}, reads: {} };
mkdirSync(dir,{recursive:true});
const save = () => writeFileSync(path, stringify(report)+'\n');
async function timed(name, fn) { const start=performance.now(); try { return await fn(); } finally { report.timingsMs[name]=+(performance.now()-start).toFixed(3); } }
async function get(endpoint) { report.reads[endpoint]=(report.reads[endpoint]??0)+1; const res=await fetch(base+endpoint,{signal:AbortSignal.timeout(10000),redirect:'error'}); check(res.ok,`GET ${endpoint}: HTTP ${res.status}`); return res.json(); }
function load(file, expected) { const bytes=readFileSync(file); check(sha(bytes)===expected,`Hash diferente: ${file}`); return JSON.parse(bytes); }
const fingerprint=us=>sha(stringify(us.map(u=>({input:u.input,output:{address:u.output.address,amount:[...u.output.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),plutusData:u.output.plutusData??null,scriptRef:u.output.scriptRef??null}})).sort((a,b)=>a.input.txHash.localeCompare(b.input.txHash)||a.input.outputIndex-b.input.outputIndex)));
try {
  save();
  check(process.argv.length===3 && process.argv[2]==='--measure-devnet','Se requiere --measure-devnet');
  for (const name of ['submitTx','addressTopup']) { check(typeof provider[name]==='function',`Método ausente: ${name}`); Object.defineProperty(provider,name,{value:()=>{throw new Error(`Operación no habilitada: ${name}`);}}); }
  for (const name of ['output','minCoin','applyParamsToScript','resolveScriptHash','mConStr0']) check(typeof mesh[name]==='function',`Export no disponible: ${name}`);
  const baseline=load(resolve(dir,'multi-party-evaluation-r2-2026-12-11T12-07-07-540Z.json'),'79a291802c5dcc880795e4e46c22189aa75b5f503e03ff1880d9878cc2dfdb8b');
  const opening=load(resolve(dir,'project-opening-2026-12-11T02-08-12-311Z.json'),baseline.openingEvidenceSha256);
  const b=load(resolve(dir,'cofunding-commitment-2026-12-11T11-31-13-363Z.json'),baseline.registrationSha256);
  const c=load(resolve(dir,'third-funder-commitment-2026-12-11T11-44-18-377Z.json'),baseline.thirdFunderSha256);
  const last=load(resolve(dir,'multiple-needs-2026-12-11T11-50-52-584Z.json'),baseline.multipleNeedsSha256);
  check(baseline.stateUnchanged && !baseline.signed && !baseline.submitted && baseline.buildError.code==='TX_TOO_LARGE' && last.status==='observed_and_checked','Línea base incompatible');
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
  console.log('011A-P0: calculando mínimo de salida base y salida con referencia');
  report.status='measuring';save();
  const measure=scriptRef=>{
    const part=value=>mesh.output({address,value,...(scriptRef?{scriptRef}: {})});
    let coin=BigInt(mesh.minCoin(part({}),params));
    const rounds=[coin.toString()];
    for(let i=0;i<8;i++){
      const required=BigInt(mesh.minCoin(part({lovelace:coin}),params)); rounds.push(required.toString());
      if(required===coin)return {minimumLovelace:coin.toString(),rounds};
      check(required>0n,'Mínimo no positivo');coin=required;
    }
    throw new Error('Cálculo de mínimo sin punto fijo');
  };
  report.template={address,role:'public_base_address_shape_only',datum:false,assets:'lovelace_only'};
  report.plain=await timed('minCoinPlain',()=>measure(null));
  report.reference=await timed('minCoinReference',()=>measure(script));
  report.additionalLovelace=(BigInt(report.reference.minimumLovelace)-BigInt(report.plain.minimumLovelace)).toString();
  check(BigInt(report.reference.minimumLovelace)>BigInt(report.plain.minimumLovelace),'La referencia no incrementó el mínimo');
  report.after=await timed('readAfter',snapshot); report.stateUnchanged=stringify(report.before)===stringify(report.after);
  check(report.stateUnchanged,'Estado observado cambió durante medición');
  report.status='minimum_measured_pending_publication';
} catch(e){ report.error={stage:report.status,name:e.name,message:e.message,code:e.code??null};report.status='error';process.exitCode=1; }
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,policyId:report.policyId,appliedScriptBytes:report.appliedScriptBytes,plainMinimum:report.plain?.minimumLovelace,referenceMinimum:report.reference?.minimumLovelace,additionalLovelace:report.additionalLovelace,stateUnchanged:report.stateUnchanged,signed:report.signed,submitted:report.submitted,faucetRequested:report.faucetRequested,error:report.error,evidence:path}));}
