import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {fixture,read} from './provider-fixture.mjs';
import {INSTITUTIONAL_ADMISSION_LIMITS} from '../server.mjs';

test('F3 FIX01 four page slots, fifth rejected before gateway, light and heavy admissions independent', {timeout:15000}, async()=>{
 const workspace=randomUUID(),scenario=randomUUID(),pin={head:'a'.repeat(64),revision:'0'};
 let release,releaseHeavy,entered,enteredHeavy,inspectCalls=0,headCalls=0,writeCalls=0;
 const gate=new Promise(r=>release=r),heavyGate=new Promise(r=>releaseHeavy=r),allEntered=new Promise(r=>entered=r),heavyEntered=new Promise(r=>enteredHeavy=r);
 const f=await fixture(async(_who,_w,action)=>{
  if(action==='inspect'){if(++inspectCalls===4)entered();await gate;return {ok:true};}
  if(action==='head'){headCalls++;return {ok:true};}
  if(action==='remove'){writeCalls++;enteredHeavy();await heavyGate;return {status:'Applied',effectiveAuthorization:false};}
  assert.fail('unexpected gateway action');
 });
 const pending=[];
 try{
  assert.deepEqual(INSTITUTIONAL_ADMISSION_LIMITS,{light:8,page:4,heavy:1});
  const {cookie}=await f.login();
  const start=f.api(cookie,workspace,'remove',[{key:randomUUID(),scenarioId:scenario,expected:pin}]);pending.push(start);await heavyEntered;
  for(let i=0;i<4;i++)pending.push(f.api(cookie,workspace,'inspect',[scenario,pin]));
  await allEntered;
  const denied=await f.api(cookie,workspace,'inspect',[scenario,pin]);assert.equal(denied.status,503);assert.deepEqual(await read(denied),{error:'admission_busy'});assert.equal(inspectCalls,4);
  const head=await f.api(cookie,workspace,'head',[scenario]);assert.equal(head.status,200);assert.deepEqual(await read(head),{ok:true});assert.equal(headCalls,1);
  const busy=await f.api(cookie,workspace,'remove',[{key:randomUUID(),scenarioId:scenario,expected:pin}]);assert.equal(busy.status,503);assert.deepEqual(await read(busy),{error:'admission_busy'});assert.equal(writeCalls,1);
  release();releaseHeavy();for(const r of await Promise.all(pending)){assert.equal(r.status,200);await r.arrayBuffer();}
  const next=await f.api(cookie,workspace,'inspect',[scenario,pin]);assert.equal(next.status,200);await next.arrayBuffer();assert.equal(inspectCalls,5);
  console.log('PASS F3 FIX01 admisión page=4, light=8, heavy=1, cola=0');
 }finally{release();releaseHeavy();await Promise.allSettled(pending);await f.close();}
});

test('F3 FIX01 load driver retains known 503 error code, does not log unknown response body or retry', {timeout:15000}, async()=>{
 let calls=0;const secret='synthetic-private-value';
 const server=createServer((q,r)=>{q.resume();q.on('end',()=>{calls++;if(calls<=2){r.writeHead(503,{'Content-Type':'application/json'});r.end(JSON.stringify({error:calls===1?'admission_busy':secret}));}else r.end('{}');});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const path=fileURLToPath(new URL('./f3-load-client.mjs',import.meta.url));
  const output=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[path],{stdio:['pipe','pipe','ignore']});let out='';child.stdout.on('data',b=>out+=b);child.on('error',reject);child.on('close',c=>c===0?resolve(out):reject(Error('load driver exit '+c)));child.stdin.end(JSON.stringify({origin:'http://127.0.0.1:'+server.address().port,workspace:'synthetic',cookie:'synthetic',light:{action:'inspect',body:'[]'},heavy:null}));});
  assert.ok(!output.includes(secret));const {samples}=JSON.parse(output);assert.equal(calls,100);assert.equal(samples.length,100);assert.deepEqual(samples.filter(s=>s.status===503).map(s=>s.errorCode).sort(),['admission_busy','unclassified']);assert.equal(samples.filter(s=>s.status===200).length,98);
 }finally{await new Promise(r=>server.close(r));}
});
