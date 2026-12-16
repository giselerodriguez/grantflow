// Proceso de carga separado del servidor. Modelo cerrado, probes sin acumulación.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {encodeCanonical,decodeCanonical} from '../codec.mjs';
import {order,consent,op} from './gf12b3-baseline-fixture.mjs';
export function summary(xs){const s=[...xs].sort((a,b)=>a-b),q=p=>s[Math.ceil(s.length*p)-1]??null;return {n:s.length,p50:q(.5),p95:s.length>=20?q(.95):null,p99:s.length>=200?q(.99):null,max:s.at(-1)??null,mean:s.length?xs.reduce((a,b)=>a+b,0)/s.length:null};}
export function series(){const rows=new Map();return {add(name,ms,status){assert(Number.isFinite(ms)&&ms>=0);const k=name+':'+status;if(!rows.has(k))rows.set(k,[]);rows.get(k).push(ms);},result(){return Object.fromEntries([...rows].map(([k,v])=>[k,{...summary(v),samplesMs:v}]));}};}
const input=()=>decodeCanonical(readFileSync(0));
async function main(c){
 const rec=series(),started=performance.now();let step='start',count=0;
 async function request(name,action,args,who='main',want=200,check=()=>{}){
  step=name;const t=performance.now(),get=action===null||action==='session';
  const path=action===null?'/':action==='session'?'/api/institutional/v1/session':`/api/financial/v2/workspaces/W/${action}`;
  const r=await fetch(c.origin+path,{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{...(who?{Cookie:c.cookies[who]}:{}),...(!get?{Origin:c.origin,'Content-Type':'application/json'}:{})},...(!get?{method:'POST',body:encodeCanonical(args)}:{})});
  const bytes=Buffer.from(await r.arrayBuffer());rec.add(name,performance.now()-t,r.status);count++;
  assert((Array.isArray(want)?want:[want]).includes(r.status),name+' status '+r.status);
  if(action!==null){const value=decodeCanonical(bytes);if(r.status===503)assert.equal(value.error,'admission_busy');else check(value);return value;}
  assert(bytes.length>0);return null;
 }
 const check=v=>{if(c.expectedStatus)assert.equal(v.status,c.expectedStatus);if(c.expectedTotal!==undefined)assert.equal(v.plan?.total,c.expectedTotal);if(c.expectedReason)assert.equal(v.reason,c.expectedReason);if(c.expectedHead!==undefined)assert.equal(String(v.head),String(c.expectedHead));if(c.expectedNeeds!==undefined)assert.equal(v.needs?.length,c.expectedNeeds);if(c.expectedExpired!==undefined){assert.equal(v.expired,c.expectedExpired);assert.equal(v.pending,0);}};
 let done=false;const probe=async(name,action,who)=>{while(!done){await request(name,action,null,who);if(!done)await sleep(c.probeMs);}};
 try{
  if(c.mode==='idle'){await Promise.all([...(c.publicOnly?[]:[(async()=>{for(let i=0;i<c.count;i++){await request('session','session',null);await sleep(c.probeMs);}})()]),(async()=>{for(let i=0;i<c.count;i++){await request('public',null,null,null);await sleep(c.probeMs);}})()]);}
  else if(c.mode==='saturation'){
   for(let i=0;i<c.count;i++)await Promise.all(Array.from({length:c.width},()=>request('readCapital','readCapital',c.args,'main',[200,503],check)));
  }else if(c.mode==='settle'){
   for(let i=c.start;i<c.start+c.count;i++){
    // Hora del cliente corregida por el offset medido del reloj SQL al arrancar; margen de 100 ms.
    const t=BigInt(Math.floor(Date.now()+c.clockOffset-100)),at=t<c.minAt?c.minAt:t;const p=order(c.fixture,i,at);
    const a=consent(p,'auth'),b=consent(p,'uni');
    await request('registerConsent-auth','executeOperational',op('registerConsent',a),'approver',200,v=>assert.equal(v.status,'Consented'));
    await request('registerConsent-uni','executeOperational',op('registerConsent',b),'funder',200,v=>assert.equal(v.status,'Consented'));
    await request('applyTransition','applyTransition',[p,[a.evidenceId,b.evidenceId]],'main',200,v=>{assert.equal(v.status,'Accounted');assert.equal(v.successor,String(i+2));assert.equal(v.externalTransfer,false);});
   }
  }else{
   const probes=Promise.allSettled(c.mixed?[probe('public',null,null),probe('session','session','main')]:[]);
   try{for(let i=0;i<c.count;i++){
    const args=c.mode==='expire'?op('expireConsents',c.command):c.args;
    await request(c.name,c.action,args,'main',200,check);
   }}finally{done=true;for(const r of await probes)if(r.status==='rejected')throw r.reason;}
  }
  return {elapsedMs:performance.now()-started,requests:count,series:rec.result()};
 }catch(e){throw new Error('client phase '+step+' '+(e.name==='AssertionError'?'assertion':'runtime'));}
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 try{console.log(JSON.stringify(await main(input())));}catch(e){console.error(e.message.startsWith('client phase ')?e.message:'client failed');process.exitCode=1;}
}
