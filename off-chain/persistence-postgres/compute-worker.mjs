// Same trusted executable, no SQL module, credentials, session or callbacks.
import {parentPort,workerData} from 'node:worker_threads';
import {serialize,deserialize} from 'node:v8';
// Perfiles cerrados: no aceptar módulos ni acciones arbitrarias desde el llamador.
let computeTask;
if(workerData?.profile==='scenario'){({computeTask}=await import('./scenario-compute.mjs'));}
else if(workerData?.profile==='financial'){
  const {prepareFinancialAllocation,preparePartitionedFinancialAllocation}=await import('../application/financial-planning-v2.mjs');
  computeTask=(kind,input)=>{
    if(!Array.isArray(input))throw Error('compute_action');
    // Sólo el adaptador financiero envía la representación textual de SQL.
    // El JSON se decodifica aquí, no en el hilo HTTP; el proyector puro valida
    // exactamente la misma observación y las cantidades siguen como strings.
    const observation=typeof input[0]==='string'?JSON.parse(input[0]):input[0];
    if(kind==='prepareAllocation'&&input.length===2)return prepareFinancialAllocation(observation,input[1]);
    if(kind==='preparePartitionedAllocation'&&input.length===3)return preparePartitionedFinancialAllocation(observation,input[1],input[2]);
    throw Error('compute_action');
  };
}else throw Error('compute_profile');
const MAX=64*1024*1024;
parentPort.on('message',({kind,bytes})=>{
  try{
    if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX)throw Error('compute_input_limit');
    const result=computeTask(kind,deserialize(bytes));
    const encoded=serialize(result);if(encoded.byteLength>MAX)throw Error('compute_output_limit');
    const data=Uint8Array.from(encoded);parentPort.postMessage({data},[data.buffer]);
  }catch(e){const code=typeof e.message==='string'&&/^[a-z][a-z0-9_]{0,80}$/.test(e.message)?e.message:'compute_failed';parentPort.postMessage({code});}
});
