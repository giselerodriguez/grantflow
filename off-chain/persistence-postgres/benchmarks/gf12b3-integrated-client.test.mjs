// Verifica el instrumento, no sustituye las pruebas PostgreSQL.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {run} from './gf12b3-expanded-client.mjs';
import {encodeCanonical,decodeCanonical} from '../codec.mjs';
import {fixture,denseFixture,observation,planningRequest,partitionGroups,partitionSteps,op} from './gf12b3-expanded-fixture.mjs';
import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from '../../application/financial-planning-v2.mjs';
const expired={status:'ExpiredBatch',expired:0,pending:0,externalTransfer:false};
const key=()=>op('expireConsents',{workspaceId:'W',projectId:'BENCH-HISTORY',executorId:'executor'});
const step=(args=key())=>({name:'expireConsents',action:'executeOperational',args,who:'main',expectedStatus:'ExpiredBatch',expectedExpired:0});
async function harness(handler,fn){
 const server=createServer(async(req,res)=>{try{const chunks=[];for await(const c of req)chunks.push(c);const args=decodeCanonical(Buffer.concat(chunks)),{status,body}=handler(req.url,args);res.writeHead(status,{'Content-Type':'application/json'});res.end(encodeCanonical(body));}catch{res.writeHead(500);res.end(encodeCanonical({error:'fixture'}));}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 try{return await fn({origin:`http://127.0.0.1:${server.address().port}`,cookies:{main:'fixture'}});}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
test('mixto: identidad única, secuencia y recibo exacto, 200 muestras por ruta',async()=>{
 const seen=new Set(),steps=[];for(let i=0;i<200;i++){const args=key();steps.push(step(args),{name:'reconcileOperational',action:'reconcileOperational',args,who:'main',expectedStatus:'Confirmed',expectedReceipt:expired});}
 await harness((url,args)=>{if(url.endsWith('/executeOperational')){assert(!seen.has(args[1]));seen.add(args[1]);return {status:200,body:expired};}assert(seen.has(args[1]));return {status:200,body:{status:'Confirmed',receipt:expired}};},async cfg=>{const r=await run({...cfg,mode:'steps',steps});assert.equal(r.requests,400);assert.equal(seen.size,200);for(const s of Object.values(r.series)){assert.equal(s.n,200);assert.notEqual(s.p99,null);}});
});
test('olas: 200 identidades, 503 explícito, correlación por posición y sin reenvío',async()=>{
 const steps=Array.from({length:200},()=>step()),expected=new Map(steps.map((s,i)=>[s.args[1],i%4===0?200:503])),seen=new Set();
 await harness((_url,args)=>{assert(!seen.has(args[1]));seen.add(args[1]);const status=expected.get(args[1]);return {status,body:status===200?expired:{error:'admission_busy'}};},async cfg=>{const r=await run({...cfg,mode:'waves',width:4,steps});assert.equal(r.requests,200);assert.deepEqual(r.dispositions,steps.map(s=>expected.get(s.args[1])));assert.equal(r.series['expireConsents:200'].n,50);assert.equal(r.series['expireConsents:503'].n,150);assert.equal(seen.size,200);});
});
test('rechaza 503 no admitido y recibo alterado',async()=>{
 await harness(()=>({status:503,body:{error:'admission_busy'}}),cfg=>assert.rejects(()=>run({...cfg,mode:'steps',steps:[step()]}),/client phase/));
 await harness(()=>({status:200,body:{status:'Confirmed',receipt:{...expired,expired:1}}}),cfg=>assert.rejects(()=>run({...cfg,mode:'steps',steps:[{name:'reconcileOperational',action:'reconcileOperational',args:key(),who:'main',expectedStatus:'Confirmed',expectedReceipt:expired}]}),/client phase/));
});
test('fixtures integrados: densidad, manifiesto y sucesores; envelope canónico acotado',()=>{
 const t=1000000n,d=denseFixture(128,16,'BENCH-DENSE-128-16',t),q=planningRequest(d,t+1000n),v=prepareFinancialAllocation(observation(d),q);
 assert.equal(v.status,'Unsupported');assert.equal(v.reason,'atomic_line_limit');assert.equal(v.plan.total,128n);assert.equal(v.plan.problem.eligibility.length,2048);
 const all=[];for(const n of [256,32]){const f=fixture(n,'BENCH-PART-'+n,t),p=preparePartitionedFinancialAllocation(observation(f),planningRequest(f,t+1000n),partitionGroups(f));assert.equal(p.status,'PreparedPartitionableProposal');assert.equal(p.partitions.length,n/16);const ss=partitionSteps(p.manifest,1);assert.equal(ss.length,3*n/16);assert.equal(ss.at(-1).expectedSuccessor,String(1+n/16));all.push(...ss);}
 const steps=Array.from({length:200},()=>[{name:'prepareAllocation',action:'prepareAllocation',args:[q],who:'main',expectedStatus:'Unsupported'},step()]).flat();assert.deepEqual(decodeCanonical(encodeCanonical({steps,all})),{steps,all});
});
