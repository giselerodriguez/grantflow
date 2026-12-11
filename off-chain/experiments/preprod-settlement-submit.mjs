import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { BlockfrostProvider, MeshWallet, deserializeAddress } from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';

// P6-B: firma y envío del candidato auditado; exclusivamente preprod.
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
let file=resolve(runs,`preprod-settlement-submit-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
let report={experiment:'GF-PREPROD-P6-B',network:'preprod',networkMagic:1,scriptMode:'reference_only',startedAt:new Date().toISOString(),status:'preparing',signed:false,submitted:false,faucetRequested:false,reads:{},timingsMs:{},observationAttempts:[]};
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
const cdata=x=>Array.isArray(x)?x.map(cdata):typeof x==='bigint'||typeof x==='number'?BigInt(x):typeof x==='string'?(['5000000','12000000','20000000','8000000'].includes(x)?BigInt(x):Buffer.from(x,'hex')):{tag:121n+BigInt(x.alternative),value:x.fields.map(cdata)};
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
const privateDir=resolve(homedir(),'.local/state/grantflow/preprod');
const marker=resolve(privateDir,'p6-settlement.submission.json');
const p6Name='preprod-settlement-evaluation-2026-12-11T15-46-57-964Z.json';
const p6Sha='93dce29b7bbd1ad2fa348c3f492632d225748edb76d4171ab683ea7729efff56';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function normalized(x){if(Buffer.isBuffer(x))return ['bytes',x.toString('hex')];if(typeof x==='bigint')return ['integer',String(x)];if(x instanceof Map)return ['map',[...x].map(([k,v])=>[normalized(k),normalized(v)]).sort((a,b)=>JSON.stringify(a[0]).localeCompare(JSON.stringify(b[0])))];if(Array.isArray(x))return x.map(normalized);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,normalized(x[k])]));return x;}
const equivalent=(a,b)=>JSON.stringify(normalized(a))===JSON.stringify(normalized(b));
function verifySigned(signed,a){const u=decode(a.unsignedCbor),s=decode(signed);check(s.bodyBytes.equals(u.bodyBytes),'La firma modificó el cuerpo');check(s.witness.size===2&&s.witness.has(0n)&&[5n].every(k=>equivalent(s.witness.get(k),u.witness.get(k))),'Testigos de script modificados');const ws=s.witness.get(0n);check(ws.length===1&&ws[0].length===2,'Cantidad de firmas distinta');const [pub,sig]=ws[0];check(Buffer.isBuffer(pub)&&Buffer.isBuffer(sig)&&pub.length===32&&sig.length===64&&hash(pub,28)===a.definition.opener,'Firmante distinto');const pk=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),pub]),format:'der',type:'spki'});check(verify(null,Buffer.from(a.txHash,'hex'),pk,sig),'Firma Ed25519 inválida');check(s.bytes===a.cborAudit.estimatedSignedBytes,'Tamaño firmado distinto del auditado');const p=a.parameters,m=BigInt(a.cborAudit.exUnits.mem),cpu=BigInt(a.cborAudit.exUnits.steps);check(String(p.price_mem)==='0.0577'&&String(p.price_step)==='0.0000721','Precios no previstos');const execution=(m*577000n+cpu*721n+9999999n)/10000000n;check(BigInt(a.fee)===BigInt(p.min_fee_b)+BigInt(p.min_fee_a)*BigInt(s.bytes)+execution+11225n*BigInt(p.min_fee_ref_script_cost_per_byte),'Comisión distinta');return s;}
function valueOf(u){return Object.fromEntries(u.amount.map(x=>[x.unit,String(x.quantity)]).sort((a,b)=>a[0].localeCompare(b[0])));}
function sameOutput(a,b){return a.output_index===b.output_index&&a.address===b.address&&equivalent(valueOf(a),valueOf(b))&&(a.inline_datum??null)===(b.inline_datum??null)&&((a.data_hash??null)===(b.data_hash??null)||(b.inline_datum&&a.data_hash==null))&&(a.reference_script_hash??null)===(b.reference_script_hash??null);}
function expectedOutputs(a){const d=a.definition;return decode(a.unsignedCbor).body.get(1n).map((o,i)=>{if(i===5)return {output_index:i,address:d.address,amount:[{unit:'lovelace',quantity:a.cborAudit.change}],inline_datum:null,data_hash:null,reference_script_hash:null};const datum=o.get(2n)[1].value;const amount=[{unit:'lovelace',quantity:['13000000','5000000','5000000','5000000','12000000'][i]}];if(i<4)amount.push({unit:d.policyId+[d.commitmentId,d.needName,hex('ORDERS'),d.receiptName][i],quantity:'1'});return {output_index:i,address:i===4?d.paymentAddress:d.scriptAddress,amount,inline_datum:datum.toString('hex'),data_hash:hash(datum,32),reference_script_hash:null};});}
async function preflight(a,p3){const g=await get('genesis');check(Number(g.network_magic)===1,'Red distinta de preprod');const p=await get('epochs/latest/parameters');check(Object.entries(p3.parameters).every(([k,v])=>String(p[k])===String(v))&&equivalent(p.cost_models_raw,a.parameters.cost_models_raw)&&equivalent(p.cost_models,a.parameters.cost_models),'Parámetros o modelos de costo cambiaron');report.currentEpoch=p.epoch;}
async function stateBefore(a){const wallet=await live(a.definition.address),project=await live(a.definition.scriptAddress);check(equivalent(normal(wallet),normal(a.before.wallet))&&equivalent(normal(project),normal(a.before.project))&&equivalent(normal(await live(a.definition.paymentAddress)),normal(a.recipientBefore)),'Estado previo distinto; no enviar');return {wallet,project};}
async function observe(a){
 const d=a.definition,attempt={startedAt:new Date().toISOString(),polls:0};report.observationAttempts.push(attempt);const start=performance.now(),deadline=start+300000,expected=expectedOutputs(a);
 const retainedWallet=a.before.wallet.filter(u=>!hasRef(u,d.funding)),retainedProject=a.before.project.filter(u=>![d.anchor,d.need,d.predecessor].some(r=>hasRef(u,r)));
 const liveMatch=(u,e)=>u.tx_hash===a.txHash&&sameOutput(u,e);
 const retainedMatch=(us,old)=>old.every(e=>us.some(u=>u.tx_hash===e.tx_hash&&sameOutput(u,e)));
 try{do{attempt.polls++;const tx=await get(`txs/${a.txHash}`,true);if(tx){
  if(!report.firstIndexedAt)report.firstIndexedAt=new Date().toISOString();report.indexedTransaction=tx;
  check(tx.hash===a.txHash&&tx.valid_contract===true&&BigInt(tx.fees)===BigInt(a.fee)&&Number(tx.redeemer_count)===4,'Transacción observada distinta o inválida');
  const utxos=await get(`txs/${a.txHash}/utxos`);report.indexedUtxos=utxos;
  const ins=utxos.inputs.filter(x=>!x.collateral&&!x.reference),outs=utxos.outputs.filter(x=>!x.collateral);
  const old=[...([d.anchor,d.need,d.predecessor].map(r=>a.before.project.find(u=>hasRef(u,r)))),a.before.wallet.find(u=>hasRef(u,d.funding))];
  check(ins.length===4&&retainedMatch(ins,old),'Entradas indexadas distintas');
  const cols=utxos.inputs.filter(u=>u.collateral),refs=utxos.inputs.filter(u=>u.reference);
  check(cols.length===1&&hasRef(cols[0],d.collateral)&&refs.length===2&&[d.root,d.reference].every(r=>refs.some(u=>hasRef(u,r))),'Colateral o referencia indexados distintos');
  check(retainedMatch(refs,[a.before.project.find(u=>hasRef(u,d.root)),a.before.wallet.find(u=>hasRef(u,d.reference))])&&retainedMatch(cols,[a.before.wallet.find(u=>hasRef(u,d.collateral))]),'Contenido de referencia o colateral distinto');
  check(outs.length===6&&expected.every(e=>outs.some(o=>sameOutput(o,e))),'Salidas indexadas distintas');
  const wallet=await live(d.address),project=await live(d.scriptAddress);report.walletAfter=wallet;report.projectAfter=project;
  const walletOk=wallet.length===5&&retainedMatch(wallet,retainedWallet)&&wallet.some(u=>liveMatch(u,expected[5]));
  const projectOk=project.length===7&&retainedMatch(project,retainedProject)&&expected.slice(0,4).every(e=>project.some(u=>liveMatch(u,e)));
  const recipient=await live(d.paymentAddress);report.recipientAfter=recipient;const recipientOk=recipient.length===a.recipientBefore.length+1&&retainedMatch(recipient,a.recipientBefore)&&recipient.some(u=>liveMatch(u,expected[4]));
  report.checks={valid:true,exactInputs:true,exactOutputs:true,feeExact:true,signatureVerified:true,referenceAndCollateralPreserved:walletOk,sevenStatesLive:projectOk,paymentLive:recipientOk};report.status='observed_pending_reconciliation';save();
  if(walletOk&&projectOk&&recipientOk){report.status='observed_and_checked';report.submitted=true;report.submissionObserved=true;report.roles=Object.fromEntries(['COMMITMENT','NEED','ORDERS','RECEIPT','payment','change'].map((n,i)=>[n,{txHash:a.txHash,outputIndex:i,lovelace:['13000000','5000000','5000000','5000000','12000000',a.cborAudit.change][i]}]));return;}
 }await sleep(5000);}while(performance.now()<deadline);throw new Error('Observación o conciliación pendiente; no reenviar');}finally{attempt.finishedAt=new Date().toISOString();attempt.elapsedMs=+(performance.now()-start).toFixed(3);save();}}

try{
 mkdirSync(runs,{recursive:true});const mode=process.argv.slice(2).join(' ');check(['--settle-preprod','--observe-preprod'].includes(mode),'Usar --settle-preprod o --observe-preprod');check(key.startsWith('preprod')&&key.length>15,'Configurar BLOCKFROST_PROJECT_ID de preprod');
 const a=load(p6Name,p6Sha),p5a=load(p5aName,p5aSha),p5b=load(p5bName,p5bSha),p4a=load(p4aName,p4aSha),p4b=load(p4bName,p4bSha),p3=load(p3Name,p3Sha),p2b=load(p2bName,p2bSha),p2=load(p2Name,p2Sha),p1=load(p1Name,p1Sha);check(a.status==='built_pending_independent_audit'&&a.stateUnchanged&&!a.signed&&!a.submitted&&a.networkMagic===1&&a.p5aSha===p5aSha&&a.p5bSha===p5bSha&&p5b.status==='observed_and_checked'&&Object.values(p5b.checks).every(Boolean)&&p5b.p5Sha===p5aSha&&a.p4aSha===p4aSha&&a.p4bSha===p4bSha&&p4b.status==='observed_and_checked'&&Object.values(p4b.checks).every(Boolean)&&p4b.p4Sha===p4aSha&&a.p1Sha===p1Sha&&a.p3Sha===p3Sha&&a.p2bSha===p2bSha&&a.p2Sha===p2Sha&&p3.status==='observed_and_checked'&&p2b.status==='observed_and_checked'&&equivalent(normal(a.before.wallet),normal(p5b.walletAfter))&&equivalent(normal(a.before.project),normal(p5b.projectAfter))&&equivalent(a.before,a.after)&&equivalent(vectors(a.definition.policyId,a.definition.agreementHash,a.definition.namespace,hex(a.definition.name),p4b.definition.commitment.fields,p5b.definition.nextNeed.fields),a.definition.vectors)&&a.definition.vectors.order.hash===a.definition.orderId&&a.definition.vectors.receipt.hash===a.definition.receiptName&&a.definition.vectors.content.hash===a.definition.contentHash&&enterprise(a.definition.recipient)===a.definition.paymentAddress&&equivalent(a.recipientBefore,a.recipientAfter)&&a.recipientBefore.length===0&&p1.status==='observed_and_checked','Evidencias incompatibles');check(sha(readFileSync(resolve(root,'blueprint/plutus.json')))===blueprintSha,'Blueprint distinto');check(sha(Buffer.from(a.unsignedCbor,'hex'))===a.unsignedCborSha256&&equivalent(audit(a.unsignedCbor,a.definition,a.parameters,BigInt(a.fee),a.txHash),a.cborAudit),'Auditoría del candidato distinta');check(a.evaluatorCalls.length===2&&a.evaluatorCalls.every(e=>e.status==='returned'&&equivalent(e.result,a.cborAudit.budgets)),'Evaluación distinta');
 check(a.serializationCalls.length===9&&a.serializationCalls.every(c=>sha(Buffer.from(c.cbor,'hex'))===c.sha256&&Buffer.from(c.cbor,'hex').length===c.bytes),'Serializaciones distintas');
 const ds=lstatSync(privateDir);check(ds.isDirectory()&&(ds.mode&0o077)===0,'Directorio privado inválido');
 if(mode==='--observe-preprod'){
   const m=JSON.parse(readFileSync(marker,'utf8'));check(m.p6Sha===p6Sha&&m.txHash===a.txHash&&/^preprod-settlement-submit-[\dTZ-]+\.json$/.test(m.evidence),'Marcador inválido');file=resolve(runs,m.evidence);report=JSON.parse(readFileSync(file,'utf8'));check(report.p6Sha===p6Sha&&report.txHash===a.txHash&&sha(Buffer.from(report.signedCbor,'hex'))===m.signedSha,'Evidencia de envío distinta');verifySigned(report.signedCbor,a);const g=await get('genesis');check(Number(g.network_magic)===1,'Red distinta de preprod');await observe(a);
 }else{
   check(!existsSync(marker),'Existe un intento previo; sólo --observe-preprod');report.p6Sha=p6Sha;report.p5aSha=p5aSha;report.p5bSha=p5bSha;report.p4aSha=p4aSha;report.p4bSha=p4bSha;report.p3Sha=p3Sha;report.p2bSha=p2bSha;report.p2Sha=p2Sha;report.p1Sha=p1Sha;report.txHash=a.txHash;report.definition=a.definition;report.fee=a.fee;report.exUnits=a.cborAudit.exUnits;report.unsignedCborSha256=a.unsignedCborSha256;await preflight(a,p3);report.before=await stateBefore(a);save();
   const wf=resolve(privateDir,'hackathon-opener.json'),st=lstatSync(wf);check(st.isFile()&&(st.mode&0o077)===0,'Archivo privado inválido');const local=JSON.parse(readFileSync(wf,'utf8'));check(local.network==='preprod'&&local.networkMagic===1&&local.address===a.definition.address&&Array.isArray(local.words),'Billetera incompatible');const provider=new BlockfrostProvider(key);const wallet=new MeshWallet({networkId:0,fetcher:provider,key:{type:'mnemonic',words:local.words}});await wallet.init();const addr=await wallet.getChangeAddress();check(addr===a.definition.address&&deserializeAddress(addr).pubKeyHash===a.definition.opener,'Billetera distinta');
   const signed=await timed('sign',()=>wallet.signTx(a.unsignedCbor,false,true));const s=verifySigned(signed,a);report.signed=true;report.signedCbor=signed;report.signedCborSha256=sha(Buffer.from(signed,'hex'));report.signedBytes=s.bytes;report.signatureVerified=true;report.status='signed_not_submitted';save();await stateBefore(a);
   writeFileSync(marker,stringify({p6Sha,txHash:a.txHash,evidence:file.split('/').at(-1),signedSha:report.signedCborSha256}),{flag:'wx',mode:0o600});report.status='submission_started';report.submissionStartedAt=new Date().toISOString();save();console.log(`P6-B: enviando ${a.txHash}`);
   const r=await timed('submit',()=>fetch(base+'tx/submit',{method:'POST',headers:{project_id:key,'Content-Type':'application/cbor'},body:Buffer.from(signed,'hex'),redirect:'error',signal:AbortSignal.timeout(30000)}));report.submitHttpStatus=r.status;save();check(r.ok,`Envío HTTP ${r.status}; conciliar`);check(await r.json()===a.txHash,'Hash de respuesta distinto; conciliar');report.submitted=true;report.submittedAt=new Date().toISOString();report.status='submitted';save();await observe(a);
 }
}catch(e){(report.errors??=[]).push({at:new Date().toISOString(),stage:report.status,message:clean(e)});report.status='error';process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:report.experiment,status:report.status,txHash:report.txHash,policyId:report.definition?.policyId,orderId:report.definition?.orderId,receiptName:report.definition?.receiptName,paymentAddress:report.definition?.paymentAddress,scriptAddress:report.definition?.scriptAddress,signed:report.signed,submitted:report.submitted,signedBytes:report.signedBytes,fee:report.fee,exUnits:report.exUnits,roles:report.roles,checks:report.checks,errors:report.errors,evidence:file}));}
