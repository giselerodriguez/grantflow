import {createHash} from 'node:crypto';
import {measure,measureSync} from '../observability/financial-telemetry.mjs';
import {CommitOutcomeUnknown} from '../persistence-postgres/writer-connection.mjs';
import {AuthorityDenied} from '../persistence-postgres/authority-transaction.mjs';
const deny=()=>new AuthorityDenied();
const validPrincipal=p=>typeof p==='string'&&p.length===71&&/^iss-v1:[0-9a-f]{64}$/.test(p);
export const validEpoch=e=>typeof e==='string'&&!/[^0-9]/.test(e)&&/^[1-9][0-9]{0,18}$/.test(e)&&BigInt(e)<=9223372036854775807n;
const allowed={read:['gf_fin_runtime_reader','gf_fin_reader'],write:['gf_fin_runtime_writer','gf_fin_config','gf_fin_attestor','gf_fin_writer','gf_fin_consenter']};
// Check transitive membership, not only the two group names. No arbitrary SQL exposed.
const guard=`SELECT current_user::text AS role,session_user::text AS login,
 NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) AS restricted,
 coalesce(current_setting('gf.fin_principal',true),'')='' AND coalesce(current_setting('gf.fin_workspace',true),'')='' AND coalesce(current_setting('gf.fin_accepted_at',true),'')='' AND current_setting('row_security')='on' AS clean,
 ARRAY(SELECT r.rolname::text FROM pg_roles r WHERE r.rolname<>session_user AND pg_has_role(session_user,r.oid,'MEMBER') ORDER BY r.rolname::text) AS memberships
 FROM pg_roles WHERE rolname=session_user`;
const expect=(r,command)=>{if(r?.command!==command)throw new Error('financial_transaction_protocol');};
async function assertRole(c,roles){
 const r=await c.query(guard),row=r.rows?.length===1?r.rows[0]:null;
 if(!row||row.role!==row.login||row.restricted!==true||row.clean!==true||!Array.isArray(row.memberships)||row.memberships.length!==roles.length||!roles.every(x=>row.memberships.includes(x)))throw deny();
}
const readFunctions='read_capital read_income read_genesis read_terms read_transition read_planning read_consent_usage read_partition_progress read_authority_mandates read_session_epoch'.split(' ');
const writeFunctions='open_capital_project open_capital_project_v2 accredit_income apply_income read_receipt configure_terms register_consent apply_transition cancel_consent expire_consents register_partition_consent apply_partition read_session_epoch lock_session_epoch'.split(' ');
// Deployment preflight on the actual login. Do not add the catalog ACL scan to each request.
export async function validateFinancialPool(pool,mode,{recovery=false,operational=false,catalog=false,directory=false}={}){
 if((operational&&!recovery)||(directory&&(mode!=='reader'||!catalog))||!['reader','writer'].includes(mode))throw deny();const c=await pool.connect();let ok=false,broken=false;const onError=()=>{broken=true;};c.on('error',onError);
 try{
  await assertRole(c,allowed[mode==='reader'?'read':'write']);
  const r=await c.query(`SELECT ARRAY(SELECT p.proname::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='gf_fin' AND has_function_privilege(session_user,p.oid,'EXECUTE')) AS functions,
 NOT has_schema_privilege(session_user,'gf_fin','CREATE') AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='gf_fin' AND CASE WHEN c.relkind IN ('r','p') THEN (has_table_privilege(session_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(session_user,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) WHEN c.relkind='S' THEN has_sequence_privilege(session_user,c.oid,'USAGE,SELECT,UPDATE') ELSE false END) AS restricted`);
  const a=r.rows?.length===1?r.rows[0]:null,expected=mode==='reader'?[...readFunctions,...(catalog?['read_project_catalog']:[])]:[...writeFunctions,...(recovery?['reconcile_mutation']:[]),...(operational?['execute_operational','reconcile_operational']:[])];
  if(!a||a.restricted!==true||!Array.isArray(a.functions)||a.functions.length!==expected.length||!expected.every(x=>a.functions.includes(x)))throw deny();
  if(directory){const installed=await c.query(`SELECT p.prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='gf_fin' AND p.proname='read_project_catalog' AND p.oid=to_regprocedure('gf_fin.read_project_catalog(gf_fin.ident,gf_fin.ident)')`);const src=installed.rows?.length===1?installed.rows[0].prosrc:null;if(typeof src!=='string'||createHash('sha256').update(src).digest('hex')!=='9fff9b1e75008a53db48fa287b9312ef5e6b13ce3875ea1e3384ca72afc5ac28')throw deny();}
  if(broken)throw new Error('financial_connection_lost');ok=true;
 }finally{c.removeListener('error',onError);c.release(!ok||broken);}
}

export async function withFinancialSession(pool,{principal,workspace,epoch=null,mode,expires=null,clock=()=>Math.floor(Date.now()/1000),trace},work){
 if(!validPrincipal(principal)||typeof workspace!=='string'||workspace.length<1||workspace.length>128||/[^A-Za-z0-9._:-]/.test(workspace)||!['read','write','receipt','login'].includes(mode)|| (mode==='login'?epoch!==null:!validEpoch(epoch))||typeof work!=='function')throw deny();
 const writing=mode==='write',roles=allowed[writing||mode==='receipt'?'write':'read'];
 const c=await measure(trace,'pool',()=>pool.connect());let broken=false,committing=false,completed=false;
 const q=(stage,...args)=>measure(trace,stage,()=>c.query(...args));
 let finishTx;
 const finishCheckout=trace?.start('checkout');
 const onError=()=>{broken=true;};c.on('error',onError);
 try{
  await assertRole({query:(...args)=>q('sqlGuard',...args)},roles);
  // Fails in an already open transaction; also clears session-level prepared state.
  expect(await q('sqlDiscard','DISCARD ALL'),'DISCARD');
  finishTx=trace?.start('transaction');
  expect(await q('sqlBegin',writing?'BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'),'BEGIN');
  const ctx=await q('sqlContext',"SELECT set_config('gf.fin_principal',$1,true) AS principal,set_config('gf.fin_workspace',$2,true) AS workspace",[principal,workspace]);
  if(ctx.rows?.length!==1||ctx.rows[0].principal!==principal||ctx.rows[0].workspace!==workspace)throw deny();
  let current;
  if(writing){await q('sqlEpoch','SELECT gf_fin.lock_session_epoch($1::text)',[epoch]);}
  else {const e=await q('sqlEpoch','SELECT gf_fin.read_session_epoch() AS epoch');current=e.rows?.length===1?e.rows[0].epoch:null;if(!validEpoch(current)||(mode!=='login'&&current!==epoch))throw deny();}
  if(broken)throw new Error('financial_connection_lost');
  if(mode!=='login'&&(!Number.isSafeInteger(expires)||expires<=clock()))throw deny();
  const result=await measure(trace,'port',()=>work(trace?{query:(...args)=>q('sqlPort',...args)}:c,current));
  if(broken)throw new Error('financial_connection_lost');
  committing=true;const end=await q('sqlCommit','COMMIT');
  if(end?.command==='ROLLBACK'){committing=false;throw new Error('financial_transaction_rolled_back');}
  expect(end,'COMMIT');if(broken)throw new Error('financial_connection_lost');completed=true;finishTx?.();return result;
 }catch(e){
  if(committing&&writing)throw new CommitOutcomeUnknown();
  if(!committing&&!broken)try{await q('sqlRollback','ROLLBACK');}catch{}
  throw e;
 }finally{finishTx?.();c.removeListener('error',onError);try{measureSync(trace,'release',()=>c.release(!completed||broken));trace?.connection(!completed||broken);}finally{finishCheckout?.();}}
}
