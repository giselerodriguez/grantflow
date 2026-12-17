// Cliente en proceso independiente. Probes a tasa programada, no cola sin límite.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {encodeCanonical,decodeCanonical} from '../codec.mjs';
import {series,summary} from './gf12b3-baseline-client.mjs';
import {order,consent,op} from './gf12b3-expanded-fixture.mjs';
export async function run(c){
 const rec=series(),scheduled=series(),lag=series(),started=performance.now();let count=0,done=false,step='start';const dispositions=[];
 const schedule={periodMs:c.periodMs??20,maxPendingPerRoute:4,public:{slots:0,sent:0,droppedLate:0,droppedFull:0},session:{slots:0,sent:0,droppedLate:0,droppedFull:0}};
 async function request(name,action,args,who='main',check=()=>{},target=null,allowBusy=false){
  step=name;const t=performance.now(),get=action===null||action==='session',path=action===null?'/':action==='session'?'/api/institutional/v1/session':`/api/financial/v2/workspaces/W/${action}`;
  const r=await fetch(c.origin+path,{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{...(who?{Cookie:c.cookies[who]}:{}),...(!get?{Origin:c.origin,'Content-Type':'application/json'}:{})},...(!get?{method:'POST',body:encodeCanonical(args)}:{})});
  const bytes=Buffer.from(await r.arrayBuffer()),end=performance.now();rec.add(name,end-t,r.status);count++;
  if(target!==null){scheduled.add(name,end-target,r.status);lag.add(name,t-target,r.status);}
  assert(r.status===200||((target!==null||allowBusy)&&r.status===503),name+' status '+r.status);
  if(action!==null){const v=decodeCanonical(bytes);if(r.status===503)assert.equal(v.error,'admission_busy');else check(v);return v;}assert(bytes.length>0);
 }
 const check=(s,v)=>{if(s.expectedStatus!==undefined)assert.equal(v.status,s.expectedStatus);if(s.expectedExpired!==undefined){assert.equal(v.expired,s.expectedExpired);assert.equal(v.pending,0);assert.equal(v.externalTransfer,false);}if(s.expectedReceipt!==undefined)assert.deepEqual(v.receipt,s.expectedReceipt);if(s.expectedTotal!==undefined)assert.equal(v.plan?.total,s.expectedTotal);if(s.expectedReason!==undefined)assert.equal(v.reason,s.expectedReason);if(s.expectedNeeds!==undefined)assert.equal(v.needs?.length,s.expectedNeeds);if(s.expectedHead!==undefined)assert.equal(String(v.head),String(s.expectedHead));if(s.expectedPairs!==undefined)assert.equal(v.plan?.problem?.eligibility?.length,s.expectedPairs);if(s.expectedFunders!==undefined){assert.equal(v.agreements?.length,s.expectedFunders);assert.equal(v.commitments?.length,s.expectedFunders);assert.equal(new Set(v.commitments.map(x=>x.funderId)).size,s.expectedFunders);}if(s.expectedChildren!==undefined)assert.equal(v.partitions?.length,s.expectedChildren);if(s.expectedIndex!==undefined){assert.equal(v.partitionIndex,s.expectedIndex);assert.equal(v.externalTransfer,false);}if(s.expectedSuccessor!==undefined)assert.equal(v.successor,s.expectedSuccessor);};
 async function probe(name,action,who){const stats=schedule[name],active=new Set();let error=null,next=performance.now();
  try{while(!done&&!error){const delay=next-performance.now();if(delay>0)await sleep(delay);if(done)break;
   const t=performance.now();while(next+schedule.periodMs<=t){stats.slots++;stats.droppedLate++;next+=schedule.periodMs;}
   if(t<next)continue;stats.slots++;
   if(active.size>=schedule.maxPendingPerRoute)stats.droppedFull++;else{stats.sent++;const p=request(name,action,null,who,()=>{},next).catch(e=>{error=e;}).finally(()=>active.delete(p));active.add(p);}next+=schedule.periodMs;
  }}finally{await Promise.all(active);}if(error)throw error;
  assert.equal(stats.slots,stats.sent+stats.droppedLate+stats.droppedFull);
 }
 const probes=Promise.allSettled(c.rate?[probe('public',null,null),probe('session','session','main')]:[]);
 try{
  if(c.mode==='rate-idle')await sleep(c.durationMs);
  else if(c.mode==='steps'){for(const s of c.steps)await request(s.name,s.action,s.args,s.who,v=>check(s,v));}
  else if(c.mode==='waves'){
   assert.equal(c.steps.length,200);assert.equal(c.width,4);
   for(let i=0;i<c.steps.length;i+=c.width){
    // Drenar toda la ola aun si falla una petición. No hay retry ni cola.
    const results=await Promise.allSettled(c.steps.slice(i,i+c.width).map(async s=>{
     const v=await request(s.name,s.action,s.args,s.who,x=>check(s,x),null,true);
     return v.error==='admission_busy'?503:200;
    }));
    for(const r of results){if(r.status==='rejected')throw r.reason;dispositions.push(r.value);}
   }
  }
  else if(c.mode==='history'){
   for(let i=c.start;i<c.start+c.count;i++){
    const t=BigInt(Math.floor(Date.now()+c.clockOffset-100)),at=t<c.minAt?c.minAt:t,p=order(c.fixture,0,at);p.requestId=p.orderId='history-'+i;
    const a=consent(p,'auth');await request('register-history','executeOperational',op('registerConsent',a),'approver',v=>assert.equal(v.status,'Consented'));
    await request('cancel-history','executeOperational',op('cancelConsent',{workspaceId:'W',projectId:p.projectId,actorId:'auth',evidenceId:a.evidenceId}),'approver',v=>assert.equal(v.status,'Cancelled'));
   }
  }else{for(let i=0;i<c.count;i++)await request(c.name,c.action,c.mode==='expire'?op('expireConsents',c.command):c.args,'main',v=>{check(c,v);if(c.mode==='expire'){assert.equal(v.expired,0);assert.equal(v.pending,0);}});}
 }catch(e){throw Error('client phase '+step+' '+(e.name==='AssertionError'?'assertion':'runtime'));}finally{done=true;for(const r of await probes)if(r.status==='rejected')throw r.reason;}
 return {elapsedMs:performance.now()-started,requests:count,series:rec.result(),...(c.mode==='waves'?{dispositions}:{}),...(c.rate?{schedule,scheduledSeries:scheduled.result(),dispatchLagSeries:lag.result()}:{})};
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 try{console.log(JSON.stringify(await run(decodeCanonical(readFileSync(0)))));}catch(e){console.error(e.message.startsWith('client phase ')?e.message:'client failed');process.exitCode=1;}
}
