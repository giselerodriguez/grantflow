import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {fixture} from './reader-fixture.mjs';
import {createReader} from '../reader.mjs';
import {encodeCanonical,decodeCanonical,domainDigest} from '../codec.mjs';
const f=fixture(), {row,steps,ex}=f.base, pin={head:row.head,revision:row.revision};
function mock(responses){
  const calls=[],control=[],client=new EventEmitter();
  client.query=async(sql,args)=>{
    if(sql.startsWith('BEGIN')){control.push('BEGIN');return {command:'BEGIN'};}
    if(sql==='COMMIT'||sql==='ROLLBACK'){control.push(sql);return {command:sql};}
    if(sql.includes('AS allowed')){control.push('guard');return {rows:[{role:'gf_lab_reader',clean:true,allowed:true}]};}
    if(sql.includes('set_config(')){control.push('context');return {rows:[{workspace:args[0],principal:args[1],capability:args[2]}]};}
    calls.push({sql,args});assert.ok(responses.length);return {rows:responses.shift()};
  };
  client.release=()=>{};
  return {calls,control,pool:{query(){assert.fail('direct pool query');},async connect(){return client;}}};
}
const full=xs=>xs.map(x=>({...x,total_bytes:"100"}));
const rows=xs=>xs.map(x=>({...row,...x,head:row.head,step_head:x.head,total_bytes:'100'}));
test('codec reproduce archivo y huellas originales, conserva bigint y rechaza ambiguedad',()=>{
  const b=decodeCanonical(Buffer.from(ex.archive));assert.equal(encodeCanonical(b).toString(),ex.archive);assert.equal(domainDigest('grantflow/scenario-archive/v1',b.body),ex.archiveDigest);
  const v={a:(1n<<1024n)-1n,b:-(1n<<256n),c:'é',d:1};assert.deepEqual(decodeCanonical(encodeCanonical(v)),v);
  for(const x of ['{"a":1,"a":1}','{"z":1,"a":2}','{"$bigint":"01"}','{"__proto__":{}}','{"a":1.2}','{"a":-0}',' {"a":1}','{"$bigint":"1","x":2}'])assert.throws(()=>decodeCanonical(Buffer.from(x)));
  assert.throws(()=>decodeCanonical(Buffer.from([0x22,0xff,0x22])));assert.throws(()=>encodeCanonical(1n<<1024n));
});
test('catalogo y cabeza usan consultas agrupadas y ambito explicito',async()=>{const m=mock([[f.alt.row,row],[row]]),r=createReader(m.pool,f.workspace,'local');const page=await r.list({pageSize:1});assert.equal(page.next,'alt');assert.equal((await r.head(row.scenario_id)).head,row.head);assert.equal(m.calls.length,2);assert.deepEqual(m.control,['BEGIN','guard','context','COMMIT','BEGIN','guard','context','COMMIT']);assert.ok(m.calls.every(c=>c.args[0]===f.workspace));});
test('vista verifica digest e identidad, sin replay y con version exacta',async()=>{const m=mock([[row],[{...row,view_digest:'0'.repeat(64)}],[{...row,implementation_identity:Buffer.from('{}')}],[row]]),r=createReader(m.pool,f.workspace,'local');assert.equal((await r.inspect(row.scenario_id,pin)).project.totals.capital,500000000n);await assert.rejects(r.inspect(row.scenario_id,pin),/stored_view_digest/);await assert.rejects(r.inspect(row.scenario_id,pin),/implementation_identity/);await assert.rejects(r.inspect(row.scenario_id,{...pin,revision:'0'}),/stale_scenario/);assert.equal(m.calls.length,4);});
test('historial paginado valida continuidad local y no usa N mas uno',async()=>{const m=mock([rows(steps),rows(steps.slice(1)),rows([steps[0],steps[2]])]),r=createReader(m.pool,f.workspace,'local');const a=await r.history(row.scenario_id,pin,{pageSize:1});assert.equal(a.items[0].position,1);assert.equal(a.next,1);const b=await r.history(row.scenario_id,pin,{after:1,pageSize:1});assert.equal(b.items[0].position,2);assert.equal(b.next,null);await assert.rejects(r.history(row.scenario_id,pin),/stored_page_count/);assert.equal(m.calls.length,3);});
test('restauracion reproduce bytes y rechaza discontinuidad y vista no derivada',async()=>{const fake=decodeCanonical(row.project_view);fake.totals.capital=7n;const bad={...row,project_view:encodeCanonical(fake),view_digest:domainDigest('grantflow/scenario-view/v1',fake)};const m=mock([[row],full(steps),[row],full([steps[0],steps[1],f.alt.steps[2]]),[bad],full(steps)]),r=createReader(m.pool,f.workspace,'local');const a=await r.restore(row.scenario_id,pin);assert.equal(a.archive,ex.archive);assert.equal(a.verified,'Replay');await assert.rejects(r.restore(row.scenario_id,pin),/stored_chain/);await assert.rejects(r.restore(row.scenario_id,pin),/replay_rejected/);assert.equal(m.calls.length,6);assert.equal(m.control.length,12);});
test('parametros invalidos se rechazan antes de SQL y acuse conserva revision exacta',async()=>{const m=mock([[{request_digest:row.head,action:'apply',scenario_id:row.scenario_id,outcome:'Applied',response:encodeCanonical({amount:1n<<255n}),result_head:row.head,result_revision:'9223372036854775807'}],[]]),r=createReader(m.pool,f.workspace,'local');assert.throws(()=>r.list({after:"' OR 1=1"}));assert.throws(()=>r.head('x'));assert.throws(()=>r.inspect(row.scenario_id,{...pin,revision:2}));assert.equal(m.calls.length,0);const a=await r.receipt(f.key);assert.equal(a.result_revision,'9223372036854775807');assert.equal(a.response.amount,1n<<255n);assert.equal(await createReader(m.pool,f.workspace,'other').receipt(f.key),null);assert.deepEqual(m.calls[0].args,[f.workspace,'local',f.key]);});
