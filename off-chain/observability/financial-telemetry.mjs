// Métricas agregadas de proceso. Sin parámetros SQL, identidades, cuerpos ni errores crudos.
import {performance} from 'node:perf_hooks';
const stages=Object.freeze(['total','oidc','sessionLookup','body','bodyDecode','gateway','gatewayInput','pool','checkout','transaction','sqlGuard','sqlDiscard','sqlBegin','sqlContext','sqlEpoch','port','sqlPort','sqlCommit','sqlRollback','release','planningCpu','planningWorker','responseEncode','responseSend']);
const bounds=Object.freeze([0.1,0.25,0.5,1,2,5,10,20,50,100,250,500,1000,2500,5000,10000,30000,60000]);
const outcomes=Object.freeze(['other','Confirmed','Conflict','NotObserved','commitUnknown','denied','busy']);
const statuses=Object.freeze(['noResponse','2xx','3xx','4xx','5xx','other']);
const keys=xs=>Object.fromEntries(xs.map(k=>[k,0]));
const histogram=()=>({count:0,sumMs:0,maxMs:0,buckets:Array(bounds.length+1).fill(0)});
function sample(h,ms){h.count++;h.sumMs+=ms;h.maxMs=Math.max(h.maxMs,ms);let i=0;while(i<bounds.length&&ms>bounds[i])i++;h.buckets[i]++;}
function combine(h,a){h.count+=a.count;h.sumMs+=a.sumMs;h.maxMs=Math.max(h.maxMs,a.maxMs);for(let i=0;i<h.buckets.length;i++)h.buckets[i]+=a.buckets[i];}
const row=()=>({requests:0,status:keys(statuses),outcome:keys(outcomes),sqlCalls:0,maxSqlCalls:0,connectionsReleased:0,connectionsDiscarded:0,stages:{}});
// Sólo código de confianza. El conjunto de acciones se fija al arrancar.
export function createFinancialTelemetry(actions){
 if(!Array.isArray(actions)||actions.length>64||!actions.every(x=>typeof x==='string'&&/^[A-Za-z]{1,64}$/.test(x)))throw new TypeError('telemetry_actions');
 const routes=new Set(['unknown','public','login','callback','logout','session',...actions]);const rows=new Map();
 return Object.freeze({begin(){
  const t0=performance.now(),local={};let route='unknown',done=false,sqlCalls=0,released=0,discarded=0;
  const add=(stage,ms)=>{if(!Object.hasOwn(local,stage))local[stage]=histogram();sample(local[stage],Math.max(0,ms));};
  return Object.freeze({route(value){if(!done&&routes.has(value))route=value;},start(stage){
   if(done||!stages.includes(stage)||stage==='total')return ()=>{};
   if(stage.startsWith('sql'))sqlCalls++;
   const t=performance.now();let ended=false;return ()=>{if(!ended&&!done){ended=true;add(stage,performance.now()-t);}};
  },connection(drop){if(!done){released++;if(drop)discarded++;}},finish(status,outcome){
   if(done)return;done=true;add('total',performance.now()-t0);
   if(!rows.has(route))rows.set(route,row());const r=rows.get(route);r.requests++;
   const family=status===0?'noResponse':Number.isInteger(status)&&status>=200&&status<600?`${Math.floor(status/100)}xx`:'other';
   r.status[family]++;r.outcome[outcomes.includes(outcome)?outcome:'other']++;
   r.sqlCalls+=sqlCalls;r.maxSqlCalls=Math.max(r.maxSqlCalls,sqlCalls);r.connectionsReleased+=released;r.connectionsDiscarded+=discarded;
   for(const [stage,h] of Object.entries(local)){if(!Object.hasOwn(r.stages,stage))r.stages[stage]=histogram();combine(r.stages[stage],h);}
  }});
 },snapshot(){return {version:1,boundsMs:[...bounds],routes:structuredClone(Object.fromEntries(rows))};}});
}
export function measureSync(trace,stage,fn){if(!trace)return fn();const end=trace.start(stage);try{return fn();}finally{end();}}
export function measure(trace,stage,fn){if(!trace)return fn();const end=trace.start(stage);try{return Promise.resolve(fn()).finally(end);}catch(e){end();throw e;}}
