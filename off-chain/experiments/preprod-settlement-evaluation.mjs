import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, referenceInput, TxBuilder, spend, mint, guard, collateral, output, resolveScriptHash, deserializeAddress, mConStr0, mConStr1, mConStr2 } from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';

// P6-A: evaluación sin firma, envío, faucet ni lectura de claves privadas.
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
const ref=(h,i)=>`${h}#${i}`;
const hex=s=>Buffer.from(s,'utf8').toString('hex');
const deposit=5_000_000n;
const file=resolve(runs,`preprod-settlement-evaluation-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
const report={experiment:'GF-PREPROD-P6-A',network:'preprod',networkMagic:1,scriptMode:'reference_only',startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},serializationCalls:[],evaluatorCalls:[]};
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
const approved=12_000_000n;
const amount=12_000_000n;
const p5aName='preprod-need-evaluation-2026-12-11T15-28-08-038Z.json',p5aSha='8c05e77578b30997d1e8f5e41085382d28484ab1b975569f2731d0f792dd71e8';
const p5bName='preprod-need-submit-2026-12-11T15-40-14-541Z.json',p5bSha='83579e9a2fa00da2fd423b7ee0cd6285733bd79cd81d3ad8cb3e2ac0fafdeff9';
const p4aName='preprod-commitment-evaluation-2026-12-11T14-52-41-237Z.json',p4aSha='ca38b8426a0327fad533ea32acfd6c1a21e5ee60e6ac8a26f8613c46c3d35d8a';
const p4bName='preprod-commitment-submit-2026-12-11T15-00-01-799Z.json',p4bSha='35015dbd3cc7fa2664db0335a0ab8d75c09ba6537b0a41848eb205450bf0d7c8';
function load(name,h){const b=readFileSync(resolve(runs,name));check(sha(b)===h,`Evidencia distinta: ${name}`);return JSON.parse(b);}
const equal=(a,b)=>stringify(a)===stringify(b);
const refOf=u=>({txHash:u.tx_hash,outputIndex:u.output_index});
const hasRef=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
const isRef=(a,r)=>Array.isArray(a)&&a.length===2&&Buffer.isBuffer(a[0])&&a[0].toString('hex')===r.txHash&&a[1]===BigInt(r.outputIndex);
const cdata=x=>Array.isArray(x)?x.map(cdata):typeof x==='bigint'||typeof x==='number'?BigInt(x):typeof x==='string'?Buffer.from(x,'hex'):{tag:121n+BigInt(x.alternative),value:x.fields.map(cdata)};
const canonical=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v);
const cborBytes=h=>{const n=h.length/2;check(Number.isInteger(n)&&n<256,'Longitud inválida');return (n<24?(0x40+n).toString(16):'58'+n.toString(16).padStart(2,'0'))+h;};
const hashData=cbor=>({cbor,hash:hash(Buffer.from(cbor,'hex'),32)});
const con=(...xs)=>'d8799f'+xs.join('')+'ff';
const cb=cborBytes;
function uint(n){n=BigInt(n);check(n>=0n&&n<=0xffffffffn,'Entero fuera de rango');const h=n.toString(16);return n<24n?h.padStart(2,'0'):n<256n?'18'+h.padStart(2,'0'):n<65536n?'19'+h.padStart(4,'0'):'1a'+h.padStart(8,'0');}
function vectors(policy,agreement,namespace,name,c,n){const order=hashData(con(cb(hex('GRANTFLOW/ORDER/V1')),con(cb(namespace),cb(name))));const receipt=hashData(con(cb(hex('GRANTFLOW/ORDER-RECEIPT/V1')),cb(order.hash)));const economic=con(cb(c[1]),cb(n[1]),uint(amount),cb(c[2]),cb(c[3]),cb(c[4]),cb(n[5]),cb(n[6]),uint(n[3]));const content=hashData(con(cb(hex('GRANTFLOW/ORDER-CONTENT/V1')),cb(policy),cb(agreement),cb(hex('ADA')),cb(order.hash),'9f'+economic+'ff'));return {order,receipt,content};}
function enterprise(keyHash){const hrp='addr_test',abc='qpzry9x8gf2tvdw0s3jn54khce6mua7l',data=[];let acc=0,bits=0;for(const x of Buffer.from('60'+keyHash,'hex')){acc=(acc<<8)|x;bits+=8;while(bits>=5){bits-=5;data.push((acc>>>bits)&31);}}if(bits)data.push((acc<<(5-bits))&31);let chk=1;const gen=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];for(const x of [...Array.from(hrp,c=>c.charCodeAt(0)>>5),0,...Array.from(hrp,c=>c.charCodeAt(0)&31),...data,0,0,0,0,0,0]){const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^x;for(let i=0;i<5;i++)if((top>>>i)&1)chk^=gen[i];}chk^=1;return hrp+'1'+[...data,...Array.from({length:6},(_,i)=>(chk>>>(5*(5-i)))&31)].map(x=>abc[x]).join('');}
function audit(tx,d,params,fee,txHash){
 const t=decode(tx),b=t.body,w=t.witness;
 check(hash(t.bodyBytes,32)===txHash,'Hash del cuerpo distinto');
 check([...b.keys()].every(k=>[0n,1n,2n,9n,11n,13n,14n,15n,16n,17n,18n].includes(k)),'Campos inesperados');
 if(b.has(15n))check(b.get(15n)===0n,'Network id distinto');
 const ins=b.get(0n);check(ins?.length===4&&[d.anchor,d.need,d.predecessor,d.funding].every(r=>ins.some(i=>isRef(i,r))),'Entradas no previstas');
 check(b.get(18n)?.length===2&&[d.root,d.reference].every(r=>b.get(18n).some(i=>isRef(i,r))),'Referencia distinta');
 check(b.get(13n)?.length===1&&isRef(b.get(13n)[0],d.collateral),'Colateral distinto');
 check(b.get(14n)?.length===1&&b.get(14n)[0].toString('hex')===d.opener,'Firmante requerido distinto');
 check(b.get(2n)===fee&&fee>0n&&fee<5_000_000n,'Comisión no prevista');
 const exactAsset=(m,name)=>{check(m instanceof Map&&m.size===1,'Política inesperada');const [p,assets]=[...m][0];check(p.toString('hex')===d.policyId&&assets instanceof Map&&assets.size===1,'Activos inesperados');const [n,q]=[...assets][0];check(n.toString('hex')===name&&q===1n,'Token inesperado');};
 const minted=b.get(9n);check(minted instanceof Map&&minted.size===1,'Mint inesperado');const [mp,ma]=[...minted][0];check(mp.toString('hex')===d.policyId&&ma.size===1&&[d.receiptName].every(n=>[...ma].some(([k,v])=>k.toString('hex')===n&&v===1n)),'Mint distinto');
 const addr=addressBytes(d.scriptAddress),wallet=addressBytes(d.address),outs=b.get(1n);check(outs?.length===6,'Salidas inesperadas');
 for(const [i,name,amount,datum] of [[0,d.commitmentId,13_000_000n,d.nextCommitment],[1,d.needName,deposit,d.nextNeed],[2,hex('ORDERS'),deposit,d.nextOrder],[3,d.receiptName,deposit,d.receipt]]){const o=outs[i];check(o instanceof Map&&o.size===3&&o.get(0n).equals(addr),'Dirección de estado distinta');const v=o.get(1n);check(Array.isArray(v)&&v[0]===amount,'Custodia distinta');exactAsset(v[1],name);const data=o.get(2n);check(data?.[0]===1n&&data[1]?.tag===24n&&canonical(decode(data[1].value.toString('hex'),true))===canonical(cdata(datum)),'Datum distinto');}
 const pay=outs[4],pd=pay.get(2n);check(pay instanceof Map&&pay.size===3&&pay.get(0n).equals(addressBytes(d.paymentAddress))&&pay.get(1n)===amount&&pd?.[0]===1n&&pd[1]?.tag===24n&&canonical(decode(pd[1].value.toString('hex'),true))===canonical(cdata(d.payment)),'Pago incorrecto');
 const o=outs[5], [ca,cv]=o instanceof Map?[o.get(0n),o.get(1n)]:o;check(ca.equals(wallet)&&cv===BigInt(d.fundingLovelace)-deposit-fee&&(o instanceof Map?o.size===2:o.length===2),'Cambio distinto');
 check(35_000_000n+BigInt(d.fundingLovelace)===28_000_000n+amount+cv+fee,'Conservación de fondos distinta');
 const total=b.get(17n),ret=b.get(16n);check(total===(fee*BigInt(params.collateral_percent)+99n)/100n,'Colateral total distinto');const [ra,rv]=ret instanceof Map?[ret.get(0n),ret.get(1n)]:ret;check(ra.equals(wallet)&&rv+total===10_000_000n&&(ret instanceof Map?ret.size===2:ret.length===2),'Retorno colateral distinto');
 check(w.size===1&&w.has(5n),'Se esperaba exclusivamente redeemers, sin script inline ni firmas');const rs=w.get(5n);check(rs instanceof Map&&rs.size===4,'Redeemers distintos');const spendIndices=[d.anchor,d.need,d.predecessor].map(r=>ins.findIndex(i=>isRef(i,r)));const spendIndex=spendIndices[0];let mem=0n,steps=0n;const budgets={};
 for(const [k,[data,[m,c]]] of rs){const [purpose,index]=k;const label=purpose===0n&&spendIndices.includes(Number(index))?`SPEND:${index}`:purpose===1n&&index===0n?'MINT:0':null;check(label&&!budgets[label]&&m>0n&&c>0n,'Redeemer inesperado');check(canonical(data)===canonical(cdata(purpose===0n&&index===BigInt(spendIndex)?d.batch:d.follow)),'Redeemer modificado');budgets[label]={mem:String(m),steps:String(c)};mem+=m;steps+=c;}
 check(mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps)&&t.bytes+106<=Number(params.max_tx_size),'Presupuesto excedido');
 const refFee=11225n*BigInt(params.min_fee_ref_script_cost_per_byte);const execFee=(mem*577000n+steps*721n+9_999_999n)/10_000_000n;const expected=BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(t.bytes+106)+refFee+execFee;check(fee===expected,`Comisión distinta del cálculo: ${expected}`);
 return {bodyHex:t.bodyBytes.toString('hex'),change:String(cv),collateralTotal:String(total),exUnits:{mem:String(mem),steps:String(steps)},budgets,unsignedBytes:t.bytes,estimatedSignedBytes:t.bytes+106,feeBreakdown:{base:String(expected-refFee-execFee),execution:String(execFee),reference:String(refFee)}};
}
try{
 mkdirSync(runs,{recursive:true});check(process.argv.slice(2).join(' ')==='--evaluate-preprod','Usar --evaluate-preprod');check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
 const p3=load(p3Name,p3Sha),p2b=load(p2bName,p2bSha),p2=load(p2Name,p2Sha),p1=load(p1Name,p1Sha),p4a=load(p4aName,p4aSha),p4b=load(p4bName,p4bSha),p5a=load(p5aName,p5aSha),p5b=load(p5bName,p5bSha);Object.assign(report,{p3Sha,p2bSha,p2Sha,p1Sha,p4aSha,p4bSha,p5aSha,p5bSha,blueprintSha256:blueprintSha});
 check(p5b.status==='observed_and_checked'&&Object.values(p5b.checks).every(Boolean)&&p5b.p5Sha===p5aSha&&p5b.txHash===p5a.txHash&&p5b.p4bSha===p4bSha,'Continuidad P5 inválida');
 check(p4b.status==='observed_and_checked'&&Object.values(p4b.checks).every(Boolean)&&p4b.p4Sha===p4aSha&&p4b.p3Sha===p3Sha&&p4b.p2bSha===p2bSha&&p4b.p2Sha===p2Sha&&p4b.p1Sha===p1Sha&&p4b.txHash===p4a.txHash,'Continuidad histórica inválida');
 check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===blueprintSha,'Blueprint distinto');
 const genesis=await get('genesis');check(Number(genesis.network_magic)===1,'Red distinta de preprod');const params=await get('epochs/latest/parameters');check(Object.entries(p3.parameters).every(([k,v])=>String(params[k])===String(v)),'Parámetros cambiaron');check(equal(params.cost_models,p4a.parameters.cost_models)&&equal(params.cost_models_raw,p4a.parameters.cost_models_raw),'Modelos de costo cambiaron');report.parameters=params;report.costModelsSha256=sha(stringify(params.cost_models??null));
 const {address,opener,policyId,scriptAddress,agreementHash}=p2.definition;check(deserializeAddress(address).pubKeyHash===opener&&deserializeAddress(scriptAddress).scriptHash===policyId&&resolveScriptHash(p2.appliedScriptCbor,'V3')===policyId,'Identidad distinta');
 const snapshot=async()=>({wallet:await live(address),project:await live(scriptAddress)});const before=await snapshot();report.before=before;check(equal(normal(before.wallet),normal(p5b.walletAfter))&&equal(normal(before.project),normal(p5b.projectAfter)),'Estado distinto de P5-B');
 const find=(us,r)=>{const u=us.find(x=>hasRef(x,r));check(u,'UTxO ausente');return u;};
 const r=find(before.project,p4b.roles.PROJECT),pred=find(before.project,p2b.roles.ORDERS),debit=find(before.project,p4b.roles.COMMITMENT),credit=find(before.project,p5b.roles.NEED),fund=find(before.wallet,p5b.roles.change),col=find(before.wallet,p1.roles.collateral),holder=find(before.wallet,p3.reference);
 check(pure(fund)&&pure(col)&&coin(fund)===48_371_099n&&coin(col)===10_000_000n&&holder.reference_script_hash===policyId&&coin(holder)===49_383_980n,'Roles inválidos');
 const none=mConStr1([]),some=x=>mConStr0([x]);const c=p4b.definition.commitment.fields,n=p5b.definition.nextNeed.fields;
 check(canonical(decode(debit.inline_datum,true))===canonical(cdata(mConStr0(c.map((x,i)=>i>=5?BigInt(x):x))))&&canonical(decode(credit.inline_datum,true))===canonical(cdata(mConStr0(n.map((x,i)=>[3,4,7].includes(i)?BigInt(x):x)))),'Datums previos distintos');
 check(c[0]===policyId&&n[0]===policyId&&c[2]===opener&&c[4]===n[2]&&BigInt(c[5])===20_000_000n&&BigInt(c[6])===0n&&BigInt(c[7])===0n&&BigInt(c[8])===20_000_000n&&BigInt(n[3])===approved&&BigInt(n[4])===0n,'Estado financiero previo inválido');
 check(canonical(decode(pred.inline_datum,true))===canonical(cdata(mConStr0([policyId,mConStr0([none,none]),none,deposit]))),'Centinela ORDERS no inicial');
 const namespace=hex('GRANTFLOW-PREPROD'),name='ORDER-001',v=vectors(policyId,agreementHash,namespace,hex(name),c,n),orderId=v.order.hash,receiptName=v.receipt.hash,contentHash=v.content.hash;
 const paymentAddress=enterprise(n[5]);check(deserializeAddress(paymentAddress).pubKeyHash===n[5]&&addressBytes(paymentAddress).equals(Buffer.from('60'+n[5],'hex'))&&n[5]!==opener,'Receptor inválido');
 report.recipientBefore=await live(paymentAddress);check(report.recipientBefore.length===0,'Receptor ya tiene UTxOs: revisar escenario');
 const flat=u=>mConStr0([u.tx_hash,u.output_index]),terms=mConStr0([mConStr0([namespace,hex(name)]),flat(pred),deposit]),line=mConStr0([flat(debit),flat(credit),amount]),batch=mConStr2([terms,[line]]),follow={alternative:3,fields:[flat(debit)]};
 const nextCommitment=mConStr0([policyId,c[1],c[2],c[3],c[4],20_000_000n,amount,0,8_000_000n,deposit]),nextNeed=mConStr0([policyId,n[1],n[2],approved,amount,n[5],n[6],deposit]),nextOrder=mConStr0([policyId,mConStr0([none,some(orderId)]),none,deposit]),receipt=mConStr0([policyId,mConStr0([some(orderId),none]),some(contentHash),deposit]),payment=mConStr0([hex('GRANTFLOW/PAYMENT/V1'),policyId,flat(debit),orderId,n[1]]);
 const definition={address,opener,policyId,scriptAddress,agreementHash,namespace,name,amount:String(amount),commitmentId:c[1],needName:p5b.definition.needName,obligationKey:n[1],recipient:n[5],paymentAddress,orderId,receiptName,contentHash,vectors:v,root:refOf(r),anchor:refOf(debit),need:refOf(credit),predecessor:refOf(pred),funding:refOf(fund),fundingLovelace:String(coin(fund)),collateral:refOf(col),reference:refOf(holder),nextCommitment,nextNeed,nextOrder,receipt,payment,batch,follow};report.definition=definition;
 const builder=new TxBuilder({network:'preprod',provider:new BlockfrostProvider(key)}),source={reference:definition.reference};const stateMesh=u=>{const t=asMesh(u);t.output.plutusData=u.inline_datum;return t;};const rootUtxo=stateMesh(r);
 const orig=builder.evaluate,ser=builder.serialize;check(typeof orig==='function'&&typeof ser==='function','Instrumentación no disponible');
 Object.defineProperty(builder,'serialize',{value:function(...args){const start=performance.now(),result=ser.apply(this,args);if(typeof result==='string'&&/^(?:[0-9a-f]{2})+$/i.test(result))report.serializationCalls.push({index:report.serializationCalls.length,bytes:result.length/2,sha256:sha(Buffer.from(result,'hex')),elapsedMs:+(performance.now()-start).toFixed(3),cbor:result});return result;}});
 Object.defineProperty(builder,'evaluate',{value:async function(...args){const start=performance.now(),e={candidateCbors:[...new Set(args.flatMap(a=>typeof a==='string'?[a]:a&&typeof a==='object'?['tx','cbor','txHex','unsignedCbor'].map(k=>a[k]):[]).filter(v=>typeof v==='string'&&v.length>=100&&/^(?:[0-9a-f]{2})+$/i.test(v)))]};report.evaluatorCalls.push(e);try{const result=await orig.apply(this,args);e.status='returned';e.result=JSON.parse(stringify(result));return result;}catch(err){e.status='error';e.error=clean(err);throw err;}finally{e.elapsedMs=+(performance.now()-start).toFixed(3);save();}}});
 const funding=asMesh(fund),parts=[referenceInput({utxo:rootUtxo}),spend.pubKey({utxo:funding}),collateral({utxo:asMesh(col)}),spend.plutus({utxo:stateMesh(debit),script:source,redeemer:{data:batch}}),... [credit,pred].map(u=>spend.plutus({utxo:stateMesh(u),script:source,redeemer:{data:follow}})),guard.pubKey({keyHash:opener}),mint.plutus({script:source,policyId,redeemer:{data:follow},assets:{[receiptName]:1n}}),...[[c[1],13_000_000n,nextCommitment],[definition.needName,deposit,nextNeed],[hex('ORDERS'),deposit,nextOrder],[receiptName,deposit,receipt]].map(([n,value,data])=>output({address:scriptAddress,value:{lovelace:value,[policyId+n]:1n},datum:{type:'inline',data}})),output({address:paymentAddress,value:{lovelace:amount},datum:{type:'inline',data:payment}})];
 report.status='building';save();console.log('P6-A: evaluando liquidación de 12 ADA (sin firma ni envío)');
 const built=await timed('build',()=>builder.build(parts,{payer:{changeAddress:address,utxos:[funding]},topUpCollateral:false}));report.txHash=built.txHash;report.unsignedCbor=built.tx;report.unsignedCborSha256=sha(Buffer.from(built.tx,'hex'));report.fee=String(built.fee);report.builderExUnits=built.exUnits??null;save();
 report.cborAudit=audit(built.tx,definition,params,BigInt(built.fee),built.txHash);
 check(report.evaluatorCalls.length===2&&report.evaluatorCalls.every(e=>e.status==='returned'&&Object.keys(e.result).length===4&&Object.entries(report.cborAudit.budgets).every(([k,v])=>String(e.result[k]?.mem)===v.mem&&String(e.result[k]?.steps)===v.steps)),'Evaluador y CBOR no coinciden');
 report.after=await snapshot();report.recipientAfter=await live(paymentAddress);report.stateUnchanged=equal(normal(report.recipientBefore),normal(report.recipientAfter))&&equal(normal(before.wallet),normal(report.after.wallet))&&equal(normal(before.project),normal(report.after.project));check(report.stateUnchanged,'Estado cambiado durante evaluación');report.status='built_pending_independent_audit';
}catch(e){report.error={stage:report.status,message:clean(e),code:typeof e?.code==='string'?e.code:null};report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,network:report.network,policyId:report.definition?.policyId,orderId:report.definition?.orderId,receiptName:report.definition?.receiptName,contentHash:report.definition?.contentHash,paymentAddress:report.definition?.paymentAddress,txHash:report.txHash,fee:report.fee,cborAudit:report.cborAudit?{...report.cborAudit,bodyHex:undefined}:undefined,stateUnchanged:report.stateUnchanged,signed:false,submitted:false,evaluatorCalls:report.evaluatorCalls.map(e=>({status:e.status,elapsedMs:e.elapsedMs})),error:report.error,evidence:file}));}
