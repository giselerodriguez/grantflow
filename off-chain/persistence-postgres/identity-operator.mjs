// Instrumento administrativo separado del servidor HTTP. Sin SQL libre ni pool financiero.
import {readerConfig} from './connection.mjs';
import {institutionalPrincipal} from './institutional-gateway.mjs';
import {pathToFileURL} from 'node:url';
const caps=['Read','OwnReceipt','Configure','Accredit','Write','Consent','Execute'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const principal=x=>typeof x==='string'&&/^iss-v1:[0-9a-f]{64}$/.test(x);
const bool=x=>x==='true'||x==='false';
const commands=Object.freeze({
 'set-principal':{fn:'set_principal',types:['text','boolean'],checks:[principal,bool]},
 'add-organization':{fn:'add_organization',types:['gf_fin.ident'],checks:[id]},
 'add-workspace':{fn:'add_workspace',types:['gf_fin.ident'],checks:[id]},
 'set-membership':{fn:'set_membership',types:['text','gf_fin.ident','boolean'],checks:[principal,id,bool]},
 'set-workspace-org':{fn:'set_workspace_org',types:['gf_fin.ident','gf_fin.ident','boolean'],checks:[id,id,bool]},
 'issue-grant':{fn:'issue_grant',types:['text','gf_fin.ident','gf_fin.ident','text','gf_fin.ident'],checks:[principal,id,id,x=>caps.includes(x),id]},
 'revoke-grant':{fn:'revoke_grant',types:['text','gf_fin.ident','text','gf_fin.ident'],checks:[principal,id,x=>caps.includes(x),id]},
});
const adminFunctions=[...Object.values(commands).map(c=>'admin_'+c.fn),'admin_read_directory'];
const reject=()=>new Error('operator_request_invalid');
export function operatorCommand(argv){
 if(!Array.isArray(argv)||argv.some(x=>typeof x!=='string'))throw reject();const [action,...args]=argv;
 if(action==='directory'){
  const [kind,...v]=args;let p=null,w=null,c=null,a=null;
  if(['principals','organizations','workspaces'].includes(kind)){if(v.length>1)throw reject();a=v[0]??null;}
  else if(kind==='memberships'){if(v.length<1||v.length>2||!principal(v[0]))throw reject();[p,a=null]=v;}
  else if(kind==='workspaceOrganizations'){if(v.length<1||v.length>2||!id(v[0]))throw reject();[w,a=null]=v;}
  else if(kind==='grants'){if(v.length<3||v.length>4||!principal(v[0])||!id(v[1])||!caps.includes(v[2]))throw reject();[p,w,c,a=null]=v;}
  else throw reject();
  if(a!==null&&!(kind==='principals'?principal(a):id(a)))throw reject();
  return {read:true,sql:'SELECT gf_fin.admin_read_directory($1::text,$2::text,$3::gf_fin.ident,$4::text,$5::text) AS result',params:[kind,p,w,c,a]};
 }
 if(!Object.hasOwn(commands,action))throw reject();const cmd=commands[action];if(args.length!==cmd.checks.length||!cmd.checks.every((f,i)=>f(args[i])))throw reject();
 if(action==='issue-grant'||action==='revoke-grant'){const [c,a]=args.slice(-2);if(['Read','OwnReceipt'].includes(c)&&a!=='workspace')throw reject();}
 return {read:false,sql:`SELECT gf_fin.admin_${cmd.fn}(${cmd.types.map((t,i)=>`$${i+1}::${t}`).join(',')}) AS result`,params:args.map((x,i)=>cmd.types[i]==='boolean'?x==='true':x)};
}
// Verificar el login efectivo y todo el conjunto de funciones, no sólo una etiqueta de rol.
const guard=`SELECT current_user::text AS role,session_user::text AS login,
 NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) AS restricted,
 coalesce(current_setting('gf.fin_principal',true),'')='' AND coalesce(current_setting('gf.fin_workspace',true),'')='' AND coalesce(current_setting('gf.fin_accepted_at',true),'')='' AND current_setting('row_security')='on' AS clean,
 ARRAY(SELECT r.rolname::text FROM pg_roles r WHERE r.rolname<>session_user AND pg_has_role(session_user,r.oid,'MEMBER')) AS memberships,
 ARRAY(SELECT p.proname::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='gf_fin' AND has_function_privilege(session_user,p.oid,'EXECUTE')) AS functions,
 NOT has_schema_privilege(session_user,'gf_fin','CREATE') AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND CASE WHEN c.relkind IN ('r','p') THEN (has_table_privilege(session_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(session_user,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) WHEN c.relkind='S' THEN has_sequence_privilege(session_user,c.oid,'USAGE,SELECT,UPDATE') ELSE false END) AS "noDirectAcl"
 FROM pg_roles WHERE rolname=session_user`;
export async function runIdentityOperator(client,argv){
 const cmd=operatorCommand(argv);let committing=false,started=false;
 try{
  const r=await client.query(guard),a=r.rows?.length===1?r.rows[0]:null;
  if(!a||a.role!==a.login||a.restricted!==true||a.clean!==true||a.noDirectAcl!==true||a.memberships?.length!==1||a.memberships[0]!=='gf_fin_identity_admin'||a.functions?.length!==adminFunctions.length||!adminFunctions.every(x=>a.functions.includes(x)))throw Error('operator_role_denied');
  const clean=await client.query('DISCARD ALL');if(clean.command!=='DISCARD')throw Error('operator_protocol');
  const b=await client.query(cmd.read?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE');if(b.command!=='BEGIN')throw Error('operator_protocol');started=true;
  const result=await client.query(cmd.sql,cmd.params);if(result.rows?.length!==1||!Object.hasOwn(result.rows[0],'result'))throw Error('operator_protocol');
  committing=true;const end=await client.query('COMMIT');if(end.command!=='COMMIT')throw Error('operator_protocol');return {status:cmd.read?'Read':'Confirmed',result:result.rows[0].result};
 }catch(e){if(committing&&!cmd.read)throw Error('operator_outcome_unknown');if(started&&!committing)try{await client.query('ROLLBACK');}catch{}throw e;}
}
export function operatorConfig(env=process.env){
 const file=env.GF_FIN_OPERATOR_PASSWORD_FILE;if(!file||[env.GF_FIN_READER_PASSWORD_FILE,env.GF_FIN_WRITER_PASSWORD_FILE].includes(file))throw Error('operator_password_separation');
 const cfg=readerConfig({GF_POSTGRES_READER_PASSWORD_FILE:file,GF_POSTGRES_POOL_MAX:'1'});
 return {...cfg,port:55441,database:'grantflow_financial',user:'gf_fin_operator',application_name:'grantflow-identity-operator',options:'-c search_path=pg_catalog -c row_security=on -c default_transaction_read_only=off'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let client;try{
  const args=process.argv.slice(2);
  if(args[0]==='principal'&&args.length===3){console.log(institutionalPrincipal(args[1],args[2]));}
  else{operatorCommand(args);const {default:pg}=await import('pg');client=new pg.Client(operatorConfig());await client.connect();console.log(JSON.stringify(await runIdentityOperator(client,args)));}
 }catch(e){console.error(e?.message==='operator_outcome_unknown'?'Resultado administrativo incierto: consultar directorio antes de decidir; no repetir automáticamente.':'Operación administrativa no confirmada. Revisar configuración, rol y argumentos.');process.exitCode=1;}
 finally{await client?.end().catch(()=>{});}
}
