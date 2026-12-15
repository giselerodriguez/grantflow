// Generador independiente del event loop servidor. Entrada privada por stdin, salida sólo métricas.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {distribution} from '../../persistence-postgres/tests/performance-metrics.mjs';
let input='';for await(const chunk of process.stdin)input+=chunk;const {origin,workspace,cookie,light,heavy}=JSON.parse(input);input='';
const base=origin+'/api/institutional/v1/workspaces/'+workspace+'/';
// Sólo códigos de error conocidos del contrato, nunca el cuerpo de una respuesta.
const knownErrors=new Set(['admission_busy','compute_unavailable','server_draining','commit_outcome_unknown','authentication_required','session_expired','session_changed','authority_denied','institutional_request_failed','not_found','invalid_request','body_timeout','body_limit','origin_denied','request_aborted']);
function errorCode(bytes){if(bytes.byteLength>256)return 'unclassified';try{const value=JSON.parse(new TextDecoder().decode(bytes));return knownErrors.has(value?.error)?value.error:'unclassified';}catch{return 'unclassified';}}
async function call(q,due){const start=performance.now();const r=await fetch(base+q.action,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json',...q.headers},body:q.body,signal:AbortSignal.timeout(75000)});const bytes=await r.arrayBuffer(),end=performance.now();return {status:r.status,bytes:bytes.byteLength,digest:r.headers.get('x-gf-archive-digest'),totalMs:end-start,arrivalMs:Math.max(0,end-due),delayMs:Math.max(0,start-due),...(r.status!==200?{errorCode:errorCode(bytes)}:{}),...(q.expectDigest&&r.status===200?{digestMatches:r.headers.get('x-gf-archive-digest')===q.expectDigest}:{}),...(q.expectBytesSha&&r.status===200?{bytesShaMatches:createHash('sha256').update(Buffer.from(bytes)).digest('hex')===q.expectBytesSha}:{}),...(q.expectApplied&&r.status===200?{applied:(()=>{const value=JSON.parse(new TextDecoder().decode(bytes));return value.status==='Applied'&&value.head===q.expectHead;})()}:{})};}
const n=100,interval=20,t=performance.now();const timer=(q,i)=>new Promise((resolve,reject)=>setTimeout(()=>call(q,t+i).then(resolve,reject),i));
const tasks=Array.from({length:n},(_,i)=>timer(light,i*interval));if(heavy)tasks.push(timer(heavy,25));const results=await Promise.all(tasks),samples=results.slice(0,n),heavyResult=heavy?results.at(-1):null;
assert.equal(samples.length,n);console.log(JSON.stringify({samples,heavy:heavyResult,arrival:distribution(samples.map(s=>s.arrivalMs)),interval_ms:interval}));
