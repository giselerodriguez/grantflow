import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createWriter } from '../writer.mjs';
import { AuthorityDenied, withAuthorizedPreparation } from '../authority-transaction.mjs';
import { CommitOutcomeUnknown } from '../writer-connection.mjs';
import { domainDigest, encodeCanonical } from '../codec.mjs';
import { exampleGenesis } from '../../frontend/example.mjs';
import { fixture } from './reader-fixture.mjs';
const f=fixture(), workspace=f.workspace, principal='c3b:unit', g=exampleGenesis();
const create=()=>({key:randomUUID(),genesis:g,metadata:{id:'new',label:'New'}});
const pin={head:f.base.row.head,revision:f.base.row.revision};
const target=()=>({key:randomUUID(),scenarioId:f.base.row.scenario_id,expected:pin});
const inputs={create,apply:()=>({...target(),operation:{}}),fork:()=>({...target(),metadata:{id:'child',label:'Child'}}),import:()=>({key:randomUUID(),archive:f.alt.ex.archive,expectedDigest:f.alt.ex.archiveDigest}),remove:target};
function fake({deny=[],previous=null,failCommit=false,role='gf_lab_writer',snapshot=false}={}){
  const calls=[], releases=[];let n=0,active=0;
  const pool={query(){throw Error('pool_query_forbidden');},async connect(){const index=++n;active++;assert.equal(active,1);const c=new EventEmitter();c.release=d=>{releases.push(d);active--;};c.query=async(sql,args)=>{
    calls.push({index,sql,args});
    if(sql.startsWith('BEGIN'))return {command:'BEGIN'};
    if(sql==='ROLLBACK')return {command:'ROLLBACK'};
    if(sql==='COMMIT'){if(index===2&&failCommit)throw Error('lost');return {command:'COMMIT'};}
    if(sql.includes(' AS allowed'))return {rows:[{role,clean:true,allowed:!deny.includes(index)}]};
    if(sql.includes('set_config('))return {rows:[{workspace:args[0],principal:args[1],capability:args[2]}]};
    if(sql.includes('SELECT request_digest'))return {rows:previous?[previous]:[]};
    if(sql.includes('o.genesis,'))return {rows:snapshot?[f.base.row]:[]};
    if(sql.includes('SELECT z.position'))return {rows:f.base.steps.map(x=>({...x,total_bytes:'100'}))};
    if(sql.includes('INSERT INTO gf_lab.origin'))return {rows:[{origin_id:f.origin}]};
    if(sql.includes('FOR UPDATE'))return {rows:[]};
    if(sql.startsWith('SELECT scenario_id'))return {rows:[]};
    return {rows:[],rowCount:1};
  };return c;}};
  return {pool,calls,releases,get active(){return active;}};
}
const guards=m=>m.calls.filter(x=>x.sql.includes(' AS allowed'));
const domain=m=>m.calls.filter(x=>x.sql.includes('gf_lab.')&&!x.sql.includes(' AS allowed'));
const writer=m=>createWriter(m.pool,workspace,principal);
test('C3B every writer action denies before domain SQL with fixed capability',async()=>{for(const [action,input] of Object.entries(inputs)){const m=fake({deny:[1]});await assert.rejects(writer(m)[action](input()),AuthorityDenied);assert.equal(domain(m).length,0);assert.equal(guards(m).length,1);assert.deepEqual(guards(m)[0].args,[workspace,principal,action==='remove'?'retire':'simulate']);assert.deepEqual(m.releases,[false]);}});
test('C3B create authorizes two transactions and persists atomic receipt with unchanged digest',async()=>{const m=fake(),q=create(),out=await writer(m).create(q);assert.equal(out.status,'Applied');assert.equal(out.effectiveAuthorization,false);assert.deepEqual(guards(m).map(x=>x.sql.includes('auth_lock_write')), [false,true]);assert.equal(m.calls.filter(x=>x.sql.startsWith('BEGIN')).length,2);assert.equal(m.calls.length,19);const rec=m.calls.find(x=>x.sql.includes('INSERT INTO gf_lab.request_receipt'));assert.equal(rec.args[3],domainDigest('grantflow/lab-request/v1',{workspace,principal,action:'create',request:q}));assert.equal(rec.index,2);assert.deepEqual(m.releases,[false,false]);});
test('C3B duplicate is authorized snapshot only and revoked duplicate denies before receipt',async()=>{const q=create(),out={status:'Applied',action:'create',scenarioId:randomUUID(),head:'a'.repeat(64),revision:'0',operationCount:0,effectiveAuthorization:false};const previous={request_digest:domainDigest('grantflow/lab-request/v1',{workspace,principal,action:'create',request:q}),action:'create',scenario_id:out.scenarioId,outcome:'Applied',response:encodeCanonical(out),result_head:out.head,result_revision:out.revision};const m=fake({previous});assert.deepEqual(await writer(m).create(q),out);assert.equal(m.calls.length,5);assert.equal(domain(m).length,1);const denied=fake({previous,deny:[1]});await assert.rejects(writer(denied).create(q),AuthorityDenied);assert.equal(domain(denied).length,0);});
test('C3B preparation combines receipt and snapshot and definitive denial does not lock or persist domain',async()=>{const m=fake({snapshot:true,deny:[2]});await assert.rejects(writer(m).fork(inputs.fork()),AuthorityDenied);assert.equal(m.calls.filter(x=>x.sql.startsWith('BEGIN')).length,2);assert.equal(m.calls.filter(x=>x.index===1).length,7);assert.equal(domain(m).length,3);assert.ok(domain(m).every(x=>x.index===1));assert.equal(m.active,0);assert.deepEqual(m.releases,[false,false]);});
test('C3B retire uses retire capability at both boundaries and no replay snapshot',async()=>{const m=fake();const r=await writer(m).remove(target());assert.equal(r.reason,'scenario_not_found');assert.deepEqual(guards(m).map(x=>x.args[2]),['retire','retire']);assert.equal(domain(m).filter(x=>x.index===1).length,1);});
test('C3B definitive commit uncertainty is not retried and discards connection',async()=>{const m=fake({failCommit:true});await assert.rejects(writer(m).create(create()),CommitOutcomeUnknown);assert.deepEqual(m.releases,[false,true]);assert.equal(m.calls.filter(x=>x.index===2&&x.sql==='COMMIT').length,1);assert.equal(m.calls.filter(x=>x.index===2&&x.sql==='ROLLBACK').length,0);});
test('C3B preparation is read only with writer role and rejects other capability or role',async()=>{const scope={workspace,principal,capability:'simulate'},m=fake();await withAuthorizedPreparation(m.pool,scope,async()=>42);assert.equal(m.calls[0].sql,'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');assert.ok(guards(m)[0].sql.includes('auth_check'));assert.ok(!guards(m)[0].sql.includes('auth_lock_write'));const invalid=fake();await assert.rejects(withAuthorizedPreparation(invalid.pool,{...scope,capability:'own-receipt'},async()=>0),AuthorityDenied);assert.equal(invalid.calls.length,0);const wrong=fake({role:'gf_lab_reader'});await assert.rejects(withAuthorizedPreparation(wrong.pool,scope,async()=>0),/authority_connection_context_invalid/);assert.deepEqual(wrong.releases,[true]);});
test('C3B invalid identity rejects before acquiring SQL connection',()=>{const m=fake();for(const p of [undefined,'','local\n'])assert.throws(()=>createWriter(m.pool,workspace,p),AuthorityDenied);assert.equal(m.calls.length,0);});
