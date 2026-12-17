// Microbenchmark sintético: no PostgreSQL, HTTP ni SLO. Mismo ejecutor real.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {serialize} from 'node:v8';
import {createComputeExecutor} from '../compute-executor.mjs';
import {encodeCanonical} from '../codec.mjs';
import {fixture,denseFixture,observation,planningRequest,partitionGroups} from './gf12b3-expanded-fixture.mjs';
import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from '../../application/financial-planning-v2.mjs';
const cases=[['dense64',denseFixture(64,4,'DENSE64',100000n),false],['dense128',denseFixture(128,16,'DENSE128',100000n),false],['partition256',fixture(256,'PART256',100000n),true],['atomic512',fixture(512,'ATOMIC512',100000n),false]];
const summary=xs=>{const sorted=[...xs].sort((a,b)=>a-b);return {n:xs.length,medianMs:sorted[Math.ceil(xs.length/2)-1],meanMs:xs.reduce((a,b)=>a+b,0)/xs.length};};
const compute=createComputeExecutor({profile:'financial'});
try{
 for(const [label,f,partition] of cases){
  const raw=JSON.stringify(observation(f)),args=[planningRequest(f,101000n),...(partition?[partitionGroups(f)]:[])],kind=partition?'preparePartitionedAllocation':'prepareAllocation',direct=partition?preparePartitionedFinancialAllocation:prepareFinancialAllocation,expected=encodeCanonical(direct(JSON.parse(raw),...args));
  const input=(mode)=>[mode==='object'?JSON.parse(raw):raw,...args];
  const run=mode=>compute.withSlot(task=>task(kind,input(mode)));
  for(let n=0;n<4;n++)for(const mode of ['object','text'])assert.deepEqual(encodeCanonical(await run(mode)),expected);
  const prep={object:[],text:[]},total={object:[],text:[]},bytes={};
  // Costos de captura/serialización/copia en el hilo principal, sin ejecutar
  // cálculo. Luego medición extremo a extremo del ejecutor, sin red ni SQL.
  for(let n=0;n<100;n++)for(const mode of n%2?['text','object']:['object','text']){
   const t=performance.now(),copy=Uint8Array.from(serialize(input(mode)));prep[mode].push(performance.now()-t);bytes[mode]=copy.byteLength;
  }
  for(let n=0;n<30;n++)for(const mode of n%2?['text','object']:['object','text']){
   const t=performance.now(),result=await run(mode);total[mode].push(performance.now()-t);assert.deepEqual(encodeCanonical(result),expected);
  }
  console.log('GF_OBSERVATION_TRANSPORT '+JSON.stringify({label,node:process.version,rawJsonBytes:Buffer.byteLength(raw),encodedBytes:bytes,mainPreparation:{object:summary(prep.object),text:summary(prep.text)},executorElapsed:{object:summary(total.object),text:summary(total.text)},oracle:'canonicalEqual'}));
 }
}finally{await compute.close();}
console.log('PASS observation transport 4/4 fixtures sintéticos; no medición SQL/HTTP');
