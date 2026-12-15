// Funciones deterministas de preparación; sin cliente SQL, identidad ni credenciales.
import {prepareProjectDraft} from "../application/project-draft.mjs";
import {exampleGenesis} from "../frontend/example.mjs";
import {prepareScenarioAllocation,prepareScenarioRevision,prepareScenarioClosing,compareScenarios} from "../application/scenario-lab.mjs";
import {encodeCanonical,decodeCanonical,domainDigest} from './codec.mjs';
import {SCENARIO_IDENTITY,SCENARIO_LIMITS,createScenario,appendScenarioOperation,importScenario,exportScenario,inspectScenario,forkScenario} from '../application/scenario-lab.mjs';
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const snap=x=>typeof x==='string'&&/^spref-[a-f0-9]{64}$/.test(x);
const require=(v,msg)=>{if(!v)throw new Error(msg);};
const need=require,max=SCENARIO_LIMITS.operations;
const identityBytes=encodeCanonical(SCENARIO_IDENTITY);
const reject=reason=>({status:'Rejected',reason,effectiveAuthorization:false});
const validLabel=b=>b.metadata.label.isWellFormed()&&!b.metadata.label.includes('\0');
function projection(r){
  require(Buffer.isBuffer(r.implementation_identity)&&r.implementation_identity.equals(identityBytes),'implementation_identity');
  require(r.view_head===r.head&&r.view_revision===r.revision&&hash(r.view_digest),'stored_view_reference');
  const project=decodeCanonical(r.project_view);
  require(project?.mode==='Hypothetical'&&project.effectiveAuthorization===false&&snap(r.snapshot_id)&&project.snapshot?.snapshotId===r.snapshot_id,'stored_view_shape');
  require(domainDigest('grantflow/scenario-view/v1',project)===r.view_digest,'stored_view_digest');return project;
}
function step(r){require(Number.isInteger(r.position)&&r.position>=0&&r.position<=max&&hash(r.head)&&snap(r.snapshot_id),'stored_step');
  if(r.position===0){require(r.previous_head===null&&r.operation===null,'stored_genesis');return {position:0,head:r.head,previousHead:null,snapshotId:r.snapshot_id,operation:null};}
  require(hash(r.previous_head),'stored_previous');const operation=decodeCanonical(r.operation);
  require(domainDigest('grantflow/scenario-step/v1',{previous:r.previous_head,operation,snapshotId:r.snapshot_id})===r.head,'stored_step_digest');
  return {position:r.position,head:r.head,previousHead:r.previous_head,snapshotId:r.snapshot_id,operation};
}
export function assembleRestoreSnapshot(captured){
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
function prepare(r){
  if(r.status==='Rejected')return {rejected:reject(r.reason)};
  const e=exportScenario(r.scenario);if(e.status!=='Exported')return {rejected:reject(e.reason??'export_failed')};
  const {body}=decodeCanonical(Buffer.from(e.archive));const project=inspectScenario(r.scenario).project;
  need(project.mode==='Hypothetical'&&project.effectiveAuthorization===false&&project.snapshot.snapshotId===body.snapshotId,'prepared_mode');
  need(domainDigest('grantflow/scenario-view/v1',project)===body.viewDigest,'prepared_view');
  return {body,view:encodeCanonical(project)};
}

export function inspectCaptured(captured){return captured?{header:captured.h,project:projection(captured.r),verified:'DigestOnly'}:null;}
export function historyCaptured(captured,after,pageSize){if(!captured)return null;const {h,rows}=captured;
      const nodes=rows.map(r=>step({...r,head:r.step_head}));
      require(after!==0||nodes[0].head===h.root,'stored_genesis');
      for(let i=1;i<nodes.length;i++)require(nodes[i].previousHead===nodes[i-1].head,'stored_chain');
      if(nodes.at(-1).position===h.operationCount)require(nodes.at(-1).head===h.head,'stored_head');
      const items=nodes.slice(1,pageSize+1);return {header:h,items,next:nodes.length>pageSize+1?items.at(-1).position:null};
}
export function verifiedArchive(captured){const result=replayRestoreSnapshot(assembleRestoreSnapshot(captured));if(!result)return null;const {scenario,...dto}=result;return dto;}
export function prepareMutation(action,q,initial){switch(action){
case 'create':{
      const r=createScenario(q.genesis,q.metadata);if(r.status==='Created'&&(!q.metadata.label.isWellFormed()||q.metadata.label.includes('\0')))return {rejected:reject('scenario_metadata')};const p=prepare(r);return p.rejected?p:{...p,genesisBytes:encodeCanonical(p.body.genesis),identityBytes:encodeCanonical(p.body.identity)};
    }
case 'apply':{
      if(initial.stale)return {rejected:reject('stale_scenario')};
      const restored=replayRestoreSnapshot(initial.snapshot);
      if(!restored)return {rejected:reject('scenario_not_found')};
      const p=prepare(appendScenarioOperation(restored.scenario,q.operation));
      if(p.rejected)return p;const b=p.body,e=b.entries.at(-1);
      need(e.head===b.head&&e.snapshotId===b.snapshotId&&domainDigest('grantflow/scenario-step/v1',{previous:q.expected.head,operation:e.operation,snapshotId:e.snapshotId})===e.head,'prepared_chain');
      return {...p,operationBytes:encodeCanonical(e.operation),previousCount:restored.header.operationCount,previousRoot:restored.header.root};
    }
case 'fork':{
      if(initial.stale)return {rejected:reject('stale_scenario')};
      const restored=replayRestoreSnapshot(initial.snapshot);
      if(!restored)return {rejected:reject('scenario_not_found')};
      const p=prepare(forkScenario(restored.scenario,q.metadata));if(p.rejected)return p;
      if(!validLabel(p.body))return {rejected:reject('scenario_metadata')};
      return p;
    }
case 'import':{
      const r=importScenario(q.archive,q.expectedDigest),p=prepare(r);if(p.rejected)return p;
      const b=p.body;if(!validLabel(b))return {rejected:reject('scenario_metadata')};
      need(exportScenario(r.scenario).archive===q.archive,'import_archive');
      const genesis=createScenario(b.genesis,b.metadata);need(genesis.status==='Created','import_genesis');
      const genesisSnapshot=inspectScenario(genesis.scenario).project.snapshot.snapshotId;
      const heads=[b.root],previous=[null],snapshots=[genesisSnapshot],operations=[null],positions=[0];
      for(const e of b.entries){previous.push(heads.at(-1));heads.push(e.head);snapshots.push(e.snapshotId);operations.push(encodeCanonical(e.operation));positions.push(positions.length);}
      return {...p,genesisSnapshot,genesisBytes:encodeCanonical(b.genesis),identityBytes:encodeCanonical(b.identity),heads,previous,snapshots,operations,positions};
    }
default:throw Error('compute_action');}}
// Read-only calculations on exactly the captured authorized versions.
export function queryScenario({action,captured=[],argument}){
  if(action==='example')return {status:'Example',genesis:exampleGenesis()};
  if(action==='prepareDraft'){
    const p=prepareProjectDraft(argument);if(p.status!=='PreparedGenesis')return p;
    return {...p,scope:'InstitutionalHypothetical',draftDigest:domainDigest('grantflow/institutional-draft/v1',{draft:argument,root:p.info.root,head:p.info.head,identity:p.info.identity})};
  }
  const states=captured.map(c=>replayRestoreSnapshot(assembleRestoreSnapshot(c)));
  if(states.some(s=>!s))return null;
  switch(action){
    case 'plan':return prepareScenarioAllocation(states[0].scenario,argument);
    case 'revision':return prepareScenarioRevision(states[0].scenario,argument);
    case 'closing':return prepareScenarioClosing(states[0].scenario,argument);
    case 'compare':return compareScenarios(states[0].scenario,states[1].scenario,argument);
    default:throw Error('compute_action');
  }
}
export function computeTask(kind,input){switch(kind){
case 'query':return queryScenario(input);
case 'restore':return verifiedArchive(input);
case 'inspect':return inspectCaptured(input);
case 'history':return historyCaptured(input.captured,input.after,input.pageSize);
case 'mutation':{const {action,q,initial}=input;return prepareMutation(action,q,Object.hasOwn(initial,'snapshot')?{snapshot:assembleRestoreSnapshot(initial.snapshot)}:initial);}
default:throw Error('compute_action');}}
