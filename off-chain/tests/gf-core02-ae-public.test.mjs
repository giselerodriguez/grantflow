import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import * as ae from '../allocation-engine/index.mjs';

const v1 = () => ({profile:ae.PROFILE,sources:[{id:'A',capacity:7n}],demands:[{id:'N',amount:10n}],eligibility:[{sourceId:'A',demandId:'N'}]});
const v2 = () => ({profile:ae.SHARED_PROFILE,sources:[{id:'A1',agreementId:'G',capacity:5n},{id:'A2',agreementId:'G',capacity:5n}],demands:[{id:'N',categoryId:'E',amount:9n}],agreements:[{id:'G',capacity:6n,categories:[{id:'E',capacity:8n}]}],eligibility:[{agreementId:'G',demandId:'N',capacity:9n}]});
function optimum(p, expected) {
  const r=ae.solveBounded(p);
  assert.equal(r.status,'Optimal'); assert.equal(r.total,expected);
  assert.deepEqual(ae.verifyFeasibility(p,r),{status:'Feasible',total:expected});
  assert.deepEqual(ae.verifyOptimality(p,r),{status:'Optimal',total:expected,cutCapacity:expected});
  return r;
}
test('API pública versionada sin solucionador ilimitado',()=>{
  assert.deepEqual(Object.keys(ae).sort(),['AE_API_VERSION','ContractError','OPERATING_LIMITS','PROFILE','SHARED_PROFILE','diagnoseOptimality','exchangeV1','exchangeV2','solveBounded','verifyFeasibility','verifyOptimality'].sort());
  assert.equal(ae.AE_API_VERSION,'allocation-api/v1'); assert.ok(Object.isFrozen(ae.OPERATING_LIMITS));
});
test('v1: óptimo y diagnóstico exacto',()=>{
  const p=v1(),r=optimum(p,7n);
  assert.deepEqual(ae.diagnoseOptimality(p,r),{status:'Optimal',total:7n,cutCapacity:7n,sourceCapacity:7n,demandAmount:10n,unused:0n,uncovered:3n});
});
test('v2: límite compartido y diagnóstico de capital no asignable',()=>{
  const p=v2(),r=optimum(p,6n);
  assert.deepEqual(ae.diagnoseOptimality(p,r),{status:'Optimal',total:6n,cutCapacity:6n,sourceCapacity:10n,demandAmount:9n,unused:4n,uncovered:3n});
});
test('la factibilidad no implica optimalidad',()=>{
  const p=v1(), r={status:'Feasible',allocations:[],total:0n,remainingSources:[{id:'A',amount:7n}],uncoveredDemands:[{id:'N',amount:10n}]};
  assert.equal(ae.verifyFeasibility(p,r).status,'Feasible'); assert.equal(ae.diagnoseOptimality(p,r).status,'InvalidInput');
});
test('rechaza corte falsificado sin emitir diagnóstico',()=>{
  const p=v2(),r=optimum(p,6n);r.certificate={agreementIds:['G'],categories:[{agreementId:'G',categoryId:'E'}],demandIds:[]};
  assert.equal(ae.verifyFeasibility(p,r).status,'Feasible');assert.equal(ae.diagnoseOptimality(p,r).status,'InvalidInput');
});
test('perfil desconocido y cantidad inválida no se degradan',()=>{
  const p=v1(); p.profile='otro';
  for(const run of [ae.solveBounded,ae.verifyFeasibility,ae.verifyOptimality,ae.diagnoseOptimality]) assert.equal(run(p,{}).status,'Unsupported');
  const q=v2();q.sources[0].capacity=1.5;assert.equal(ae.solveBounded(q).status,'InvalidInput');
});
test('cota de fuentes antes de resolver o verificar',()=>{
  const p=v2();p.sources=Array(ae.OPERATING_LIMITS.sources+1);
  for(const run of [ae.solveBounded,ae.verifyFeasibility,ae.verifyOptimality,ae.diagnoseOptimality]) assert.equal(run(p,{}).status,'Unknown');
});
test('cotas de solución y certificado antes de iterar',()=>{
  const p=v2(),r=optimum(p,6n);
  assert.equal(ae.verifyFeasibility(p,{...r,allocations:Array(ae.OPERATING_LIMITS.relations+ae.OPERATING_LIMITS.sources+1)}).status,'Unknown');
  assert.equal(ae.verifyOptimality(p,{...r,certificate:{...r.certificate,categories:Array(ae.OPERATING_LIMITS.relations+1)}}).status,'Unknown');
  const q=v1(),s=optimum(q,7n);
  assert.equal(ae.verifyFeasibility(q,{...s,allocations:Array(ae.OPERATING_LIMITS.relations+1)}).status,'Unknown');
});
test('cantidades exactas de 256 bits y totales mayores',()=>{
  const n=(1n<<256n)-1n;
  const p={profile:ae.PROFILE,sources:[{id:'A',capacity:n},{id:'B',capacity:n}],demands:[{id:'X',amount:n},{id:'Y',amount:n}],eligibility:[{sourceId:'A',demandId:'X'},{sourceId:'B',demandId:'Y'}]};
  assert.equal(ae.diagnoseOptimality(p,optimum(p,2n*n)).sourceCapacity,2n*n);
  p.sources[0].capacity=n+1n;assert.equal(ae.solveBounded(p).status,'Unknown');assert.equal(ae.verifyOptimality(p,{}).status,'Unknown');
});
test('intercambio v1 y v2 conserva huellas canónicas y no mezcla perfiles',()=>{
  for(const [p,codec,other] of [[v1(),ae.exchangeV1,ae.exchangeV2],[v2(),ae.exchangeV2,ae.exchangeV1]]){
    const text=codec.encodeProblem(p), q=codec.decodeProblem(text),r=ae.solveBounded(q),s=codec.encodeSolution(q,r);
    assert.equal(codec.encodeProblem(q),text);assert.equal(codec.encodeSolution(q,codec.decodeSolution(q,s)),s);
    assert.equal(codec.problemHash(q),codec.problemHash(p));assert.throws(()=>other.decodeProblem(text),e=>e.status==='Unsupported');
    const changed=structuredClone(q);changed.demands[0].amount+=1n;assert.throws(()=>codec.decodeSolution(changed,s),e=>e.status==='InvalidInput');
  }
});
test('resolver, verificar y diagnosticar no modifican datos planos',()=>{
  const p=v2(),before=structuredClone(p),r=optimum(p,6n),result=structuredClone(r);
  ae.diagnoseOptimality(p,r);assert.deepEqual(p,before);assert.deepEqual(r,result);
});
test('AE funciona aislado con sólo sus módulos y Node',()=>{
  const origin=fileURLToPath(new URL('../allocation-engine/',import.meta.url));
  const dir=mkdtempSync(join(tmpdir(),'grantflow-ae-'));
  try{
    for(const name of readdirSync(origin).filter(n=>n.endsWith('.mjs'))) cpSync(join(origin,name),join(dir,name));
    const output=execFileSync(process.execPath,['--input-type=module','-e',`import * as ae from './index.mjs';const p={profile:ae.PROFILE,sources:[],demands:[],eligibility:[]};const r=ae.solveBounded(p);if(ae.diagnoseOptimality(p,r).status!=='Optimal')process.exit(1);console.log('isolated')`],{cwd:dir,encoding:'utf8',env:{},timeout:10000});
    assert.equal(output.trim(),'isolated');
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('agotamiento de trabajo no entrega flujo parcial',()=>{
  const n=512, sources=Array.from({length:n},(_,i)=>({id:`s${i}`,capacity:BigInt(10+i%7)})), demands=Array.from({length:n},(_,i)=>({id:`d${i}`,amount:BigInt(10+(i*3)%7)}));
  const p={profile:ae.PROFILE,sources,demands,eligibility:sources.flatMap((s,i)=>Array.from({length:4},(_,j)=>({sourceId:s.id,demandId:demands[(i+j)%n].id})))};
  const r=ae.solveBounded(p); assert.equal(r.status,'Unknown');assert.match(r.reason,/búsqueda residual/);assert.deepEqual(Object.keys(r).sort(),['reason','status']);
  assert.equal(ae.solveBounded(v1()).total,7n);
});
test('vectores de intercambio normativos conservan sus huellas',()=>{
  const p={profile:ae.PROFILE,sources:[{id:'A',capacity:70n},{id:'B',capacity:60n}],demands:[{id:'E',amount:100n},{id:'S',amount:30n}],eligibility:[{sourceId:'A',demandId:'E'},{sourceId:'A',demandId:'S'},{sourceId:'B',demandId:'E'}]};
  const q={profile:ae.SHARED_PROFILE,sources:[{id:'A',agreementId:'G',capacity:5n}],demands:[{id:'N',categoryId:'E',amount:6n}],agreements:[{id:'G',capacity:4n,categories:[{id:'E',capacity:3n}]}],eligibility:[{agreementId:'G',demandId:'N',capacity:2n}]};
  assert.equal(ae.exchangeV1.problemHash(p),'130f3e130133717e85e4a67c490e26566b62e7032665a0cdec055e1c8e3c392a');
  assert.equal(ae.exchangeV2.problemHash(q),'163dcf2a9d629411e7a8677f9906324e0fa12930890a3a195a6e54fb88fe8335');
  assert.equal(ae.exchangeV1.solutionHash(p,optimum(p,130n)),'14f2384512bf26841e8a847135bb2f5b15951da3ab9ea9e5a528c8aa2f7b21bf');
  assert.equal(ae.exchangeV2.solutionHash(q,optimum(q,2n)),'8c48a9aee3e79f0e1f108acb2401a1db30913cbc36513fcf79fabada7d4eada5');
});
