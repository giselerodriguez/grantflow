// Diagnóstico local: sin navegador, SQL, red pública ni fondos reales.
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from './src/api/client.ts';
import {contribution} from './src/api/financial.ts';
import {allocationRequest} from './src/api/simulation.ts';
import {comparisonRequest} from './src/api/lifecycle.ts';
const warmup=10, samples=100;
const server=createLabServer();
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`;
let calls=0;
const client=createClient((path,options)=>{calls++;return fetch(origin+path,{...options,headers:{...options.headers,Origin:origin}});});
function percentile(values,p){return values[Math.ceil(p*values.length)-1];}
async function measure(name,action){
  for(let i=0;i<warmup;i++)await action();
  const observations=[],before=calls;
  for(let i=0;i<samples;i++){
    const start=performance.now();await action();observations.push(performance.now()-start);
  }
  observations.sort((a,b)=>a-b);
  assert.equal(calls-before,samples,`Fan-out de ${name}`);
  const round=v=>Number(v.toFixed(3));
  console.log(JSON.stringify({name,samples,warmup,httpRequests:calls-before,p50_ms:round(percentile(observations,.5)),p95_ms:round(percentile(observations,.95)),p99_ms:round(percentile(observations,.99)),max_ms:round(observations.at(-1))}));
}
try{
  await client.createExample('base','Banco de prueba local');
  for(const [index,pesos] of [[0,'3000000'],[0,'2000000'],[1,'4000000'],[2,'3000000']]){
    const v=await client.inspect('base'),a=v.agreements[index];
    await client.applyOperation(v.info,contribution(v,a,{at:'0',until:'100',amount:pesos,refundOwner:a.funderId,confirmed:true}));
  }
  const source=await client.inspect('base');
  const other=await client.fork(source.info,'alt','Alternativa');
  console.log(JSON.stringify({scope:'local-http-client-and-reference-no-browser',node:process.version,concurrency:1,commitments:source.commitments.length,needs:source.needs.length,agreements:source.agreements.length,branches:2,operationCount:source.info.operationCount,capital:source.totals.capital}));
  await measure('inspect',async()=>{assert.equal((await client.inspect('base')).info.head,source.info.head);});
  await measure('plan',async()=>{assert.equal((await client.plan(source,allocationRequest(source,'0',[]))).status,'PreparedAllocation');});
  await measure('compare',async()=>{assert.equal((await client.compare(source,other,comparisonRequest(source,other,'0',[]))).commonPrefix.operationCount,4);});
  await measure('history',async()=>{assert.equal((await client.history(source)).entries.length,4);});
  assert.equal((await client.inspect('base')).info.head,source.info.head);
  assert.equal((await client.inspect('alt')).info.head,other.head);
  console.log('PASS benchmark sin escrituras durante muestras');
} finally {server.closeAllConnections();await new Promise(r=>server.close(r));}
