// Same trusted executable, no SQL module, credentials, session or callbacks.
import {parentPort} from 'node:worker_threads';
import {serialize,deserialize} from 'node:v8';
import {computeTask} from './scenario-compute.mjs';
const MAX=64*1024*1024;
parentPort.on('message',({kind,bytes})=>{
  try{
    if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX)throw Error('compute_input_limit');
    const result=computeTask(kind,deserialize(bytes));
    const encoded=serialize(result);if(encoded.byteLength>MAX)throw Error('compute_output_limit');
    const data=Uint8Array.from(encoded);parentPort.postMessage({data},[data.buffer]);
  }catch(e){const code=typeof e.message==='string'&&/^[a-z][a-z0-9_]{0,80}$/.test(e.message)?e.message:'compute_failed';parentPort.postMessage({code});}
});
