// Frontera interna del perfil financiero HTTP, no expuesta como SQL genérico.
import {institutionalPrincipal} from '../persistence-postgres/institutional-gateway.mjs';
import {AuthorityDenied} from '../persistence-postgres/authority-transaction.mjs';
import {CommitOutcomeUnknown} from '../persistence-postgres/writer-connection.mjs';
import * as cap from './capital-port-v2.mjs';
import * as fin from './transition-port-v2.mjs';
import {createFinancialCatalogReader} from './catalog-port.mjs';
import {createFinancialPlanningReader} from './planning-port.mjs';
import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {createOperationalPort,isOperationalAction} from './operational-port.mjs';
import {createFinancialRecoveryReader} from './recovery-port.mjs';
import {measure,measureSync} from '../observability/financial-telemetry.mjs';
import {ComputeUnavailable} from '../persistence-postgres/compute-executor.mjs';
import {withFinancialSession,validEpoch} from './session-transaction.mjs';
const deny=()=>new AuthorityDenied();
// Rechazo semántico de configuración antes de COMMIT. Nunca incluye identidad
// operativa reutilizada ni errores de conexión, protocolo o resultado incierto.
export class FinancialConfigurationRejected extends Error {constructor(){super('configuration_rejected');this.name='FinancialConfigurationRejected';}}
export class FinancialCapitalRejected extends Error {constructor(){super('capital_rejected');this.name='FinancialCapitalRejected';}}
// Sólo rechazos explícitos del procedimiento, no conflictos de identidad ni errores de COMMIT.
const capitalRejections=new Set(['future_income','attestation_capacity','operation_or_amount','head_window_or_limit','server_income_window','agreement','server_agreement_window','income_evidence','income_replay','commitment_limit_or_version','amplification_identity_or_version']);
const capitalRejected=e=>e?.code==='P0001'&&capitalRejections.has(e.message);
const configRejections=new Set(['configuration_bytes','configuration_state','rate_initial','rate_window','rate_fraction','agreement_window','need_initial','valuation','authorization','agreement_categories','rule_initial_version','rule_authority','rule_base','rule_scope','maximum_rule','obligation','rule_effect','formula','rounding','fraction','grant_cardinality','policy_initial','policy_agreement','policy_identity','party_change','funder_party','grant_change','grant_window','closing_actor','server_configuration_window','joint_profile','joint_group_order','joint_need_identity','joint_need_order','joint_need_scope_or_coverage','joint_overlap','evidence_identity']);
const configRejected=e=>e?.code==='P0001'&&configRejections.has(e.message)||['23503','23505','23514','22003'].includes(e?.code);

// Umbral de selección de representación, no un límite económico. Para una
// observación excepcionalmente grande conservar la codificación V8 histórica.
// 8 Mi unidades UTF-16 dejan margen al envelope de 64 MiB y argumentos válidos.
const TEXT_TRANSPORT_UNITS=8*1024*1024;
const actions={listProjects:[createFinancialCatalogReader,2,'catalog'],executeOperational:[createOperationalPort,4,'operational'],reconcileOperational:[createOperationalPort,4,'operationalRecovery'],openProject:[cap.createCapitalConfigurator,1,'write'],accreditIncome:[cap.createIncomeAttestor,1,'write'],applyIncome:[cap.createCapitalWriter,1,'write'],configureTerms:[fin.createFinancialConfigurator,1,'write'],registerConsent:[fin.createFinancialConsenter,1,'write'],registerPartitionConsent:[fin.createFinancialConsenter,1,'write'],cancelConsent:[fin.createFinancialConsenter,1,'write'],expireConsents:[fin.createFinancialWriter,1,'write'],applyTransition:[fin.createFinancialWriter,2,'write'],applyPartition:[fin.createFinancialWriter,2,'write'],readReceipt:[fin.createFinancialWriter,3,'receipt'],reconcileMutation:[createFinancialRecoveryReader,3,'recovery'],readCapital:[cap.createCapitalReader,2,'read'],readIncome:[cap.createCapitalReader,3,'read'],readObservation:[fin.createFinancialReader,2,'read'],readGenesis:[fin.createFinancialReader,2,'read'],readTransition:[fin.createFinancialReader,3,'read'],readPartitionProgress:[fin.createFinancialReader,3,'read'],readAuthorityMandates:[fin.createFinancialReader,2,'read'],readConsentUsage:[fin.createFinancialReader,2,'read'],readPlanning:[createFinancialPlanningReader,2,'read'],prepareAllocation:[createFinancialPlanningReader,1,'prepare'],preparePartitionedAllocation:[createFinancialPlanningReader,2,'prepare']};
export const financialRoutes=Object.freeze(Object.fromEntries(Object.entries(actions).map(([k,[,n,m]])=>[k,Object.freeze({count:n,heavy:m==='operational'||m==='operationalRecovery'||m==='write'||m==='prepare'||m==='recovery'||['readPlanning','readObservation','readGenesis','readAuthorityMandates','readCapital','readPartitionProgress'].includes(k)})])));
const enabled=(action,mode,recovery,operational)=>!(mode==='recovery'&&!recovery)&&!(operational&&isOperationalAction(action))&&!(!operational&&['operational','operationalRecovery'].includes(mode));
function scopeOf(action,args,mode){if(mode==='prepare')return args[0]?.workspaceId;if(mode!=='write')return args[0];if(action==='registerConsent')return args[0]?.command?.workspaceId;if(action==='registerPartitionConsent')return args[0]?.selection?.manifest?.scopeId;if(action==='applyPartition')return args[0]?.manifest?.scopeId;return args[0]?.workspaceId;}
export function createFinancialSessionGateway({issuer,readerPool,writerPool,recovery=false,operational=false,catalog=false,compute=null,planningObservation='object',clock=()=>Math.floor(Date.now()/1000)}){
 if(!['object','text'].includes(planningObservation))throw new TypeError('financial_observation_format');
 if(compute!==null&&typeof compute?.withSlot!=='function')throw new TypeError('financial_compute');
 if(catalog&&!operational)throw new TypeError('financial_catalog_requires_operational');
 if(operational&&!recovery)throw new TypeError('financial_operational_version');
 if(!readerPool||!writerPool||readerPool===writerPool)throw new TypeError('financial_pools');
 const identity=who=>{if(!who||who.principal!==institutionalPrincipal(issuer,who.subject)||!Number.isSafeInteger(who.expires)||who.expires<=clock())throw deny();return who.principal;};
 const checked=async fn=>{try{return await fn();}catch(e){if(e instanceof CommitOutcomeUnknown||e instanceof ComputeUnavailable||e instanceof FinancialConfigurationRejected||e instanceof FinancialCapitalRejected)throw e;if(e instanceof AuthorityDenied||e?.code==='42501')throw deny();throw new Error('financial_request_failed');}};
 const routes=Object.freeze(Object.fromEntries(Object.entries(financialRoutes).filter(([action])=>(action!=='listProjects'||catalog)&&enabled(action,actions[action][2],recovery,operational))));
 return Object.freeze({routes,
  bindPrincipal:(principal,trace)=>checked(()=>withFinancialSession(readerPool,{principal,workspace:'session',mode:'login',trace},(_c,e)=>e)),
  validateSession:(who,trace)=>checked(()=>withFinancialSession(readerPool,{principal:identity(who),workspace:'session',epoch:who.epoch,mode:'read',expires:who.expires,clock,trace},()=>true)),
  execute:(who,workspace,action,raw,trace)=>checked(async()=>{
   const principal=identity(who),epoch=who.epoch,expires=who.expires;if(!validEpoch(epoch)||!Object.hasOwn(routes,action)||!Array.isArray(raw))throw deny();
   // Only canonical HTTP decoded data crosses this internal boundary. Copy before await.
   const args=measureSync(trace,'gatewayInput',()=>structuredClone(raw)),[factory,n,mode]=actions[action];if(args.length!==n||scopeOf(action,args,mode)!==workspace)throw deny();
   const config=mode==='operational'&&args[2]==='configureTerms',income=action==='applyIncome'||(mode==='operational'&&args[2]==='accreditIncome');
   const work=config||income?async c=>{try{return await factory(c)[action](...args);}catch(e){if(config&&configRejected(e))throw new FinancialConfigurationRejected();if(income&&capitalRejected(e))throw new FinancialCapitalRejected();throw e;}}:c=>mode==='prepare'?factory(c)[compute&&planningObservation==='text'?'readPlanningText':'readPlanning'](workspace,args[0].projectId):factory(c)[action](...args);
   const capture=()=>withFinancialSession(['write','receipt','recovery','operational','operationalRecovery'].includes(mode)?writerPool:readerPool,{principal,workspace,epoch,mode:mode==='prepare'||mode==='catalog'?'read':mode==='operational'?'write':['recovery','operationalRecovery'].includes(mode)?'receipt':mode,expires,clock,trace},work);
   if(mode!=='prepare')return capture();
   // Reserva acotada antes de SQL. El await de capture incluye COMMIT y release.
   // No se envían principal, sesión, cliente ni pool al worker. No fallback ni retry.
   if(compute)return compute.withSlot(async task=>{
    const observation=await capture();
    return measure(trace,'planningWorker',()=>task(action,[typeof observation==='string'&&observation.length>TEXT_TRANSPORT_UNITS?JSON.parse(observation):observation,...args]));
   });
   // Sólo llamadores internos históricos/control experimental; start usa worker.
   const result=await capture();
   return measureSync(trace,'planningCpu',()=>action==='prepareAllocation'?prepareFinancialAllocation(result,args[0]):preparePartitionedFinancialAllocation(result,args[0],args[1]));
  })
 });
}
