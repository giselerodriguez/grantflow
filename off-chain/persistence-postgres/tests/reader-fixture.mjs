import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {exampleGenesis} from '../../frontend/example.mjs';
import {createScenario,appendScenarioOperation,forkScenario,inspectScenario,exportScenario} from '../../application/scenario-lab.mjs';
import {encodeCanonical,decodeCanonical} from '../codec.mjs';
const ok=(r,status)=>{assert.equal(r.status,status,r.reason);return r.scenario;};
export function fixture(){
  const g=exampleGenesis();let s=ok(createScenario(g,{id:'base',label:'Base'}),'Created');
  function add(s,id,amount){const {snapshot}=inspectScenario(s).project;
    return ok(appendScenarioOperation(s,{kind:'CommitFunds',command:{...g.context,mode:'Hypothetical',expectedSnapshotId:snapshot.snapshotId,commitmentId:id,agreementId:'A',agreementVersion:1n,agreementEvidenceId:'AG-A',funderId:'uni',refundOwnerId:'uni',amount,validFrom:0n,validUntil:100n,hypothesis:{kind:'HypotheticalContribution',id:`H-${id}`,actorId:'uni'}}}),'Applied');}
  const initial=s;s=add(s,'A1',300000000n);const branch=ok(forkScenario(s,{id:'alt',label:'Alternativa'}),'Forked');s=add(s,'A2',200000000n);const alt=add(branch,'A3',100000000n);
  const make=(scenario,scenario_id=randomUUID())=>{const ex=exportScenario(scenario),b=decodeCanonical(Buffer.from(ex.archive)).body;
    const row={scenario_id,visible_id:b.metadata.id,label:b.metadata.label,root:b.root,head:b.head,revision:String(b.entries.length),operation_count:b.entries.length,catalog_state:'Active',parent_visible_id:b.parent?.id??null,parent_head:b.parent?.head??null,parent_count:b.parent?.operationCount??null,implementation_identity:encodeCanonical(b.identity),genesis:encodeCanonical(b.genesis),genesis_snapshot_id:inspectScenario(initial).project.snapshot.snapshotId,view_head:b.head,view_revision:String(b.entries.length),view_digest:b.viewDigest,project_view:encodeCanonical(inspectScenario(scenario).project),snapshot_id:b.snapshotId};
    let previous=b.root;const steps=[{position:0,head:b.root,previous_head:null,snapshot_id:row.genesis_snapshot_id,operation:null}];for(const [i,e] of b.entries.entries()){steps.push({position:i+1,head:e.head,previous_head:previous,snapshot_id:e.snapshotId,operation:encodeCanonical(e.operation)});previous=e.head;}return {row,steps,ex,scenario};};
  return {workspace:randomUUID(),other:randomUUID(),origin:randomUUID(),otherOrigin:randomUUID(),key:randomUUID(),base:make(s),alt:make(alt),foreign:make(s),retired:make(ok(forkScenario(s,{id:'retired',label:'Retirado'}),'Forked'))};
}
