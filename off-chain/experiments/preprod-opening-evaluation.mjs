import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, TxBuilder, spend, mint, guard, collateral, output, applyParamsToScript, resolveScriptHash, deserializeAddress, mConStr0, mConStr1 } from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';

// P2-A: candidato sin firmar; no se leen claves privadas, no se envía nada.
const base='https://cardano-preprod.blockfrost.io/api/v0/';
const root=resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runs=resolve(root,'spec/experiments/cardano/runs');
const key=(process.env.BLOCKFROST_PROJECT_ID||'').trim();
const p1Name='preprod-split-2026-12-11T14-17-36-700Z.json';
const p1Sha='4191dd336abafbb30b3dde3a05c7cfde905ff3172561b5c365154491e3aac50a';
const blueprintSha='81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4';
const sha=b=>createHash('sha256').update(b).digest('hex');
const hash=(b,n)=>Buffer.from(blake2b(b,{dkLen:n})).toString('hex');
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
const stringify=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v instanceof Map?Object.fromEntries(v):v,2)+'\n';
const same=(a,b)=>stringify(a)===stringify(b);
const ref=(h,i)=>`${h}#${i}`;
const hex=s=>Buffer.from(s,'utf8').toString('hex');
const deposit=5_000_000n;
const file=resolve(runs,`preprod-opening-evaluation-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const report={experiment:'GF-PREPROD-P2-A',network:'preprod',networkMagic:1,scriptMode:'inline_witness',startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},serializationCalls:[],evaluatorCalls:[]};
const save=()=>{const t=file+'.tmp';writeFileSync(t,stringify(report),{mode:0o600});renameSync(t,file);};
async function timed(n,fn){const t=performance.now();try{return await fn();}finally{report.timingsMs[n]=+(performance.now()-t).toFixed(3);}}
async function get(path,optional=false){const label=path.split('/')[0];report.reads[label]=(report.reads[label]||0)+1;const r=await fetch(base+path,{headers:{project_id:key},redirect:'error',signal:AbortSignal.timeout(15000)});if(optional&&r.status===404)return null;check(r.ok,`GET ${label}: HTTP ${r.status}`);return r.json();}
async function live(address){const us=[];for(let page=1;page<=10;page++){const b=await get(`addresses/${address}/utxos?count=100&page=${page}`,page===1);if(b===null)break;check(Array.isArray(b),'UTxOs inválidos');us.push(...b);if(b.length<100)break;check(page<10,'Paginación excedida');}check(new Set(us.map(u=>ref(u.tx_hash,u.output_index))).size===us.length,'UTxO duplicado');return us;}
const coin=o=>{check(o.amount?.length===1&&o.amount[0].unit==='lovelace'&&/^\d+$/.test(o.amount[0].quantity),'Se esperaba ADA puro');return BigInt(o.amount[0].quantity);};
const pure=o=>!o.data_hash&&!o.inline_datum&&!o.reference_script_hash;
const normal=us=>us.map(u=>({txHash:u.tx_hash,outputIndex:u.output_index,address:u.address,amount:u.amount,inlineDatum:u.inline_datum??null,referenceScriptHash:u.reference_script_hash??null,dataHash:u.data_hash??null})).sort((a,b)=>ref(a.txHash,a.outputIndex).localeCompare(ref(b.txHash,b.outputIndex)));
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
function audit(tx,definition,params,fee,txHash){
 const t=decode(tx),b=t.body,w=t.witness;
 check(hash(t.bodyBytes,32)===txHash,'Hash del cuerpo distinto');
 check([...b.keys()].every(k=>[0n,1n,2n,3n,8n,9n,11n,13n,14n,15n,16n,17n].includes(k)),'Campos transaccionales inesperados');
 if(b.has(15n))check(b.get(15n)===0n,'Network id inesperado');
 const isRef=(a,r)=>Array.isArray(a)&&a.length===2&&Buffer.isBuffer(a[0])&&a[0].toString('hex')===r.txHash&&a[1]===BigInt(r.outputIndex);
 check(b.get(0n)?.length===1&&isRef(b.get(0n)[0],definition.seed),'Se consumen entradas no previstas');
 check(b.get(13n)?.length===1&&isRef(b.get(13n)[0],definition.collateral),'Colateral no previsto');
 check(b.get(14n)?.length===1&&b.get(14n)[0].toString('hex')===definition.opener,'Firmantes requeridos inesperados');
 check(b.get(2n)===fee&&fee>0n&&fee<5_000_000n,'Comisión inesperada');
 const policy=definition.policyId;
 const checkAssets=(m,ns)=>{check(m instanceof Map&&m.size===1,'Políticas inesperadas');const [p,assets]=[...m][0];check(p.toString('hex')===policy&&assets instanceof Map&&assets.size===ns.length,'Activos inesperados');check(ns.every(n=>[...assets].some(([k,v])=>k.toString('hex')===hex(n)&&v===1n)),'Tokens inesperados');};
 checkAssets(b.get(9n),definition.names);
 const stateAddr=addressBytes(definition.scriptAddress), changeAddr=addressBytes(definition.address);
 const cdata=x=>typeof x==='bigint'||typeof x==='number'?BigInt(x):typeof x==='string'?Buffer.from(x,'hex'):{tag:121n+BigInt(x.alternative),value:x.fields.map(cdata)};
 const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v);
 const outs=b.get(1n);check(outs?.length===4,'Cantidad de salidas distinta');
 const found=[];let change;
 for(const o of outs){const [addr,val]=o instanceof Map?[o.get(0n),o.get(1n)]:o;check(Buffer.isBuffer(addr),'Dirección inválida');if(addr.equals(stateAddr)){
   check(o instanceof Map&&o.size===3&&Array.isArray(val)&&val[0]===deposit,'Estado inesperado');
   const idx=definition.names.findIndex(n=>{try{checkAssets(val[1],[n]);return true;}catch{return false;}});check(idx>=0&&!found.includes(idx),'Estado o token duplicado');found.push(idx);
   const datum=o.get(2n);check(datum?.[0]===1n&&datum[1]?.tag===24n&&Buffer.isBuffer(datum[1].value),'Datum inline no previsto');
   check(canonical(decode(datum[1].value.toString('hex'),true))===canonical(cdata(definition.datums[idx])),'Datum de estado distinto');
 }else {check(addr.equals(changeAddr)&&typeof val==='bigint'&&change===undefined&&(o instanceof Map?o.size===2:o.length===2),'Cambio inesperado');change=val;}}
 check(found.length===3&&change===100_000_000n-3n*deposit-fee,'No conserva fondos');
 const col=b.get(17n),ret=b.get(16n);check(col===(fee*BigInt(params.collateral_percent)+99n)/100n,'Colateral total distinto');const [rAddr,rVal]=ret instanceof Map?[ret.get(0n),ret.get(1n)]:ret;check(rAddr.equals(changeAddr)&&rVal+col===10_000_000n,'Retorno de colateral distinto');
 check(!w.has(0n)&&w.has(5n)&&w.has(7n)&&w.size===2,'Testigos inesperados');const scripts=w.get(7n);check(scripts.length===1&&Buffer.isBuffer(scripts[0])&&hash(Buffer.concat([Buffer.from([3]),scripts[0]]),28)===policy,'Identidad de script distinta');
 const rs=w.get(5n);check(rs instanceof Map&&rs.size===1,'Cantidad de redeemers distinta');const [[purpose,index],[data,[mem,steps]]]=[...rs][0];check(purpose===1n&&index===0n&&canonical(data)===canonical(cdata({alternative:0,fields:[]})),'Redeemer de apertura distinto');
 check(mem>0n&&steps>0n&&mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps),'Presupuesto fuera de límites');
 check(t.bytes+106<=Number(params.max_tx_size),'Tamaño previsto fuera de límites');
 return {bodyHex:t.bodyBytes.toString('hex'),change:String(change),collateralTotal:String(col),exUnits:{mem:String(mem),steps:String(steps)},unsignedBytes:t.bytes,estimatedSignedBytes:t.bytes+106};
}
try{
 mkdirSync(runs,{recursive:true});check(process.argv.slice(2).join(' ')==='--evaluate-preprod','Usar --evaluate-preprod');check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
 const p1bytes=readFileSync(resolve(runs,p1Name));check(sha(p1bytes)===p1Sha,'Evidencia P1 distinta de la conciliada');const p1=JSON.parse(p1bytes);check(p1.status==='observed_and_checked'&&p1.networkMagic===1&&Object.values(p1.checks).every(Boolean),'P1 no conciliado');report.p1Sha256=p1Sha;
 const bp=readFileSync(resolve(root,'blueprint/plutus.json'));check(sha(bp)===blueprintSha&&p1.blueprintSha256===blueprintSha,'Blueprint distinto');const blueprint=JSON.parse(bp);const validator=blueprint.validators.find(v=>v.title==='project.project.mint');check(blueprint.preamble.plutusVersion==='v3'&&validator?.parameters?.map(p=>p.title).join(',')==='seed,opener,agreement_hash','Esquema inesperado');report.blueprintSha256=blueprintSha;report.unappliedScriptHash=validator.hash;
 const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta de preprod');const params=await get('epochs/latest/parameters');check(Object.entries(p1.parameters).every(([k,v])=>String(params[k])===String(v)),'Parámetros cambiaron; revisar');report.parameters=params;const block=await get('blocks/latest');report.block={hash:block.hash,height:block.height,slot:block.slot};
 const address=p1.address,opener=p1.opener;check(deserializeAddress(address).pubKeyHash===opener,'Autoridad distinta');
 const initial=await live(address);report.walletBefore=initial;check(same(normal(initial),normal(p1.liveUtxos)),'Billetera distinta del P1 conciliado');
 const select=k=>{const r=p1.roles[k],u=initial.find(x=>x.tx_hash===r.txHash&&x.output_index===r.outputIndex);check(u&&u.address===address&&pure(u)&&coin(u)===BigInt(r.lovelace),`Rol ${k} no disponible`);return asMesh(u);};const seed=select('seed'),col=select('collateral');select('infrastructure');select('reserve');
 const seedData=mConStr0([seed.input.txHash,seed.input.outputIndex]);const agreement=sha('GRANTFLOW/PREPROD/OPENING/04-F');
 const code=await timed('parameterize',async()=>applyParamsToScript(validator.compiledCode,[seedData,opener,agreement]));const policyId=resolveScriptHash(code,'V3');const script={code,version:'V3'};
 const provider=new BlockfrostProvider(key);const builder=new TxBuilder({network:'preprod',provider});const scriptAddress=builder.scriptAddress(script);check(scriptAddress.startsWith('addr_test1')&&deserializeAddress(scriptAddress).scriptHash===policyId,'Dirección contractual distinta');
 const empty=mConStr0([mConStr1([]),mConStr1([])]),names=['PROJECT','REGISTRY','ORDERS'];const datums=[mConStr0([1,agreement,mConStr0([]),0,deposit]),mConStr0([policyId,empty,deposit]),mConStr0([policyId,empty,mConStr1([]),deposit])];
 const definition={address,opener,seed:seed.input,collateral:col.input,seedParameter:seedData,agreementHash:agreement,policyId,scriptAddress,names,datums,deposit:String(deposit)};report.definition=definition;report.appliedScriptBytes=code.length/2;report.appliedScriptCborSha256=sha(Buffer.from(code,'hex'));report.appliedScriptCbor=code;
 const beforeProject=await live(scriptAddress);check(beforeProject.length===0,'Ya hay UTxOs en el contrato; conciliar');report.projectBefore=beforeProject;
 // Instrumentación utilizada en los barridos devnet. No altera los resultados del evaluador.
 const orig=builder.evaluate,ser=builder.serialize;check(typeof orig==='function'&&typeof ser==='function','Instrumentación no disponible');
 Object.defineProperty(builder,'serialize',{value:function(...args){const start=performance.now(),result=ser.apply(this,args);if(typeof result==='string'&&/^(?:[0-9a-f]{2})+$/i.test(result))report.serializationCalls.push({index:report.serializationCalls.length,bytes:result.length/2,sha256:sha(Buffer.from(result,'hex')),elapsedMs:+(performance.now()-start).toFixed(3),cbor:result});return result;}});
 Object.defineProperty(builder,'evaluate',{value:async function(...args){const start=performance.now(),e={candidateCbors:[...new Set(args.flatMap(a=>typeof a==='string'?[a]:a&&typeof a==='object'?['tx','cbor','txHex','unsignedCbor'].map(k=>a[k]):[]).filter(v=>typeof v==='string'&&v.length>=100&&/^(?:[0-9a-f]{2})+$/i.test(v)))]};report.evaluatorCalls.push(e);try{const result=await orig.apply(this,args);e.status='returned';e.result=JSON.parse(stringify(result));return result;}catch(err){e.status='error';e.error=clean(err);throw err;}finally{e.elapsedMs=+(performance.now()-start).toFixed(3);save();}}});
 const parts=[spend.pubKey({utxo:seed}),collateral({utxo:col}),guard.pubKey({keyHash:opener}),mint.plutus({script,redeemer:{data:mConStr0([])},assets:Object.fromEntries(names.map(n=>[hex(n),1n]))}),...names.map((n,i)=>output({address:scriptAddress,value:{lovelace:deposit,[policyId+hex(n)]:1n},datum:{type:'inline',data:datums[i]}}))];
 report.status='building';save();console.log('P2-A: parametrizando y evaluando apertura (sin firma ni envío)');
 const built=await timed('build',()=>builder.build(parts,{payer:{changeAddress:address,utxos:[seed]},topUpCollateral:false}));
 report.txHash=built.txHash;report.unsignedCbor=built.tx;report.unsignedCborSha256=sha(Buffer.from(built.tx,'hex'));report.fee=String(built.fee);report.builderExUnits=built.exUnits??null;save();
 report.cborAudit=audit(built.tx,definition,params,BigInt(built.fee),built.txHash);
 check(report.evaluatorCalls.some(e=>e.status==='returned'),'No se observó evaluación');
 const budget=report.cborAudit.exUnits;for(const e of report.evaluatorCalls.filter(e=>e.status==='returned')){const r=e.result?.['MINT:0'];check(r&&String(r.mem)===budget.mem&&String(r.steps)===budget.steps&&Object.keys(e.result).length===1,'Presupuestos del evaluador distintos del CBOR');}
 report.walletAfter=await live(address);report.projectAfter=await live(scriptAddress);report.stateUnchanged=same(normal(initial),normal(report.walletAfter))&&report.projectAfter.length===0;check(report.stateUnchanged,'Estado cambiado durante evaluación');
 report.status='built_pending_independent_audit';
}catch(e){report.error={stage:report.status,message:clean(e),code:typeof e?.code==='string'?e.code:null};report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,network:report.network,policyId:report.definition?.policyId,scriptAddress:report.definition?.scriptAddress,txHash:report.txHash,fee:report.fee,cborAudit:report.cborAudit?{...report.cborAudit,bodyHex:undefined}:undefined,stateUnchanged:report.stateUnchanged,signed:false,submitted:false,evaluatorCalls:report.evaluatorCalls.map(e=>({status:e.status,elapsedMs:e.elapsedMs})),error:report.error,evidence:file}));}
