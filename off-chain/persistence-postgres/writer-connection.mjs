import {readerConfig} from './connection.mjs';
// Reutiliza la validación de archivo privado y los límites del lector; no acepta DSN.
export function writerConfig(env=process.env){
  return {...readerConfig({GF_POSTGRES_READER_PASSWORD_FILE:env.GF_POSTGRES_WRITER_PASSWORD_FILE,
    GF_POSTGRES_POOL_MAX:env.GF_POSTGRES_POOL_MAX}),user:'gf_lab_writer',
    application_name:'grantflow-lab-writer',options:'-c search_path=pg_catalog -c default_transaction_read_only=off'};
}
export async function openWriterPool(env=process.env){
  const config=writerConfig(env);const {default:pg}=await import('pg');const pool=new pg.Pool(config);
  pool.on('error',()=>process.stderr.write('GF PostgreSQL: conexion escritora inactiva descartada\n'));return pool;
}
export class CommitOutcomeUnknown extends Error {
  constructor(){super('commit_outcome_unknown');this.name='CommitOutcomeUnknown';}
}
// No reintenta. Ante fallo en COMMIT no presume rollback: el acuse es la autoridad.
export async function withWriteTransaction(pool,work){
  const c=await pool.connect();let destroy=false,committing=false;
  try{await c.query('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE');const result=await work(c);
    committing=true;await c.query('COMMIT');return result;
  }catch(e){destroy=true;try{await c.query('ROLLBACK');}catch{/* conexión descartada */}
    if(committing)throw new CommitOutcomeUnknown();throw e;
  }finally{c.release(destroy);}
}
