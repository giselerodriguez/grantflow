// Exclusivamente para 009_restart_lab.py: servidor descartable y puerto efímero.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fixture} from './reader-fixture.mjs';
import {readerConfig} from '../connection.mjs';
import {writerConfig} from '../writer-connection.mjs';
import {createReader} from '../reader.mjs';
import {createWriter} from '../writer.mjs';
import {AuthorityDenied} from '../authority-transaction.mjs';
import {encodeCanonical,decodeCanonical} from '../codec.mjs';
const [phase]=process.argv.slice(2);
const pin=r=>({head:r.head,revision:r.revision});
const request=e=>({key:randomUUID(),archive:e.archive,expectedDigest:e.archiveDigest});
if(phase==='self-check'){
  const f=fixture();assert.notEqual(f.base.ex.archive,f.alt.ex.archive);assert.equal(f.base.steps.length,3);assert.equal(f.alt.steps.length,3);
  const q=request(f.base.ex);assert.deepEqual(decodeCanonical(encodeCanonical(q)),q);
  console.log('PASS D5 fixture de archivos y codec');
}else{
  assert.ok(['before','after'].includes(phase));
  const {GF_D5_PORT:portText,GF_D5_WORKSPACE:workspace,GF_D5_PRINCIPAL:principal,GF_D5_STATE:state}=process.env;
  const port=Number(portText);assert.ok(Number.isInteger(port)&&port>0&&port<=65535&&port!==55440);
  assert.match(workspace,/^[a-f0-9-]{36}$/);assert.equal(principal,`d5:${workspace}`);assert.ok(state);
  const {default:pg}=await import('pg');
  const env={...process.env,GF_POSTGRES_POOL_MAX:'1'};
  const rp=new pg.Pool({...readerConfig(env),port,application_name:'gf-d5-fresh-reader'});
  const wp=new pg.Pool({...writerConfig(env),port,application_name:'gf-d5-fresh-writer'});
  rp.on('error',()=>{});wp.on('error',()=>{});
  try{
    assert.equal((await rp.query('SELECT count(*)::int AS n FROM gf_lab.schema_migration')).rows[0].n,6);
    const reader=createReader(rp,workspace,principal),writer=createWriter(wp,workspace,principal);
    // El workspace aleatorio con grant sólo existe en el servidor descartable.
    if(phase==='before'){
      assert.deepEqual((await reader.list({})).items,[]);
      const f=fixture(),active=request(f.base.ex),retired=request(f.alt.ex);
      const a=await writer.import(active),b=await writer.import(retired);
      assert.equal(a.status,'Applied',a.reason);assert.equal(b.status,'Applied',b.reason);
      assert.equal((await reader.restore(a.scenarioId,pin(a))).archive,active.archive);
      assert.equal((await reader.restore(b.scenarioId,pin(b))).archive,retired.archive);
      const remove={key:randomUUID(),scenarioId:b.scenarioId,expected:pin(b)};
      const r=await writer.remove(remove);assert.equal(r.status,'Applied',r.reason);
      assert.equal(await reader.head(b.scenarioId),null);
      const receipts=await Promise.all([active.key,retired.key,remove.key].map(k=>reader.receipt(k)));
      assert.deepEqual(receipts.map(x=>x.response),[a,b,r]);
      writeFileSync(state,encodeCanonical({active,retired,a,b,remove,r,receipts}),{flag:'wx',mode:0o600});
      console.log('PASS D5 before dos ramas, retiro y tres acuses durables');
    }else{
      const {active,retired,a,b,remove,r,receipts}=decodeCanonical(readFileSync(state));
      const restored=await reader.restore(a.scenarioId,pin(a));assert.equal(restored.archive,active.archive);
      assert.equal(await reader.head(b.scenarioId),null);
      assert.equal((await reader.list({})).items.length,1);
      assert.deepEqual(await Promise.all([active.key,retired.key,remove.key].map(k=>reader.receipt(k))),receipts);
      assert.deepEqual(await writer.import(active),a);assert.deepEqual(await writer.import(retired),b);assert.deepEqual(await writer.remove(remove),r);
      console.log('PASS D5 after archivo exacto, acuses exactos y reenvios sin duplicacion');
      const rejection=await writer.import({...retired,key:randomUUID()});assert.equal(rejection.reason,'scenario_identity_reserved');
      const outsider=createReader(rp,workspace,`foreign:${workspace}`);await assert.rejects(outsider.receipt(active.key),AuthorityDenied);
      console.log('PASS D5 after reserva irreversible y autorizacion vigente');
    }
  }finally{await Promise.all([rp.end(),wp.end()]);}
}
