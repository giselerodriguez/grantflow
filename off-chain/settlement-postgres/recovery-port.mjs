// Consulta operativa, no reejecución. No acepta SQL ni resultado aportado por cliente.
import {encodeIncomeMutation} from './capital-port-v2.mjs';
import {encodeTransitionMutation,encodePartitionMutation} from './transition-port-v2.mjs';
const id=v=>typeof v==='string'&&v.length>=1&&v.length<=128&&!/[^A-Za-z0-9._:-]/.test(v);
export function createFinancialRecoveryReader(client){
 if(!client||typeof client.query!=='function')throw new TypeError('SQL client');
 return Object.freeze({async reconcileMutation(workspace,action,args){
  if(!id(workspace)||!Array.isArray(args))throw new TypeError('recovery_scope');
  let encoded;
  switch(action){
   case 'applyIncome':if(args.length!==1||args[0]?.workspaceId!==workspace)throw new TypeError('recovery_scope');encoded=[encodeIncomeMutation(args[0]),null];break;
   case 'applyTransition':if(args.length!==2||args[0]?.workspaceId!==workspace)throw new TypeError('recovery_scope');encoded=encodeTransitionMutation(...args);break;
   case 'applyPartition':if(args.length!==2||args[0]?.manifest?.scopeId!==workspace)throw new TypeError('recovery_scope');encoded=encodePartitionMutation(...args);break;
   default:throw new TypeError('recovery_action');
  }
  const r=await client.query('SELECT gf_fin.reconcile_mutation($1::gf_fin.ident,$2::text,$3::jsonb,$4::jsonb) AS result',[workspace,action,...encoded]);
  if(r?.rows?.length!==1)throw new Error('recovery_result');const result=r.rows[0].result;
  if(!result||!['Confirmed','Conflict','NotObserved'].includes(result.status))throw new Error('recovery_result');
  if(result.status==='Confirmed'?(!result.receipt||result.receipt.status!=='Accounted'||result.receipt.workspaceId!==workspace):Object.hasOwn(result,'receipt'))throw new Error('recovery_result');
  return result;
 }});
}
