// GF-CORE-08D3: fixtures económicos deterministas. No reducir límites ni modificar núcleos.
import assert from 'node:assert/strict';
import {exampleGenesis} from '../../frontend/example.mjs';
import {createScenario,appendScenarioOperation,prepareScenarioRevision,inspectScenario,exportScenario,SCENARIO_LIMITS} from '../../application/scenario-lab.mjs';
import {encodeCanonical} from '../codec.mjs';
const ok=(r,status)=>{assert.equal(r.status,status,r.reason);return r.scenario;};
const snapshot=s=>inspectScenario(s).project.snapshot;
const base=s=>({...snapshot(s).context,mode:'Hypothetical',expectedSnapshotId:snapshot(s).snapshotId});
export function valuationOperation(s,i){
  const n=snapshot(s).needs[0];
  const command={...base(s),kind:'Valuation',targetId:n.needId,after:{...n.valuation,version:n.valuation.version+1n,evidenceId:`D3-V-${i}`}};
  const p=prepareScenarioRevision(s,command);assert.equal(p.status,'Prepared',p.reason);
  return {kind:'Revision',command,evidence:p.requiredParties.map(actorId=>({kind:'HypotheticalNeedRevisionConsent',id:`D3-E-${i}`,actorId,intentDigest:p.intentDigest}))};
}
export function operationBoundary(){
  const genesis=exampleGenesis();let s=ok(createScenario(genesis,{id:'d3-count',label:'D3 count'}),'Created');
  for(let i=1;i<SCENARIO_LIMITS.operations;i++)s=ok(appendScenarioOperation(s,valuationOperation(s,i)),'Applied');
  const last=valuationOperation(s,SCENARIO_LIMITS.operations),prior=exportScenario(s);
  s=ok(appendScenarioOperation(s,last),'Applied');
  const final=exportScenario(s),next=valuationOperation(s,SCENARIO_LIMITS.operations+1);
  assert.equal(prior.status,'Exported');assert.equal(final.status,'Exported');
  return {prior,last,final,next};
}
function largeGenesis(){
  const g=exampleGenesis(),need=g.needs[0],a=g.agreements[0];
  const cap=(1n<<256n)-1n;
  g.needs=Array.from({length:512},(_,i)=>{
    const id=`N${String(i).padStart(3,'0')}${'n'.repeat(124)}`;
    return {...need,needId:id,valuation:{...need.valuation,evidenceId:`V-${i}`,amount:cap},authorization:{...need.authorization,needId:id,evidenceId:`U-${i}`,valuationEvidenceId:`V-${i}`,limit:cap}};
  });
  g.agreements=[{...a,totalLimit:cap,categories:[{...a.categories[0],limit:cap}],needs:g.needs.map(n=>({needId:n.needId,categoryId:n.categoryId,limit:cap,spent:0n}))}];
  return g;
}
export function agreementOperation(s,i){
  const a=snapshot(s).agreements[0];
  const command={...base(s),kind:'Agreement',targetId:a.agreementId,after:{...a,version:a.version+1n,evidenceId:`D3-A-${i}`}};
  const p=prepareScenarioRevision(s,command);assert.equal(p.status,'Prepared',p.reason);
  return {kind:'Revision',command,evidence:['uni','partner'].map((partyId,j)=>({mode:'Hypothetical',evidenceId:`D3-C-${i}-${j}`,bundleId:p.bundleId,grantId:`g${j+1}`,actorId:`rep-${partyId}`,partyId,digest:p.intentDigest,validFrom:0n,validUntil:100n}))};
}
export function byteBoundary(){
  const genesis=largeGenesis();let s=ok(createScenario(genesis,{id:'d3-bytes',label:'D3 bytes'}),'Created');
  let budget=encodeCanonical(genesis).length;
  for(let i=1;i<=SCENARIO_LIMITS.operations;i++){
    const next=agreementOperation(s,i),n=encodeCanonical(next).length+512;
    const r=appendScenarioOperation(s,next);
    if(r.status==='Rejected'){
      assert.equal(r.reason,'archive_size');assert.ok(budget+n>SCENARIO_LIMITS.bytes-8192);
      const final=exportScenario(s);assert.equal(final.status,'Exported',final.reason);
      assert.ok(Buffer.byteLength(final.archive)>=SCENARIO_LIMITS.bytes*0.97);
      // La operación sola ya supera el espacio restante, aun sin su nueva huella.
      assert.ok(Buffer.byteLength(final.archive)+n-512>SCENARIO_LIMITS.bytes);
      return {final,next,budget,nextBudget:budget+n,count:i-1};
    }
    s=ok(r,'Applied');budget+=n;
  }
  assert.fail('No se alcanzó frontera de bytes');
}
