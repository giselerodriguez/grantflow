// Diagnóstico local dirigido al coste de 08C4B: no navegador, SQL ni SLA.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from './src/api/client.ts';
import {view} from './src/api/contracts.ts';
import {contribution} from './src/api/financial.ts';
const warmup=10,samples=100;
const round=n=>Number(n.toFixed(3));
const percentile=(a,p)=>round(a[Math.ceil(a.length*p)-1]);
console.log(JSON.stringify({scope:'local-http-same-process-not-browser',node:process.version,warmup,samples,commitments:[4,128],concurrency:[1,4],baseline:'misma inspección y proyección sin retención débil, no binario histórico'}));
for(const count of [4,128]){
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${server.address().port}`;let calls=0,writes=0;
  const send=(p,o)=>{calls++;if(['create','apply','fork','import','remove'].includes(JSON.parse(o.body).action))writes++;return fetch(origin+p,{...o,headers:{...o.headers,Origin:origin}});};
  const client=createClient(send);
  try{
    await client.createExample('base','Benchmark archivo');let v=await client.inspect('base');
    for(let i=0;i<count;i++){
      const a=v.agreements[i%3];await client.applyOperation(v.info,contribution(v,a,{at:'0',until:'100',amount:'10000',refundOwner:a.funderId,confirmed:true}));v=await client.inspect('base');
    }
    const source=v,archive=await client.exportVerified(source),beforeWrites=writes;
    const inspectBaseline=async()=>{
      const r=await send('/api',{method:'POST',headers:{'Content-Type':'application/json','X-GrantFlow-Local':'1'},body:JSON.stringify({action:'inspect',id:'base'})});assert.ok(r.ok);return view(await r.json(),'base');
    };
    const actions={inspect_without_digest:async()=>assert.equal((await inspectBaseline()).info.head,source.info.head),inspect_with_observation:async()=>assert.equal((await client.inspect('base')).info.head,source.info.head),export_verified:async()=>assert.equal((await client.exportVerified(source)).digest,archive.digest)};
    console.log(JSON.stringify({case:'setup',commitments:count,archiveBytes:Buffer.byteLength(archive.archive)}));
    for(const concurrency of [1,4]){
      // Alternar baseline/nueva dentro de cada ronda para reducir sesgo de orden.
      for(const fn of Object.values(actions))for(let i=0;i<warmup;i++)await fn();
      const startCalls=calls,observations=Object.fromEntries(Object.keys(actions).map(k=>[k,[]]));
      for(let offset=0;offset<samples;offset+=concurrency){
        const order=Object.entries(actions);if((offset/concurrency)%2)order.reverse();
        for(const [name,fn] of order){
          await Promise.all(Array.from({length:concurrency},async()=>{const start=performance.now();await fn();observations[name].push(performance.now()-start);}));
        }
      }
      assert.equal(calls-startCalls,samples*3);assert.equal(writes,beforeWrites);
      for(const [name,times] of Object.entries(observations)){times.sort((a,b)=>a-b);console.log(JSON.stringify({name,commitments:count,concurrency,samples,httpRequests:samples,p50_ms:percentile(times,.5),p95_ms:percentile(times,.95),p99_ms:percentile(times,.99),max_ms:round(times.at(-1))}));}
    }
    assert.deepEqual(await client.inspect('base'),source);assert.equal(writes,beforeWrites);
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
}
console.log('PASS benchmark dirigido: 1200 solicitudes medidas; sin escrituras durante muestras');
