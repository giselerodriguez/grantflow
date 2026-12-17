// Frontera UI financiera v2. Los datos de lectura y la selección no autorizan.
import {canonicalWire} from '../../../frontend/archive-verification.mjs';
import {object,isId,isDigest} from './contracts.ts';
import type {Obj,WireAmount,Participant,ParticipantRole} from './contracts.ts';
import type {Journal,Pending} from './institutional-journal.ts';
const MAX64=(1n<<64n)-1n, MAX256=(1n<<256n)-1n;
const encoder=new TextEncoder();
const principalId=(v:unknown):v is string=>typeof v==='string'&&/^iss-v1:[a-f0-9]{64}$/.test(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
function need(ok:unknown,msg='Respuesta financiera incompatible.'):asserts ok{if(!ok)throw Error(msg);}
function id(v:unknown):string{need(isId(v),'Identificador inválido. Usá letras, números, punto, guion, guion bajo o dos puntos.');return v;}
function natural(v:unknown,max=MAX256):string{need(typeof v==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(v)&&BigInt(v)<=max,'Cantidad entera fuera de rango.');return v;}
const wire=(v:unknown,max=MAX256):WireAmount=>({$bigint:natural(v,max)});
const phase=(v:unknown):string=>{need(v==='Open'||v==='Closing'||v==='Closed');return v;};
const rows=(v:unknown,max:number):Obj[]=>{need(Array.isArray(v)&&v.length<=max);return v.map(object);};
const digest=async(value:unknown)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(canonicalWire(value)))),b=>b.toString(16).padStart(2,'0')).join('');
export type FinancialIdentity={principal:string;expires:number};
export async function financialSession(transport:typeof fetch=fetch):Promise<FinancialIdentity|null>{
 const r=await transport('/api/institutional/v1/session',{credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(r.status===401)return null;need(r.ok,'No se pudo comprobar la sesión.');const v=object(await r.json());
 need(principalId(v.principal)&&typeof v.expires==='number'&&Number.isSafeInteger(v.expires)&&v.expires>Math.floor(Date.now()/1000)&&v.mode==='InstitutionalAccounting'&&v.effectiveAuthorization===false,'Esta aplicación requiere el perfil contable institucional, no el simulador.');
 return {principal:v.principal,expires:v.expires};
}
export type ProjectSummary={projectId:string;phase:string;head:string;termsReady:boolean;currencyId:string;unitId:string;assetId:string;validUntil:string};
export type OwnFaculty={capability:string;actorId:string;organizationId:string};
export type Catalog={ownFaculties?:OwnFaculty[];facultiesOverflow?:boolean;items:ProjectSummary[];next:string|null;configureActors:{actorId:string;organizationId:string}[];configureOverflow:boolean;ownReceipt:boolean};
function catalog(v:unknown,w:string,after:string|null):Catalog{
 const x=object(v);need(x.workspaceId===w&&x.profile==='dual-adaptive/v2'&&x.mode==='InstitutionalAccounting'&&typeof x.ownReceipt==='boolean'&&typeof x.configureOverflow==='boolean');
 const items=rows(x.items,50).map(p=>{need(typeof p.termsReady==='boolean');return {projectId:id(p.projectId),phase:phase(p.phase),head:natural(p.head,MAX64),termsReady:p.termsReady,currencyId:id(p.currencyId),unitId:id(p.unitId),assetId:id(p.assetId),validUntil:natural(p.validUntil,MAX64)};});
 need(items.every((p,i)=>(!after||p.projectId>after)&&(i===0||items[i-1].projectId<p.projectId))&&(x.next===null||items.length===50&&x.next===items.at(-1)?.projectId));
 const configureActors=rows(x.configureActors,50).map(a=>({actorId:id(a.actorId),organizationId:id(a.organizationId)}));
 need(configureActors.every((a,i)=>i===0||configureActors[i-1].actorId<a.actorId)&&(!x.configureOverflow||configureActors.length===0));
 const extended:Pick<Catalog,'ownFaculties'|'facultiesOverflow'>={};
 if(Object.hasOwn(x,'ownFaculties')||Object.hasOwn(x,'facultiesOverflow')){
  need(typeof x.facultiesOverflow==='boolean');const seen=new Set<string>();
  extended.ownFaculties=rows(x.ownFaculties,256).map(g=>{need(typeof g.capability==='string'&&['Read','OwnReceipt','Configure','Accredit','Write','Consent','Execute'].includes(g.capability));const a=id(g.actorId),o=id(g.organizationId),key=g.capability+'/'+a;need(!seen.has(key));seen.add(key);return {capability:g.capability,actorId:a,organizationId:o};});
  extended.facultiesOverflow=x.facultiesOverflow;need(!x.facultiesOverflow||extended.ownFaculties.length===0);
  if(!x.facultiesOverflow){need(extended.ownFaculties.some(g=>g.capability==='Read'&&g.actorId==='workspace'));need(x.ownReceipt===extended.ownFaculties.some(g=>g.capability==='OwnReceipt'&&g.actorId==='workspace'));}
 }
 return {items,next:x.next as string|null,configureActors,configureOverflow:x.configureOverflow,ownReceipt:x.ownReceipt,...extended};
}
export type OpeningDraft={projectId:string;openerId:string;currencyId:string;unitId:string;assetId:string;Q:string;validUntil:string;agreementId:string;funderId:string;agreementEvidenceId:string;agreementValidUntil:string;totalLimit:string};
// Fechas de la UI en hora local; se conservan milisegundos UTC enteros. SP valida su reloj.
function deadline(v:string,at:number){const n=Date.parse(v);need(Number.isSafeInteger(n)&&n>at,'Los vencimientos deben ser posteriores a la constitución.');return wire(String(n),MAX64);}
export function openingCommand(workspace:string,d:OpeningDraft,at:number):Obj{
 need(Number.isSafeInteger(at)&&at>=0);const start=wire(String(at),MAX64);const q=wire(d.Q,MAX64);need(BigInt(q.$bigint)>0n,'La precisión debe ser positiva.');
 return {workspaceId:id(workspace),projectId:id(d.projectId),openerId:id(d.openerId),currencyId:id(d.currencyId),unitId:id(d.unitId),assetId:id(d.assetId),Q:q,at:start,validFrom:start,validUntil:deadline(d.validUntil,at),agreementId:id(d.agreementId),funderId:id(d.funderId),agreementEvidenceId:id(d.agreementEvidenceId),agreementValidFrom:start,agreementValidUntil:deadline(d.agreementValidUntil,at),totalLimit:wire(d.totalLimit)};
}
export type FinancialObservation={capital:Obj;terms:Obj;agreements:Obj[];needs:Obj[];commitments:Obj[]};
// Roles visibles del estado económico; no inferir membresía institucional ni facultad efectiva.
export function financialParticipants(obs:FinancialObservation):Participant[]{
 const people=new Map<string,Map<ParticipantRole,Set<string>>>();
 function add(actor:unknown,role:ParticipantRole,scope:string){const key=id(actor);let roles=people.get(key);if(!roles){roles=new Map();people.set(key,roles);}let scopes=roles.get(role);if(!scopes){scopes=new Set();roles.set(role,scopes);}scopes.add(scope);}
 for(const a of obs.agreements)add(a.funderId,'Financiador',`Acuerdo ${id(a.agreementId)}`);
 for(const c of obs.commitments){const scope=`Compromiso ${id(c.commitmentId)}`;add(c.funderId,'Financiador',scope);add(c.refundOwnerId,'Titular de devolución',scope);}
 for(const n of obs.needs){const scope=`Necesidad ${id(n.needId)}`;add(n.beneficiaryId,'Beneficiario',scope);add(n.recipientId,'Destinatario',scope);add(n.valuationAuthorityId,'Autoridad de valoración',scope);add(n.authorizationAuthorityId,'Autoridad de autorización',scope);}
 return [...people].map(([id,roles])=>({id,roles:[...roles].map(([role,scopes])=>({role,scopes:[...scopes]}))}));
}
function observation(v:unknown,w:string,j:string):FinancialObservation{
 const x=object(v),c=object(x.capital),t=object(x.terms);
 need(c.workspaceId===w&&c.projectId===j&&c.profile==='dual-adaptive/v2'&&c.head===t.head&&c.phase===t.phase&&typeof t.termsReady==='boolean');
 phase(c.phase);natural(c.head,MAX64);for(const k of ['currencyId','unitId','assetId'])id(c[k]);for(const k of ['Q','capital','disbursed','returned','remaining','recognized'])natural(c[k]);
 const agreements=rows(t.agreements,512),needs=rows(t.needs,512),commitments=rows(c.commitments,512);
 for(const a of agreements){id(a.agreementId);id(a.funderId);natural(a.totalLimit);natural(a.spent);}
 for(const n of needs){id(n.needId);id(n.categoryId);id(n.beneficiaryId);id(n.recipientId);id(n.valuationAuthorityId);id(n.authorizationAuthorityId);natural(n.paid);natural(object(n.valuation).amount);natural(object(n.authorization).limit);need(n.coverage==='FULL_REQUIRED'||n.coverage==='PARTIAL_ALLOWED');}
 for(const k of commitments){id(k.commitmentId);id(k.agreementId);id(k.funderId);id(k.refundOwnerId);for(const field of ['capital','disbursed','returned','remaining','recognized'])natural(k[field]);}
 return {capital:c,terms:t,agreements,needs,commitments};
}
const CONFIG_LIMIT=8*1024*1024;
type OperationalKind='openProject'|'configureTerms'|'accreditIncome';
type FinancialKind=OperationalKind|'applyIncome';
function operationalKind(v:unknown):v is OperationalKind{return v==='openProject'||v==='configureTerms'||v==='accreditIncome';}
const bodyLimit=(kind:FinancialKind)=>kind==='configureTerms'?CONFIG_LIMIT:8192;
function openingReceipt(v:unknown){const r=object(v);need(r.status==='Configured'&&r.head==='0'&&r.financialExecution===false);natural(r.acceptedAt,MAX64);return r;}
function operationalReceipt(kind:OperationalKind,v:unknown,command:Obj){if(kind==='openProject')return openingReceipt(v);if(kind==='accreditIncome'){const r=object(v);need(r.status==='Accredited'&&r.evidenceId===command.evidenceId&&r.financialExecution===false&&Object.keys(r).length===3);return r;}const r=object(v);need(r.status==='Configured'&&r.head==='0'&&r.externalTransfer===false&&Object.keys(r).length===3);return r;}
function incomeReceipt(v:unknown,command:Obj){
 const r=object(v);need(r.status==='Accounted'&&r.workspaceId===command.workspaceId&&r.projectId===command.projectId&&r.operation===command.operation&&r.evidenceId===command.evidenceId&&r.commitmentId===command.commitmentId&&r.amount===object(command.amount).$bigint&&r.predecessor===object(command.expectedHead).$bigint&&r.successor===String(BigInt(natural(r.predecessor))+1n)&&r.commitmentVersion===String(BigInt(natural(object(command.commitmentVersion).$bigint))+1n)&&r.institutionalAccounting===true&&r.externalTransfer===false);natural(r.acceptedAt,MAX64);return r;
}
// Sólo errores inequívocos del servidor anterior a una confirmación. Otros se conservan.
const knownRejection=(status:number,code:unknown)=>({400:['invalid_body','invalid_request','request_aborted'],401:['authentication_required'],403:['origin_denied','authority_denied'],409:['session_changed'],503:['admission_busy']} as Record<number,string[]>)[status]?.includes(String(code))===true;
export function createFinancialClient({principal,workspace,journal,transport=fetch}:{principal:string;workspace:string;journal:Journal;transport?:typeof fetch}){
 need(principalId(principal));id(workspace);
 const scope='financial-v2/'+principal+'/'+workspace,base='/api/financial/v2/workspaces/'+workspace+'/';
 const pending=()=>journal.get(scope);
 async function send(action:string,body:string,limit=8192){need(encoder.encode(body).byteLength<=limit,'Solicitud demasiado extensa.');return transport(base+action,{method:'POST',headers:{'Content-Type':'application/json','X-GF-Principal':principal},credentials:'same-origin',cache:'no-store',redirect:'error',body});}
 async function read(action:string,args:unknown[],limit=8192){const r=await send(action,canonicalWire(args),limit);need(r.ok,`Consulta no confirmada (HTTP ${r.status}).`);return r.json();}
 const hash=(body:string)=>digest(['grantflow/ui-financial-pending/v1',scope,body]);
 async function checked(p:Pending){need(p.scope===scope&&(operationalKind(p.action)||p.action==='applyIncome')&&uuid(p.key)&&p.archiveDigest===null&&isDigest(p.digest)&&typeof p.body==='string'&&encoder.encode(p.body).byteLength<=bodyLimit(p.action));const a=JSON.parse(p.body);need(Array.isArray(a)&&canonicalWire(a)===p.body&&await hash(p.body)===p.digest,'Registro local inconsistente. No se envió ninguna operación.');if(p.action==='applyIncome'){need(a.length===1&&object(a[0]).workspaceId===workspace&&object(a[0]).requestId===p.key);}else need(a.length===4&&a[0]===workspace&&a[1]===p.key&&a[2]===p.action&&object(a[3]).workspaceId===workspace);return a;}
 async function execute(kind:FinancialKind,command:Obj){
  need(command.workspaceId===workspace);id(command.projectId);
  const key=crypto.randomUUID();if(kind==='applyIncome')command={...command,requestId:key};const body=canonicalWire(kind==='applyIncome'?[command]:[workspace,key,kind,command]);
  need(encoder.encode(body).byteLength<=bodyLimit(kind),'Solicitud demasiado extensa para esta interfaz. No se reservó ni envió.');
  const p:Pending={scope,key,action:kind,body,digest:await hash(body),archiveDigest:null};
  await checked(p);await journal.reserve(p);
  const r=await send(kind==='applyIncome'?'applyIncome':'executeOperational',body,bodyLimit(kind)),result=await r.json();
  if(!r.ok){if(knownRejection(r.status,object(result).error)||(kind==='configureTerms'&&r.status===422&&object(result).error==='configuration_rejected')||((kind==='accreditIncome'||kind==='applyIncome')&&r.status===422&&object(result).error==='capital_rejected')){await journal.clear(scope,key);throw Error(r.status===422?'Operación rechazada sin confirmación. Revisá vigencias, referencias, facultades, evidencia y estado actualizado del proyecto.':'Operación rechazada (HTTP '+r.status+'). No se confirmó.');}throw Error('Resultado no confirmado. Consultá el recibo antes de continuar.');}
  const receipt=kind==='applyIncome'?incomeReceipt(result,command):operationalReceipt(kind,result,command);await journal.clear(scope,key);return receipt;
 }
 return Object.freeze({pending,
  async listProjects(after:string|null=null){if(after!==null)id(after);return catalog(await read('listProjects',[workspace,after]),workspace,after);},
  async observe(project:string){id(project);return observation(await read('readObservation',[workspace,project]),workspace,project);},
  async open(d:OpeningDraft){return execute('openProject',openingCommand(workspace,d,Date.now()));},
  async configure(command:Obj){return execute('configureTerms',command);},
  async accredit(command:Obj){return execute('accreditIncome',command);},
  async applyIncome(command:Obj){return execute('applyIncome',command);},
  async reconcile(){const p=await pending();if(!p)return null;const args=await checked(p);need(operationalKind(p.action)||p.action==='applyIncome');const r=object(await read(p.action==='applyIncome'?'reconcileMutation':'reconcileOperational',p.action==='applyIncome'?[workspace,'applyIncome',args]:args,bodyLimit(p.action)));
   if(r.status==='Confirmed'){const receipt=p.action==='applyIncome'?incomeReceipt(r.receipt,object(args[0])):operationalReceipt(p.action,r.receipt,object(args[3]));await journal.clear(scope,p.key);return {status:'Confirmed',receipt};}
   need(r.status==='NotObserved'||r.status==='Conflict');return {status:r.status};
  }
 });
}
