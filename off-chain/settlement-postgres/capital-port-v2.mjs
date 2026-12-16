// Puerto de confianza para el corte de capital. Un cliente por rol, sin reintentos.
// No recibe JSON HTTP crudo ni autentica hechos de un proveedor externo.
const max=(1n<<256n)-1n;
const fields={
 open:['workspaceId','projectId','openerId','currencyId','unitId','assetId','Q','at','validFrom','validUntil','agreementId','funderId','agreementEvidenceId','agreementValidFrom','agreementValidUntil','totalLimit'],
 accredit:['workspaceId','projectId','evidenceId','sourceId','externalRef','commitmentId','agreementId','funderId','refundOwnerId','assetId','amount','creditedAt','evidenceSha256'],
 apply:['workspaceId','projectId','requestId','operation','expectedHead','at','commitmentId','agreementId','agreementVersion','agreementEvidenceId','commitmentVersion','funderId','refundOwnerId','amount','validFrom','validUntil','evidenceId']
};
const integers=new Set(['Q','at','validFrom','validUntil','agreementValidFrom','agreementValidUntil','totalLimit','amount','creditedAt','expectedHead','agreementVersion','commitmentVersion']);
const id=v=>typeof v==='string'&&v.length>0&&v.length<=128&&!/[^A-Za-z0-9._:-]/.test(v);
function identifier(v){if(!id(v))throw new TypeError('identifier');return v;}
function encode(kind,command){
 const ks=fields[kind];
 if(!command||Object.getPrototypeOf(command)!==Object.prototype||Reflect.ownKeys(command).length!==ks.length)throw new TypeError('command shape');
 const out={};for(const k of ks){const d=Object.getOwnPropertyDescriptor(command,k);if(!d?.enumerable||!('value'in d))throw new TypeError('command field');const v=d.value;
  if(integers.has(k)){if(typeof v!=='bigint'||v<0n||v>max)throw new TypeError('integer:'+k);out[k]=v.toString();}
  else if(k==='evidenceSha256'){if(typeof v!=='string'||v.length!==64||/[^0-9a-f]/.test(v))throw new TypeError('evidence digest');out[k]=v;}
  else out[k]=identifier(v);
 }
 return JSON.stringify(out);
}
// Mismo wire para ejecutar y reconciliar; no se reconstruye el comando desde el recibo.
export const encodeIncomeMutation=command=>encode('apply',command);
export const encodeProjectOpening=command=>encode('open',command);
export const encodeIncomeAccreditation=command=>encode('accredit',command);
function query(client){if(!client||typeof client.query!=='function')throw new TypeError('SQL client');return async (sql,args)=>{const r=await client.query(sql,args);if(r?.rows?.length!==1||!Object.hasOwn(r.rows[0],'result'))throw new Error('SQL result unknown');return r.rows[0].result;};}
export function createCapitalConfigurator(client){const q=query(client);return Object.freeze({openProject:command=>q('SELECT gf_fin.open_capital_project_v2($1::jsonb) AS result',[encodeProjectOpening(command)])});}
export function createIncomeAttestor(client){const q=query(client);return Object.freeze({accreditIncome:command=>q('SELECT gf_fin.accredit_income($1::jsonb) AS result',[encodeIncomeAccreditation(command)])});}
export function createCapitalWriter(client){const q=query(client);return Object.freeze({applyIncome:command=>q('SELECT gf_fin.apply_income($1::jsonb) AS result',[encodeIncomeMutation(command)]),readReceipt:(workspace,project,request)=>q('SELECT gf_fin.read_receipt($1::gf_fin.ident,$2::gf_fin.ident,$3::gf_fin.ident) AS result',[identifier(workspace),identifier(project),identifier(request)])});}
export function createCapitalReader(client){const q=query(client);return Object.freeze({readCapital:(workspace,project)=>q('SELECT gf_fin.read_capital($1::gf_fin.ident,$2::gf_fin.ident) AS result',[identifier(workspace),identifier(project)]),readIncome:(workspace,project,evidence)=>q('SELECT gf_fin.read_income($1::gf_fin.ident,$2::gf_fin.ident,$3::gf_fin.ident) AS result',[identifier(workspace),identifier(project),identifier(evidence)])});}
