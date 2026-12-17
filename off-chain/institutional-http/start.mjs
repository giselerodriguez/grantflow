import {createFinancialTelemetry} from '../observability/financial-telemetry.mjs';
import {monitorEventLoopDelay,performance} from 'node:perf_hooks';
import {constants,openSync,fstatSync,readFileSync,closeSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {addProfileEntry} from '../frontend-vue/profile-entry.mjs';
import {loadBuiltAssets} from '../frontend-vue/assets.mjs';
import {isAbsolute} from 'node:path';
import {openReaderPool} from '../persistence-postgres/connection.mjs';
import {openWriterPool} from '../persistence-postgres/writer-connection.mjs';
import {createComputeExecutor} from '../persistence-postgres/compute-executor.mjs';
import {createOIDC} from './oidc.mjs';
import {createSessionGateway} from './session.mjs';
import {createInstitutionalServer} from './server.mjs';
import {openFinancialPool} from '../persistence-postgres/financial-pools.mjs';
import {createFinancialSessionGateway,financialRoutes} from '../settlement-postgres/session-gateway-v2.mjs';
import {validateFinancialPool} from '../settlement-postgres/session-transaction.mjs';
function privateFile(path,min,max){if(typeof path!=='string'||!isAbsolute(path))throw Error('secret_path');const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{const s=fstatSync(fd);if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o777)!==0o600||s.size<min||s.size>max)throw Error('secret_permissions');return readFileSync(fd);}finally{closeSync(fd);}}
let reader,writer,compute,app,closing,metricsTimer,loop;
async function close(){if(closing)return closing;closing=(async()=>{clearInterval(metricsTimer);loop?.disable();try{await app?.close();}finally{await Promise.allSettled([reader?.end(),writer?.end(),compute?.close()]);}})();return closing;}
try{
 const origin=process.env.GF_INSTITUTIONAL_ORIGIN??'http://127.0.0.1:8787',issuer=process.env.GF_OIDC_ISSUER;
 const secure=new URL(origin).protocol==='https:';
 const tls=secure?{key:privateFile(process.env.GF_INSTITUTIONAL_TLS_KEY_FILE,32,65536),cert:privateFile(process.env.GF_INSTITUTIONAL_TLS_CERT_FILE,32,65536)}:undefined;
 if(!secure&&(process.env.GF_INSTITUTIONAL_TLS_KEY_FILE||process.env.GF_INSTITUTIONAL_TLS_CERT_FILE))throw Error('tls_origin_mismatch');
 const oidc=await createOIDC({issuer,clientId:process.env.GF_OIDC_CLIENT_ID??'grantflow-institutional',clientSecret:privateFile(process.env.GF_OIDC_CLIENT_SECRET_FILE,32,512).toString('utf8'),redirectURI:origin+'/auth/callback',local:!secure});
 const financialMode=process.env.GF_INSTITUTIONAL_PROFILE==='financial-v2';
 if(process.env.GF_INSTITUTIONAL_PROFILE&&!financialMode)throw Error('institutional_profile');
 const financialUI=financialMode&&process.env.GF_INSTITUTIONAL_UI==='1';
 reader=financialMode?await openFinancialPool('reader'):await openReaderPool();writer=financialMode?await openFinancialPool('writer'):await openWriterPool();if(financialMode){await validateFinancialPool(reader,'reader',{catalog:financialUI,directory:financialUI});await validateFinancialPool(writer,'writer',{recovery:true,operational:true});}compute=createComputeExecutor({size:1,profile:financialMode?'financial':'scenario'});
 let staticFiles=process.env.GF_INSTITUTIONAL_UI==='1'?loadBuiltAssets(fileURLToPath(new URL(financialUI?'../frontend-vue/build/financial/':'../frontend-vue/build/institutional/',import.meta.url))):undefined;
 if(financialUI)staticFiles=addProfileEntry(staticFiles,process.env.GF_NOMINAL_LAB_ORIGIN??null);
 const metricsFlag=process.env.GF_FINANCIAL_METRICS;
 if(metricsFlag!==undefined&&(!financialMode||!['0','1'].includes(metricsFlag)))throw Error('financial_metrics_configuration');
 const telemetry=metricsFlag==='1'?createFinancialTelemetry(Object.keys(financialRoutes)):null;
 app=createInstitutionalServer({origin,oidc,telemetry,financialUI,...(tls?{tls}:{}),...(staticFiles?{staticFiles}:{}),...(financialMode?{financial:createFinancialSessionGateway({issuer,readerPool:reader,writerPool:writer,recovery:true,operational:true,catalog:financialUI,compute})}:{execute:createSessionGateway({issuer,readerPool:reader,writerPool:writer,compute})})});
 await app.listen();
 if(telemetry){
  loop=monitorEventLoopDelay({resolution:20});loop.enable();let elu=performance.eventLoopUtilization();
  // La salida de métricas no debe abortar operaciones si se pierde el colector.
  process.stdout.on('error',()=>{clearInterval(metricsTimer);loop.disable();});
  metricsTimer=setInterval(()=>{
   // No formar una cola de logs si el consumidor no drena stdout.
   if(process.stdout.writableNeedDrain||!process.stdout.writable)return;
   const delta=performance.eventLoopUtilization(elu);elu=performance.eventLoopUtilization();
   const eventLoop={resolutionMs:20,samples:Number(loop.count),p95Ms:loop.count?loop.percentile(95)/1e6:null,p99Ms:loop.count?loop.percentile(99)/1e6:null,maxMs:loop.count?loop.max/1e6:null,utilization:delta.utilization};loop.reset();
   process.stdout.write(JSON.stringify({type:'financial_metrics',at:new Date().toISOString(),eventLoop,...telemetry.snapshot()})+'\n');
  },30000);metricsTimer.unref();
 }
 console.log('GrantFlow institucional ('+(financialMode?'contabilidad financiera':'laboratorio')+' loopback): '+origin);
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void close().catch(()=>{process.exitCode=1;});});
}catch{console.error('GF institutional: startup_failed');await close();process.exitCode=1;}
