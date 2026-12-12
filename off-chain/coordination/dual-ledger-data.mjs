// F4A: representación Data canónica del modelo dual (no CBOR ni autenticación).
// Entrada de decodificación: Data normalizado Mesh (bigint, hex, listas, constructor).
// No usar con objetos ejecutables/Proxy. Ninguna consulta ni efecto de ledger.
import {requireValid as check} from '../allocation-engine/model.mjs';
import {MAX_U64, MAX_QUANTA, deriveRate} from './dual-arithmetic.mjs';
import {validWindow} from './dual-time.mjs';
import {validDualAgreement, MAX_CATEGORIES, MAX_NEEDS} from './dual-agreement.mjs';
import {validDualNeed} from './dual-valuation.mjs';
import {authorizationResidual} from './dual-authorization.mjs';

const con=(alternative,fields=[])=>({alternative,fields});
const rec=(...fields)=>con(0,fields);
const take=(o,keys)=>keys.map(k=>o[k]);
const object=(keys,values)=>Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
const hex=(s,min,max=min)=>typeof s==='string'&&s.length%2===0&&s.length>=2*min&&s.length<=2*max&&!/[^0-9a-f]/.test(s);
const uint=(n,max=MAX_U64)=>typeof n==='bigint'&&n>=0n&&n<=max;
const positive=(n,max=MAX_U64)=>uint(n,max)&&n>0n;
const own=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&d.enumerable&&'value' in d;};
function dense(a,max){
  check(Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length<=max&&Reflect.ownKeys(a).length===a.length+1,'lista Data inválida');
  for(let i=0;i<a.length;i++)check(own(a,String(i)),'lista Data no densa');
  return a;
}
function fields(d,n,alt=0){
  check(d!==null&&typeof d==='object'&&Object.getPrototypeOf(d)===Object.prototype&&Reflect.ownKeys(d).length===2&&own(d,'alternative')&&own(d,'fields')&&d.alternative===alt,'constructor Data inválido');
  const f=dense(d.fields,n);check(f.length===n,'aridad Data inválida');return f;
}
const windowKeys=['validFrom','validUntil'];
const win=w=>rec(...take(w,windowKeys));
function readWindow(d){const w=object(windowKeys,fields(d,2));check(validWindow(w),'ventana inválida');return w;}
function enumValue(d,values){
  check(d&&Number.isInteger(d.alternative)&&d.alternative>=0&&d.alternative<values.length,'alternativa inválida');
  fields(d,0,d.alternative);return values[d.alternative];
}
function readRef(d){const [txHash,i]=fields(d,2);check(hex(txHash,32)&&uint(i,65535n),'referencia fuera del perfil off-chain');return {txHash,outputIndex:Number(i)};}
const ref=r=>{check(r&&hex(r.txHash,32)&&Number.isInteger(r.outputIndex)&&r.outputIndex>=0&&r.outputIndex<=65535,'referencia inválida');return rec(r.txHash,BigInt(r.outputIndex));};
const commitmentKeys=['id','projectPolicy','agreementId','funder','contributed','disbursed','refunded','balance','technicalDeposit'];
export function decodeDualCommitment(d){
  const f=fields(d,10),c={...object(commitmentKeys,f),window:readWindow(f[9])};
  check(hex(c.id,32)&&hex(c.projectPolicy,28)&&hex(c.agreementId,32)&&hex(c.funder,28),'identidad compromiso inválida');
  check([c.contributed,c.disbursed,c.refunded,c.balance,c.technicalDeposit].every(n=>uint(n))&&c.contributed>0n&&c.technicalDeposit>0n&&c.contributed===c.disbursed+c.refunded+c.balance&&uint(c.balance+c.technicalDeposit),'conservación compromiso inválida');return c;
}
export function encodeDualCommitment(c){const d=rec(...take(c,commitmentKeys),win(c.window));decodeDualCommitment(d);return d;}
const agreementIdentity=['projectPolicy','agreementId','funder'];
const termsKeys=['version','evidenceHash','validFrom','validUntil'];
const categoryKeys=['category','limit','spent'];
const relationKeys=['obligationKey','category','limit','spent'];
export function decodeDualAgreementPosition(d){
  const [s,technicalDeposit]=fields(d,2),[i,t,b]=fields(s,3),[totalLimit,spent,cs,ns]=fields(b,4);
  const state={identity:object(agreementIdentity,fields(i,3)),terms:object(termsKeys,fields(t,4)),budget:{totalLimit,spent,categories:dense(cs,MAX_CATEGORIES).map(c=>object(categoryKeys,fields(c,3))),needs:dense(ns,MAX_NEEDS).map(n=>object(relationKeys,fields(n,4)))}};
  check(validDualAgreement(state)&&positive(technicalDeposit),'posición acuerdo inválida');return {state,technicalDeposit};
}
export function encodeDualAgreementPosition(a){
  const {identity:i,terms:t,budget:b}=a.state;
  check(validDualAgreement(a.state)&&positive(a.technicalDeposit),'posición acuerdo inválida');
  return rec(rec(rec(...take(i,agreementIdentity)),rec(...take(t,termsKeys)),rec(b.totalLimit,b.spent,b.categories.map(c=>rec(...take(c,categoryKeys))),b.needs.map(n=>rec(...take(n,relationKeys))))),a.technicalDeposit);
}
const needKeys=['projectPolicy','obligationKey','category','recipient','valuationAuthority'];
const valKeys=['version','amount','evidenceHash','validFrom','validUntil'];
const modes=['PARTIAL_ALLOWED','FULL_REQUIRED'];
export function decodeDualNeed(d){
  const [i,v,paid]=fields(d,3),f=fields(i,6);
  const state={identity:{...object(needKeys,f),mode:enumValue(f[5],modes)},valuation:object(valKeys,fields(v,5)),paid};
  check(validDualNeed(state),'necesidad inválida');return state;
}
export function encodeDualNeed(state){
  check(validDualNeed(state),'necesidad inválida');const {identity:i,valuation:v,paid}=state;
  return rec(rec(...take(i,needKeys),con(modes.indexOf(i.mode))),rec(...take(v,valKeys)),paid);
}
const authKeys=['projectPolicy','obligationKey','version','limit','evidenceHash'];
export function decodeDualAuthorizedNeed(d){
  const [n,technicalDeposit,a]=fields(d,3),f=fields(a,6),state=decodeDualNeed(n),authorization={...object(authKeys,f),window:readWindow(f[5])};
  const residual=authorizationResidual(state,authorization);
  check(residual!==null&&positive(technicalDeposit),'necesidad autorizada inválida');return {state,technicalDeposit,authorization};
}
export function encodeDualAuthorizedNeed(n){
  const a=n.authorization,d=rec(encodeDualNeed(n.state),n.technicalDeposit,rec(...take(a,authKeys),win(a.window)));decodeDualAuthorizedNeed(d);return d;
}
const phaseValues=['Open','Closing','Closed'];
const rootKeys=['projectPolicy','phase','version','agreementHash','liveCommitments','currency','Q','p','q','rateVersion','rateEvidence','orderAuthority','authorityEvidence','rulesEvidence','projectWindow','rateWindow','authorityWindow','rulesWindow','technicalDeposit'];
export function decodeDualProject(d){
  const f=fields(d,19),r=object(rootKeys,f);r.phase=enumValue(f[1],phaseValues);
  for(const k of rootKeys.slice(14,18))r[k]=readWindow(r[k]);
  check(hex(r.projectPolicy,28)&&hex(r.agreementHash,32)&&hex(r.orderAuthority,28)&&[r.rateEvidence,r.authorityEvidence,r.rulesEvidence].every(s=>hex(s,32)),'identidad raíz inválida');
  check(hex(r.currency,3)&&/^[A-Z]{3}$/.test(Buffer.from(r.currency,'hex').toString('ascii')),'moneda inválida');
  check(positive(r.version)&&positive(r.rateVersion)&&uint(r.liveCommitments)&&positive(r.technicalDeposit)&&deriveRate(r.Q,r.p,r.q)!==null,'raíz fuera del dominio');return r;
}
export function encodeDualProject(r){
  const f=take(r,rootKeys);f[1]=con(phaseValues.indexOf(r.phase));for(let i=14;i<18;i++)f[i]=win(f[i]);const d=rec(...f);decodeDualProject(d);return d;
}
const optional=(d,read)=>{if(d?.alternative===1){fields(d,0,1);return null;}return read(fields(d,1)[0]);};
const option=(x,write)=>x===null?con(1):rec(write(x));
const id=x=>{check(hex(x,32),'clave de registro inválida');return x;};
function receipt(d){const [contentHash,nominalTotal,recognizedTotal]=fields(d,3);check(hex(contentHash,32)&&positive(nominalTotal,MAX_QUANTA)&&positive(recognizedTotal,MAX_QUANTA),'recibo inválido');return {contentHash,nominalTotal,recognizedTotal};}
export function decodeDualOrderNode(d){
  const [projectPolicy,node,raw,technicalDeposit,depositOwner]=fields(d,5),[lo,hi]=fields(node,2),key=optional(lo,id),nextKey=optional(hi,id),content=optional(raw,receipt);
  check(hex(projectPolicy,28)&&hex(depositOwner,28)&&positive(technicalDeposit)&&(key===null)===(content===null)&&(key===null||nextKey===null||key<nextKey),'nodo registro inválido');
  return {projectPolicy,key,nextKey,receipt:content,technicalDeposit,depositOwner};
}
export function encodeDualOrderNode(n){
  const d=rec(n.projectPolicy,rec(option(n.key,id),option(n.nextKey,id)),option(n.receipt,r=>rec(r.contentHash,r.nominalTotal,r.recognizedTotal)),n.technicalDeposit,n.depositOwner);decodeDualOrderNode(d);return d;
}
export function decodeDualFinancialDatum(d){
  switch(d?.alternative){
    case 0:{const [seed,c]=fields(d,2);return {kind:'commitment',seed:readRef(seed),commitment:decodeDualCommitment(c)};}
    case 1:return {kind:'agreement',agreement:decodeDualAgreementPosition(fields(d,1,1)[0])};
    case 2:return {kind:'need',need:decodeDualAuthorizedNeed(fields(d,1,2)[0])};
    default:check(false,'datum financiero desconocido');
  }
}
export function encodeDualFinancialDatum(x){
  switch(x.kind){
    case 'commitment':return con(0,[ref(x.seed),encodeDualCommitment(x.commitment)]);
    case 'agreement':return con(1,[encodeDualAgreementPosition(x.agreement)]);
    case 'need':return con(2,[encodeDualAuthorizedNeed(x.need)]);
    default:check(false,'datum financiero desconocido');
  }
}
// No deriva quanta ni prueba cobertura, autorización o límites del lote.
const lineKeys=['commitmentId','agreementId','agreementVersion','needId','valuationVersion','recipient','lovelace','quanta'];
export function decodeDualLine(d){
  const l=object(lineKeys,fields(d,8));
  check([l.commitmentId,l.agreementId,l.needId].every(x=>hex(x,32))&&hex(l.recipient,28),'identidad línea inválida');
  check(positive(l.agreementVersion)&&positive(l.valuationVersion)&&positive(l.lovelace)&&positive(l.quanta,MAX_QUANTA),'importe o versión línea inválidos');
  return l;
}
export function encodeDualLine(l){const d=rec(...take(l,lineKeys));decodeDualLine(d);return d;}
