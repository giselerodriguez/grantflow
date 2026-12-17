// Formulario de capital: evidencia y registro contable son comandos independientes.
import {isId,isDigest} from './contracts.ts';
import type {Obj} from './contracts.ts';
import type {FinancialObservation,OwnFaculty} from './financial-institutional.ts';
import type {DraftField} from './draft-form.ts';
const id=(key:string,label:string,help?:string):DraftField=>({key,label,kind:'id',help});
const date=(key:string,label:string):DraftField=>({key,label,kind:'datetime-local'});
const qty=(key:string,label:string):DraftField=>({key,label,kind:'quantity'});
export type CapitalMode='accredit'|'commit'|'expand';
export function capitalFields(mode:CapitalMode,obs:FinancialObservation,faculties?:OwnFaculty[]):DraftField[]{
 const funders=new Set(faculties?.filter(f=>f.capability==='Write').map(f=>f.actorId));
 const allowed=faculties===undefined?obs.agreements:obs.agreements.filter(a=>mode==='accredit'||funders.has(String(a.funderId)));
 const ids=new Set(allowed.map(a=>a.agreementId));return [
 {key:'agreementId',label:'Acuerdo de financiación',kind:'choice' as const,options:allowed.map(a=>({value:String(a.agreementId),label:`${a.agreementId} · ${a.funderId}`}))},
 mode==='expand'?{key:'commitmentId',label:'Compromiso existente',kind:'choice' as const,options:obs.commitments.filter(c=>ids.has(c.agreementId)).map(c=>({value:String(c.commitmentId),label:`${c.commitmentId} · ${c.agreementId}`}))}:id('commitmentId','Identificador del compromiso'),
 ...(mode==='expand'?[]:[id('refundOwnerId','Titular de devolución')]),
 id('evidenceId','Identificador de evidencia del ingreso'),qty('amount',`Importe en ${obs.capital.assetId} (unidades enteras)`),
 ...(mode==='accredit'?[faculties===undefined?id('sourceId','Fuente autorizada de acreditación'):{key:'sourceId',label:'Fuente autorizada de acreditación',kind:'choice' as const,options:faculties.filter(f=>f.capability==='Accredit').map(f=>({value:f.actorId,label:`${f.actorId} · ${f.organizationId}`}))},id('externalRef','Referencia externa del ingreso'),id('evidenceSha256','SHA-256 del comprobante','Huella de evidencia real; no se genera una acreditación a partir de una promesa.'),date('creditedAt','Fecha y hora del ingreso')]:mode==='commit'?[date('validUntil','Vencimiento del compromiso')]:[])
 ];}
const MAX64=(1n<<64n)-1n,MAX256=(1n<<256n)-1n;
function req(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg);}
function ident(v:unknown){req(isId(v),'Identificador inválido.');return v;}
function integer(v:unknown,max=MAX64){req(typeof v==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(v)&&BigInt(v)<=max,'Cantidad entera fuera de rango.');return {$bigint:v};}
function instant(v:unknown){const t=typeof v==='string'?Date.parse(v):NaN;req(Number.isSafeInteger(t)&&t>=0,'Fecha inválida.');return t;}
export function capitalCommand(w:string,obs:FinancialObservation,mode:CapitalMode,d:Obj,now:number):Obj{
 const c=obs.capital;req(c.workspaceId===w&&c.profile==='dual-adaptive/v2'&&c.phase==='Open'&&obs.terms.termsReady===true,'El proyecto debe estar abierto y configurado.');req(Number.isSafeInteger(now)&&now>=0&&BigInt(now)>=BigInt(integer(c.lastAt).$bigint),'Actualizá el proyecto y revisá el reloj.');
 const a=obs.agreements.find(a=>a.agreementId===d.agreementId);req(a,'Seleccioná un acuerdo.');const t=BigInt(now);req(BigInt(integer(a.validFrom).$bigint)<=t&&t<BigInt(integer(a.validUntil).$bigint),'El acuerdo no está vigente.');
 const commitment=obs.commitments.find(x=>x.commitmentId===d.commitmentId);const amount=integer(d.amount);req(BigInt(amount.$bigint)>0n,'El ingreso debe ser positivo.');
 const common={workspaceId:ident(w),projectId:ident(c.projectId),agreementId:ident(a.agreementId),funderId:ident(a.funderId),commitmentId:ident(d.commitmentId),evidenceId:ident(d.evidenceId),amount};
 if(mode==='accredit'){const credited=instant(d.creditedAt);req(credited<=now&&isDigest(d.evidenceSha256),'Revisá la fecha del ingreso y el SHA-256 del comprobante.');if(commitment)req(commitment.agreementId===a.agreementId&&commitment.refundOwnerId===d.refundOwnerId,'La evidencia debe corresponder al compromiso existente.');return {...common,refundOwnerId:ident(d.refundOwnerId),sourceId:ident(d.sourceId),externalRef:ident(d.externalRef),assetId:ident(c.assetId),creditedAt:integer(String(credited)),evidenceSha256:d.evidenceSha256};}
 req(mode==='commit'||mode==='expand','Operación inválida.');let vf,vu,cv,owner;
 if(mode==='commit'){req(!commitment,'El compromiso ya existe. Usá ampliación.');vf=integer(String(now));vu=integer(String(instant(d.validUntil)));cv=integer('0',MAX256);owner=ident(d.refundOwnerId);}
 else{req(commitment&&commitment.agreementId===a.agreementId&&commitment.funderId===a.funderId,'Seleccioná un compromiso del acuerdo.');vf=integer(commitment.validFrom);vu=integer(commitment.validUntil);cv=integer(commitment.version,MAX256);owner=ident(commitment.refundOwnerId);req(BigInt(integer(commitment.capital).$bigint)+BigInt(amount.$bigint)<=MAX64,'El capital excedería la capacidad contable del compromiso.');}
 req(BigInt(vf.$bigint)<=t&&t<BigInt(vu.$bigint),'Vigencia del compromiso inválida.');return {...common,refundOwnerId:owner,operation:mode==='commit'?'CommitFunds':'ExpandFunds',expectedHead:integer(c.head,MAX256),at:integer(String(now)),agreementVersion:integer(a.version,MAX256),agreementEvidenceId:ident(a.evidenceId),commitmentVersion:cv,validFrom:vf,validUntil:vu};
}
