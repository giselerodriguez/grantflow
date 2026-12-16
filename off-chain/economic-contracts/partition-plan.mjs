// Candidato CORE-12A: manifiesto explícito, no autorización ni reserva.
import {createHash} from 'node:crypto';
export const PARTITION_PREFIX='part-v2:';
export const PARTITION_LIMITS=Object.freeze({lines:256,children:256,childLines:16});
const U64=(1n<<64n)-1n,U256=(1n<<256n)-1n;
const header=['profile','scopeId','projectId','unitId','assetId','at','validUntil','rateVersion','rateEvidenceId'];
const fields=['commitmentId','needId','recipientId','amount','recognizedQuanta','commitmentVersion','agreementVersion','agreementEvidenceId','valuationVersion','valuationEvidenceId','authorizationVersion','authorizationEvidenceId'];
const integers=new Set(['amount','recognizedQuanta','commitmentVersion','agreementVersion','valuationVersion','authorizationVersion']);
const id=x=>typeof x==='string'&&x.length>=1&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const dec=(x,max,min=0n)=>typeof x==='string'&&x.length<=78&&!/[^0-9]/.test(x)&&/^(0|[1-9][0-9]*)$/.test(x)&&BigInt(x)>=min&&BigInt(x)<=max;
const shape=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&'value'in d;});
const dense=(a,n)=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length<=n&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable&&'value'in d);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const pairCmp=(a,b)=>cmp(a.commitmentId,b.commitmentId)||cmp(a.needId,b.needId);
const fail=()=>{throw new TypeError('partition_manifest');};
export const reservedPartitionId=x=>typeof x==='string'&&x.startsWith(PARTITION_PREFIX);
// Wire común textual. El orden de campos es fijo y los separadores no son admitidos en identidades.
// El manifiesto contiene las líneas originales una vez; cada índice pertenece a un único hijo.
export function inspectPartitionPlan(m){
 if(!shape(m,[...header,'atomicity','lines'])||m.profile!=='dual-adaptive/v2'||m.atomicity!=='Partitionable'||!['scopeId','projectId','unitId','assetId','rateEvidenceId'].every(k=>id(m[k]))||!['at','validUntil','rateVersion'].every(k=>dec(m[k],U64,k==='rateVersion'?1n:0n))||BigInt(m.at)>=BigInt(m.validUntil)||!dense(m.lines,PARTITION_LIMITS.lines)||m.lines.length<2)fail();
 const children=[],commitmentBase=new Map(),needGroup=new Map(),rows=[];let previous=null;
 for(const x of m.lines){
  if(!shape(x,['partition','line'])||!dec(x.partition,255n)||!shape(x.line,fields))fail();
  const l=x.line;for(const k of fields){if(integers.has(k)?!dec(l[k],k==='amount'?U64:U256,1n):!id(l[k]))fail();}
  if(previous&&pairCmp(previous,l)>=0)fail();previous=l;
  const i=Number(x.partition);if(i>children.length)fail();if(i===children.length)children.push([]);
  const c=children[i];if(c.length>=PARTITION_LIMITS.childLines)fail();
  // Una necesidad completa permanece en un hijo. Un compromiso puede compartirse,
  // pero todas sus líneas deben vincular la misma versión inicial consentida.
  if(needGroup.has(l.needId)&&needGroup.get(l.needId)!==i)fail();needGroup.set(l.needId,i);
  if(commitmentBase.has(l.commitmentId)&&commitmentBase.get(l.commitmentId)!==l.commitmentVersion)fail();commitmentBase.set(l.commitmentId,l.commitmentVersion);
  c.push(Object.fromEntries(fields.map(k=>[k,l[k]])));rows.push([x.partition,...fields.map(k=>l[k])].join('|'));
 }
 if(children.length<2||children.length>PARTITION_LIMITS.children)fail();
 const material=['grantflow/partition-plan/v2',...header.map(k=>m[k]),m.atomicity].join('|')+'\n'+rows.join('\n');
 const planId=PARTITION_PREFIX+createHash('sha256').update(material,'utf8').digest('hex');
 return {planId,children:children.map((lines,i)=>({index:i,orderId:`${planId}:${i}`,lines})),total:m.lines.reduce((s,x)=>s+BigInt(x.line.amount),0n),recognizedTotal:m.lines.reduce((s,x)=>s+BigInt(x.line.recognizedQuanta),0n)};
}
// La aplicación suministra la propuesta original y una asignación explícita por par.
// No crea automáticamente particiones de una orden Atomic.
export function createPartitionPlan(metadata,originalLines,groups){
 if(!shape(metadata,header)||!dense(originalLines,PARTITION_LIMITS.lines)||!dense(groups,PARTITION_LIMITS.children)||groups.length<2)fail();
 const lineMap=new Map(),key=l=>JSON.stringify([l.commitmentId,l.needId]);
 for(const l of originalLines){if(!shape(l,fields))fail();const k=key(l);if(lineMap.has(k))fail();lineMap.set(k,l);}
 const mapped=new Map();for(let i=0;i<groups.length;i++){if(!dense(groups[i],PARTITION_LIMITS.childLines)||!groups[i].length)fail();for(const p of groups[i]){if(!shape(p,['commitmentId','needId'])||!id(p.commitmentId)||!id(p.needId)||!lineMap.has(key(p))||mapped.has(key(p)))fail();mapped.set(key(p),i);}}
 if(mapped.size!==lineMap.size)fail();
 // Canonizar números de grupos por primera línea (no por orden de entrada de grupos).
 const renumber=new Map();const lines=[...originalLines].sort(pairCmp).map(l=>{const i=mapped.get(key(l));if(!renumber.has(i))renumber.set(i,renumber.size);return {partition:String(renumber.get(i)),line:Object.fromEntries(fields.map(k=>[k,typeof l[k]==='bigint'?l[k].toString():l[k]]))};});
 const m={...metadata,atomicity:'Partitionable',lines};inspectPartitionPlan(m);return m;
}
export function referencePartitionOrder(m,index,expectedSnapshotId){
 if(!Number.isInteger(index)||index<0||!id(expectedSnapshotId))fail();const p=inspectPartitionPlan(m),c=p.children[index];if(!c)fail();
 return {scenarioId:m.scopeId,projectId:m.projectId,unitId:m.unitId,mode:'Hypothetical',expectedSnapshotId,at:BigInt(m.at),orderId:c.orderId,atomicity:'Atomic',lines:c.lines.map(l=>Object.fromEntries(fields.map(k=>[k,integers.has(k)?BigInt(l[k]):l[k]]))),rateVersion:BigInt(m.rateVersion),rateEvidenceId:m.rateEvidenceId,validUntil:BigInt(m.validUntil)};
}
