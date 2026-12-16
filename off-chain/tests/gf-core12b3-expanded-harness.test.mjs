// Sólo instrumento y oráculos declarativos; PostgreSQL se acredita en WSL.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {denseFixture,denseFunding,fixture,observation,planningRequest,partitionGroups,partitionSteps} from '../persistence-postgres/benchmarks/gf12b3-expanded-fixture.mjs';
import {prepareFinancialAllocation,preparePartitionedFinancialAllocation} from '../application/financial-planning-v2.mjs';
import {encodeCanonical,decodeCanonical} from '../persistence-postgres/codec.mjs';
import {inspectPartitionPlan} from '../economic-contracts/partition-plan.mjs';
const clientPath=fileURLToPath(new URL('../persistence-postgres/benchmarks/gf12b3-expanded-client.mjs',import.meta.url));
async function withClient(handler,config){
 const server=createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const c=spawn(process.execPath,[clientPath],{stdio:['pipe','pipe','pipe']});let out='',err='';c.stdout.on('data',x=>out+=x);c.stderr.on('data',x=>err+=x);const end=new Promise((resolve,reject)=>{c.on('error',reject);c.on('close',resolve);});
 c.stdin.end(encodeCanonical({origin:'http://127.0.0.1:'+server.address().port,cookies:{main:'fake',approver:'fake'},...config}));const timer=setTimeout(()=>c.kill(),10000);
 try{assert.equal(await end,0,err);return JSON.parse(out);}finally{clearTimeout(timer);await new Promise(r=>server.close(r));}
}
const send=(res,value,status=200)=>{const body=encodeCanonical(value);res.writeHead(status,{'Content-Type':'application/json'});res.end(body);};
test('12B.3 ampliación: densidad real, financiadores distintos, fondos y total independiente',()=>{
 for(const [n,m] of [[64,4],[128,16]]){
  const f=denseFixture(n,m,'DENSE',100000n);assert.equal(f.config.relations.length,n*m);assert.equal(new Set(f.config.relations.map(r=>r.agreementId+'|'+r.needId)).size,n*m);
  const funds=Array.from({length:m},(_,i)=>denseFunding(f,i,101000n));assert.equal(new Set(funds.map(x=>x.command.funderId)).size,m);assert.equal(new Set(funds.map(x=>x.proof.evidenceId)).size,m);assert.equal(funds.reduce((a,x)=>a+x.command.amount,0n),BigInt(n));assert.deepEqual(funds.map(x=>x.command.expectedHead),Array.from({length:m},(_,i)=>BigInt(i)));
  const plan=prepareFinancialAllocation(observation(f),planningRequest(f,101000n));assert.equal(plan.status,'Unsupported');assert.equal(plan.reason,'atomic_line_limit');assert.equal(plan.plan.total,BigInt(n));assert.equal(plan.plan.problem.eligibility.length,n*m);assert.equal(plan.plan.solution.allocations.length,n);
 }
});
test('12B.3 ampliación: Partitionable 64/256, hijos explícitos y codecs de todos los efectos',()=>{
 for(const n of [64,256]){
  const f=fixture(n,'PART',100000n),p=preparePartitionedFinancialAllocation(observation(f),planningRequest(f,101000n),partitionGroups(f));assert.equal(p.status,'PreparedPartitionableProposal');assert.equal(p.plan.total,BigInt(n));assert.equal(p.partitions.length,n/16);
  const d=inspectPartitionPlan(p.manifest),steps=partitionSteps(p.manifest,1);assert.equal(d.planId,p.planId);assert.equal(d.total,BigInt(n));assert.equal(d.recognizedTotal,6n*BigInt(n));assert(d.children.every(c=>c.lines.length===16));assert.equal(steps.length,n/16*3);
  const writes=steps.filter(s=>s.action==='applyPartition');assert.deepEqual(writes.map(s=>s.args[0].expectedHead),Array.from({length:n/16},(_,i)=>BigInt(i+1)));assert.equal(new Set(steps.filter(s=>s.action==='executeOperational').map(s=>s.args[1])).size,n/8);
 }
});
test('12B.3 ampliación: probes programados acotados, latencia desde slot y descarte explícito',async()=>{
 const active={public:0,session:0},peak={public:0,session:0};
 const result=await withClient(async(req,res)=>{const name=req.url==='/'?'public':'session';active[name]++;peak[name]=Math.max(peak[name],active[name]);await new Promise(r=>setTimeout(r,100));send(res,{ok:true});active[name]--;},{mode:'rate-idle',rate:true,durationMs:400,periodMs:5});
 for(const name of ['public','session']){const r=result.schedule[name],a=result.series[name+':200'],b=result.scheduledSeries[name+':200'];assert(r.sent>0);assert(r.droppedFull+r.droppedLate>0);assert.equal(r.slots,r.sent+r.droppedFull+r.droppedLate);assert.equal(a.n,r.sent);assert.equal(b.n,a.n);assert(b.samplesMs.every((v,i)=>v>=a.samplesMs[i]));assert(peak[name]<=4);}
 assert.equal(result.requests,result.schedule.public.sent+result.schedule.session.sent);
});
test('12B.3 ampliación: historial de comandos distintos (doble HTTP), cada cancelación refiere a su registro',async()=>{
 const f=fixture(1,'HISTORY',100000n,{settlements:1}),seen=new Set(),pending=new Set();
 const result=await withClient(async(req,res)=>{const chunks=[];for await(const b of req)chunks.push(b);const [w,id,kind,p]=decodeCanonical(Buffer.concat(chunks));assert.equal(w,'W');assert(!seen.has(id));seen.add(id);if(kind==='registerConsent'){assert(!pending.has(p.evidenceId));pending.add(p.evidenceId);assert.equal(p.command.expectedHead,1n);send(res,{status:'Consented'});}else{assert.equal(kind,'cancelConsent');assert(pending.delete(p.evidenceId));send(res,{status:'Cancelled'});}},{mode:'history',fixture:f,start:0,count:4,clockOffset:0,minAt:101000n});
 assert.equal(seen.size,8);assert.equal(pending.size,0);assert.equal(result.requests,8);assert.equal(result.series['register-history:200'].n,4);assert.equal(result.series['cancel-history:200'].n,4);
});
