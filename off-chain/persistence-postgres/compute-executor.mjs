import {Worker} from 'node:worker_threads';
import {serialize,deserialize} from 'node:v8';
const MAX=64*1024*1024;
const profiles=Object.freeze({scenario:new Set(['restore','inspect','history','mutation','query']),financial:new Set(['prepareAllocation','preparePartitionedAllocation'])});
export class ComputeUnavailable extends Error{constructor(code='compute_busy'){super(code);this.name='ComputeUnavailable';}}
// Operador confiable, una instancia por proceso. No cola, sin fallback/reintento.
export function createComputeExecutor({size=1,timeoutMs=60000,profile='scenario'}={}){
  if(!Object.hasOwn(profiles,profile)||!Number.isInteger(size)||size<1||size>2||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw Error('compute_configuration');
  const kinds=profiles[profile];
  const slots=Array.from({length:size},()=>({busy:false,worker:null,pending:null}));let closed=false,closing=null;
  function spawn(slot){
    const worker=new Worker(new URL('./compute-worker.mjs',import.meta.url),{workerData:{profile},env:{},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:768}});slot.worker=worker;
    worker.on('message',msg=>slot.worker===worker&&slot.pending?.receive(msg));
    worker.on('error',()=>{if(slot.worker===worker)slot.pending?.fail(new ComputeUnavailable('compute_worker_failed'));});
    worker.on('exit',()=>{if(slot.worker===worker){slot.worker=null;slot.pending?.fail(new ComputeUnavailable('compute_worker_failed'));}});
    return worker;
  }
  async function dispatch(slot,kind,input){
    if(closed)throw new ComputeUnavailable('compute_closed');
    if(!kinds.has(kind))throw Error('compute_action');
    const encoded=serialize(input);if(encoded.byteLength>MAX)throw new ComputeUnavailable('compute_input_limit');
    const data=Uint8Array.from(encoded),worker=slot.worker??spawn(slot);
    try{return await new Promise((resolve,reject)=>{
      let finished=false;
      const settle=(f,value)=>{if(finished)return;finished=true;clearTimeout(timer);slot.pending=null;f(value);};
      const fail=e=>settle(reject,e);
      const timer=setTimeout(()=>fail(new ComputeUnavailable('compute_timeout')),timeoutMs);
      slot.pending={fail,receive(msg){try{
        if(msg&&typeof msg.code==='string'&&/^[a-z][a-z0-9_]{0,80}$/.test(msg.code)){settle(reject,new Error(msg.code));return;}
        if(!(msg?.data instanceof Uint8Array)||msg.data.byteLength>MAX)throw new ComputeUnavailable('compute_response');
        settle(resolve,deserialize(msg.data));
      }catch(e){fail(e);}}};
      try{worker.postMessage({kind,bytes:data},[data.buffer]);}catch(e){fail(new ComputeUnavailable('compute_worker_failed'));}
    });}catch(e){
      // Nunca reutilizar un worker incierto; no reintentar el trabajo.
      if(slot.worker===worker){await worker.terminate();if(slot.worker===worker)slot.worker=null;}
      throw e;
    }
  }
  async function withSlot(work){
    if(closed)throw new ComputeUnavailable('compute_closed');
    const slot=slots.find(s=>!s.busy);if(!slot)throw new ComputeUnavailable();
    slot.busy=true;let used=false,active=true,job=null;
    const task=(kind,input)=>{if(!active||used)throw new ComputeUnavailable('compute_lease');used=true;job=dispatch(slot,kind,input);return job;};
    try{return await work(task);}finally{active=false;try{if(job)await job.catch(()=>{});}finally{slot.busy=false;}}
  }
  function close(){if(closing)return closing;closed=true;closing=Promise.all(slots.map(async slot=>{slot.pending?.fail(new ComputeUnavailable('compute_closed'));if(slot.worker)await slot.worker.terminate();})).then(()=>{});return closing;}
  return Object.freeze({withSlot,close});
}
