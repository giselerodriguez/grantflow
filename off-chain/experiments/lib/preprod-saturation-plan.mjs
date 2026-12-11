import {check, decode, hex} from './preprod-cofunding-audit.mjs';
import {vectors} from './preprod-second-need-audit.mjs';
import {plan as registeredNames} from './preprod-saturation-need-plan.mjs';
import {blake2b} from '@noble/hashes/blake2b';

// Plan fijo, sin conexión a red, firma ni modificación del estado.
export const baselineName='preprod-saturation-need-10-submit-2026-12-11T20-42-59-289Z.json';
export const baselineSha='ec9007b6b8988612f7ee1b647a17897dbe1c5cade09ce4ba7e2ace596c61ed75';
const policy='98ea65bfb96b22cad769975767cbe2426d93da243577322c3bec34bc';
const namespace=hex('GRANTFLOW-PREPROD');
const amount=2000000n;
const ref=u=>({txHash:u.tx_hash,outputIndex:u.output_index});
const has=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
const coin=u=>BigInt(u.amount.find(a=>a.unit==='lovelace').quantity);
const key=x=>x.toString('hex');
const cb=h=>{const n=h.length/2;check(Number.isInteger(n)&&n<256,'Bytes inválidos');return (n<24?(64+n).toString(16):'58'+n.toString(16).padStart(2,'0'))+h;};
const con=(...fields)=>'d8799f'+fields.join('')+'ff';
const hash=cbor=>Buffer.from(blake2b(Buffer.from(cbor,'hex'),{dkLen:32})).toString('hex');
const opt=x=>{check((x.tag===121n&&x.value.length===1&&Buffer.isBuffer(x.value[0]))||(x.tag===122n&&x.value.length===0),'Option inválida');return x.tag===121n?key(x.value[0]):null;};
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const specs=[[1,1,[1]],[4,4,[16]],[5,5,[10,11,12]],[1,6,[6]],[1,7,[7]],[1,8,[8]],[1,9,[9]],[1,10,[10]],[4,5,[5,8,10,12,14,16]],[5,6,[6,7,8,10]],[3,6,[6,9,12]]];
const extra=[[1,11,11],[4,5,15],[5,6,9],[5,6,11],[6,6,6],[6,7,7],[7,7,7],[7,11,11]];
export function matrixFor(c,n,l,mode='balanced'){
 check([c,n,l].every(Number.isInteger)&&c>=1&&c<=7&&n>=1&&n<=11&&l>=Math.max(c,n)&&l<=Math.min(c*n,16)&&['balanced','row','column'].includes(mode),'Dimensiones o modo inválidos');
 const m=Array.from({length:c},()=>Array(n).fill(0));
 for(let k=0;k<Math.max(c,n);k++)m[k%c][k%n]=2;
 for(let used=Math.max(c,n);used<l;used++){
  const rows=m.map(r=>r.filter(Boolean).length),cols=Array.from({length:n},(_,j)=>m.filter(r=>r[j]).length),edges=[];
  for(let i=0;i<c;i++)for(let j=0;j<n;j++)if(!m[i][j])edges.push([i,j]);
  const compare=mode==='row'?((a,b)=>a[0]-b[0]||a[1]-b[1]):mode==='column'?((a,b)=>a[1]-b[1]||a[0]-b[0]):((a,b)=>rows[a[0]]+cols[a[1]]-rows[b[0]]-cols[b[1]]||rows[a[0]]-rows[b[0]]||cols[a[1]]-cols[b[1]]||a[0]-b[0]||a[1]-b[1]);
  edges.sort(compare);const [i,j]=edges[0];m[i][j]=2;
 }
 return m;
}
const cases=()=>[...specs.flatMap(([c,n,ls])=>ls.map(l=>({c,n,l,mode:'balanced',group:'012D-R2'}))),...['row','column'].flatMap(mode=>[10,11,12].map(l=>({c:5,n:5,l,mode,group:'012D-R2'}))),...extra.map(([c,n,l])=>({c,n,l,mode:'balanced',group:'preprod-extension'}))];
export function makePlan(e){
 check(e.experiment==='GF-PREPROD-P9-B-10-B'&&e.network==='preprod'&&e.networkMagic===1&&e.policyId===policy&&e.status==='observed_and_checked'&&e.signed===true&&e.submitted===true&&e.submissionObserved===true&&Object.keys(e.checks).length===8&&Object.values(e.checks).every(x=>x===true),'Base no conciliada');
 const s=e.after,d=e.definition;check(Object.keys(s).length===9&&s.project.length===38&&Object.values(s).flat().length===58,'Cardinalidad distinta');
 const token=name=>{const us=s.project.filter(u=>u.amount.some(a=>a.unit===policy+name&&a.quantity==='1'));check(us.length===1,'NFT no único');return us[0];};
 const datums=new Map(s.project.map(u=>[u,decode(u.inline_datum,true).value]));
 const datum=u=>datums.get(u);
 const root=token(hex('PROJECT'));check(datum(root)[3]===7n,'Contador de compromisos distinto');
 const ownerKeys=['wallet','funderWallet','C','D','E','F','G'].map(k=>addressKey(s[k][0].address));
 check(new Set(ownerKeys).size===7,'Financiadores duplicados');
 const byOwner=new Map(s.project.filter(u=>datum(u).length===10).map(u=>[key(datum(u)[2]),u]));
 const commitments=[2,3,4,5,6,1,0].map(i=>{const u=byOwner.get(ownerKeys[i]);check(u,'Compromiso ausente');const f=datum(u);check(f[5]===f[6]+f[7]+f[8]&&coin(u)===f[8]+f[9],'Compromiso inválido');return {label:'ABCDEFG'[i],id:key(f[1]),owner:key(f[2]),available:String(f[8]),ref:ref(u)};});
 const needs=[...registeredNames,'EQUIPMENT-003'].map(name=>{const v=vectors(namespace,name),u=token(v.need.hash),f=datum(u);check(f.length===8&&key(f[1])===v.obligation.hash&&f[3]>f[4]&&key(f[5])===d.recipient&&coin(u)===f[7],'Necesidad inválida');return {name,id:v.obligation.hash,pending:String(f[3]-f[4]),ref:ref(u)};});
 check(commitments.reduce((a,x)=>a+BigInt(x.available),0n)===216000000n&&needs.reduce((a,x)=>a+BigInt(x.pending),0n)===106000000n,'Saldo o demanda distinta');
 const orderName='ORDER-SAT-P9C',orderId=hash(con(cb(hex('GRANTFLOW/ORDER/V1')),con(cb(namespace),cb(hex(orderName))))),receiptName=hash(con(cb(hex('GRANTFLOW/ORDER-RECEIPT/V1')),cb(orderId)));
 check(!s.project.some(u=>u.amount.some(a=>a.unit===policy+receiptName)),'Orden ya registrada');
 const orderNodes=s.project.filter(u=>{const f=datum(u);return f.length===4&&f[1]?.tag===121n;});
 check(orderNodes.length===3&&orderNodes.includes(token(hex('ORDERS'))),'Registro de órdenes incompleto');
 const preds=orderNodes.filter(u=>{const [l,r]=datum(u)[1].value;const a=opt(l),b=opt(r);return (a===null||a<orderId)&&(b===null||orderId<b);});check(preds.length===1,'Intervalo de orden no único');
 const funding=s.wallet.find(u=>has(u,e.roles.change)),collateral=s.wallet.find(u=>has(u,d.collateral)),reference=s.wallet.find(u=>has(u,d.reference));check(funding&&collateral&&reference&&coin(funding)===145183499n&&coin(collateral)===10000000n&&reference.reference_script_hash===policy,'Infraestructura distinta');
 const planned=cases().map(({c,n,l,mode,group})=>{const cs=commitments.slice(0,c),ns=needs.slice(0,n),matrix=matrixFor(c,n,l,mode),rows=matrix.map(sum),cols=Array.from({length:n},(_,j)=>sum(matrix.map(r=>r[j])));check(matrix.flat().filter(Boolean).length===l&&rows.every((x,i)=>x>0&&BigInt(x)*1000000n<=BigInt(cs[i].available))&&cols.every((x,j)=>x>0&&BigInt(x)*1000000n<=BigInt(ns[j].pending)),'Matriz financieramente inviable');
  const lines=cs.flatMap((x,i)=>ns.flatMap((y,j)=>matrix[i][j]?[{commitment:x.id,need:y.id,lovelace:String(amount)}]:[])).sort((a,b)=>a.commitment.localeCompare(b.commitment)||a.need.localeCompare(b.need));
  return {name:`C${c}-N${n}-L${l}${mode==='balanced'?'':'-'+mode}`,c,n,l,mode,group,commitments:cs.map(x=>x.label),needs:ns.map(x=>x.name),matrixAda:matrix,lines,redeemersExpected:c+n+2,requiredSignerCount:new Set([...cs.map(x=>x.owner),d.opener]).size,paymentLovelace:String(BigInt(l)*amount)};
 });check(planned.length===37&&new Set(planned.map(x=>x.name)).size===37,'Plan incompleto');
 return {experiment:'GF-PREPROD-P9-C-PLAN',status:'planned_offline',baselineName,baselineSha,network:'preprod',policyId:policy,amountPerLine:String(amount),signed:false,submitted:false,root:ref(root),funding:ref(funding),collateral:ref(collateral),reference:ref(reference),order:{name:orderName,id:orderId,receiptName,predecessor:ref(preds[0])},commitments,needs,cases:planned};
}
// Extraer la credencial de pago de la dirección base de testnet, sin claves privadas.
function addressKey(a){check(a.startsWith('addr_test1'),'Dirección fuera de testnet');const alphabet='qpzry9x8gf2tvdw0s3jn54khce6mua7l';let bits=0,acc=0;const out=[];for(const ch of a.slice(a.lastIndexOf('1')+1,-6)){const x=alphabet.indexOf(ch);check(x>=0,'Dirección inválida');acc=(acc<<5)|x;bits+=5;if(bits>=8){bits-=8;out.push((acc>>bits)&255);}}check(out.length===57&&(out[0]&15)===0,'Dirección base testnet inválida');return Buffer.from(out.slice(1,29)).toString('hex');}
