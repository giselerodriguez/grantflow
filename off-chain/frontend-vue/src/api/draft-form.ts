// Esquema de edición, no motor de reglas financieras. El servidor decide la validez semántica.
import type { Obj } from './contracts.ts';
import type { DraftPreview } from './client.ts';
type Base = { key: string; label: string; help?: string; reference?: 'needs' | 'agreements' | 'categories'; money?: boolean; optional?: boolean };
export type DraftField = Base & (
  { kind: 'id' | 'label' | 'quantity' | 'datetime-local' } |
  { kind: 'choice'; options: { value: string; label: string }[] } |
  { kind: 'group'; fields: DraftField[] } |
  { kind: 'rows'; fields: DraftField[]; max: number; min?: number } |
  { kind: 'ids'; max: number; min?: number }
);
const id = (key:string,label:string,help?:string):DraftField => ({key,label,kind:'id',help});
const qty = (key:string,label:string,help?:string):DraftField => ({key,label,kind:'quantity',help});
const money = (key:string,label:string):DraftField => ({key,label,kind:'quantity',money:true});
const reference = (key:string,label:string,source:NonNullable<Base['reference']>):DraftField => ({key,label,kind:'id',reference:source});
const group = (key:string,label:string,fields:DraftField[]):DraftField => ({key,label,kind:'group',fields});
const win = (key='window',label='Vigencia'):DraftField => group(key,label,[qty('validFrom','Inicio inclusive'),qty('validUntil','Fin exclusivo')]);
const rows = (key:string,label:string,fields:DraftField[],max:number,min=0):DraftField => ({key,label,kind:'rows',fields,max,min});
const ids = (key:string,label:string,min=0):DraftField => ({key,label,kind:'ids',max:512,min});
export const draftSteps: {title:string;help:string;fields:DraftField[]}[] = [
  {title:'Proyecto',help:'El ID de catálogo identifica esta simulación; los IDs económicos identifican el contexto que se conserva al bifurcar.',fields:[
    group('metadata','Identidad visible',[id('id','Identificador de catálogo'),{key:'label',label:'Nombre visible del escenario',kind:'label'}]),
    group('scope','Identidad económica',[id('scenarioId','ID de contexto económico'),id('projectId','ID de proyecto')]),
    group('denomination','Denominación nominal',[id('currencyId','Moneda presupuestaria (ej. ARS)'),id('unitId','Unidad de cuenta (ej. ARS-centavo)')]),
    qty('at','Instante entero de génesis','No es una fecha de calendario. Usá una escala temporal consistente.'),win('projectWindow','Vigencia del proyecto') ]},
  {title:'Participantes',help:'Usá identificadores estables de organizaciones o actores. Un mismo ID puede aparecer en distintos roles. Todavía no hay un padrón de nombres descriptivos.',fields:[id('openerId','Actor que abre el proyecto'),ids('closingAuthorities','Autoridades explícitas de cierre',1)]},
  {title:'Necesidades',help:'Valoración y autorización tienen importes y vencimientos independientes. Los importes se guardan en la unidad mínima declarada; para ARS-centavo podés ingresar pesos y centavos.',fields:[rows('needs','Necesidades',[
    id('needId','ID de necesidad'),id('categoryId','ID de categoría'),id('beneficiaryId','ID de beneficiario'),id('recipientId','ID de destinatario'),id('valuationAuthorityId','ID de autoridad de valoración'),id('authorizationAuthorityId','ID de autoridad de autorización'),
    {kind:'choice',key:'coverage',label:'Cobertura',options:[{value:'PARTIAL_ALLOWED',label:'Parcial permitida'},{value:'FULL_REQUIRED',label:'Íntegra requerida'}]},
    group('valuation','Valoración',[money('amount','Importe positivo'),win()]),group('authorization','Autorización',[money('limit','Límite (cero permitido)'),win()])],512)]},
  {title:'Acuerdos',help:'Un límite no constituye capital. Cada límite acumulado es independiente; declaralos explícitamente.',fields:[rows('agreements','Acuerdos',[
    id('agreementId','ID de acuerdo'),id('funderId','ID de financiador'),money('totalLimit','Límite total'),win(),
    rows('categories','Límites por categoría',[reference('categoryId','ID de categoría','categories'),money('limit','Límite')],8192,1),rows('needs','Límites por necesidad',[reference('needId','ID de necesidad existente','needs'),money('limit','Límite')],8192)],512)]},
  {title:'Políticas',help:'Las representaciones son hipotéticas, no credenciales ni consentimientos. No se generan políticas por defecto.',fields:[rows('revisionPolicies','Políticas de revisión de acuerdos',[reference('agreementId','ID de acuerdo existente','agreements'),win(),ids('requiredParties','Partes requeridas',1),rows('grants','Representaciones explícitas',[id('partyId','ID de parte'),id('actorId','ID de representante'),win()],512,1)],512)]},
];
export function blankRecord(fields:DraftField[]):Obj {
  return Object.fromEntries(fields.map(f=>[f.key,f.kind==='group'?blankRecord(f.fields):f.kind==='rows'||f.kind==='ids'?[]:'']));
}
export function newDraft():Obj {
  return {version:'hypothetical-project-draft/v1',...blankRecord(draftSteps.flatMap(s=>s.fields))};
}
export function rowList(value:unknown):unknown[] { return value as unknown[]; }
export function childRecord(value:unknown):Obj { return value as Obj; }
export const MAX_DRAFT_QUANTITY=(1n<<256n)-1n;
export type DraftIssue = {path:string;message:string};
function scalarIssue(f:DraftField,value:unknown):string|null {
  if(typeof value!=='string')return 'Ingresá un valor de texto.';
  if(f.optional&&value==='')return null;
  if(f.kind==='id'&&(!value.length||value.length>128||/[^A-Za-z0-9._:-]/.test(value)))return 'ID obligatorio: hasta 128 caracteres ASCII permitidos (letras, números, . _ : -).';
  if(f.kind==='label'&&(!value.length||value.length>128||value!==value.trim()||/[\u0000-\u001f\u007f]/.test(value)))return 'Nombre obligatorio, hasta 128 caracteres y sin espacios exteriores.';
  if(f.kind==='quantity'&&(!value.length||value.length>78||/[^0-9]/.test(value)||(value.length>1&&value[0]==='0')||BigInt(value)>MAX_DRAFT_QUANTITY))return 'Ingresá un entero decimal canónico entre 0 y 2^256−1.';
  if(f.kind==='datetime-local'&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(value)||!Number.isSafeInteger(Date.parse(value))))return 'Ingresá una fecha y hora local válidas.';
  if(f.kind==='choice'&&!f.options.some(o=>o.value===value))return 'Elegí una opción explícitamente.';
  return null;
}
export function inspectFields(fields:DraftField[],data:Obj,prefix:string):DraftIssue|null {
  for(const f of fields){
    const path=`${prefix}.${f.key}`,v=data[f.key];
    if(f.kind==='group'){const issue=inspectFields(f.fields,childRecord(v),path);if(issue)return issue;}
    else if(f.kind==='rows'||f.kind==='ids'){
      const items=rowList(v);if(items.length<(f.min??0)||items.length>f.max)return {path,message:`Cantidad requerida: ${f.min??0} a ${f.max}.`};
      for(let i=0;i<items.length;i++){
        const itemPath=`${path}[${i}]`;
        const issue=f.kind==='rows'?inspectFields(f.fields,childRecord(items[i]),itemPath):(()=>{const message=scalarIssue({kind:'id',key:'',label:f.label},items[i]);return message?{path:itemPath,message}:null;})();
        if(issue)return issue;
      }
    }else{const message=scalarIssue(f,v);if(message)return {path,message};}
  }
  return null;
}
export function firstDraftIssue(draft:Obj):DraftIssue|null {return inspectFields(draftSteps.flatMap(s=>s.fields),draft,'$');}
export function stepForPath(path:string):number { const key=/^\$\.([A-Za-z]+)/.exec(path)?.[1];return draftSteps.findIndex(s=>s.fields.some(f=>f.key===key)); }
export function emptyProject(draft:Obj):boolean {return rowList(draft.needs).length===0||rowList(draft.agreements).length===0;}
export type DraftReview = {generation:number;pending:boolean;preview:DraftPreview|null;snapshot:string|null};
export function newReview():DraftReview {return {generation:0,pending:false,preview:null,snapshot:null};}
export function invalidateReview(state:DraftReview) {state.generation++;state.pending=false;state.preview=null;state.snapshot=null;}
export async function prepareReview(state:DraftReview,draft:Obj,prepare:(draft:Obj)=>Promise<DraftPreview|null>):Promise<boolean> {
  invalidateReview(state);const ticket=state.generation,snapshot=JSON.stringify(draft);state.pending=true;
  try{
    const result=await prepare(JSON.parse(snapshot) as Obj);
    if(state.generation!==ticket||!result||JSON.stringify(draft)!==snapshot)return false;
    state.snapshot=snapshot;state.preview=result;return true;
  }finally{if(state.generation===ticket)state.pending=false;}
}
// Consume la revisión antes de la primera espera. No puede reutilizarse tras un intento.
export function takeReview(state:DraftReview,draft:Obj):{draft:Obj;preview:DraftPreview}|null {
  if(state.pending||!state.preview||!state.snapshot||state.snapshot!==JSON.stringify(draft)){invalidateReview(state);return null;}
  const result={draft:JSON.parse(state.snapshot) as Obj,preview:state.preview};invalidateReview(state);return result;
}
export function fieldId(path:string):string {return `draft-${path.replace(/[^A-Za-z0-9]+/g,'-')}`;}
