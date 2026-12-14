// GF-CORE-06: laboratorio nominal hipotético, sin almacenamiento ni capacidades efectivas.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {VERSIONS,openHypotheticalProject,applyProjectOperation,inspectProject,
  prepareProjectAllocation,prepareProjectRevision,prepareProjectClosing} from './project-workflow.mjs';

export const SCENARIO_API_VERSION='hypothetical-scenario-lab/v1';
export const SCENARIO_LIMITS=Object.freeze({operations:2048,bytes:16*1024*1024,depth:48,nodes:1_000_000});
const L=SCENARIO_LIMITS, MAX=(1n<<256n)-1n, MAX_AGG=(1n<<1024n)-1n;
const sha=x=>createHash('sha256').update(x).digest('hex');
const id=x=>typeof x==='string'&&x.length>=1&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const hash=x=>typeof x==='string'&&x.length===64&&!/[^0-9a-f]/.test(x);
const shape=(x,keys)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&'value'in d;});
const reject=reason=>({status:'Rejected',reason,effectiveAuthorization:false});
class Invalid extends Error {}
const bad=reason=>{throw new Invalid(reason);};
const guard=fn=>{try{return fn();}catch(e){if(e instanceof Invalid)return reject(e.message);throw e;}};
// Canonical JSON propio de este formato; BigInt es un tipo distinto de texto.
// Se rechazan claves reservadas, getters, arrays dispersos, ciclos (por profundidad),
// números no enteros/seguros y objetos que no sean datos planos.
const reserved=new Set(['$bigint','__proto__','constructor','prototype']);
function encode(value,stats){
  let nodes=0,bytes=0;
  const charge=n=>{bytes+=n;if(bytes>L.bytes)bad('archive_size');};
  function walk(x,d){
    if(++nodes>L.nodes||d>L.depth)bad('data_complexity');
    charge(1);
    if(typeof x==='bigint'){
      if(x>MAX_AGG||x< -MAX_AGG)bad('integer_size'); // Totales agregados pueden exceder 256 bits.
      const s=x.toString();charge(s.length);return {$bigint:s};
    }
    if(typeof x==='string'){charge(Buffer.byteLength(x));return x;}
    if(x===null||typeof x==='boolean')return x;
    if(typeof x==='number'){if(!Number.isSafeInteger(x)||Object.is(x,-0))bad('number_shape');return x;}
    if(Array.isArray(x)){
      if(Object.getPrototypeOf(x)!==Array.prototype||x.length>L.nodes||Reflect.ownKeys(x).length!==x.length+1)bad('array_shape');
      return Array.from({length:x.length},(_,i)=>{const a=Object.getOwnPropertyDescriptor(x,String(i));if(!a?.enumerable||!('value'in a))bad('array_shape');return walk(a.value,d+1);});
    }
    if(x===null||typeof x!=='object'||Object.getPrototypeOf(x)!==Object.prototype)bad('object_shape');
    const keys=Reflect.ownKeys(x);if(keys.some(k=>typeof k!=='string'||reserved.has(k)))bad('reserved_key');
    const out={};for(const k of keys.sort()){const a=Object.getOwnPropertyDescriptor(x,k);if(!a?.enumerable||!('value'in a))bad('object_shape');charge(Buffer.byteLength(k));out[k]=walk(a.value,d+1);}return out;
  }
  const text=JSON.stringify(walk(value,0));if(Buffer.byteLength(text)>L.bytes)bad('archive_size');if(stats)stats.nodes=nodes;return text;
}
function decode(text){
  if(typeof text!=='string'||Buffer.byteLength(text)>L.bytes)bad('archive_size');
  let raw;try{raw=JSON.parse(text);}catch{bad('invalid_json');}
  let nodes=0;
  function walk(x,d){
    if(++nodes>L.nodes||d>L.depth)bad('data_complexity');
    if(x===null||typeof x!=='object')return x;
    if(Array.isArray(x))return x.map(v=>walk(v,d+1));
    if(Object.hasOwn(x,'$bigint')){
      if(!shape(x,['$bigint'])||typeof x.$bigint!=='string'||!/^(-?[1-9][0-9]*|0)$/.test(x.$bigint)||x.$bigint.length>310)bad('integer_encoding');
      return BigInt(x.$bigint);
    }
    const out={};for(const k of Object.keys(x)){if(reserved.has(k))bad('reserved_key');out[k]=walk(x[k],d+1);}return out;
  }
  const result=walk(raw,0);
  // Rechaza duplicados, representaciones ambiguas y bytes no canónicos.
  if(encode(result)!==text)bad('noncanonical_archive');return result;
}
const copy=x=>decode(encode(x));
const digest=(domain,x)=>sha(encode([domain,x]));
// Huella de los archivos instalados al cargar el módulo; lista cerrada, sin I/O por operación.
// La identidad no acredita integridad frente a un proceso/host comprometido.
const sourcePaths=[...['exchange-codec','exchange','flow','index','model','shared-exchange','shared-model','shared-solve','shared-verify','solve','verify'].map(n=>`../allocation-engine/${n}.mjs`),
  ...['index','revision-consent','valuation','financial-rule'].map(n=>`../governance-model/${n}.mjs`),
  '../settlement-reference/index.mjs','./allocation-projection.mjs','./project-workflow.mjs','./scenario-lab.mjs'];
const codeDigest=digest('grantflow/scenario-source/v1',sourcePaths.map(p=>[p,sha(readFileSync(new URL(p,import.meta.url)))]));
export const SCENARIO_IDENTITY=Object.freeze({api:SCENARIO_API_VERSION,versions:VERSIONS,codeDigest});
const records=new WeakMap();
function record(s){const r=records.get(s);if(!r)bad('scenario_required');return r;}
function handle(r){const s=Object.freeze({});records.set(s,r);return s;}
function metadata(x){if(!shape(x,['id','label'])||!id(x.id)||typeof x.label!=='string'||x.label.length<1||x.label.length>256)bad('scenario_metadata');return copy(x);}
function genesisRecord(g,meta){
  const stats={},serialized=encode(g,stats),genesis=decode(serialized),label=metadata(meta);
  const bytes=Buffer.byteLength(serialized);if(bytes>L.bytes-8192||stats.nodes>L.nodes-256)bad('archive_size');
  const opened=openHypotheticalProject(genesis);
  if(opened.status!=='Applied')bad(`genesis:${opened.reason??opened.status}`);
  const root=digest('grantflow/scenario-genesis/v1',{identity:SCENARIO_IDENTITY,genesis,snapshotId:opened.snapshotId});
  return {meta:label,genesis,root,head:root,state:opened.state,snapshotId:opened.snapshotId,count:0,tail:null,parent:null,bytes,nodes:stats.nodes};
}
function push(r,op){
  if(r.count>=L.operations)bad('operation_limit');
  const stats={},serialized=encode(op,stats),operation=decode(serialized),opBytes=Buffer.byteLength(serialized);
  // Deja margen para el sobre y el registro de huellas. Cota acumulada antes de ejecutar SP.
  const bytes=r.bytes+opBytes+512,nodes=r.nodes+stats.nodes+8;if(bytes>L.bytes-8192||nodes>L.nodes-256)bad('archive_size');
  const applied=applyProjectOperation(r.state,operation);
  if(applied.status!=='Applied')bad(`operation:${applied.reason??applied.status}`);
  const entry={operation,snapshotId:applied.snapshotId};
  const head=digest('grantflow/scenario-step/v1',{previous:r.head,...entry});
  return {...r,state:applied.state,snapshotId:applied.snapshotId,head,count:r.count+1,bytes,nodes,tail:{previous:r.tail,entry,head}};
}
function entries(r){const out=[];for(let n=r.tail;n;n=n.previous)out.push(n);return out.reverse();}
const info=r=>({id:r.meta.id,label:r.meta.label,root:r.root,head:r.head,operationCount:r.count,parent:r.parent?copy(r.parent):null,identity:SCENARIO_IDENTITY,mode:'Hypothetical',effectiveAuthorization:false});
const success=(status,r)=>({status,scenario:handle(r),info:info(r),effectiveAuthorization:false});
export const createScenario=(genesis,meta)=>guard(()=>success('Created',genesisRecord(genesis,meta)));
export const appendScenarioOperation=(s,operation)=>guard(()=>success('Applied',push(record(s),operation)));
export const forkScenario=(s,meta)=>guard(()=>{
  const r=record(s),m=metadata(meta);if(m.id===r.meta.id)bad('branch_identity');
  return success('Forked',{...r,meta:m,parent:{id:r.meta.id,head:r.head,operationCount:r.count}});
});
export const inspectScenario=s=>guard(()=>{const r=record(s);return {status:'Inspected',info:info(r),project:inspectProject(r.state),effectiveAuthorization:false};});
export const prepareScenarioAllocation=(s,request)=>guard(()=>prepareProjectAllocation(record(s).state,request));
export const prepareScenarioRevision=(s,command)=>guard(()=>prepareProjectRevision(record(s).state,command));
export const prepareScenarioClosing=(s,command)=>guard(()=>prepareProjectClosing(record(s).state,command));
function archiveBody(r){return {identity:SCENARIO_IDENTITY,metadata:r.meta,parent:r.parent,genesis:r.genesis,root:r.root,entries:entries(r).map(n=>({...n.entry,head:n.head})),head:r.head,snapshotId:r.snapshotId,viewDigest:digest('grantflow/scenario-view/v1',inspectProject(r.state))};}
export const exportScenario=s=>guard(()=>{const body=archiveBody(record(s));const archiveDigest=digest('grantflow/scenario-archive/v1',body);return {status:'Exported',archive:encode({body,archiveDigest}),archiveDigest,effectiveAuthorization:false};});
export const importScenario=(text,expectedDigest)=>guard(()=>{
  const envelope=decode(text);if(!shape(envelope,['body','archiveDigest'])||!hash(envelope.archiveDigest))bad('archive_shape');
  const b=envelope.body;
  if(!shape(b,['identity','metadata','parent','genesis','root','entries','head','snapshotId','viewDigest']))bad('archive_shape');
  if(digest('grantflow/scenario-archive/v1',b)!==envelope.archiveDigest)bad('archive_digest');
  if(expectedDigest!==undefined&&(!hash(expectedDigest)||expectedDigest!==envelope.archiveDigest))bad('expected_digest');
  if(encode(b.identity)!==encode(SCENARIO_IDENTITY))bad('implementation_identity');
  if(!Array.isArray(b.entries)||b.entries.length>L.operations)bad('operation_limit');
  let r=genesisRecord(b.genesis,b.metadata);if(r.root!==b.root)bad('genesis_digest');
  if(b.parent!==null&&(!shape(b.parent,['id','head','operationCount'])||!id(b.parent.id)||b.parent.id===r.meta.id||!hash(b.parent.head)||!Number.isSafeInteger(b.parent.operationCount)||b.parent.operationCount<0||b.parent.operationCount>b.entries.length))bad('parent_shape');
  if(b.parent?.operationCount===0&&b.parent.head!==r.root)bad('parent_prefix');
  for(const e of b.entries){
    if(!shape(e,['operation','snapshotId','head']))bad('entry_shape');
    r=push(r,e.operation);if(r.snapshotId!==e.snapshotId||r.head!==e.head)bad('replay_mismatch');
    if(b.parent?.operationCount===r.count&&b.parent.head!==r.head)bad('parent_prefix');
  }
  if(r.head!==b.head||r.snapshotId!==b.snapshotId||digest('grantflow/scenario-view/v1',inspectProject(r.state))!==b.viewDigest)bad('final_state_mismatch');
  return success('Restored',{...r,parent:b.parent});
});
// Comparación de ramas de un mismo origen, bajo una consulta temporal común.
// Los estados no óptimos permanecen explícitos: nunca se interpretan como cero.
export const compareScenarios=(left,right,request)=>guard(()=>{
  const a=record(left),b=record(right);if(a.root!==b.root)bad('different_genesis');
  if(!shape(request,['at','orderId','selection']))bad('comparison_request');
  const av=inspectProject(a.state),bv=inspectProject(b.state);
  if(typeof request.at!=='bigint'||request.at>MAX||request.at<av.snapshot.context.at||request.at<bv.snapshot.context.at)bad('comparison_time');
  if(!id(request.orderId)||!Array.isArray(request.selection))bad('comparison_request');
  request=copy(request);
  const x=prepareProjectAllocation(a.state,request),y=prepareProjectAllocation(b.state,request);
  const side=(r,v,p)=>({info:info(r),at:v.snapshot.context.at,phase:v.snapshot.project.phase,totals:v.totals,economicDemand:v.economicDemand,historicalExcess:v.historicalExcess,projectionStatus:p.status,projected:p.status==='PreparedAllocation'||p.status==='NoAllocation'?{assignable:p.plan.total,uncovered:p.plan.uncovered,cutCapacity:p.plan.cutCapacity}:null});
  const l=side(a,av,x),rr=side(b,bv,y);const ae=entries(a),be=entries(b);let common=0;
  while(common<Math.min(ae.length,be.length)&&ae[common].head===be[common].head)common++;
  const differences={capital:rr.totals.capital-l.totals.capital,disbursed:rr.totals.disbursed-l.totals.disbursed,returned:rr.totals.returned-l.totals.returned,remaining:rr.totals.remaining-l.totals.remaining,economicDemand:rr.economicDemand-l.economicDemand,assignable:l.projected&&rr.projected?rr.projected.assignable-l.projected.assignable:null,uncovered:l.projected&&rr.projected?rr.projected.uncovered-l.projected.uncovered:null};
  const report={status:'Compared',request,commonPrefix:{operationCount:common,head:common?ae[common-1].head:a.root},left:l,right:rr,differences,effectiveAuthorization:false};
  return {...report,comparisonRecord:encode(report)};
});

// El informe es reproducible con los dos archivos de escenario y sus parámetros.
export const verifyScenarioComparison=(left,right,text)=>guard(()=>{
  const saved=decode(text);
  if(!shape(saved,['status','request','commonPrefix','left','right','differences','effectiveAuthorization'])||saved.status!=='Compared')bad('comparison_record');
  const result=compareScenarios(left,right,saved.request);
  if(result.status!=='Compared'||result.comparisonRecord!==text)bad('comparison_mismatch');
  return {status:'ComparisonVerified',comparisonDigest:digest('grantflow/scenario-comparison/v1',saved),effectiveAuthorization:false};
});
