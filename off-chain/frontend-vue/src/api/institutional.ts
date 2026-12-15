import {canonicalWire} from '../../../frontend/archive-verification.mjs';
import {readHistory} from './observed-archive.ts';
import type {ScenarioView} from './contracts.ts';
import {createClient} from './client.ts';
import {isDigest,isId,object} from './contracts.ts';
import type {Obj,ScenarioInfo} from './contracts.ts';
import type {Journal,Pending} from './institutional-journal.ts';
const MAX=16*1024*1024, enc=new TextEncoder();
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const principalId=(v:unknown):v is string=>typeof v==='string'&&/^iss-v1:[a-f0-9]{64}$/.test(v);
function need(ok:unknown,message='Respuesta institucional incompatible'):asserts ok {if(!ok)throw Error(message);}
const sha=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export type Identity={principal:string;expires:number};
export async function institutionalSession(transport:typeof fetch=fetch):Promise<Identity|null>{
  const r=await transport('/api/institutional/v1/session',{credentials:'same-origin',cache:'no-store'});if(r.status===401)return null;
  need(r.ok);const p=object(await r.json());need(principalId(p.principal)&&typeof p.expires==='number'&&Number.isSafeInteger(p.expires)&&p.mode==='Hypothetical'&&p.effectiveAuthorization===false);return {principal:p.principal,expires:p.expires};
}
type Header=ScenarioInfo&{scenarioId:string;revision:string};
function header(v:unknown):Header {const h=object(v);need(uuid(h.scenarioId)&&typeof h.revision==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(h.revision)&&BigInt(h.revision)<=9223372036854775807n&&isId(h.id)&&typeof h.label==='string'&&isDigest(h.root)&&isDigest(h.head)&&typeof h.operationCount==='number'&&Number.isInteger(h.operationCount)&&h.operationCount>=0&&h.operationCount<=2048&&h.catalogState==='Active');
  const {scenarioId,revision,id,label,root,head,operationCount}=h;return {scenarioId,revision,id,label,root,head,operationCount,parent:h.parent as ScenarioInfo['parent']};}
const info=(h:Header)=>({id:h.id,label:h.label,root:h.root,head:h.head,operationCount:h.operationCount,parent:h.parent,mode:'Hypothetical',effectiveAuthorization:false});
const target=(h:Header)=>({scenarioId:h.scenarioId,expected:{head:h.head,revision:h.revision}});
const equal=(a:Header,b:Header)=>canonicalWire(a)===canonicalWire(b);
const writes=new Set(['create','apply','fork','import','remove']);
export function createInstitutionalClient({principal,workspace,journal,transport=fetch}:{principal:string;workspace:string;journal:Journal;transport?:typeof fetch}){
  need(principalId(principal)&&uuid(workspace),'Identidad o workspace inválido');
  const scope=principal+'/'+workspace,base='/api/institutional/v1/workspaces/'+workspace+'/',known=new Map<string,Header>();let selected:Header|null=null, cursor:string|null=null,next:string|null=null;
  let previous:(string|null)[]=[];
  const pending=()=>journal.get(scope);
  async function request(action:string,body:string,extra:Record<string,string>={}){
    need(enc.encode(body).byteLength<=MAX,'Solicitud superior a 16 MiB');
    return transport(base+action,{method:'POST',headers:{'Content-Type':'application/json','X-GF-Principal':principal,...extra},body,credentials:'same-origin',cache:'no-store',redirect:'error'});
  }
  async function read(action:string,args:unknown[]){const r=await request(action,canonicalWire(args));if(!r.ok)throw Error(`Consulta institucional no confirmada (HTTP ${r.status}). Actualizá la sesión o el escenario.`);return object(await r.json());}
  function pin(id:unknown,head?:unknown){need(typeof id==='string');const h=selected?.id===id?selected:known.get(id);need(h&&(!head||h.head===head),'La versión observada cambió. Actualizá el escenario.');return h;}
  async function inspect(id:string){const old=known.get(id)??(selected?.id===id?selected:null);need(old,'Escenario fuera de la página observada.');const h=header(await read('head',[old.scenarioId]));need(h.id===id&&h.scenarioId===old.scenarioId);const v=await read('inspect',[h.scenarioId,target(h).expected]);need(equal(header(v.header),h)&&v.verified==='DigestOnly');selected=h;known.set(id,h);return {status:'Inspected',info:info(h),project:v.project,effectiveAuthorization:false};}
  function validateOutcome(v:unknown,action:string){const x=object(v);need(x.effectiveAuthorization===false);if(x.status==='Rejected'){need(typeof x.reason==='string'&&x.reason!=='idempotency_conflict','Conflicto de idempotencia: conservar el registro y revisar el acuse.');return x;}need(x.status==='Applied'&&x.action===action&&uuid(x.scenarioId)&&isDigest(x.head)&&typeof x.revision==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(x.revision)&&typeof x.operationCount==='number'&&Number.isInteger(x.operationCount)&&x.operationCount>=0&&x.operationCount<=2048);return x;}
  async function checkedPending(p:Pending){
    need(p.scope===scope&&writes.has(p.action)&&uuid(p.key)&&isDigest(p.digest)&&typeof p.body==='string'&&enc.encode(p.body).byteLength<=MAX);
    let q:Obj;
    if(p.action==='import'){need(isDigest(p.archiveDigest));q={key:p.key,expectedDigest:p.archiveDigest,archiveSha256:await sha(p.body)};}
    else{need(p.archiveDigest===null);const args=JSON.parse(p.body);need(Array.isArray(args)&&args.length===1&&canonicalWire(args)===p.body);q=object(args[0]);need(q.key===p.key);}
    need(await sha(canonicalWire(['grantflow/lab-request/v1',{workspace,principal,action:p.action,request:q}]))===p.digest,'Registro local inconsistente. No se reenvió.');return q;
  }
  function checkedResult(v:unknown,p:Pending,q:Obj){
    const r=validateOutcome(v,p.action);if(r.status==='Applied'){
      if(p.action==='apply'||p.action==='remove'){const pin=object(q.expected);need(r.scenarioId===q.scenarioId&&r.revision===(BigInt(String(pin.revision))+1n).toString()&&(p.action==='remove'?r.head===pin.head:r.head!==pin.head));}
      else{need(r.revision==='0');if(p.action==='fork')need(r.head===object(q.expected).head);if(p.action==='create')need(r.operationCount===0);if(p.action==='import'){const b=object(object(JSON.parse(p.body)).body);need(r.head===b.head&&Array.isArray(b.entries)&&r.operationCount===b.entries.length);}}
    }return r;
  }
  async function send(p:Pending){const q=await checkedPending(p);const r=await request(p.action,p.body,p.archiveDigest?{'Content-Type':'application/vnd.grantflow.archive+json','Idempotency-Key':p.key,'X-GF-Archive-Digest':p.archiveDigest}:{});need(r.ok,`Resultado no confirmado (HTTP ${r.status}). Consultá el acuse; no crees otra clave.`);return checkedResult(await r.json(),p,q);}
  async function mutation(action:string,q:Obj,archive?:string){
    need(!(await pending()),'Hay una solicitud pendiente. Consultá su acuse antes de escribir.');
    const key=crypto.randomUUID();let body:string,archiveDigest:string|null=null,requestData:Obj;
    if(archive!==undefined){archiveDigest=q.expectedDigest as string;need(isDigest(archiveDigest));body=archive;requestData={key,expectedDigest:archiveDigest,archiveSha256:await sha(body)};}else{requestData={...q,key};body=canonicalWire([requestData]);}
    need(enc.encode(body).byteLength<=MAX,'Solicitud superior a 16 MiB');
    const digest=await sha(canonicalWire(['grantflow/lab-request/v1',{workspace,principal,action,request:requestData}]));
    const p={scope,key,action,digest,body,archiveDigest};await journal.reserve(p);
    const result=await send(p);return {result,p};
  }
  async function reconcile(retry=false,expectedKey?:string){const p=await pending();if(!p)return null;if(retry)need(p.key===expectedKey,'La solicitud pendiente cambió. Consultá nuevamente el acuse.');const q=await checkedPending(p);
    // Never interpret absence as rollback; the explicit retry uses the original bytes and key.
    const r=await request('receipt',canonicalWire([p.key]));
    if(r.status===404){if(!retry)return {status:'Absent'};const v=await send(p);await journal.clear(scope,p.key);return v;}
    need(r.ok,'No se pudo consultar el acuse. Se conserva la solicitud pendiente.');const row=object(await r.json());need(row.request_digest===p.digest&&row.action===p.action,'Acuse de otra solicitud. Se conserva el registro.');const v=checkedResult(row.response,p,q);need(row.outcome===v.status);if(v.status==='Applied')need(row.scenario_id===v.scenarioId&&row.result_head===v.head&&row.result_revision===v.revision);else need(row.scenario_id===null&&row.result_head===null&&row.result_revision===null);await journal.clear(scope,p.key);return v;
  }
  const transportAdapter:typeof fetch=async(_url,init)=>{
    const x=object(JSON.parse(String(init?.body))),a=x.action;let out:unknown;
    if(a==='list'){
      const r=await read('list',[{after:cursor,pageSize:50}]);need(Array.isArray(r.items)&&r.items.length<=50&&(r.next===null||isId(r.next)));const items=r.items.map(header);need(new Set(items.map(i=>i.id)).size===items.length&&items.every((h,i)=>i===0||items[i-1].id<h.id)&&(!cursor||items.every(h=>h.id>cursor!))&&(r.next===null||r.next===items.at(-1)?.id));known.clear();for(const h of items)known.set(h.id,h);next=r.next as string|null;out={status:'Listed',scenarios:items.map(info)};
    }else if(a==='inspect'){need(typeof x.id==='string');out=await inspect(x.id);}
    else if(a==='example')out=await read('example',[]);
    else if(a==='prepareDraft')out=await read('prepareDraft',[x.draft]);
    else if(a==='plan'||a==='revision'||a==='closing'||a==='compare')out=await read(a,[target(pin(x.id)),...(a==='compare'?[target(pin(x.other))]:[]),a==='plan'||a==='compare'?x.request:x.command]);
    else if(a==='export'){const h=pin(x.id,x.head),r=await request('restoreArchive',canonicalWire([h.scenarioId,target(h).expected]));need(r.ok&&r.headers.get('x-gf-verified')==='Replay'&&isDigest(r.headers.get('x-gf-archive-digest')));out={status:'Exported',archive:await r.text(),archiveDigest:r.headers.get('x-gf-archive-digest'),effectiveAuthorization:false};}
    else{
      let action=String(a),q:Obj={},archive:string|undefined,meta:Obj|undefined,source:Header|undefined,prepared:Obj|undefined,body:Obj|undefined;
      if(a==='confirmDraft'){prepared=await read('prepareDraft',[x.draft]);need(prepared.status==='PreparedGenesis'&&prepared.draftDigest===x.expectedDigest,'El borrador cambió. Preparalo nuevamente.');meta=object(prepared.metadata);q={genesis:prepared.genesis,metadata:meta};action='create';}
      else if(a==='create'){meta=object(x.metadata);q={genesis:x.genesis,metadata:meta};}
      else if(a==='import'){need(typeof x.archive==='string');archive=x.archive;const envelope=object(JSON.parse(archive));need(isDigest(envelope.archiveDigest)&&(!x.expectedDigest||x.expectedDigest===envelope.archiveDigest));body=object(envelope.body);meta=object(body.metadata);q={expectedDigest:envelope.archiveDigest};}
      else if(a==='apply'||a==='fork'||a==='remove'){source=pin(x.id,x.head);q=target(source);if(a==='apply')q.operation=x.operation;if(a==='fork'){meta=object(x.metadata);q.metadata=meta;}}
      else throw Error('Operación no disponible');
      const {result,p}=await mutation(action,q,archive);
      if(result.status==='Rejected')out=result;
      else if(a==='remove'){need(source&&result.scenarioId===source.scenarioId&&result.head===source.head&&result.revision===(BigInt(source.revision)+1n).toString()&&result.operationCount===source.operationCount);known.delete(source.id);selected=null;out={status:'Removed'};}
      else{
        const status=a==='fork'?'Forked':a==='import'?'Restored':a==='apply'?'Applied':'Created';
        const m=meta??source;need(m&&isId(m.id)&&typeof m.label==='string');
        const root=body?.root??source?.root??result.head, parent=body?body.parent:a==='fork'&&source?{id:source.id,head:source.head,operationCount:source.operationCount}:source?.parent??null;
        const h=header({scenarioId:result.scenarioId,revision:result.revision,id:m.id,label:m.label,root,head:result.head,operationCount:result.operationCount,parent,catalogState:'Active'});
        if(a==='apply')need(source&&h.scenarioId===source.scenarioId&&h.revision===(BigInt(source.revision)+1n).toString()&&h.operationCount===source.operationCount+1&&h.head!==source.head);
        else need(h.revision==='0'&&(a==='fork'?h.head===source?.head&&h.operationCount===source.operationCount:a==='import'?h.head===body?.head&&Array.isArray(body.entries)&&h.operationCount===body.entries.length:h.operationCount===0&&(!prepared||h.head===object(prepared.info).head)));
        selected=h;known.set(h.id,h);out={status,info:info(h),effectiveAuthorization:false,...(prepared?{draftDigest:prepared.draftDigest,scope:'InstitutionalHypothetical'}:{})};
      }
      await journal.clear(scope,p.key);
    }
    return new Response(JSON.stringify(out),{status:200,headers:{'Content-Type':'application/json'}});
  };
  const client=createClient(transportAdapter,'InstitutionalHypothetical');
  async function verifiedHistory(source:ScenarioView){const h=pin(source.info.id,source.info.head),r=await request('restoreArchive',canonicalWire([h.scenarioId,target(h).expected]));const digest=r.headers.get('x-gf-archive-digest');need(r.ok&&r.headers.get('x-gf-verified')==='Replay'&&isDigest(digest));return readHistory(await r.text(),digest,source);}
  async function exportVerified(source:ScenarioView){const {archive,digest}=await verifiedHistory(source);return {archive,digest};}
  return {...client,history:verifiedHistory,exportVerified,exportArchive:async(id:string)=>exportVerified(await client.inspect(id)),pending,reconcile,async historyPage(source:ScenarioInfo,after:number){const h=pin(source.id,source.head),r=await read('history',[h.scenarioId,target(h).expected,{after,pageSize:10}]);need(equal(header(r.header),h)&&Array.isArray(r.items)&&r.items.length<=10&&(r.next===null||Number.isInteger(r.next)));const rows=r.items.map(object);need(after>=0&&after<=h.operationCount&&rows.length===Math.min(10,h.operationCount-after)&&(r.next===(after+rows.length<h.operationCount?after+rows.length:null))&&(after!==0||!rows.length||rows[0].previousHead===h.root)&&(after+rows.length!==h.operationCount||!rows.length||rows.at(-1)?.head===h.head)&&rows.every((v,i)=>v.position===after+i+1&&isDigest(v.head)&&isDigest(v.previousHead)&&(i===0||v.previousHead===rows[i-1].head))&&(r.next===null||r.next===rows.at(-1)?.position));return {items:rows,next:r.next as number|null};},pageState:()=>({previous:previous.length>0,next:next!==null}),movePage(direction:'next'|'previous'){if(direction==='next'&&next!==null){previous.push(cursor);if(previous.length>128)previous.shift();cursor=next;}else if(direction==='previous'&&previous.length)cursor=previous.pop()??null;else return;selected=null;known.clear();},scope};
}
export type InstitutionalClient=ReturnType<typeof createInstitutionalClient>;
