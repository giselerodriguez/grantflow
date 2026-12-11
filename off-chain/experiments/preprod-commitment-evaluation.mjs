import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, TxBuilder, spend, mint, guard, collateral, output, applyParamsToScript, resolveScriptHash, deserializeAddress, mConStr0, mConStr1 } from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';

// P4-A: candidato sin firmar; no se leen claves privadas, no se envía nada.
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
const file=resolve(runs,`preprod-commitment-evaluation-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const report={experiment:'GF-PREPROD-P4-A',network:'preprod',networkMagic:1,scriptMode:'reference_only',startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},serializationCalls:[],evaluatorCalls:[]};
const save=()=>{const t=file+'.tmp';writeFileSync(t,stringify(report),{mode:0o600});renameSync(t,file);};
async function timed(n,fn){const t=performance.now();try{return await fn();}finally{report.timingsMs[n]=+(performance.now()-t).toFixed(3);}}
async function get(path,optional=false){const label=path.split('/')[0];report.reads[label]=(report.reads[label]||0)+1;const r=await fetch(base+path,{headers:{project_id:key},redirect:'error',signal:AbortSignal.timeout(15000)});if(optional&&r.status===404)return null;check(r.ok,`GET ${label}: HTTP ${r.status}`);return r.json();}
async function live(address){const us=[];for(let page=1;page<=10;page++){const b=await get(`addresses/${address}/utxos?count=100&page=${page}`,page===1);if(b===null)break;check(Array.isArray(b),'UTxOs inválidos');us.push(...b);if(b.length<100)break;check(page<10,'Paginación excedida');}check(new Set(us.map(u=>ref(u.tx_hash,u.output_index))).size===us.length,'UTxO duplicado');return us;}
const coin=o=>{check(o.amount?.length===1&&o.amount[0].unit==='lovelace'&&/^\d+$/.test(o.amount[0].quantity),'Se esperaba ADA puro');return BigInt(o.amount[0].quantity);};
const pure=o=>!o.data_hash&&!o.inline_datum&&!o.reference_script_hash;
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
const p3Name='preprod-reference-publication-2026-12-11T14-45-25-768Z.json',p3Sha='0e943ef656cac175c13ddc8c73fa8f0df529521da263ef5bb9575aa61deaf040';
const p2bName='preprod-opening-submit-2026-12-11T14-38-43-631Z.json',p2bSha='feccb0a2cc6698af0723829dec8224d19d8dfc82c757af941cb64f5c52298afc';
const p2Name='preprod-opening-evaluation-2026-12-11T14-31-06-926Z.json',p2Sha='57d99200994c9ba9a755a69cf143d516c07a9d270532fac3f7cf524308960cca';
const principal=20_000_000n;
function load(name,h){const b=readFileSync(resolve(runs,name));check(sha(b)===h,`Evidencia distinta: ${name}`);return JSON.parse(b);}
const equal=(a,b)=>stringify(a)===stringify(b);
const refOf=u=>({txHash:u.tx_hash,outputIndex:u.output_index});
const hasRef=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
const isRef=(a,r)=>Array.isArray(a)&&a.length===2&&Buffer.isBuffer(a[0])&&a[0].toString('hex')===r.txHash&&a[1]===BigInt(r.outputIndex);
const cdata=x=>typeof x==='bigint'||typeof x==='number'?BigInt(x):typeof x==='string'?Buffer.from(x,'hex'):{tag:121n+BigInt(x.alternative),value:x.fields.map(cdata)};
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v);
function vector(r){check(/^[0-9a-f]{64}$/.test(r.txHash)&&r.outputIndex===0,'Referencia raíz no prevista');const cbor='d8799f57'+hex('GRANTFLOW/COMMITMENT/V1')+'d8799f5820'+r.txHash+'00ffff';return {cbor,hash:hash(Buffer.from(cbor,'hex'),32)};}
function audit(tx,d,params,fee,txHash){
 const t=decode(tx),b=t.body,w=t.witness;
 check(hash(t.bodyBytes,32)===txHash,'Hash del cuerpo distinto');
 check([...b.keys()].every(k=>[0n,1n,2n,9n,11n,13n,14n,15n,16n,17n,18n].includes(k)),'Campos inesperados');
 if(b.has(15n))check(b.get(15n)===0n,'Network id distinto');
 const ins=b.get(0n);check(ins?.length===2&&[d.root,d.funding].every(r=>ins.some(i=>isRef(i,r))),'Entradas no previstas');
 check(b.get(18n)?.length===1&&isRef(b.get(18n)[0],d.reference),'Referencia distinta');
 check(b.get(13n)?.length===1&&isRef(b.get(13n)[0],d.collateral),'Colateral distinto');
 check(b.get(14n)?.length===1&&b.get(14n)[0].toString('hex')===d.opener,'Firmante requerido distinto');
 check(b.get(2n)===fee&&fee>0n&&fee<5_000_000n,'Comisión no prevista');
 const exactAsset=(m,name)=>{check(m instanceof Map&&m.size===1,'Política inesperada');const [p,assets]=[...m][0];check(p.toString('hex')===d.policyId&&assets instanceof Map&&assets.size===1,'Activos inesperados');const [n,q]=[...assets][0];check(n.toString('hex')===name&&q===1n,'Token inesperado');};
 exactAsset(b.get(9n),d.commitmentId);
 const addr=addressBytes(d.scriptAddress),wallet=addressBytes(d.address),outs=b.get(1n);check(outs?.length===3,'Salidas inesperadas');
 for(const [i,name,amount,datum] of [[0,hex('PROJECT'),deposit,d.nextRoot],[1,d.commitmentId,principal+deposit,d.commitment]]){const o=outs[i];check(o instanceof Map&&o.size===3&&o.get(0n).equals(addr),'Dirección de estado distinta');const v=o.get(1n);check(Array.isArray(v)&&v[0]===amount,'Custodia distinta');exactAsset(v[1],name);const data=o.get(2n);check(data?.[0]===1n&&data[1]?.tag===24n&&canonical(decode(data[1].value.toString('hex'),true))===canonical(cdata(datum)),'Datum distinto');}
 const o=outs[2], [ca,cv]=o instanceof Map?[o.get(0n),o.get(1n)]:o;check(ca.equals(wallet)&&cv===BigInt(d.fundingLovelace)-principal-deposit-fee&&(o instanceof Map?o.size===2:o.length===2),'Cambio distinto');
 const total=b.get(17n),ret=b.get(16n);check(total===(fee*BigInt(params.collateral_percent)+99n)/100n,'Colateral total distinto');const [ra,rv]=ret instanceof Map?[ret.get(0n),ret.get(1n)]:ret;check(ra.equals(wallet)&&rv+total===10_000_000n&&(ret instanceof Map?ret.size===2:ret.length===2),'Retorno colateral distinto');
 check(w.size===1&&w.has(5n),'Se esperaba exclusivamente redeemers, sin script inline ni firmas');const rs=w.get(5n);check(rs instanceof Map&&rs.size===2,'Redeemers distintos');const spendIndex=ins.findIndex(i=>isRef(i,d.root));let mem=0n,steps=0n;const budgets={};
 for(const [k,[data,[m,c]]] of rs){const [purpose,index]=k;const label=purpose===0n&&index===BigInt(spendIndex)?`SPEND:${index}`:purpose===1n&&index===0n?'MINT:0':null;check(label&&!budgets[label]&&m>0n&&c>0n,'Redeemer inesperado');check(canonical(data)===canonical(cdata(purpose===0n?d.spendRedeemer:d.mintRedeemer)),'Redeemer modificado');budgets[label]={mem:String(m),steps:String(c)};mem+=m;steps+=c;}
 check(mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps)&&t.bytes+106<=Number(params.max_tx_size),'Presupuesto excedido');
 const refFee=11225n*BigInt(params.min_fee_ref_script_cost_per_byte);const execFee=(mem*577000n+steps*721n+9_999_999n)/10_000_000n;const expected=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(t.bytes+106)+refFee+execFee;check(fee===expected,`Comisión distinta del cálculo: ${expected}`);
 return {bodyHex:t.bodyBytes.toString('hex'),change:String(cv),collateralTotal:String(total),exUnits:{mem:String(mem),steps:String(steps)},budgets,unsignedBytes:t.bytes,estimatedSignedBytes:t.bytes+106,feeBreakdown:{base:String(expected-refFee-execFee),execution:String(execFee),reference:String(refFee)}};
}
try{
 mkdirSync(runs,{recursive:true});check(process.argv.slice(2).join(' ')==='--evaluate-preprod','Usar --evaluate-preprod');check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
 const p3=load(p3Name,p3Sha),p2b=load(p2bName,p2bSha),p2=load(p2Name,p2Sha),p1=load(p1Name,p1Sha);Object.assign(report,{p3Sha,p2bSha,p2Sha,p1Sha,blueprintSha256:blueprintSha});
 check(p3.status==='observed_and_checked'&&p3.stateUnchanged&&Object.values(p3.checks).every(Boolean)&&p2b.status==='observed_and_checked'&&p3.p2bSha===p2bSha&&p3.p2Sha===p2Sha&&p2b.p2Sha===p2Sha&&p2b.p1Sha===p1Sha,'Continuidad histórica inválida');
 check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===blueprintSha,'Blueprint distinto');
 const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta de preprod');const params=await get('epochs/latest/parameters');check(Object.entries(p3.parameters).every(([k,v])=>String(params[k])===String(v)),'Parámetros cambiaron');check(equal(params.cost_models,p2.parameters.cost_models)&&equal(params.cost_models_raw,p2.parameters.cost_models_raw),'Modelos de costo cambiaron');report.parameters=params;report.costModelsSha256=sha(stringify(params.cost_models??null));
 const {address,opener,policyId,scriptAddress,agreementHash}=p2.definition;check(deserializeAddress(address).pubKeyHash===opener&&deserializeAddress(scriptAddress).scriptHash===policyId&&resolveScriptHash(p2.appliedScriptCbor,'V3')===policyId,'Identidad distinta');
 const snapshot=async()=>({wallet:await live(address),project:await live(scriptAddress)});const before=await snapshot();report.before=before;check(equal(normal(before.wallet),normal(p3.walletAfter))&&equal(normal(before.project),normal(p3.projectAfter)),'Estado distinto de P3');
 const r=before.project.find(u=>hasRef(u,p2b.roles.PROJECT)),fund=before.wallet.find(u=>hasRef(u,p2b.roles.change)),col=before.wallet.find(u=>hasRef(u,p1.roles.collateral)),holder=before.wallet.find(u=>hasRef(u,p3.reference));
 check(r&&fund&&col&&holder&&pure(fund)&&pure(col)&&coin(fund)===84_266_333n&&coin(col)===10_000_000n&&holder.reference_script_hash===policyId&&coin(holder)===49_383_980n,'Roles inválidos');
 check(r.inline_datum===p2b.projectAfter.find(u=>hasRef(u,p2b.roles.PROJECT)).inline_datum&&canonical(decode(r.inline_datum,true))===canonical(cdata(mConStr0([1,agreementHash,mConStr0([]),0,deposit]))),'Raíz no inicial');
 const v=vector(refOf(r)),name=v.hash,category=hex('EQUIPMENT'),commitmentAgreement=sha('GRANTFLOW/PREPROD/COMMITMENT/A/001');
 check(vector({txHash:'b86d5245bde69d8852c02a0bf42819988a4fd429dac9d65a8f2e4cde22186f04',outputIndex:0}).hash==='06d9d23b66224d629ac281d5eaf9703cb5193ebc3420358793dc1df5ff9328c6','Vector histórico distinto');
 const nextRoot=mConStr0([1,agreementHash,mConStr0([]),1,deposit]),commitment=mConStr0([policyId,name,opener,commitmentAgreement,category,principal,0,0,principal,deposit]),spendRedeemer=mConStr0([]),mintRedeemer=mConStr1([mConStr0([opener,commitmentAgreement,category,principal,deposit])]);
 const definition={address,opener,funder:opener,policyId,scriptAddress,agreementHash,commitmentAgreement,category,principal:String(principal),deposit:String(deposit),root:refOf(r),funding:refOf(fund),fundingLovelace:String(coin(fund)),collateral:refOf(col),reference:refOf(holder),vector:v,commitmentId:name,nextRoot,commitment,spendRedeemer,mintRedeemer};report.definition=definition;
 const provider=new BlockfrostProvider(key),builder=new TxBuilder({network:'preprod',provider});const source={reference:definition.reference};
 const rootUtxo=asMesh(r);rootUtxo.output.plutusData=r.inline_datum;
 const orig=builder.evaluate,ser=builder.serialize;check(typeof orig==='function'&&typeof ser==='function','Instrumentación no disponible');
 Object.defineProperty(builder,'serialize',{value:function(...args){const start=performance.now(),result=ser.apply(this,args);if(typeof result==='string'&&/^(?:[0-9a-f]{2})+$/i.test(result))report.serializationCalls.push({index:report.serializationCalls.length,bytes:result.length/2,sha256:sha(Buffer.from(result,'hex')),elapsedMs:+(performance.now()-start).toFixed(3),cbor:result});return result;}});
 Object.defineProperty(builder,'evaluate',{value:async function(...args){const start=performance.now(),e={candidateCbors:[...new Set(args.flatMap(a=>typeof a==='string'?[a]:a&&typeof a==='object'?['tx','cbor','txHex','unsignedCbor'].map(k=>a[k]):[]).filter(v=>typeof v==='string'&&v.length>=100&&/^(?:[0-9a-f]{2})+$/i.test(v)))]};report.evaluatorCalls.push(e);try{const result=await orig.apply(this,args);e.status='returned';e.result=JSON.parse(stringify(result));return result;}catch(err){e.status='error';e.error=clean(err);throw err;}finally{e.elapsedMs=+(performance.now()-start).toFixed(3);save();}}});
 const funding=asMesh(fund),parts=[spend.pubKey({utxo:funding}),collateral({utxo:asMesh(col)}),spend.plutus({utxo:rootUtxo,script:source,redeemer:{data:spendRedeemer}}),guard.pubKey({keyHash:opener}),mint.plutus({script:source,policyId,redeemer:{data:mintRedeemer},assets:{[name]:1n}}),output({address:scriptAddress,value:{lovelace:deposit,[policyId+hex('PROJECT')]:1n},datum:{type:'inline',data:nextRoot}}),output({address:scriptAddress,value:{lovelace:principal+deposit,[policyId+name]:1n},datum:{type:'inline',data:commitment}})];
 report.status='building';save();console.log('P4-A: evaluando primer compromiso de 20 ADA con reference script (sin firma ni envío)');
 const built=await timed('build',()=>builder.build(parts,{payer:{changeAddress:address,utxos:[funding]},topUpCollateral:false}));report.txHash=built.txHash;report.unsignedCbor=built.tx;report.unsignedCborSha256=sha(Buffer.from(built.tx,'hex'));report.fee=String(built.fee);report.builderExUnits=built.exUnits??null;save();
 report.cborAudit=audit(built.tx,definition,params,BigInt(built.fee),built.txHash);
 check(report.evaluatorCalls.length>=1&&report.evaluatorCalls.every(e=>e.status==='returned'&&Object.keys(e.result).length===2&&Object.entries(report.cborAudit.budgets).every(([k,v])=>String(e.result[k]?.mem)===v.mem&&String(e.result[k]?.steps)===v.steps)),'Evaluador y CBOR no coinciden');
 report.after=await snapshot();report.stateUnchanged=equal(normal(before.wallet),normal(report.after.wallet))&&equal(normal(before.project),normal(report.after.project));check(report.stateUnchanged,'Estado cambiado durante evaluación');report.status='built_pending_independent_audit';
}catch(e){report.error={stage:report.status,message:clean(e),code:typeof e?.code==='string'?e.code:null};report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,network:report.network,policyId:report.definition?.policyId,commitmentId:report.definition?.commitmentId,txHash:report.txHash,fee:report.fee,cborAudit:report.cborAudit?{...report.cborAudit,bodyHex:undefined}:undefined,stateUnchanged:report.stateUnchanged,signed:false,submitted:false,evaluatorCalls:report.evaluatorCalls.map(e=>({status:e.status,elapsedMs:e.elapsedMs})),error:report.error,evidence:file}));}
