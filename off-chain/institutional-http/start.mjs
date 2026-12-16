import {constants,openSync,fstatSync,readFileSync,closeSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadBuiltAssets} from '../frontend-vue/assets.mjs';
import {isAbsolute} from 'node:path';
import {openReaderPool} from '../persistence-postgres/connection.mjs';
import {openWriterPool} from '../persistence-postgres/writer-connection.mjs';
import {createComputeExecutor} from '../persistence-postgres/compute-executor.mjs';
import {createOIDC} from './oidc.mjs';
import {createSessionGateway} from './session.mjs';
import {createInstitutionalServer} from './server.mjs';
import {openFinancialPool} from '../persistence-postgres/financial-pools.mjs';
import {createFinancialSessionGateway} from '../settlement-postgres/session-gateway-v2.mjs';
import {validateFinancialPool} from '../settlement-postgres/session-transaction.mjs';
function privateFile(path,min,max){if(typeof path!=='string'||!isAbsolute(path))throw Error('secret_path');const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{const s=fstatSync(fd);if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o777)!==0o600||s.size<min||s.size>max)throw Error('secret_permissions');return readFileSync(fd);}finally{closeSync(fd);}}
let reader,writer,compute,app,closing;
async function close(){if(closing)return closing;closing=(async()=>{await app?.close();await Promise.allSettled([reader?.end(),writer?.end(),compute?.close()]);})();return closing;}
try{
 const origin=process.env.GF_INSTITUTIONAL_ORIGIN??'http://127.0.0.1:8787',issuer=process.env.GF_OIDC_ISSUER;
 const secure=new URL(origin).protocol==='https:';
 const tls=secure?{key:privateFile(process.env.GF_INSTITUTIONAL_TLS_KEY_FILE,32,65536),cert:privateFile(process.env.GF_INSTITUTIONAL_TLS_CERT_FILE,32,65536)}:undefined;
 if(!secure&&(process.env.GF_INSTITUTIONAL_TLS_KEY_FILE||process.env.GF_INSTITUTIONAL_TLS_CERT_FILE))throw Error('tls_origin_mismatch');
 const oidc=await createOIDC({issuer,clientId:process.env.GF_OIDC_CLIENT_ID??'grantflow-institutional',clientSecret:privateFile(process.env.GF_OIDC_CLIENT_SECRET_FILE,32,512).toString('utf8'),redirectURI:origin+'/auth/callback',local:!secure});
 const financialMode=process.env.GF_INSTITUTIONAL_PROFILE==='financial-v2';
 if(process.env.GF_INSTITUTIONAL_PROFILE&&!financialMode)throw Error('institutional_profile');
 if(financialMode&&process.env.GF_INSTITUTIONAL_UI==='1')throw Error('financial_ui_pending');
 reader=financialMode?await openFinancialPool('reader'):await openReaderPool();writer=financialMode?await openFinancialPool('writer'):await openWriterPool();if(financialMode){await validateFinancialPool(reader,'reader');await validateFinancialPool(writer,'writer',{recovery:true,operational:true});}else compute=createComputeExecutor({size:1});
 const staticFiles=process.env.GF_INSTITUTIONAL_UI==='1'?loadBuiltAssets(fileURLToPath(new URL('../frontend-vue/build/institutional/',import.meta.url))):undefined;
 app=createInstitutionalServer({origin,oidc,...(tls?{tls}:{}),...(staticFiles?{staticFiles}:{}),...(financialMode?{financial:createFinancialSessionGateway({issuer,readerPool:reader,writerPool:writer,recovery:true,operational:true})}:{execute:createSessionGateway({issuer,readerPool:reader,writerPool:writer,compute})})});
 await app.listen();console.log('GrantFlow institucional ('+(financialMode?'contabilidad financiera':'laboratorio')+' loopback): '+origin);
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void close().catch(()=>{process.exitCode=1;});});
}catch{console.error('GF institutional: startup_failed');await close();process.exitCode=1;}
