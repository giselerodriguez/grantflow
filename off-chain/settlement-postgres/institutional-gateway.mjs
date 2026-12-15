// Trusted operator boundary, not an HTTP endpoint. Pool credentials never reach clients.
import {generateKeyPairSync,sign} from 'node:crypto';
import {createIdentityVerifier,institutionalPrincipal} from '../persistence-postgres/institutional-gateway.mjs';
import {CommitOutcomeUnknown} from '../persistence-postgres/writer-connection.mjs';
import {createCapitalConfigurator,createIncomeAttestor,createCapitalWriter,createCapitalReader} from './capital-port.mjs';
import {createFinancialConfigurator,createFinancialConsenter,createFinancialWriter,createFinancialReader} from './transition-port.mjs';
import {createFinancialPlanningReader} from './planning-port.mjs';
import {prepareFinancialAllocation} from '../application/financial-planning.mjs';
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const deny=()=>Object.assign(new Error('financial_authority'),{code:'42501'});
const actions={openProject:[createCapitalConfigurator,1,'write'],accreditIncome:[createIncomeAttestor,1,'write'],applyIncome:[createCapitalWriter,1,'write'],configureTerms:[createFinancialConfigurator,1,'write'],registerConsent:[createFinancialConsenter,1,'write'],applyTransition:[createFinancialWriter,2,'write'],readReceipt:[createFinancialWriter,3,'receipt'],readCapital:[createCapitalReader,2,'read'],readIncome:[createCapitalReader,3,'read'],readObservation:[createFinancialReader,2,'read'],readGenesis:[createFinancialReader,2,'read'],readTransition:[createFinancialReader,3,'read'],readPlanning:[createFinancialPlanningReader,2,'read'],prepareAllocation:[createFinancialPlanningReader,1,'prepare']};
function copy(x,budget,depth=0){
 if(depth>16||--budget.nodes<0)throw deny();
 if(x===null||typeof x==='bigint'||typeof x==='boolean')return x;
 if(typeof x==='string'){budget.bytes-=Buffer.byteLength(x);if(budget.bytes<0)throw deny();return x;}
 if(!x||typeof x!=='object')throw deny();
 if(Array.isArray(x)){if(Object.getPrototypeOf(x)!==Array.prototype||x.length>8192||Reflect.ownKeys(x).length!==x.length+1)throw deny();return Array.from({length:x.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d?.enumerable||!('value'in d))throw deny();return copy(d.value,budget,depth+1);});}
 if(Object.getPrototypeOf(x)!==Object.prototype)throw deny();
 return Object.fromEntries(Reflect.ownKeys(x).map(k=>{if(typeof k!=='string'||['__proto__','prototype','constructor'].includes(k))throw deny();const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!('value'in d))throw deny();budget.bytes-=Buffer.byteLength(k);if(budget.bytes<0)throw deny();return [k,copy(d.value,budget,depth+1)];}));
}
const capture=x=>copy(x,{nodes:300000,bytes:8388608});
const POOL_CHECK=`SELECT current_user::text AS role,session_user::text AS login,pg_has_role(session_user,'gf_fin_runtime_reader','MEMBER') AS reader,pg_has_role(session_user,'gf_fin_runtime_writer','MEMBER') AS writer,NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) AS restricted,coalesce(current_setting('gf.fin_principal',true),'')='' AND coalesce(current_setting('gf.fin_workspace',true),'')='' AND coalesce(current_setting('gf.fin_accepted_at',true),'')='' AS clean FROM pg_roles WHERE rolname=session_user`;
async function transaction(pool,mode,principal,workspace,work){
 const c=await pool.connect();let destroy=false,committing=false;
 try{
  const r=(await c.query(POOL_CHECK)).rows;const row=r[0],writer=mode==='write'||mode==='receipt';
  if(r.length!==1||!row||row.role!==row.login||row.reader===writer||row.writer!==writer||row.restricted!==true||row.clean!==true||row.reader!==!writer)throw deny();
  await c.query(mode==='write'?'BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const g=await c.query("SELECT set_config('gf.fin_principal',$1,true) AS principal,set_config('gf.fin_workspace',$2,true) AS workspace",[principal,workspace]);
  if(g.rows.length!==1||g.rows[0].principal!==principal||g.rows[0].workspace!==workspace)throw deny();
  const result=await work(c);committing=mode==='write';const end=await c.query('COMMIT');if(end.command!=='COMMIT')throw new Error('commit_not_confirmed');return result;
 }catch(e){destroy=true;try{await c.query('ROLLBACK');}catch{}if(committing)throw new CommitOutcomeUnknown();throw e;}
 finally{c.release(destroy);}
}
export function createFinancialGateway({readerPool,writerPool,...identity}){
 if(!readerPool||!writerPool||readerPool===writerPool)throw new TypeError('financial pools');
 const authenticate=createIdentityVerifier(identity);
 return Object.freeze({async execute(raw){
  try{
   const r=capture(raw);if(!r||Object.keys(r).length!==4||!['assertion','workspace','action','args'].every(k=>Object.hasOwn(r,k))||!id(r.workspace)||typeof r.action!=='string'||!Object.hasOwn(actions,r.action)||!Array.isArray(r.args))throw deny();
   const principal=authenticate(r.assertion),[factory,n,mode]=actions[r.action],args=r.args;if(args.length!==n)throw deny();
   const scope=mode==='write'?(r.action==='registerConsent'?args[0]?.command?.workspaceId:args[0]?.workspaceId):mode==='prepare'?args[0]?.workspaceId:args[0];if(scope!==r.workspace)throw deny();
   const result=await transaction(mode==='write'||mode==='receipt'?writerPool:readerPool,mode,principal,r.workspace,c=>mode==='prepare'?factory(c).readPlanning(r.workspace,args[0].projectId):factory(c)[r.action](...args));
   return mode==='prepare'?prepareFinancialAllocation(result,args[0]):result;
  }catch(e){if(e instanceof CommitOutcomeUnknown)throw e;if(e?.code==='42501'||e?.name==='AuthorityDenied')throw deny();throw new Error('financial_request_failed');}
 }});
}
// Uses the existing trusted session store after OIDC verification. A session ID is not a principal.
export function createFinancialSessionDispatcher({sessions,issuer,readerPool,writerPool}){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),audience='grantflow-financial-v1';
 const gateway=createFinancialGateway({readerPool,writerPool,issuer,audience,publicKey});
 const header=Buffer.from('{"alg":"EdDSA","typ":"grantflow-lab+jwt"}').toString('base64url');
 return async (sessionId,workspace,action,args)=>{
  const s=sessions.get(sessionId),iat=Math.floor(Date.now()/1000);
  if(!s||!Number.isSafeInteger(s.expires)||s.expires<=iat||s.principal!==institutionalPrincipal(issuer,s.subject))throw deny();
  const body=Buffer.from(JSON.stringify({iss:issuer,sub:s.subject,aud:audience,iat,exp:Math.min(iat+60,s.expires)})).toString('base64url');const data=header+'.'+body;
  return gateway.execute({assertion:data+'.'+sign(null,Buffer.from(data),privateKey).toString('base64url'),workspace,action,args});
 };
}
