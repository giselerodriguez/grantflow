// Diagnóstico acotado: cliente HTTP y servidor de referencia en el mismo proceso.
// No es una prueba de producción ni de navegador. Sin escrituras durante las muestras.
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createLabServer} from '../frontend/server.mjs';
import {createClient} from './src/api/client.ts';
import {contribution} from './src/api/financial.ts';
import {allocationRequest} from './src/api/simulation.ts';
import {comparisonRequest} from './src/api/lifecycle.ts';
const samples=100,warmup=10;
const q=n=>({$bigint:String(n)}),round=n=>Number(n.toFixed(3)),mib=n=>round(n/1024/1024);
const pesos=n=>`${n/100n},${String(n%100n).padStart(2,'0')}`;
const percentile=(v,p)=>v[Math.ceil(v.length*p)-1];
const spec=[[0,300000000n],[0,200000000n],[1,400000000n],[2,300000000n]];
const scenarios=[4,32,128];
console.log(JSON.stringify({scope:'local-http-scale-reference-no-browser',node:process.version,samples,warmup,commitments:scenarios,needs:3,agreements:3,branches:2,concurrency:[1,4],capital:q(1200000000n),memory:'sampled shared process RSS and heap, not isolated peak',eventLoopResolution_ms:10}));
for(const count of scenarios){
  const server=createLabServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${server.address().port}`;let calls=0,writes=0;
  const mutation=new Set(['create','fork','apply','import','remove']);
  const client=createClient((path,options)=>{calls++;if(mutation.has(JSON.parse(options.body).action))writes++;return fetch(origin+path,{...options,headers:{...options.headers,Origin:origin}});});
  try{
    await client.createExample('base','Escala local');
    const factor=BigInt(count/4);
    for(const [index,capital] of spec){
      for(let i=0n;i<factor;i++){
        const v=await client.inspect('base'),a=v.agreements[index],part=capital/factor+(i<capital%factor?1n:0n);
        await client.applyOperation(v.info,contribution(v,a,{at:'0',until:'100',amount:pesos(part),refundOwner:a.funderId,confirmed:true}));
      }
    }
    const source=await client.inspect('base'),other=await client.fork(source.info,'alt','Alternativa');
    assert.equal(source.info.operationCount,count);assert.deepEqual(source.totals.capital,q(1200000000n));
    const archive=await client.exportArchive('base'),archiveBytes=Buffer.byteLength(archive.archive),initialWrites=writes;
    console.log(JSON.stringify({case:'setup',commitments:count,operations:source.info.operationCount,archiveBytes,capital:source.totals.capital}));
    const actions={
      inspect:async()=>assert.equal((await client.inspect('base')).info.head,source.info.head),
      plan:async()=>{const r=await client.plan(source,allocationRequest(source,'0',[]));assert.equal(r.status,'PreparedAllocation');assert.deepEqual(r.plan.total,q(800000000n));},
      compare:async()=>assert.equal((await client.compare(source,other,comparisonRequest(source,other,'0',[]))).commonPrefix.operationCount,count),
      history:async()=>assert.equal((await client.history(source)).entries.length,count),
    };
    for(const concurrency of [1,4]){
      for(const [name,action] of Object.entries(actions)){
        for(let i=0;i<warmup;i++)await action();
        const histogram=monitorEventLoopDelay({resolution:10});histogram.enable();
        const before=calls,eluBefore=performance.eventLoopUtilization(),start=performance.now(),observations=[];
        const memBefore=process.memoryUsage();let maxRSS=memBefore.rss,maxHeap=memBefore.heapUsed;
        try{
          for(let i=0;i<samples;i+=concurrency){
            await Promise.all(Array.from({length:Math.min(concurrency,samples-i)},async()=>{const t=performance.now();await action();observations.push(performance.now()-t);}));
            const m=process.memoryUsage();maxRSS=Math.max(maxRSS,m.rss);maxHeap=Math.max(maxHeap,m.heapUsed);
          }
        }finally{histogram.disable();}
        const elapsed=performance.now()-start,elu=performance.eventLoopUtilization(eluBefore),memAfter=process.memoryUsage();
        assert.equal(calls-before,samples);assert.equal(writes,initialWrites);observations.sort((a,b)=>a-b);
        console.log(JSON.stringify({name,commitments:count,concurrency,samples,warmup,httpRequests:calls-before,p50_ms:round(percentile(observations,.5)),p95_ms:round(percentile(observations,.95)),p99_ms:round(percentile(observations,.99)),max_ms:round(observations.at(-1)),elapsed_ms:round(elapsed),requests_per_s:round(samples/(elapsed/1000)),eventLoopUtilization:round(elu.utilization),eventLoopDelaySamples:Number(histogram.count),eventLoopDelay_p99_ms:histogram.count?round(histogram.percentile(99)/1e6):null,rssBefore_MiB:mib(memBefore.rss),rssAfter_MiB:mib(memAfter.rss),rssMaxSampled_MiB:mib(maxRSS),heapBefore_MiB:mib(memBefore.heapUsed),heapAfter_MiB:mib(memAfter.heapUsed),heapMaxSampled_MiB:mib(maxHeap)}));
      }
    }
    assert.equal((await client.inspect('base')).info.head,source.info.head);assert.equal((await client.inspect('alt')).info.head,other.head);assert.equal(writes,initialWrites);
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
}
console.log('PASS escala local: 2400 solicitudes medidas; sin escrituras durante muestras');
