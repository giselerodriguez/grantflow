// Lectura y comandos hipotéticos. El servidor sigue siendo la autoridad de admisibilidad.
import {amount,formatAmount,info,isDigest,isId,object} from './contracts.ts';
import type {Obj,ScenarioInfo,ScenarioView,WireAmount} from './contracts.ts';
import {parseInteger} from './financial.ts';
import type {PlanRequest} from './simulation.ts';
const int=(v:unknown)=>BigInt(amount(v).$bigint);
function requireCondition(ok:unknown): asserts ok {if(!ok)throw Error('Respuesta o transición incompatible. Actualizá el escenario.');}
const count=(v:unknown):number=>{requireCondition(typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=2048);return v;};
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
// Solo datos JSON de la API; misma ordenación de claves que el archivo del laboratorio.
function canonical(v:unknown):string{
  let nodes=0;
  function walk(x:unknown,depth:number):unknown{
    requireCondition(++nodes<=1_000_000&&depth<=48);
    if(x===null||typeof x==='string'||typeof x==='boolean')return x;
    if(typeof x==='number'){requireCondition(Number.isSafeInteger(x)&&!Object.is(x,-0));return x;}
    if(Array.isArray(x))return x.map(a=>walk(a,depth+1));
    const o=object(x),keys=Object.keys(o).sort();
    requireCondition(!keys.some(k=>['__proto__','constructor','prototype'].includes(k)));
    if(Object.hasOwn(o,'$bigint')){signed(o);return o;}
    return Object.fromEntries(keys.map(k=>[k,walk(o[k],depth+1)]));
  }
  return JSON.stringify(walk(v,0));
}
function signed(v:unknown):bigint{const o=object(v);requireCondition(Object.keys(o).length===1&&typeof o.$bigint==='string'&&/^(0|-?[1-9][0-9]{0,308})$/.test(o.$bigint));return BigInt(o.$bigint);}
export function formatDifference(v:unknown,unit:string){if(v===null)return 'No comparable';const n=signed(v);return `${n<0n?'−':n>0n?'+':''}${formatAmount({$bigint:(n<0n?-n:n).toString()},unit)}`;}
function sameInfo(a:ScenarioInfo,b:ScenarioInfo){return same(a,b);}
export function comparisonRequest(v:ScenarioView,other:ScenarioInfo,at:string,selection:string[]):PlanRequest{
  const t=parseInteger(at),byNeed=new Map(v.needs.map(n=>[n.id,n]));
  requireCondition(v.info.id!==other.id&&v.info.root===other.root&&int(t)>=int(v.context.at)&&new Set(selection).size===selection.length&&selection.every(k=>byNeed.get(k)?.coverage==='FULL_REQUIRED'));
  return {at:t,orderId:`CMP-${crypto.randomUUID()}`,selection:[...selection]};
}
type Side={info:ScenarioInfo;at:WireAmount;phase:ScenarioView['phase'];totals:ScenarioView['totals'];economicDemand:WireAmount;historicalExcess:WireAmount;projectionStatus:string;projected:{assignable:WireAmount;uncovered:WireAmount;cutCapacity:WireAmount}|null};
export type Comparison={left:Side;right:Side;commonPrefix:{operationCount:number;head:string};rows:{label:string;left:WireAmount|null;right:WireAmount|null;difference:WireAmount|null}[];record:string};
function side(raw:unknown,expected:ScenarioInfo,request:PlanRequest):Side{
  const o=object(raw),i=info(o.info),t=object(o.totals),at=amount(o.at),phase=o.phase;
  requireCondition(sameInfo(i,expected)&&int(at)<=int(request.at)&&(phase==='Open'||phase==='Closing'||phase==='Closed'));
  const totals={capital:amount(t.capital),disbursed:amount(t.disbursed),returned:amount(t.returned),remaining:amount(t.remaining)};
  requireCondition(int(totals.capital)===int(totals.disbursed)+int(totals.returned)+int(totals.remaining));
  const economicDemand=amount(o.economicDemand),historicalExcess=amount(o.historicalExcess),projectionStatus=o.projectionStatus;
  requireCondition(typeof projectionStatus==='string'&&projectionStatus.length>0&&projectionStatus.length<=128);
  let projected:Side['projected']=null;
  if(projectionStatus==='PreparedAllocation'||projectionStatus==='NoAllocation'){
    const p=object(o.projected);projected={assignable:amount(p.assignable),uncovered:amount(p.uncovered),cutCapacity:amount(p.cutCapacity)};
    requireCondition(int(projected.assignable)===int(projected.cutCapacity)&&int(projected.assignable)+int(projected.uncovered)===int(economicDemand)&&int(projected.assignable)<=int(totals.remaining)&&(projectionStatus==='NoAllocation'?int(projected.assignable)===0n:int(projected.assignable)>0n));
  }else requireCondition(o.projected===null);
  return {info:i,at,phase,totals,economicDemand,historicalExcess,projectionStatus,projected};
}
export function readComparison(raw:unknown,v:ScenarioView,other:ScenarioInfo,request:PlanRequest):Comparison{
  const r=object(raw);requireCondition(r.status==='Compared'&&r.effectiveAuthorization===false&&same(r.request,request)&&other.root===v.info.root&&other.id!==v.info.id);
  const left=side(r.left,v.info,request),right=side(r.right,other,request),common=object(r.commonPrefix),n=count(common.operationCount),head=common.head;
  requireCondition(same(left.totals,v.totals)&&same(left.economicDemand,v.economicDemand)&&same(left.historicalExcess,v.historicalExcess)&&same(left.at,v.context.at)&&left.phase===v.phase&&isDigest(head)&&n<=Math.min(left.info.operationCount,right.info.operationCount)&&(n!==0||head===v.info.root)&&(n!==left.info.operationCount||head===left.info.head)&&(n!==right.info.operationCount||head===right.info.head));
  const dif=object(r.differences),pairs:[string,string,WireAmount|null,WireAmount|null][]=[
    ['Capital constituido','capital',left.totals.capital,right.totals.capital],['Desembolsado','disbursed',left.totals.disbursed,right.totals.disbursed],['Devuelto','returned',left.totals.returned,right.totals.returned],['Disponible','remaining',left.totals.remaining,right.totals.remaining],['Demanda pendiente','economicDemand',left.economicDemand,right.economicDemand],['Asignable','assignable',left.projected?.assignable??null,right.projected?.assignable??null],['Déficit proyectado','uncovered',left.projected?.uncovered??null,right.projected?.uncovered??null]];
  const rows=pairs.map(([label,key,a,b])=>{const d=dif[key];if(a===null||b===null){requireCondition(d===null);return {label,left:a,right:b,difference:null};}const n=signed(d);requireCondition(n===int(b)-int(a));return {label,left:a,right:b,difference:{$bigint:n.toString()}};});
  const {comparisonRecord,...report}=r;requireCondition(typeof comparisonRecord==='string'&&comparisonRecord.length<=16*1024*1024&&canonical(report)===comparisonRecord);
  return {left,right,commonPrefix:{operationCount:n,head},rows,record:comparisonRecord};
}
export type HistoryEntry={index:number;kind:string;at:WireAmount;head:string;snapshotId:string;operation:Obj};
export type History={entries:HistoryEntry[];digest:string;archive:string};
export async function readHistory(archive:string,digest:string,v:ScenarioView):Promise<History>{
  requireCondition(new TextEncoder().encode(archive).length<=16*1024*1024&&isDigest(digest));
  const envelope=object(JSON.parse(archive)),b=object(envelope.body),m=object(b.metadata);
  requireCondition(envelope.archiveDigest===digest&&canonical(envelope)===archive&&m.id===v.info.id&&m.label===v.info.label&&b.root===v.info.root&&b.head===v.info.head&&b.snapshotId===v.snapshotId&&same(b.parent,v.info.parent)&&Array.isArray(b.entries)&&b.entries.length===v.info.operationCount&&b.entries.length<=2048);
  const hash=async(domain:string,value:unknown)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical([domain,value])))),n=>n.toString(16).padStart(2,'0')).join('');
  requireCondition(await hash('grantflow/scenario-archive/v1',b)===digest);
  const initialSnapshot=b.entries.length?object(object(object(b.entries[0]).operation).command).expectedSnapshotId:v.snapshotId;
  requireCondition(typeof initialSnapshot==='string'&&/^spref-[a-f0-9]{64}$/.test(initialSnapshot)&&await hash('grantflow/scenario-genesis/v1',{identity:b.identity,genesis:b.genesis,snapshotId:initialSnapshot})===v.info.root);
  let previous=v.info.root,previousSnapshot=initialSnapshot;let last=int(object(object(b.genesis).context).at);const entries:HistoryEntry[]=[];
  const kinds=new Set(['CommitFunds','Settlement','Revision','BeginClosing','RetireCommitment','FinishClosing']);
  for(const raw of b.entries){const e=object(raw),operation=object(e.operation),command=object(operation.command),kind=operation.kind,at=amount(command.at),head=e.head,snapshotId=e.snapshotId;
    requireCondition(typeof kind==='string'&&kinds.has(kind)&&isDigest(head)&&typeof snapshotId==='string'&&/^spref-[a-f0-9]{64}$/.test(snapshotId)&&int(at)>=last&&command.mode==='Hypothetical'&&command.projectId===v.projectId&&command.scenarioId===v.context.scenarioId&&command.unitId===v.unitId&&command.expectedSnapshotId===previousSnapshot);
    requireCondition(await hash('grantflow/scenario-step/v1',{previous,operation,snapshotId})===head);
    entries.push({index:entries.length+1,kind,at,head,snapshotId,operation});previous=head;previousSnapshot=snapshotId;last=int(at);
  }
  requireCondition(previous===v.info.head&&previousSnapshot===v.snapshotId&&last===int(v.context.at)&&(!v.info.parent||(v.info.parent.operationCount===0?v.info.root:entries[v.info.parent.operationCount-1]?.head)===v.info.parent.head));
  return {entries,digest,archive};
}
export type ClosingCommand=Obj&{at:WireAmount;expectedSnapshotId:string};
export type PreparedClosing={command:ClosingCommand;reason:'ProjectExpired'|'EarlyConsent';intentDigest:string;requiredActors:string[]};
export function closingCommand(v:ScenarioView,at:string):ClosingCommand{
  const t=parseInteger(at);requireCondition(int(t)>=int(v.context.at));return {...v.context,at:t,mode:'Hypothetical',expectedSnapshotId:v.snapshotId};
}
export function readClosing(raw:unknown,v:ScenarioView,command:ClosingCommand):PreparedClosing{
  const r=object(raw),expired=int(command.at)>=int(v.projectWindow.validUntil),reason=r.reason,actors=r.requiredActors,digest=r.intentDigest;
  requireCondition(v.phase==='Open'&&same(command,closingCommand(v,command.at.$bigint))&&r.status==='Prepared'&&r.effectiveAuthorization===false&&isDigest(digest)&&Array.isArray(actors)&&actors.length<=512&&actors.every(isId)&&new Set(actors).size===actors.length&&(expired?reason==='ProjectExpired'&&actors.length===0:reason==='EarlyConsent'&&actors.length>0));
  return {command,reason:expired?'ProjectExpired':'EarlyConsent',intentDigest:digest,requiredActors:[...actors]};
}
export function beginClosingOperation(p:PreparedClosing,confirmed:string[],ack:boolean):Obj{
  requireCondition(ack&&isDigest(p.intentDigest)&&new Set(confirmed).size===confirmed.length&&confirmed.length===p.requiredActors.length&&p.requiredActors.every(a=>confirmed.includes(a)));
  return {kind:'BeginClosing',command:p.command,evidence:p.requiredActors.map(actorId=>({kind:'HypotheticalClosingConsent',id:`E-${crypto.randomUUID()}`,actorId,intentDigest:p.intentDigest}))};
}
export function retirementOperation(v:ScenarioView,at:string,id:string,confirmed:boolean):Obj{
  const command=closingCommand(v,at),c=v.commitments.find(c=>c.commitmentId===id);
  requireCondition(confirmed&&c?.status==='Live'&&(v.phase==='Closing'||v.phase==='Open'&&int(command.at)>=int(c.validUntil)));
  return {kind:'RetireCommitment',command:{...command,commitmentId:id}};
}
export function finishClosingOperation(v:ScenarioView,at:string,confirmed:boolean):Obj{
  requireCondition(confirmed&&v.phase==='Closing'&&v.commitments.every(c=>c.status==='Retired'&&int(c.remaining)===0n)&&int(v.totals.remaining)===0n);
  return {kind:'FinishClosing',command:closingCommand(v,at)};
}
