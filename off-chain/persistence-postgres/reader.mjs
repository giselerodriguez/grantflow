import {AuthorityDenied,withAuthorizedRead,withAuthorizedPreparation} from './authority-transaction.mjs';
import {encodeCanonical,decodeCanonical,domainDigest} from './codec.mjs';
import {SCENARIO_IDENTITY,SCENARIO_LIMITS,importScenario,exportScenario,inspectScenario} from '../application/scenario-lab.mjs';
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const revision=x=>typeof x==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(x)&&BigInt(x)<=9223372036854775807n;
const snap=x=>typeof x==='string'&&/^spref-[a-f0-9]{64}$/.test(x);
const require=(condition,reason)=>{if(!condition)throw new Error(reason);};
const max=SCENARIO_LIMITS.operations;
const limit=n=>require(Number.isInteger(n)&&n>=1&&n<=50,'page_limit');
const columns=`s.scenario_id,s.visible_id,s.label,s.head,s.revision::text AS revision,s.operation_count,s.catalog_state,s.parent_visible_id,s.parent_head,s.parent_count,o.root`;
const from=`FROM gf_lab.scenario s JOIN gf_lab.origin o USING(workspace_id,origin_id)`;
const active=`s.workspace_id=$1 AND s.scenario_id=$2 AND s.catalog_state='Active'`;
const identityBytes=encodeCanonical(SCENARIO_IDENTITY);
function header(r){
  require(uuid(r.scenario_id)&&id(r.visible_id)&&typeof r.label==='string'&&r.label.length>=1&&r.label.length<=256&&hash(r.head)&&hash(r.root)&&revision(r.revision)&&Number.isInteger(r.operation_count)&&r.operation_count>=0&&r.operation_count<=max,'stored_header');
  require(r.catalog_state==='Active','stored_catalog');
  const parent=r.parent_visible_id===null?null:{id:r.parent_visible_id,head:r.parent_head,operationCount:r.parent_count};
  require(parent? id(parent.id)&&parent.id!==r.visible_id&&hash(parent.head)&&Number.isInteger(parent.operationCount)&&parent.operationCount>=0&&parent.operationCount<=r.operation_count:r.parent_head===null&&r.parent_count===null,'stored_parent');
  require(r.operation_count!==0||r.head===r.root,'stored_head');
  return {scenarioId:r.scenario_id,revision:r.revision,id:r.visible_id,label:r.label,root:r.root,head:r.head,operationCount:r.operation_count,parent,catalogState:r.catalog_state};
}
const single=rows=>{require(rows.length<=1,'stored_cardinality');return rows[0]??null;};
function pinned(r,p){require(r.head===p.head&&r.revision===p.revision,'stale_scenario');}
function projection(r){
  require(Buffer.isBuffer(r.implementation_identity)&&r.implementation_identity.equals(identityBytes),'implementation_identity');
  require(r.view_head===r.head&&r.view_revision===r.revision&&hash(r.view_digest),'stored_view_reference');
  const project=decodeCanonical(r.project_view);
  require(project?.mode==='Hypothetical'&&project.effectiveAuthorization===false&&snap(r.snapshot_id)&&project.snapshot?.snapshotId===r.snapshot_id,'stored_view_shape');
  require(domainDigest('grantflow/scenario-view/v1',project)===r.view_digest,'stored_view_digest');return project;
}
const viewColumns=`${columns},o.implementation_identity,v.head AS view_head,v.revision::text AS view_revision,v.view_digest,v.project_view,e.snapshot_id`;
const viewFrom=`${from} JOIN gf_lab.scenario_view v USING(workspace_id,scenario_id) JOIN gf_lab.event_node e ON e.workspace_id=s.workspace_id AND e.origin_id=s.origin_id AND e.head=s.head`;
const stepFrom=`FROM gf_lab.scenario_step t JOIN gf_lab.event_node e USING(workspace_id,origin_id,head,position)`;
const steps=`${stepFrom} WHERE t.workspace_id=$1 AND t.scenario_id=$2`;
function step(r){require(Number.isInteger(r.position)&&r.position>=0&&r.position<=max&&hash(r.head)&&snap(r.snapshot_id),'stored_step');
  if(r.position===0){require(r.previous_head===null&&r.operation===null,'stored_genesis');return {position:0,head:r.head,previousHead:null,snapshotId:r.snapshot_id,operation:null};}
  require(hash(r.previous_head),'stored_previous');const operation=decodeCanonical(r.operation);
  require(domainDigest('grantflow/scenario-step/v1',{previous:r.previous_head,operation,snapshotId:r.snapshot_id})===r.head,'stored_step_digest');
  return {position:r.position,head:r.head,previousHead:r.previous_head,snapshotId:r.snapshot_id,operation};
}
const stepColumns='t.position,t.head,e.previous_head,e.snapshot_id,e.operation';
// Primitiva privada: el llamador debe estar dentro de una transacción.
async function loadRestoreSnapshot(c,workspace,s,p){
  const one=async(client,sql,args)=>single((await client.query(sql,args)).rows);
  const r=await one(c,`SELECT ${viewColumns},o.genesis,o.genesis_snapshot_id ${viewFrom} WHERE ${active}`,[workspace,s]);if(!r)return null;
  const h=header(r);pinned(h,p);
  // Cota conservadora del formato CORE-06 v1: génesis + Σ(bytes(op)+512)
  // <= 16 MiB - 8192. No sustituye el codec del sobre ni el replay.
  require(Buffer.isBuffer(r.genesis),'stored_genesis');
  const remaining=SCENARIO_LIMITS.bytes-8192-r.genesis.length;
  require(remaining>=0,'stored_archive_budget');
  const {rows}=await c.query(`SELECT z.position,z.head,z.previous_head,z.snapshot_id,CASE WHEN sum(coalesce(octet_length(z.operation)::bigint+512,0)) OVER () <= $3::bigint THEN z.operation END AS operation,sum(coalesce(octet_length(z.operation)::bigint+512,0)) OVER () AS total_bytes FROM (SELECT ${stepColumns} ${steps} ORDER BY t.position LIMIT 2050) z ORDER BY z.position`,[workspace,s,remaining]);
  require(rows.length===h.operationCount+1,'stored_count');
  require(rows.every(x=>x.total_bytes!=null&&BigInt(x.total_bytes)>=0n&&BigInt(x.total_bytes)<=BigInt(remaining)),'stored_archive_budget');
  // Filas y buffers de pg son datos propios de esta consulta, no un cursor.
  // No se devuelve el cliente ni se vuelve a consultar tras liberar el snapshot.
  return {r,h,rows};
}
function assembleRestoreSnapshot(captured){
  if(!captured)return null;
  const {r,h,rows}=captured;
  const project=projection(r),genesis=decodeCanonical(r.genesis);
  require(snap(r.genesis_snapshot_id)&&domainDigest('grantflow/scenario-genesis/v1',{identity:SCENARIO_IDENTITY,genesis,snapshotId:r.genesis_snapshot_id})===h.root,'stored_root');
  const nodes=rows.map((x,i)=>{require(x.position===i,'stored_position');return step(x);});
  require(nodes[0].head===h.root&&nodes[0].snapshotId===r.genesis_snapshot_id&&nodes.at(-1).head===h.head&&nodes.at(-1).snapshotId===r.snapshot_id,'stored_chain');
  for(let i=1;i<nodes.length;i++)require(nodes[i].previousHead===nodes[i-1].head,'stored_chain');
  const body={identity:SCENARIO_IDENTITY,metadata:{id:h.id,label:h.label},parent:h.parent,genesis,root:h.root,entries:nodes.slice(1).map(x=>({operation:x.operation,snapshotId:x.snapshotId,head:x.head})),head:h.head,snapshotId:r.snapshot_id,viewDigest:r.view_digest};
  const archiveDigest=domainDigest('grantflow/scenario-archive/v1',body);const archive=encodeCanonical({body,archiveDigest}).toString('utf8');
  // Ensamblado y replay íntegros después de COMMIT y release.
  return {header:h,project,archive,archiveDigest};
}
export function replayRestoreSnapshot(result){
  if(!result)return null;const restored=importScenario(result.archive,result.archiveDigest);require(restored.status==='Restored','replay_rejected');
  require(encodeCanonical(inspectScenario(restored.scenario).project).equals(encodeCanonical(result.project)),'replay_view');
  require(exportScenario(restored.scenario).archive===result.archive,'replay_archive');return {...result,scenario:restored.scenario,verified:'Replay'};
}
async function loadReceipt(c,workspace,principal,key){
  const {rows}=await c.query(`SELECT request_digest,action,scenario_id,outcome,response,result_head,result_revision::text AS result_revision FROM gf_lab.request_receipt WHERE workspace_id=$1 AND principal_id=$2 AND request_key=$3`,[workspace,principal,key]);
  return single(rows);
}
// Entrada interna de preparación: no exporta la primitiva SQL sin autorización.
// Los datos iniciales y el acuse comparten una instantánea y un único cliente.
export function prepareWriterRead(pool,scope,key,target=null){
  const {workspace,principal,capability}=scope;
  require(uuid(key)&&key.length===36,'receipt_key');
  if(target)require(uuid(target.scenarioId)&&target.scenarioId.length===36&&hash(target.expected?.head)&&revision(target.expected?.revision),'expected_version');
  const pinnedTarget=target?{scenarioId:target.scenarioId,expected:{...target.expected}}:null;
  return withAuthorizedPreparation(pool,{workspace,principal,capability},async c=>{
    const previous=await loadReceipt(c,workspace,principal,key);if(previous)return {previous};
    if(!pinnedTarget)return {};
    try{return {snapshot:await loadRestoreSnapshot(c,workspace,pinnedTarget.scenarioId,pinnedTarget.expected)};}
    catch(e){if(e.message==='stale_scenario')return {stale:true};throw e;}
  }).then(result=>Object.hasOwn(result,'snapshot')?{snapshot:assembleRestoreSnapshot(result.snapshot)}:result);
}
// Capa privada de consultas. Los ejecutores determinan la frontera transaccional.
function buildReader(workspace,run,runRestore,runReceipt){
  require(uuid(workspace),'workspace_id');
  const one=async(c,sql,args)=>single((await c.query(sql,args)).rows);
  const target=s=>require(uuid(s),'scenario_id');
  const pin=p=>{require(p&&hash(p.head)&&revision(p.revision),'expected_version');return {head:p.head,revision:p.revision};};
  return Object.freeze({
    list({after=null,pageSize=50}={}){limit(pageSize);require(after===null||id(after),'catalog_cursor');return run(async c=>{
      const {rows}=await c.query(`SELECT ${columns} ${from} WHERE s.workspace_id=$1 AND s.catalog_state='Active' AND ${after===null?'TRUE':'s.visible_id>$2 COLLATE "C"'} ORDER BY s.visible_id LIMIT ${after===null?'$2':'$3'}`,after===null?[workspace,pageSize+1]:[workspace,after,pageSize+1]);
      const items=rows.slice(0,pageSize).map(header);return {items,next:rows.length>pageSize?items.at(-1).id:null};});},
    head(s){target(s);return run(async c=>{const r=await one(c,`SELECT ${columns} ${from} WHERE ${active}`,[workspace,s]);return r?header(r):null;});},
    inspect(s,p){target(s);p=pin(p);return run(async c=>{const r=await one(c,`SELECT ${viewColumns} ${viewFrom} WHERE ${active}`,[workspace,s]);if(!r)return null;const h=header(r);pinned(h,p);return {r,h};}).then(captured=>captured?{header:captured.h,project:projection(captured.r),verified:'DigestOnly'}:null);},
    history(s,p,{after=0,pageSize=50}={}){target(s);p=pin(p);limit(pageSize);require(Number.isInteger(after)&&after>=0&&after<=max,'history_cursor');return run(async c=>{
      // Lateral page + preceding node: one round trip, no replay. Bound payload before transferring.
      const {rows}=await c.query(`SELECT ${columns},q.position,q.step_head,q.previous_head,q.snapshot_id,q.operation,q.total_bytes ${from}
        LEFT JOIN LATERAL (SELECT z.position,z.head AS step_head,z.previous_head,z.snapshot_id,
          CASE WHEN sum(coalesce(octet_length(z.operation),0)) OVER () <= 16777216 THEN z.operation END AS operation,
          sum(coalesce(octet_length(z.operation),0)) OVER () AS total_bytes
          FROM (SELECT ${stepColumns} ${stepFrom} WHERE t.workspace_id=s.workspace_id AND t.scenario_id=s.scenario_id AND t.position >= $3 AND t.position <= s.operation_count ORDER BY t.position LIMIT $4) z) q ON true
        WHERE ${active} ORDER BY q.position`,[workspace,s,after,pageSize+2]);
      if(!rows.length)return null;const h=header(rows[0]);pinned(h,p);require(after<=h.operationCount,'history_cursor');
      require(rows.length===Math.min(h.operationCount-after+1,pageSize+2),'stored_page_count');
      require(rows.every((r,i)=>r.position===after+i&&BigInt(r.total_bytes)<=BigInt(SCENARIO_LIMITS.bytes)),'stored_page');
      return {h,rows};
      }).then(captured=>{if(!captured)return null;const {h,rows}=captured;
      const nodes=rows.map(r=>step({...r,head:r.step_head}));
      require(after!==0||nodes[0].head===h.root,'stored_genesis');
      for(let i=1;i<nodes.length;i++)require(nodes[i].previousHead===nodes[i-1].head,'stored_chain');
      if(nodes.at(-1).position===h.operationCount)require(nodes.at(-1).head===h.head,'stored_head');
      const items=nodes.slice(1,pageSize+1);return {header:h,items,next:nodes.length>pageSize+1?items.at(-1).position:null};});},
    receipt(principal,key){require(id(principal)&&uuid(key),'receipt_key');return runReceipt(async c=>{
      const r=await loadReceipt(c,workspace,principal,key);
      if(!r)return null;require(hash(r.request_digest)&&['Applied','Rejected'].includes(r.outcome)&&['create','import','fork','apply','remove'].includes(r.action),'stored_receipt');
      require(r.scenario_id===null||uuid(r.scenario_id),'stored_receipt');require(r.result_head===null?r.result_revision===null:hash(r.result_head)&&revision(r.result_revision)&&uuid(r.scenario_id),'stored_receipt');
      require(r.outcome!=='Applied'||r.result_head!==null,'stored_receipt');return {...r,response:decodeCanonical(r.response)};});},
    restore(s,p){target(s);p=pin(p);return runRestore(async c=>{
      return loadRestoreSnapshot(c,workspace,s,p);
    }).then(assembleRestoreSnapshot).then(replayRestoreSnapshot);},
  });
}

// API interna institucional: el adaptador de confianza resuelve la identidad.
// No acepta un principal por operación ni permite elegir la capacidad del SQL.
export function createReader(pool,workspace,principal){
  if(!uuid(workspace)||workspace.length!==36||!id(principal)||/[^A-Za-z0-9._:-]/.test(principal))throw new AuthorityDenied();
  const run=work=>withAuthorizedRead(pool,{workspace,principal,capability:'read'},work);
  const runReceipt=work=>withAuthorizedRead(pool,{workspace,principal,capability:'own-receipt'},work);
  const {receipt,...methods}=buildReader(workspace,run,run,runReceipt);
  return Object.freeze({...methods,receipt(...args){
    require(args.length===1&&uuid(args[0])&&args[0].length===36,'receipt_key');
    return receipt(principal,args[0]);
  }});
}
