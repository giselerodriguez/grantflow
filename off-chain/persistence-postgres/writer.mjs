import {randomUUID,createHash} from 'node:crypto';
import {prepareWriterRead,replayRestoreSnapshot} from './reader.mjs';
import {AuthorityDenied,withAuthorizedWrite} from './authority-transaction.mjs';
import {encodeCanonical,decodeCanonical,domainDigest} from './codec.mjs';
import {createScenario,appendScenarioOperation,inspectScenario,exportScenario,forkScenario,importScenario,SCENARIO_LIMITS} from '../application/scenario-lab.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const maxRevision=9223372036854775807n;
const rev=x=>typeof x==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(x)&&BigInt(x)<=maxRevision;
const need=(v,msg)=>{if(!v)throw new Error(msg);};
const shape=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const reject=reason=>({status:'Rejected',reason,effectiveAuthorization:false});
const one=async(c,sql,args)=>{const {rows}=await c.query(sql,args);need(rows.length<=1,'writer_cardinality');return rows[0]??null;};
const exact=(a,b)=>Buffer.isBuffer(a)&&Buffer.isBuffer(b)&&a.equals(b);
const lock=async(c,domain,parts)=>c.query('SELECT pg_catalog.pg_advisory_xact_lock($1::bigint)',[BigInt.asIntN(64,BigInt('0x'+domainDigest(domain,parts).slice(0,16))).toString()]);
function result(action,scenarioId,head,revision,operationCount){return {status:'Applied',action,scenarioId,head,revision,operationCount,effectiveAuthorization:false};}
function prepare(r){
  if(r.status==='Rejected')return {rejected:reject(r.reason)};
  const e=exportScenario(r.scenario);if(e.status!=='Exported')return {rejected:reject(e.reason??'export_failed')};
  const {body}=decodeCanonical(Buffer.from(e.archive));const project=inspectScenario(r.scenario).project;
  need(project.mode==='Hypothetical'&&project.effectiveAuthorization===false&&project.snapshot.snapshotId===body.snapshotId,'prepared_mode');
  need(domainDigest('grantflow/scenario-view/v1',project)===body.viewDigest,'prepared_view');
  return {body,view:encodeCanonical(project)};
}
// Contexto interno confiable: identidad resuelta por el adaptador, no autenticación ni API HTTP.
export function createWriter(pool,workspace,principal){
  if(!uuid(workspace)||workspace.length!==36||!id(principal)||/[^A-Za-z0-9._:-]/.test(principal))throw new AuthorityDenied();
  const receipt=async(c,key)=>one(c,`SELECT request_digest,action,scenario_id,outcome,response,result_head,result_revision::text AS result_revision FROM gf_lab.request_receipt WHERE workspace_id=$1 AND principal_id=$2 AND request_key=$3`,[workspace,principal,key]);
  function replay(row,digest,action){
    if(row.request_digest!==digest)return reject('idempotency_conflict');
    need(row.action===action,'stored_receipt_action');const r=decodeCanonical(row.response);
    need(r.status===row.outcome&&r.effectiveAuthorization===false,'stored_receipt_response');
    if(r.status==='Applied')need(r.action===action&&r.scenarioId===row.scenario_id&&r.head===row.result_head&&r.revision===row.result_revision&&Number.isInteger(r.operationCount),'stored_receipt_response');
    else need(typeof r.reason==='string'&&row.scenario_id===null&&row.result_head===null&&row.result_revision===null,'stored_receipt_response');
    return r;
  }
  async function execute(action,input,prepareOutside,persist){
    const fields={create:['key','genesis','metadata'],apply:['key','scenarioId','expected','operation'],fork:['key','scenarioId','expected','metadata'],import:['key','archive','expectedDigest'],remove:['key','scenarioId','expected']};
    let q,request;
    if(action==='import'){
      // No envolver un archivo de 16 MiB en otro JSON: las comillas escapadas
      // modificarían artificialmente el límite. El digest compromete sus bytes exactos.
      need(shape(input,fields.import)&&Object.getPrototypeOf(input)===Object.prototype&&Reflect.ownKeys(input).length===3&&fields.import.every(k=>{const d=Object.getOwnPropertyDescriptor(input,k);return d?.enumerable&&'value'in d;}),'writer_request');
      q={key:input.key,archive:input.archive,expectedDigest:input.expectedDigest};
      need(uuid(q.key)&&hash(q.expectedDigest)&&typeof q.archive==='string'&&q.archive.isWellFormed()&&Buffer.byteLength(q.archive)<=SCENARIO_LIMITS.bytes,'writer_archive');
      request={key:q.key,expectedDigest:q.expectedDigest,archiveSha256:createHash('sha256').update(q.archive,'utf8').digest('hex')};
    }else{q=decodeCanonical(encodeCanonical(input));need(shape(q,fields[action])&&uuid(q.key),'writer_request');request=q;}
    if(['apply','fork','remove'].includes(action))need(uuid(q.scenarioId)&&shape(q.expected,['head','revision'])&&hash(q.expected.head)&&rev(q.expected.revision),'writer_version');
    const digest=domainDigest('grantflow/lab-request/v1',{workspace,principal,action,request});
    const scope={workspace,principal,capability:action==='remove'?'retire':'simulate'};
    // Una sola instantánea autorizada para acuse y datos iniciales; no retener
    // conexión durante replay/cálculo. Una repetición es lectura sin efectos.
    const initial=await prepareWriterRead(pool,scope,q.key,['apply','fork'].includes(action)?{scenarioId:q.scenarioId,expected:q.expected}:null);
    if(initial.previous)return replay(initial.previous,digest,action);
    const prepared=await prepareOutside(q,initial);
    return withAuthorizedWrite(pool,scope,async c=>{
      await lock(c,'grantflow/lab-request-lock/v1',[workspace,principal,q.key]);
      // READ COMMITTED: sentencia posterior al lock observa el COMMIT de un competidor.
      const prior=await receipt(c,q.key);if(prior)return replay(prior,digest,action);
      const out=await persist(c,q,prepared);
      const applied=out.status==='Applied';need(applied||out.status==='Rejected','writer_outcome');
      await c.query(`INSERT INTO gf_lab.request_receipt (workspace_id,principal_id,request_key,request_digest,action,scenario_id,outcome,response,result_head,result_revision) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[workspace,principal,q.key,digest,action,applied?out.scenarioId:null,out.status,encodeCanonical(out),applied?out.head:null,applied?out.revision:null]);
      return out;
    });
  }
  const locked=async(c,q)=>one(c,`SELECT origin_id,head,revision::text AS revision,operation_count,catalog_state FROM gf_lab.scenario WHERE workspace_id=$1 AND scenario_id=$2 FOR UPDATE`,[workspace,q.scenarioId]);
  const versionFailure=(row,q)=>!row||row.catalog_state!=='Active'?reject('scenario_not_found'):row.head!==q.expected.head||row.revision!==q.expected.revision?reject('stale_scenario'):null;
  const reserve=async(c,visible)=>{await lock(c,'grantflow/lab-visible-lock/v1',[workspace,visible]);return !await one(c,'SELECT scenario_id FROM gf_lab.scenario WHERE workspace_id=$1 AND visible_id=$2',[workspace,visible]);};
  function validLabel(b){return b.metadata.label.isWellFormed()&&!b.metadata.label.includes('\0');}
  async function publish(c,action,origin,p,steps){
    const b=p.body,scenarioId=randomUUID(),count=b.entries.length;
    await c.query(`INSERT INTO gf_lab.scenario (workspace_id,scenario_id,origin_id,visible_id,label,head,revision,operation_count,catalog_state,parent_visible_id,parent_head,parent_count) VALUES ($1,$2,$3,$4,$5,$6,0,$7,'Active',$8,$9,$10)`,[workspace,scenarioId,origin,b.metadata.id,b.metadata.label,b.head,count,b.parent?.id??null,b.parent?.head??null,b.parent?.operationCount??null]);
    await steps(scenarioId);
    await c.query(`INSERT INTO gf_lab.scenario_view (workspace_id,scenario_id,head,revision,view_digest,project_view) VALUES ($1,$2,$3,0,$4,$5)`,[workspace,scenarioId,b.head,b.viewDigest,p.view]);
    return result(action,scenarioId,b.head,'0',count);
  }
  async function importedOrigin(c,p){
    const b=p.body,proposed=randomUUID();
    const inserted=await one(c,`INSERT INTO gf_lab.origin (workspace_id,origin_id,root,implementation_identity,genesis,genesis_snapshot_id) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (workspace_id,root) DO NOTHING RETURNING origin_id`,[workspace,proposed,b.root,p.identityBytes,p.genesisBytes,p.genesisSnapshot]);
    if(inserted)return inserted.origin_id;
    const old=await one(c,`SELECT origin_id,implementation_identity,genesis,genesis_snapshot_id FROM gf_lab.origin WHERE workspace_id=$1 AND root=$2`,[workspace,b.root]);
    need(old&&exact(old.implementation_identity,p.identityBytes)&&exact(old.genesis,p.genesisBytes)&&old.genesis_snapshot_id===p.genesisSnapshot,'stored_origin_conflict');return old.origin_id;
  }
  return Object.freeze({
    create(input){return execute('create',input,q=>{
      const r=createScenario(q.genesis,q.metadata);if(r.status==='Created'&&(!q.metadata.label.isWellFormed()||q.metadata.label.includes('\0')))return {rejected:reject('scenario_metadata')};const p=prepare(r);return p.rejected?p:{...p,genesisBytes:encodeCanonical(p.body.genesis),identityBytes:encodeCanonical(p.body.identity)};
    },async(c,q,p)=>{
      if(p.rejected)return p.rejected;const b=p.body;
      // Reserva por ID visible, no por workspace entero. Todos los futuros create/fork/import deben compartirla.
      await lock(c,'grantflow/lab-visible-lock/v1',[workspace,b.metadata.id]);
      if(await one(c,'SELECT scenario_id FROM gf_lab.scenario WHERE workspace_id=$1 AND visible_id=$2',[workspace,b.metadata.id]))return reject('scenario_identity_reserved');
      const proposed=randomUUID(),genesis=p.genesisBytes,identity=p.identityBytes;
      const inserted=await one(c,`INSERT INTO gf_lab.origin (workspace_id,origin_id,root,implementation_identity,genesis,genesis_snapshot_id) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (workspace_id,root) DO NOTHING RETURNING origin_id`,[workspace,proposed,b.root,identity,genesis,b.snapshotId]);
      let origin;
      if(inserted){origin=inserted.origin_id;await c.query(`INSERT INTO gf_lab.event_node (workspace_id,origin_id,head,position,previous_head,snapshot_id,operation) VALUES ($1,$2,$3,0,NULL,$4,NULL)`,[workspace,origin,b.root,b.snapshotId]);}
      else{const existing=await one(c,`SELECT o.origin_id,o.implementation_identity,o.genesis,o.genesis_snapshot_id,e.snapshot_id FROM gf_lab.origin o JOIN gf_lab.event_node e ON e.workspace_id=o.workspace_id AND e.origin_id=o.origin_id AND e.head=o.root AND e.position=0 WHERE o.workspace_id=$1 AND o.root=$2`,[workspace,b.root]);
        need(existing&&exact(existing.implementation_identity,identity)&&exact(existing.genesis,genesis)&&existing.genesis_snapshot_id===b.snapshotId&&existing.snapshot_id===b.snapshotId,'stored_origin_conflict');origin=existing.origin_id;}
      const scenarioId=randomUUID();
      await c.query(`INSERT INTO gf_lab.scenario (workspace_id,scenario_id,origin_id,visible_id,label,head,revision,operation_count,catalog_state) VALUES ($1,$2,$3,$4,$5,$6,0,0,'Active')`,[workspace,scenarioId,origin,b.metadata.id,b.metadata.label,b.root]);
      await c.query(`INSERT INTO gf_lab.scenario_step (workspace_id,scenario_id,origin_id,position,head) VALUES ($1,$2,$3,0,$4)`,[workspace,scenarioId,origin,b.root]);
      await c.query(`INSERT INTO gf_lab.scenario_view (workspace_id,scenario_id,head,revision,view_digest,project_view) VALUES ($1,$2,$3,0,$4,$5)`,[workspace,scenarioId,b.root,b.viewDigest,p.view]);
      return result('create',scenarioId,b.root,'0',0);
    });},
    apply(input){return execute('apply',input,(q,initial)=>{
      if(initial.stale)return {rejected:reject('stale_scenario')};
      const restored=replayRestoreSnapshot(initial.snapshot);
      if(!restored)return {rejected:reject('scenario_not_found')};
      const p=prepare(appendScenarioOperation(restored.scenario,q.operation));
      if(p.rejected)return p;const b=p.body,e=b.entries.at(-1);
      need(e.head===b.head&&e.snapshotId===b.snapshotId&&domainDigest('grantflow/scenario-step/v1',{previous:q.expected.head,operation:e.operation,snapshotId:e.snapshotId})===e.head,'prepared_chain');
      return {...p,operationBytes:encodeCanonical(e.operation),previousCount:restored.header.operationCount,previousRoot:restored.header.root};
    },async(c,q,p)=>{
      const row=await one(c,`SELECT origin_id,head,revision::text AS revision,operation_count,catalog_state FROM gf_lab.scenario WHERE workspace_id=$1 AND scenario_id=$2 FOR UPDATE`,[workspace,q.scenarioId]);
      if(!row||row.catalog_state!=='Active')return reject('scenario_not_found');
      if(row.head!==q.expected.head||row.revision!==q.expected.revision)return reject('stale_scenario');
      if(p.rejected)return p.rejected;
      need(row.operation_count===p.previousCount&&p.body.root===p.previousRoot&&p.body.entries.length===row.operation_count+1,'prepared_count');
      if(BigInt(row.revision)===maxRevision)return reject('revision_limit');
      const b=p.body,e=b.entries.at(-1),position=b.entries.length,operation=p.operationBytes;
      // Todos los índices únicos son árbitros: PK, clave con posición y génesis.
      // Un conflicto sólo es reutilizable si la lectura posterior coincide exactamente.
      const inserted=await one(c,`INSERT INTO gf_lab.event_node (workspace_id,origin_id,head,position,previous_head,snapshot_id,operation) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING head`,[workspace,row.origin_id,e.head,position,row.head,e.snapshotId,operation]);
      if(!inserted){const same=await one(c,`SELECT position,previous_head,snapshot_id,operation FROM gf_lab.event_node WHERE workspace_id=$1 AND origin_id=$2 AND head=$3`,[workspace,row.origin_id,e.head]);need(same&&same.position===position&&same.previous_head===row.head&&same.snapshot_id===e.snapshotId&&exact(same.operation,operation),'stored_event_conflict');}
      const next=(BigInt(row.revision)+1n).toString();
      const a=await c.query(`UPDATE gf_lab.scenario SET head=$3,revision=$4,operation_count=$5 WHERE workspace_id=$1 AND scenario_id=$2 AND head=$6 AND revision=$7 AND catalog_state='Active'`,[workspace,q.scenarioId,e.head,next,position,row.head,row.revision]);need(a.rowCount===1,'writer_cas');
      await c.query(`INSERT INTO gf_lab.scenario_step (workspace_id,scenario_id,origin_id,position,head) VALUES ($1,$2,$3,$4,$5)`,[workspace,q.scenarioId,row.origin_id,position,e.head]);
      const v=await c.query(`UPDATE gf_lab.scenario_view SET head=$3,revision=$4,view_digest=$5,project_view=$6 WHERE workspace_id=$1 AND scenario_id=$2 AND head=$7 AND revision=$8`,[workspace,q.scenarioId,e.head,next,b.viewDigest,p.view,row.head,row.revision]);need(v.rowCount===1,'writer_view_cas');
      return result('apply',q.scenarioId,e.head,next,position);
    });},
    fork(input){return execute('fork',input,(q,initial)=>{
      if(initial.stale)return {rejected:reject('stale_scenario')};
      const restored=replayRestoreSnapshot(initial.snapshot);
      if(!restored)return {rejected:reject('scenario_not_found')};
      const p=prepare(forkScenario(restored.scenario,q.metadata));if(p.rejected)return p;
      if(!validLabel(p.body))return {rejected:reject('scenario_metadata')};
      return p;
    },async(c,q,p)=>{
      const row=await locked(c,q),failure=versionFailure(row,q);if(failure)return failure;if(p.rejected)return p.rejected;
      const b=p.body;need(b.head===row.head&&b.entries.length===row.operation_count,'prepared_count');
      if(!await reserve(c,b.metadata.id))return reject('scenario_identity_reserved');
      return publish(c,'fork',row.origin_id,p,async scenarioId=>{
        const copy=await c.query(`INSERT INTO gf_lab.scenario_step (workspace_id,scenario_id,origin_id,position,head) SELECT workspace_id,$3,origin_id,position,head FROM gf_lab.scenario_step WHERE workspace_id=$1 AND scenario_id=$2 ORDER BY position RETURNING position,head`,[workspace,q.scenarioId,scenarioId]);
        need(copy.rowCount===row.operation_count+1,'fork_count');
        const expected=[b.root,...b.entries.map(e=>e.head)];
        need(copy.rows.every(r=>expected[r.position]===r.head),'fork_chain');
      });
    });},
    import(input){return execute('import',input,q=>{
      const r=importScenario(q.archive,q.expectedDigest),p=prepare(r);if(p.rejected)return p;
      const b=p.body;if(!validLabel(b))return {rejected:reject('scenario_metadata')};
      need(exportScenario(r.scenario).archive===q.archive,'import_archive');
      const genesis=createScenario(b.genesis,b.metadata);need(genesis.status==='Created','import_genesis');
      const genesisSnapshot=inspectScenario(genesis.scenario).project.snapshot.snapshotId;
      const heads=[b.root],previous=[null],snapshots=[genesisSnapshot],operations=[null],positions=[0];
      for(const e of b.entries){previous.push(heads.at(-1));heads.push(e.head);snapshots.push(e.snapshotId);operations.push(encodeCanonical(e.operation));positions.push(positions.length);}
      return {...p,genesisSnapshot,genesisBytes:encodeCanonical(b.genesis),identityBytes:encodeCanonical(b.identity),heads,previous,snapshots,operations,positions};
    },async(c,q,p)=>{
      if(p.rejected)return p.rejected;const b=p.body;if(!await reserve(c,b.metadata.id))return reject('scenario_identity_reserved');
      const origin=await importedOrigin(c,p),args=[workspace,origin,p.heads,p.positions,p.previous,p.snapshots,p.operations];
      // Un solo lote en orden de posición; arbitrar todos los índices únicos.
      // La consulta siguiente verifica cada nodo, incluso los omitidos por conflicto.
      await c.query(`INSERT INTO gf_lab.event_node (workspace_id,origin_id,head,position,previous_head,snapshot_id,operation) SELECT $1,$2,x.head,x.position,x.previous_head,x.snapshot_id,x.operation FROM unnest($3::text[],$4::int[],$5::text[],$6::text[],$7::bytea[]) AS x(head,position,previous_head,snapshot_id,operation) ORDER BY x.position ON CONFLICT DO NOTHING`,args);
      const verified=await one(c,`SELECT count(*)::int AS n FROM unnest($3::text[],$4::int[],$5::text[],$6::text[],$7::bytea[]) AS x(head,position,previous_head,snapshot_id,operation) JOIN gf_lab.event_node e ON e.workspace_id=$1 AND e.origin_id=$2 AND e.head=x.head AND e.position=x.position AND e.previous_head IS NOT DISTINCT FROM x.previous_head AND e.snapshot_id=x.snapshot_id AND e.operation IS NOT DISTINCT FROM x.operation`,args);
      need(verified?.n===p.heads.length,'stored_event_conflict');
      return publish(c,'import',origin,p,async scenarioId=>{
        const copy=await c.query(`INSERT INTO gf_lab.scenario_step (workspace_id,scenario_id,origin_id,position,head) SELECT $1,$2,$3,x.position,x.head FROM unnest($4::int[],$5::text[]) AS x(position,head) ORDER BY x.position`,[workspace,scenarioId,origin,p.positions,p.heads]);need(copy.rowCount===p.heads.length,'import_count');
      });
    });},
    remove(input){return execute('remove',input,()=>null,async(c,q)=>{
      const row=await locked(c,q),failure=versionFailure(row,q);if(failure)return failure;
      if(BigInt(row.revision)===maxRevision)return reject('revision_limit');const next=(BigInt(row.revision)+1n).toString();
      const a=await c.query(`UPDATE gf_lab.scenario SET catalog_state='Retired',revision=$3 WHERE workspace_id=$1 AND scenario_id=$2 AND head=$4 AND revision=$5 AND catalog_state='Active'`,[workspace,q.scenarioId,next,row.head,row.revision]);need(a.rowCount===1,'writer_cas');
      const v=await c.query(`UPDATE gf_lab.scenario_view SET revision=$3 WHERE workspace_id=$1 AND scenario_id=$2 AND head=$4 AND revision=$5`,[workspace,q.scenarioId,next,row.head,row.revision]);need(v.rowCount===1,'writer_view_cas');
      return result('remove',q.scenarioId,row.head,next,row.operation_count);
    });}
  });
}
