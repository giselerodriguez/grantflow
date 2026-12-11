import { blake2b } from '@noble/hashes/blake2b';
import {check,hex,decode,canonical,cdata as scalar} from './preprod-cofunding-audit.mjs';
import {makePlan} from './preprod-saturation-plan.mjs';
const deposit=5000000n;
const con=(fields,alternative=0)=>({alternative,fields});
const ref=u=>({txHash:u.tx_hash,outputIndex:u.output_index});
const has=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
const coin=u=>BigInt(u.amount.find(x=>x.unit==='lovelace').quantity);
const hash=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const flat=r=>con([r.txHash,r.outputIndex]);
const fields=u=>decode(u.inline_datum,true).value;
const convert=x=>Buffer.isBuffer(x)?x.toString('hex'):Array.isArray(x)?x.map(convert):x&&typeof x==='object'?con(x.value.map(convert),Number(x.tag-121n)):x;
const data=x=>Array.isArray(x)?x.map(data):x&&typeof x==='object'?{tag:121n+BigInt(x.alternative),value:x.fields.map(data)}:scalar(x);
const sameData=(x,y)=>canonical(x)===canonical(data(y));
const cb=x=>{const n=x.length/2;check(Number.isInteger(n)&&n<256,'Bytes inválidos');return (n<24?(64+n).toString(16):'58'+n.toString(16).padStart(2,'0'))+x;};
const ci=x=>{check(x>=0n&&x<=0xffffffffn,'Entero fuera de rango');return x<24n?x.toString(16).padStart(2,'0'):x<=255n?'18'+x.toString(16).padStart(2,'0'):x<=65535n?'19'+x.toString(16).padStart(4,'0'):'1a'+x.toString(16).padStart(8,'0');};
const cc=(...xs)=>'d8799f'+xs.join('')+'ff';
const some=x=>con([x]);
const addressBytes=a=>{const abc='qpzry9x8gf2tvdw0s3jn54khce6mua7l';check(a.startsWith('addr_test1'),'Dirección inválida');let acc=0,bits=0;const out=[];for(const ch of a.slice(10,-6)){const x=abc.indexOf(ch);check(x>=0,'Bech32 inválido');acc=(acc<<5)|x;bits+=5;if(bits>=8){bits-=8;out.push((acc>>bits)&255);}}check(bits<5&&(acc&((1<<bits)-1))===0,'Padding inválido');return Buffer.from(out);};
export function defineCase(baseline,plan,name){
 check(JSON.stringify(makePlan(baseline))===JSON.stringify(plan),'Plan distinto de base fijada');
 const c=plan.cases.find(x=>x.name===name);check(c,'Caso no planificado');
 const s=baseline.after,d=baseline.definition,{policyId,agreementHash,address,scriptAddress,paymentAddress,opener,namespace,recipient}=d;
 const find=(set,r)=>{const a=set.filter(u=>has(u,r));check(a.length===1,'UTxO ausente o duplicado');return a[0];};
 const read=(x)=>{const u=find(s.project,x.ref),f=fields(u).map(convert);check(f[0]===policyId&&f[1]===x.id,'Identidad de estado distinta');return {...x,u,f};};
 const cs=c.commitments.map(k=>read(plan.commitments.find(x=>x.label===k))),ns=c.needs.map(k=>read(plan.needs.find(x=>x.name===k)));
 const ordered=c.lines.map(x=>({c:cs.find(y=>y.id===x.commitment),n:ns.find(y=>y.id===x.need),amount:BigInt(x.lovelace)}));
 const economic=ordered.map(x=>[x.c.id,x.n.id,x.amount,x.c.f[2],x.c.f[3],x.c.f[4],x.n.f[5],x.n.f[6],x.n.f[3]]);
 check(ordered.every(x=>x.c.f[4]===x.n.f[2]&&x.n.f[5]===recipient),'Categoría o beneficiario incompatible');
 const contentCbor=cc(cb(hex('GRANTFLOW/ORDER-CONTENT/V1')),cb(policyId),cb(agreementHash),cb(hex('ADA')),cb(plan.order.id),'9f'+economic.map(e=>cc(...e.map(x=>typeof x==='bigint'?ci(x):cb(x)))).join('')+'ff');
 const contentHash=hash(Buffer.from(contentCbor,'hex'));
 const pred=find(s.project,plan.order.predecessor),pf=fields(pred).map(convert),anchor=ref(ordered[0].c.u),predecessor=ref(pred);
 const token=u=>{const a=u.amount.filter(x=>x.unit!== 'lovelace');check(a.length===1&&a[0].unit.startsWith(policyId)&&a[0].quantity==='1','NFT incorrecto');return a[0].unit.slice(policyId.length);};
 const states=[],payments=[];
 for(const x of cs){const f=[...x.f],debit=ordered.filter(y=>y.c===x).reduce((a,y)=>a+y.amount,0n);check(debit>0n&&debit<=f[8]&&coin(x.u)===f[8]+f[9]&&f[9]===deposit,'Saldo de compromiso inválido');f[6]+=debit;f[8]-=debit;states.push({name:token(x.u),value:f[8]+deposit,datum:con(f)});}
 for(const x of ns){const f=[...x.f],amount=ordered.filter(y=>y.n===x).reduce((a,y)=>a+y.amount,0n);check(amount>0n&&f[4]+amount<=f[3]&&coin(x.u)===deposit&&f[7]===deposit,'Necesidad inválida');f[4]+=amount;states.push({name:token(x.u),value:deposit,datum:con(f)});payments.push({value:amount,datum:con([hex('GRANTFLOW/PAYMENT/V1'),policyId,flat(anchor),plan.order.id,x.id])});}
 check(pf[0]===policyId&&pf[3]===deposit&&coin(pred)===deposit,'Predecesor incompatible');
 states.push({name:token(pred),value:deposit,datum:con([policyId,con([pf[1].fields[0],some(plan.order.id)]),pf[2],deposit])},{name:plan.order.receiptName,value:deposit,datum:con([policyId,con([some(plan.order.id),pf[1].fields[1]]),some(contentHash),deposit])});
 const terms=con([con([namespace,hex(plan.order.name)]),flat(predecessor),deposit]),lines=ordered.map(x=>con([flat(ref(x.c.u)),flat(ref(x.n.u)),x.amount]));
 const participants=[...cs.map(x=>ref(x.u)),...ns.map(x=>ref(x.u)),predecessor];
 const signers=[...new Set([...cs.map(x=>x.owner),opener])].sort();
 const inputValue=[...cs.map(x=>coin(x.u)),...ns.map(x=>coin(x.u)),coin(pred)].reduce((a,x)=>a+x,0n),fundingValue=coin(find(s.wallet,plan.funding));
 check(signers.length===c.requiredSignerCount&&participants.length+1===c.redeemersExpected&&payments.reduce((a,x)=>a+x.value,0n)===BigInt(c.paymentLovelace)&&states.reduce((a,x)=>a+x.value,0n)+BigInt(c.paymentLovelace)===inputValue+deposit,'Conservación o cardinalidad incorrecta');
 return {name,policyId,address,scriptAddress,paymentAddress,root:plan.root,reference:plan.reference,funding:plan.funding,collateral:plan.collateral,anchor,predecessor,participants,signers,contentCbor,contentHash,receiptName:plan.order.receiptName,batch:con([terms,lines],2),follow:con([flat(anchor)],3),states,payments,inputValue,fundingValue,redeemersExpected:c.redeemersExpected};
}
const isRef=(a,r)=>Array.isArray(a)&&a.length===2&&a[0].toString('hex')===r.txHash&&a[1]===BigInt(r.outputIndex);
const checkRefs=(a,rs)=>check(a?.length===rs.length&&rs.every(r=>a.filter(x=>isRef(x,r)).length===1),'Referencias distintas');
function asset(m,p,n){check(m instanceof Map&&m.size===1,'Política inesperada');const [[k,v]]=m;check(k.toString('hex')===p&&v instanceof Map&&v.size===1,'Activos inesperados');const [[a,q]]=v;check(a.toString('hex')===n&&q===1n,'NFT distinto');}
function datum(o,d){const x=o.get(2n);check(x?.[0]===1n&&x[1]?.tag===24n&&sameData(decode(x[1].value.toString('hex'),true),d),'Datum distinto');}
function pure(o,a,v){const [ad,cv]=o instanceof Map?[o.get(0n),o.get(1n)]:o;check(ad.equals(a)&&cv===v&&(o instanceof Map?o.size===2:o.length===2),'Salida ADA distinta');}
export function audit(tx,d,p,fee,txHash){
 const t=decode(tx),b=t.body,w=t.witness,ins=b.get(0n);check(hash(t.bodyBytes)===txHash&&[...b.keys()].every(k=>[0n,1n,2n,9n,11n,13n,14n,15n,16n,17n,18n].includes(k))&&(!b.has(15n)||b.get(15n)===0n),'Cuerpo distinto');
 check(Buffer.isBuffer(b.get(11n))&&b.get(11n).length===32,'Script-data hash ausente');checkRefs(ins,[...d.participants,d.funding]);checkRefs(b.get(18n),[d.root,d.reference]);checkRefs(b.get(13n),[d.collateral]);
 check(canonical(b.get(14n).map(x=>x.toString('hex')).sort())===canonical(d.signers),'Firmantes distintos');asset(b.get(9n),d.policyId,d.receiptName);
 check(b.get(2n)===fee&&fee>0n,'Fee distinto');const outs=b.get(1n);check(outs.length===d.states.length+d.payments.length+1,'Salidas distintas');
 for(const [i,s] of d.states.entries()){const o=outs[i];check(o instanceof Map&&o.size===3&&o.get(0n).equals(addressBytes(d.scriptAddress))&&Array.isArray(o.get(1n))&&o.get(1n)[0]===s.value,'Estado distinto');asset(o.get(1n)[1],d.policyId,s.name);datum(o,s.datum);}
 for(const [i,s] of d.payments.entries()){const o=outs[d.states.length+i];check(o instanceof Map&&o.size===3&&o.get(0n).equals(addressBytes(d.paymentAddress))&&o.get(1n)===s.value,'Pago distinto');datum(o,s.datum);}
 const change=d.fundingValue-deposit-fee;check(change>0n,'Cambio insuficiente');pure(outs.at(-1),addressBytes(d.address),change);
 const total=(fee*BigInt(p.collateral_percent)+99n)/100n;check(b.get(17n)===total&&total<10000000n,'Colateral distinto');pure(b.get(16n),addressBytes(d.address),10000000n-total);
 check(w.size===1&&w.has(5n),'Witness inesperado');const rs=w.get(5n),indices=d.participants.map(r=>ins.findIndex(x=>isRef(x,r))),anchor=ins.findIndex(x=>isRef(x,d.anchor));check(rs instanceof Map&&rs.size===d.redeemersExpected,'Redeemers distintos');
 let mem=0n,steps=0n;const budgets={};for(const [[purpose,index],[rd,[m,c]]] of rs){const label=purpose===0n&&indices.includes(Number(index))?`SPEND:${index}`:purpose===1n&&index===0n?'MINT:0':null;check(label&&!budgets[label]&&m>0n&&c>0n&&sameData(rd,purpose===0n&&Number(index)===anchor?d.batch:d.follow),'Redeemer distinto');budgets[label]={mem:String(m),steps:String(c)};mem+=m;steps+=c;}
 const estimatedSignedBytes=t.bytes+5+101*d.signers.length;check(mem<=BigInt(p.max_tx_ex_mem)&&steps<=BigInt(p.max_tx_ex_steps)&&estimatedSignedBytes<=Number(p.max_tx_size),'Presupuesto excedido');
 check(String(p.price_mem)==='0.0577'&&String(p.price_step)==='0.0000721','Precios distintos');const execution=(mem*577000n+steps*721n+9999999n)/10000000n,reference=11225n*BigInt(p.min_fee_ref_script_cost_per_byte),base=BigInt(p.min_fee_b)+BigInt(p.min_fee_a)*BigInt(estimatedSignedBytes);check(fee===base+execution+reference,'Comisión distinta');
 return {unsignedBytes:t.bytes,estimatedSignedBytes,change:String(change),collateralTotal:String(total),exUnits:{mem:String(mem),steps:String(steps)},budgets,feeBreakdown:{base:String(base),execution:String(execution),reference:String(reference)}};
}
