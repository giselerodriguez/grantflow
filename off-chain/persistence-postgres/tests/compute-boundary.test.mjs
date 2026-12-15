import test from 'node:test';
import assert from 'node:assert/strict';
import {createComputeExecutor} from '../compute-executor.mjs';
import {byteBoundary} from './limits-fixture.mjs';
import {computeTask} from '../scenario-compute.mjs';
import {decodeCanonical} from '../codec.mjs';
// Fixture contractual D3 completo, no reducción de tamaño ni bypass del replay.
test('E3 worker imports and verifies a near-16 MiB archive without changing bytes or Buffers',async()=>{
 const {final}=byteBoundary(),p=createComputeExecutor();
 try{
  const output=await p.withSlot(task=>task('mutation',{action:'import',q:{archive:final.archive,expectedDigest:final.archiveDigest},initial:{}}));
  assert.ok(!output.rejected);assert.ok(Buffer.isBuffer(output.view)&&Buffer.isBuffer(output.genesisBytes));assert.ok(output.operations.slice(1).every(Buffer.isBuffer));
  const body=decodeCanonical(Buffer.from(final.archive)).body;assert.deepEqual(output.body,body);
  const h={scenarioId:'00000000-0000-0000-0000-000000000001',id:body.metadata.id,label:body.metadata.label,root:body.root,head:body.head,revision:'0',operationCount:body.entries.length,parent:body.parent,catalogState:'Active'};
  const r={implementation_identity:output.identityBytes,view_head:h.head,view_revision:h.revision,head:h.head,revision:h.revision,view_digest:body.viewDigest,project_view:output.view,snapshot_id:body.snapshotId,genesis:output.genesisBytes,genesis_snapshot_id:output.genesisSnapshot};
  const rows=output.positions.map((position,i)=>({position,head:output.heads[i],previous_head:output.previous[i],snapshot_id:output.snapshots[i],operation:output.operations[i]}));
  const dto=await p.withSlot(task=>task('restore',{r,h,rows}));assert.equal(dto.verified,'Replay');assert.equal(dto.archive,final.archive);assert.equal(dto.archiveDigest,final.archiveDigest);assert.ok(!Object.hasOwn(dto,'scenario'));
  const inspected=await p.withSlot(task=>task('inspect',{r,h}));assert.deepEqual(inspected.project,dto.project);assert.equal(inspected.verified,'DigestOnly');
  const pageInput={captured:{h,rows:rows.slice(0,52).map(x=>({...x,step_head:x.head}))},after:0,pageSize:50};
  const page=await p.withSlot(task=>task('history',pageInput));assert.deepEqual(page,computeTask('history',pageInput));assert.equal(page.items.length,50);assert.equal(page.next,50);
  console.log('E3_BOUNDARY '+JSON.stringify({bytes:Buffer.byteLength(final.archive),operations:body.entries.length}));
 }finally{await p.close();}
});
