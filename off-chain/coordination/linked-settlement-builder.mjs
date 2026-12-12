// Adaptador experimental nominal. No consulta, reserva, firma ni transmite.
import { createHash } from 'node:crypto';
import { projectNominal, prepareNominalLines } from './nominal-projection.mjs';
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
export const con=(alternative,fields=[])=>({alternative,fields});
export const hex=s=>Buffer.from(s,'utf8').toString('hex');
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=(s,min,max=min)=>{check(typeof s==='string'&&s.length%2===0&&s.length>=2*min&&s.length<=2*max&&!/[^0-9a-f]/.test(s),'Bytes inválidos');return s;};
const uint=n=>{check(typeof n==='bigint'&&n>=0n&&n<2n**64n,'Cantidad fuera del perfil uint64');return n;};
const positive=n=>{check(uint(n)>0n,'Cantidad no positiva');return n;};
const ref=r=>{bytes(r?.txHash,32);check(Number.isInteger(r.outputIndex)&&r.outputIndex>=0&&r.outputIndex<=65535,'Referencia inválida');return r;};
const key=r=>`${ref(r).txHash}#${r.outputIndex}`;
export const dataRef=r=>con(0,[ref(r).txHash,BigInt(r.outputIndex)]);
const fields=(d,n,i=0)=>{check(d?.alternative===i&&Array.isArray(d.fields)&&d.fields.length===n,'Constructor o aridad incorrectos');return d.fields;};
const option=d=>{if(d?.alternative===1){fields(d,0,1);return null;}return bytes(fields(d,1)[0],32);};
const some=x=>con(0,[x]);
const none=()=>con(1);
const opt=x=>x===null?none():some(x);
const parseRef=d=>{const [h,i]=fields(d,2);uint(i);check(i<=65535n,'Índice inválido');return ref({txHash:h,outputIndex:Number(i)});};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
// Codificación de las preimágenes Aiken usadas aquí (constructores no vacíos,
// listas no vacías, bytes <=64, enteros uint64). No es un codec CBOR general.
function head(m,n){n=uint(n);const b=BigInt(m*32);if(n<24n)return (b+n).toString(16).padStart(2,'0');for(const [i,len] of [[24,1],[25,2],[26,4],[27,8]])if(n<2n**BigInt(len*8))return (b+BigInt(i)).toString(16)+n.toString(16).padStart(len*2,'0');throw Error('Entero CBOR');}
export function hashPreimage(d){
 if(typeof d==='bigint')return head(0,d);
 if(typeof d==='string'){bytes(d,0,64);return head(2,BigInt(d.length/2))+d;}
 if(Array.isArray(d)){check(d.length>0,'Lista vacía fuera de preimagen');return '9f'+d.map(hashPreimage).join('')+'ff';}
 check(d?.alternative===0&&d.fields?.length>0,'Constructor fuera de preimagen');return 'd879'+hashPreimage(d.fields);
}
export function identities(blake){const h=d=>bytes(blake(Buffer.from(hashPreimage(d),'hex')),32);const named=(domain,id)=>h(con(0,[hex(domain),id]));return {h,
 agreement:(f,r)=>h(con(0,[hex('GRANTFLOW/AGREEMENT/IDENTITY/V1'),f,r])),
 agreementToken:id=>named('GRANTFLOW/AGREEMENT/STATE/V1',id),
 commitment:r=>named('GRANTFLOW/LINKED-COMMITMENT/V1',dataRef(r)),
 need:id=>named('GRANTFLOW/NEED/V1',id),receipt:id=>named('GRANTFLOW/ORDER-RECEIPT/V1',id),
 order:(ns,r)=>named('GRANTFLOW/ORDER/V1',con(0,[ns,r]))};}
// decodeData debe devolver Data Mesh sin pérdida (bigint, hex, arrays, con).
export function linkedContext(input,mesh){
 const {blueprintBytes,expectedBlueprintSha256,seed,opener,agreementHash}=input;
 check(Buffer.isBuffer(blueprintBytes)&&sha(blueprintBytes)===bytes(expectedBlueprintSha256,32),'Blueprint/hash incompatible');
 const b=JSON.parse(blueprintBytes.toString('utf8'));
 const mint=b.validators?.filter(v=>v.title==='project.project.mint'),spend=b.validators?.filter(v=>v.title==='project.project.spend');
 check(mint?.length===1&&spend?.length===1,'Validadores ausentes o duplicados');const [m]=mint,[s]=spend;
 const actions=b.definitions?.['grantflow/types/ProjectMintAction']?.anyOf;
 const variant=(title,index,count)=>actions?.filter(a=>a.title===title&&a.index===index&&a.fields?.length===count).length===1;
 check(b.preamble?.plutusVersion==='v3'&&m.compiledCode===s.compiledCode&&m.hash===s.hash&&[m,s].every(v=>v.parameters?.map(p=>p.title).join(',')==='seed,opener,agreement_hash')&&variant('RecordSettlement',3,1)&&variant('RegisterLinkedCommitment',6,1)&&variant('BurnLinkedCommitment',7,1),'ABI cooperativo incompatible');
 bytes(m.hash,28);bytes(m.compiledCode,1,100000);bytes(opener,28);bytes(agreementHash,32);
 const code=mesh.applyParamsToScript(m.compiledCode,[dataRef(seed),opener,agreementHash]);bytes(code,1,100000);
 const policy=bytes(mesh.resolveScriptHash(code,'V3'),28),script={code,version:'V3'};
 const x=mesh.serializePlutusScript(script,0),address=typeof x==='string'?x:x.address;
 check(address.startsWith('addr_test1')&&mesh.deserializeAddress(address).scriptHash===policy,'Dirección incorrecta');
 return {policy,script,address,agreementHash};
}
function value(u,coin,token){const a=u.output.amount;check(Array.isArray(a)&&a.length===(token?2:1)&&a.filter(x=>x.unit==='lovelace'&&x.quantity===String(coin)).length===1&&(!token||a.filter(x=>x.unit===token&&x.quantity==='1').length===1),'Valor/NFT incorrecto');}
function state(u,c,decode,n){ref(u?.input);check(u.output?.address===c.address&&!u.output.scriptRef&&!u.output.scriptHash,'Estado fuera del script');bytes(u.output.plutusData,1,16384);return fields(decode(u.output.plutusData),n);}
function bounded(a,n){check(Array.isArray(a)&&a.length<=n,'Cantidad de estados excedida');return a;}
export function readLinkedSnapshot(input,c,codec){
 const {decodeData,blake}=codec,I=identities(blake),seen=new Set();
 function read(u,n){const r=key(u.input);check(!seen.has(r),'UTxO repetido');seen.add(r);return state(u,c,decodeData,n);}
 function base(u,id){return {id,ref:key(u.input),projectPolicy:c.policy};}
 const f=read(input.root,5);check(f[0]===1n&&f[1]===c.agreementHash,'Raíz incorrecta');fields(f[2],0);uint(f[3]);positive(f[4]);value(input.root,f[4],c.policy+hex('PROJECT'));
 const detail={agreements:new Map(),commitments:new Map(),needs:new Map()};
 const snapshot={profile:'nominal-snapshot/v1',projectPolicy:c.policy,rootRef:key(input.root.input),phase:'Open',agreements:[],commitments:[],needs:[]};
 function put(role,u,d,s,token){check(!detail[role].has(s.id),'Identidad duplicada');value(u,role==='commitments'?s.balance+s.technicalDeposit:s.technicalDeposit,c.policy+token);detail[role].set(s.id,{u,d,s,token});snapshot[role].push(s);}
 for(const u of bounded(input.agreements,512)){
  const d=read(u,9),[version,policy,id,funder,reference,terms,cats,budget,deposit]=d;check(version===3n&&policy===c.policy&&id===I.agreement(bytes(funder,28),bytes(reference,1,64)),'Acuerdo incorrecto');bytes(terms,32);positive(deposit);
  const [limit,spent,cs,ns]=fields(budget,4);uint(limit);uint(spent);
  const categories=bounded(cs,16).map(x=>{const [id,limit,spent]=fields(x,3);return {id:bytes(id,1,32),limit:uint(limit),spent:uint(spent)};});
  check(Array.isArray(cats)&&cats.length===categories.length&&cats.every((x,i)=>x===categories[i].id),'Categorías divergentes');
  const needs=bounded(ns,32).map(x=>{const [id,categoryId,limit,spent]=fields(x,4);return {id:bytes(id,32),categoryId:bytes(categoryId,1,32),limit:uint(limit),spent:uint(spent)};});
  put('agreements',u,d,{...base(u,id),version:3,funder,totalLimit:limit,spent,categories,needs,technicalDeposit:deposit},I.agreementToken(id));
 }
 for(const u of bounded(input.commitments,512)){
  const d=read(u,11),[version,policy,id,rootRef,agreementId,funder,contributed,disbursed,refunded,balance,deposit]=d;
  check(version===1n&&policy===c.policy&&id===I.commitment(parseRef(rootRef)),'Compromiso incorrecto');bytes(agreementId,32);bytes(funder,28);[contributed,disbursed,refunded,balance,deposit].forEach(uint);uint(balance+deposit);
  put('commitments',u,d,{...base(u,id),version:1,agreementId,funder,contributed,disbursed,refunded,balance,technicalDeposit:deposit},id);
 }
 check(BigInt(snapshot.commitments.length)<=f[3],'Más compromisos que contador raíz');
 for(const u of bounded(input.needs,512)){
  const d=read(u,8),[policy,id,categoryId,approved,paid,recipient,evidence,deposit]=d;check(policy===c.policy,'Necesidad de otro proyecto');bytes(id,32);bytes(categoryId,1,32);bytes(recipient,28);bytes(evidence,32);[approved,paid,deposit].forEach(uint);
  put('needs',u,d,{...base(u,id),categoryId,approved,paid,technicalDeposit:deposit},I.need(id));
 }
 // También valida conservación, orden canónico, límites y relaciones cruzadas.
 const projection=projectNominal(snapshot);return {snapshot,projection,detail,seen};
}
export function prepareLinkedSettlement(input,mesh,codec){
 return composeLinkedSettlement(input,mesh,codec,linkedContext(input,mesh));
}
// Composición interna experimental: c debe derivarse del blueprint verificado,
// nunca de un snapshot ni de una propuesta externa. No autentica el ledger.
export function composeLinkedSettlement(input,mesh,codec,c){
 check([1,42].includes(input.networkMagic),'Sólo testnet experimental');
 const I=identities(codec.blake),{snapshot,detail,seen}=readLinkedSnapshot(input,c,codec);
 const {lines}=prepareNominalLines(snapshot,input.contextHash,input.solution);
 check(lines.length>0&&lines.length<=16,'Orden vacía o supera 16 líneas: no se divide');
 const byRef=m=>new Map([...m.values()].map(x=>[key(x.u.input),x]));const cs=byRef(detail.commitments),ns=byRef(detail.needs);
 const economic=lines.map(l=>{const a=cs.get(l.commitmentRef),n=ns.get(l.needRef),g=detail.agreements.get(a.s.agreementId);return {a,n,g,amount:positive(l.amount)};}).sort((x,y)=>cmp(x.a.s.id,y.a.s.id)||cmp(x.n.s.id,y.n.s.id));
 const anchor=economic[0].a.u.input,orderId=I.order(bytes(input.namespace,1,64),bytes(input.orderReference,1,64)),receipt=I.receipt(orderId);
 const content=I.h(con(0,[hex('GRANTFLOW/ORDER-CONTENT/LINKED/V1'),c.policy,c.agreementHash,hex('ADA'),orderId,economic.map(({a,n,g,amount})=>con(0,[g.s.id,con(0,[a.s.id,n.s.id,amount,a.s.funder,g.d[5],n.s.categoryId,n.d[5],n.d[6],n.s.approved])]))]));
 function fresh(u){const r=key(u.input);check(!seen.has(r),'Referencias solapadas');seen.add(r);}
 const pred=input.predecessor;fresh(pred);const pd=state(pred,c,codec.decodeData,4),[policy,node,oldHash,dep]=pd,[lo,hi]=fields(node,2).map(option);
 check(policy===c.policy&&(lo===null?option(oldHash)===null:option(oldHash)!==null)&&(!lo||lo<orderId)&&(!hi||orderId<hi),'Intervalo de orden incorrecto');positive(dep);const predToken=lo===null?hex('ORDERS'):I.receipt(lo);value(pred,dep,c.policy+predToken);
 const receiptDeposit=positive(input.receiptDeposit),payer=input.changeAddress;check(typeof payer==='string'&&payer.startsWith('addr_test1')&&mesh.deserializeAddress(payer).pubKeyHash,'Pagador inválido');
 for(const u of [input.funding,input.collateral]){fresh(u);check(u.output.address===payer&&!u.output.plutusData&&!u.output.dataHash&&!u.output.datumHash&&!u.output.scriptHash&&!u.output.scriptRef,'Fondeo/colateral no ordinario');const q=positive(BigInt(u.output.amount?.[0]?.quantity));value(u,q);if(u===input.funding)check(q>receiptDeposit,'Fondeo insuficiente');}
 const holder=input.referenceScript;fresh(holder);check(holder.output.scriptHash===c.policy&&holder.output.scriptRef===mesh.resolveScriptRef(c.script),'Referencia de script incorrecta');
 const source={reference:holder.input},parts=[mesh.spend.pubKey({utxo:input.funding}),mesh.collateral({utxo:input.collateral}),mesh.referenceInput({utxo:input.root})];
 const terms=con(0,[con(0,[input.namespace,input.orderReference]),dataRef(pred.input),receiptDeposit]);
 const batch=con(10,[terms,economic.map(({a,n,amount})=>con(0,[dataRef(a.u.input),dataRef(n.u.input),amount]))]),follow=con(3,[dataRef(anchor)]);
 const debits=new Map(),credits=new Map(),charges=new Map(),signers=new Set();
 const add=(m,x,q)=>m.set(x,(m.get(x)??0n)+q);
 for(const {a,n,g,amount} of economic){add(debits,a,amount);add(credits,n,amount);if(!charges.has(g))charges.set(g,new Map());add(charges.get(g),n,amount);signers.add(a.s.funder);}
 const expected={spends:[],outputs:[],signers:[...signers].sort(),mint:{[receipt]:1n},mintRedeemer:con(3,[dataRef(anchor)]),orderId,contentHash:content};
 function spend(u,d){expected.spends.push({ref:u.input,data:d});parts.push(mesh.spend.plutus({utxo:u,script:source,redeemer:{data:d}}));}
 function out(address,coin,token,d){const value={lovelace:coin,...(token?{[c.policy+token]:1n}:{})};expected.outputs.push({address,value,data:d});parts.push(mesh.output({address,value,datum:{type:'inline',data:d}}));}
 for(const [a,q] of debits){spend(a.u,key(a.u.input)===key(anchor)?batch:follow);const d=[...a.d];d[7]+=q;d[9]-=q;out(c.address,d[9]+d[10],a.token,con(0,d));}
 for(const [n,q] of credits){spend(n.u,follow);const d=[...n.d];d[4]+=q;out(c.address,d[7],n.token,con(0,d));const address=mesh.serializeAddressObj(mesh.pubKeyAddress(d[5]),0);check(address.startsWith('addr_test1')&&mesh.deserializeAddress(address).pubKeyHash===d[5],'Destinatario incorrecto');out(address,q,null,con(0,[hex('GRANTFLOW/PAYMENT/V1'),c.policy,dataRef(anchor),orderId,n.s.id]));}
 for(const [g,relations] of charges){spend(g.u,follow);const d=[...g.d],b=[...fields(d[7],4)],perCategory=new Map(),perNeed=new Map();let total=0n;for(const [n,q] of relations){total+=q;add(perCategory,n.s.categoryId,q);add(perNeed,n.s.id,q);}b[1]+=total;b[2]=b[2].map(x=>{const f=[...fields(x,3)];f[2]+=(perCategory.get(f[0])??0n);return con(0,f);});b[3]=b[3].map(x=>{const f=[...fields(x,4)];f[3]+=(perNeed.get(f[0])??0n);return con(0,f);});d[7]=con(0,b);out(c.address,d[8],g.token,con(0,d));}
 spend(pred,follow);out(c.address,dep,predToken,con(0,[c.policy,con(0,[opt(lo),some(orderId)]),oldHash,dep]));out(c.address,receiptDeposit,receipt,con(0,[c.policy,con(0,[some(orderId),opt(hi)]),some(content),receiptDeposit]));
 for(const keyHash of expected.signers)parts.push(mesh.guard.pubKey({keyHash}));
 parts.push(mesh.mint.plutus({script:source,policyId:c.policy,redeemer:{data:expected.mintRedeemer},assets:expected.mint}));
 return {parts,expected,policyId:c.policy,options:{payer:{changeAddress:payer,utxos:[input.funding]},topUpCollateral:false,knownUtxos:[input.root,...new Map(economic.flatMap(x=>[x.a.u,x.n.u,x.g.u]).map(u=>[key(u.input),u])).values(),pred,input.funding,input.collateral,holder]}};
}
