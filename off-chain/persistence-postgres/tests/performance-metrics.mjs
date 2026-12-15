// Instrumentación exclusivamente experimental. Nunca se registra SQL parametrizado ni sus valores.
import {AsyncLocalStorage} from 'node:async_hooks';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
export const context=new AsyncLocalStorage();
export function distribution(values){
  assert.ok(values.length&&values.every(Number.isFinite));
  const a=[...values].sort((x,y)=>x-y),at=p=>a[Math.ceil(p*a.length)-1];
  return {n:a.length,min:a[0],p50:at(.5),p95:a.length>=20?at(.95):null,p99:a.length>=100?at(.99):null,max:a.at(-1)};
}
export function instrument(pool){return {async connect(){
  const m=context.getStore(),t=performance.now(),c=await pool.connect(),start=performance.now();
  if(m){m.acquireMs+=start-t;m.acquisitions++;}
  return {on:c.on.bind(c),removeListener:c.removeListener.bind(c),release(d){try{return c.release(d);}finally{if(m)m.holdMs+=performance.now()-start;}},async query(sql,args){
    const q=performance.now();if(m){m.queries++;if(/^(BEGIN|COMMIT|ROLLBACK)\b|^SELECT current_user|^SELECT set_config/i.test(sql.trim()))m.controlQueries++;}
    try{const r=await c.query(sql,args);if(m){m.rows+=r.rows?.length??0;for(const row of r.rows??[])for(const value of Object.values(row))if(Buffer.isBuffer(value))m.bytea+=value.length;
      if(m.capture&&/^SELECT\s/i.test(sql.trim())&&/FROM gf_lab\.(scenario|scenario_step|request_receipt)\b/.test(sql))m.capture.set(sql,args);
    }return r;}finally{if(m){const dt=performance.now()-q;m.sqlMs+=dt;if(sql.includes('pg_advisory_xact_lock'))m.advisoryMs+=dt;if(/FOR UPDATE\b/i.test(sql))m.rowLockMs+=dt;if(sql.includes('auth_lock_write'))m.authorityLockMs+=dt;}}
  }};
}};}
export async function measured(fn,capture){const m={queries:0,controlQueries:0,advisoryMs:0,rowLockMs:0,authorityLockMs:0,acquisitions:0,acquireMs:0,sqlMs:0,holdMs:0,rows:0,bytea:0};if(capture)m.capture=capture;const t=performance.now();const value=await context.run(m,fn);m.totalMs=performance.now()-t;m.outsideConnectionMs=Math.max(0,m.totalMs-m.holdMs-m.acquireMs);m.holdNonSqlMs=Math.max(0,m.holdMs-m.sqlMs);delete m.capture;return {value,metric:m};}
export async function batch(n,concurrency,fn){
  assert.ok(Number.isInteger(n)&&n>0&&Number.isInteger(concurrency)&&concurrency>0);
  const result=new Array(n);let cursor=0,failed;
  const started=performance.now();await Promise.allSettled(Array.from({length:Math.min(n,concurrency)},async()=>{try{while(!failed){const i=cursor++;if(i>=n)return;result[i]=await fn(i);}}catch(e){failed=e;}}));
  if(failed)throw failed;assert.ok(result.every(Boolean));return {result,elapsedMs:performance.now()-started};
}
export function summarize(samples){const keys=['totalMs','acquireMs','sqlMs','holdMs','outsideConnectionMs','holdNonSqlMs','queries','controlQueries','advisoryMs','rowLockMs','authorityLockMs','acquisitions','rows','bytea'];return Object.fromEntries(keys.map(k=>[k,distribution(samples.map(s=>s[k]))]));}
