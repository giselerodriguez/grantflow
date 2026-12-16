import {readerConfig} from './connection.mjs';
// Perfil loopback explícito; no DSN ni credenciales administrativas en el proceso HTTP.
export function financialPoolConfig(mode,env=process.env){
 if(!['reader','writer'].includes(mode))throw new Error('financial_pool_mode');
 const passwordFile=env[mode==='reader'?'GF_FIN_READER_PASSWORD_FILE':'GF_FIN_WRITER_PASSWORD_FILE'];
 if(!passwordFile||env.GF_FIN_READER_PASSWORD_FILE===env.GF_FIN_WRITER_PASSWORD_FILE)throw new Error('financial_pool_separation');
 const cfg=readerConfig({GF_POSTGRES_READER_PASSWORD_FILE:passwordFile,GF_POSTGRES_POOL_MAX:env.GF_FIN_POOL_MAX});
 return {...cfg,port:55441,database:'grantflow_financial',user:'gf_fin_http_'+mode,application_name:'grantflow-financial-'+mode,options:'-c search_path=pg_catalog -c row_security=on -c default_transaction_read_only='+ (mode==='reader'?'on':'off')};
}
export async function openFinancialPool(mode,env=process.env){
 const cfg=financialPoolConfig(mode,env),{default:pg}=await import('pg');const pool=new pg.Pool(cfg);
 pool.on('error',()=>process.stderr.write('GF PostgreSQL: conexión financiera inactiva descartada\n'));
 return pool;
}
