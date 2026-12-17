import type {DraftField} from './draft-form.ts';
import {inspectFields} from './draft-form.ts';
import {openingCommand} from './financial-institutional.ts';
import type {Catalog,OpeningDraft} from './financial-institutional.ts';
const id=(key:string,label:string,help?:string):DraftField=>({kind:'id',key,label,help});
const qty=(key:string,label:string,help?:string):DraftField=>({kind:'quantity',key,label,help});
const date=(key:string,label:string):DraftField=>({kind:'datetime-local',key,label});
export function openingSteps(actors:Catalog['configureActors']):{title:string;help:string;fields:DraftField[]}[]{return [
 {title:'Proyecto',help:'Identidad, moneda presupuestaria y activo de registro. No se acredita capital al constituir.',fields:[id('projectId','Identificador del proyecto'),{kind:'choice',key:'openerId',label:'Facultad de constitución',options:actors.map(a=>({value:a.actorId,label:a.actorId+' · '+a.organizationId}))},id('currencyId','Moneda presupuestaria','Ej. ARS.'),id('unitId','Unidad monetaria menor','Ej. ARS-centavo.'),id('assetId','Identificador de la unidad del activo (no importe)','Ej. ARS-centavo o lovelace. No escribas una cantidad de dinero aquí.'),qty('Q','Precisión (cuantos por unidad monetaria menor)'),date('validUntil','Vencimiento del proyecto (hora local)')]},
 {title:'Acuerdo inicial',help:'El límite acumulado no es un aporte ni una obligación de pago.',fields:[id('agreementId','Identificador del acuerdo'),id('funderId','Identidad económica del financiador'),id('agreementEvidenceId','Referencia de evidencia del acuerdo'),date('agreementValidUntil','Vencimiento del acuerdo (hora local)'),qty('totalLimit','Límite acumulado (cuantos)')]}
];}
export function openingIssue(workspace:string,draft:OpeningDraft,actors:Catalog['configureActors'],at:number){
 const issue=inspectFields(openingSteps(actors).flatMap(s=>s.fields),draft,'$');if(issue)return issue;
 try{openingCommand(workspace,draft,at);return null;}catch(e){return {path:'$',message:e instanceof Error?e.message:'Datos inválidos.'};}
}
export function newOpeningDraft():OpeningDraft{return {projectId:'',openerId:'',currencyId:'',unitId:'',assetId:'',Q:'1',validUntil:'',agreementId:'',funderId:'',agreementEvidenceId:'',agreementValidUntil:'',totalLimit:''};}
