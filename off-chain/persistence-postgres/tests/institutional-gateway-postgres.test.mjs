import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createInstitutionalGateway,institutionalPrincipal} from '../institutional-gateway.mjs';
import {AuthorityDenied} from '../authority-transaction.mjs';
import {openReaderPool} from '../connection.mjs';
import {openWriterPool} from '../writer-connection.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';

const token=randomUUID(),a=randomUUID(),b=randomUUID(),label=`GF-C4:${token}`;
const issuer='https://identity.example.test',audience='grantflow-lab';
const subjects=[`${token}:a`,`${token}:b`,`${token}:reader`];
const [p,q,r]=subjects.map(s=>institutionalPrincipal(issuer,s));
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const rogue=generateKeyPairSync('ed25519');
const env={...process.env,GF_POSTGRES_POOL_MAX:'1'};
let reader,writer,gateway,attempted=false,first,second;
const key=randomUUID();
const scope=`workspace_id IN ('${a}','${b}')`;
const principals=`principal_id IN ('${p}','${q}','${r}')`;
const cli=['exec','-i','grantflow-postgres','psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-U','gf_admin','-d','grantflow_lab'];
function sql(text){return execFileSync('docker',cli,{input:text,encoding:'utf8',timeout:30000,stdio:['pipe','pipe','pipe']}).trim();}
function assertion(subject,signer=privateKey){const now=Math.floor(Date.now()/1000);const h=Buffer.from('{"alg":"EdDSA","typ":"grantflow-lab+jwt"}').toString('base64url');const body=h+'.'+Buffer.from(JSON.stringify({iss:issuer,sub:subject,aud:audience,iat:now-1,exp:now+60})).toString('base64url');return body+'.'+sign(null,Buffer.from(body),signer).toString('base64url');}
function request(subject,workspace,action,args){return {assertion:assertion(subject),workspace,action,args};}
const invoke=(subject,workspace,action,args)=>gateway.execute(request(subject,workspace,action,args));
const create=(id,requestKey=key)=>({key:requestKey,genesis:exampleGenesis(),metadata:{id,label:id}});
const countState=()=>sql(`SELECT (SELECT count(*) FROM gf_lab.scenario WHERE ${scope}),(SELECT count(*) FROM gf_lab.request_receipt WHERE ${scope}),(SELECT count(*) FROM gf_lab.event_node WHERE ${scope});`);
const denied=e=>e.code==='42501';
const change=(actor,expression)=>sql(`UPDATE gf_lab.auth_workspace_grant SET ${expression} WHERE workspace_id='${a}' AND principal_id='${actor}';`);
async function raw(pool,work){const c=await pool.connect();try{await c.query('BEGIN READ WRITE');return await work(c);}finally{try{await c.query('ROLLBACK');}finally{c.release(true);}}}
before(async()=>{
  assert.equal(sql('SELECT count(*) FROM gf_lab.schema_migration WHERE version=5;'),'1');
  reader=await openReaderPool(env);writer=await openWriterPool(env);
  gateway=createInstitutionalGateway({issuer,audience,publicKey,readerPool:reader,writerPool:writer});
  console.log(`FIXTURE token=${token} workspace_a=${a} workspace_b=${b}`);
  attempted=true;
  sql(`BEGIN; INSERT INTO gf_lab.workspace(workspace_id,label) VALUES ('${a}','${label}'),('${b}','${label}'); INSERT INTO gf_lab.auth_principal(principal_id,active) VALUES ('${p}',true),('${q}',true),('${r}',true); INSERT INTO gf_lab.auth_workspace_grant(workspace_id,principal_id,active,can_read,can_simulate,can_retire,can_own_receipt) VALUES ('${a}','${p}',true,true,true,true,true),('${a}','${q}',true,true,true,false,true),('${b}','${q}',true,true,true,false,true),('${a}','${r}',true,true,false,false,false); COMMIT;`);
});
after(async()=>{try{if(attempted){const filter=`workspace_id IN (SELECT workspace_id FROM gf_lab.workspace WHERE ${scope} AND label='${label}')`;sql(['BEGIN;','SET CONSTRAINTS ALL DEFERRED;',...['request_receipt','scenario_view','scenario_step','scenario','event_node','origin','auth_workspace_grant','workspace'].map(t=>`DELETE FROM gf_lab.${t} WHERE ${filter};`),`DELETE FROM gf_lab.auth_principal WHERE ${principals};`,'COMMIT;'].join('\n'));assert.equal(sql(`SELECT (SELECT count(*) FROM gf_lab.workspace WHERE ${scope})+(SELECT count(*) FROM gf_lab.auth_principal WHERE ${principals})+(SELECT count(*) FROM gf_lab.auth_workspace_grant WHERE ${scope} OR ${principals});`),'0');console.log('PASS C4 fixtures eliminados y ausencia verificada');}}finally{await Promise.all([reader,writer].filter(Boolean).map(x=>x.end()));}});

test('C4 SQL: forged identity and forbidden workspace cannot create effects or receipts',async()=>{
  const initial=countState(), valid=request(subjects[0],a,'create',[create('forged')]);
  await assert.rejects(gateway.execute({...valid,assertion:assertion(subjects[0],rogue.privateKey)}),AuthorityDenied);
  await assert.rejects(gateway.execute({...valid,principal:q}),AuthorityDenied);
  await assert.rejects(invoke(subjects[0],b,'create',[create('foreign')]),AuthorityDenied);
  await assert.rejects(invoke(subjects[2],a,'create',[create('read-only')]),AuthorityDenied);
  await assert.rejects(invoke(`${token}:unknown`,a,'list',[{}]),AuthorityDenied);
  assert.equal(countState(),initial);
});
test('C4 SQL: verified principals isolate identical request keys and exact receipts',async()=>{
  first=await invoke(subjects[0],a,'create',[create('first')]);second=await invoke(subjects[1],a,'create',[create('second')]);
  assert.equal(first.status,'Applied');assert.equal(second.status,'Applied');assert.notEqual(first.scenarioId,second.scenarioId);
  assert.deepEqual((await invoke(subjects[0],a,'receipt',[key])).response,first);assert.deepEqual((await invoke(subjects[1],a,'receipt',[key])).response,second);
  assert.deepEqual(await invoke(subjects[0],a,'create',[create('first')]),first);
  assert.equal(await invoke(subjects[1],b,'head',[first.scenarioId]),null);
  assert.equal(await invoke(subjects[1],b,'receipt',[key]),null);
  await assert.rejects(invoke(subjects[0],a,'receipt',[q,key]),AuthorityDenied);
});
test('C4 SQL: revoked simulate still allows own full receipt only while read and receipt remain',async()=>{
  const before=countState(),old=request(subjects[0],a,'create',[create('first')]);
  change(p,'can_simulate=false');try{
    await assert.rejects(gateway.execute(old),AuthorityDenied);assert.deepEqual((await invoke(subjects[0],a,'receipt',[key])).response,first);
    change(p,'can_read=false');await assert.rejects(invoke(subjects[0],a,'receipt',[key]),AuthorityDenied);
    await assert.rejects(invoke(subjects[0],a,'list',[{}]),AuthorityDenied);
    // La política protege también una sentencia directa con contexto válido sin read.
    await raw(reader,async c=>{await c.query("SELECT set_config('gf.workspace_id',$1,true),set_config('gf.principal_id',$2,true),set_config('gf.capability','own-receipt',true)",[a,p]);assert.equal((await c.query('SELECT count(*)::int AS n FROM gf_lab.request_receipt')).rows[0].n,0);});
    change(p,'can_read=true,can_own_receipt=false');await assert.rejects(invoke(subjects[0],a,'receipt',[key]),AuthorityDenied);
    assert.equal((await invoke(subjects[0],a,'list',[{}])).items.length,2);
  }finally{change(p,'can_simulate=true,can_read=true,can_own_receipt=true');}assert.equal(countState(),before);
});
test('C4 SQL: principal deactivation invalidates previously signed assertions',async()=>{
  const old=request(subjects[0],a,'list',[{}]);assert.equal((await gateway.execute(old)).items.length,2);
  sql(`UPDATE gf_lab.auth_principal SET active=false WHERE principal_id='${p}';`);
  try{await assert.rejects(gateway.execute(old),AuthorityDenied);await assert.rejects(invoke(subjects[0],a,'receipt',[key]),AuthorityDenied);}finally{sql(`UPDATE gf_lab.auth_principal SET active=true WHERE principal_id='${p}';`);}
});
test('C4 SQL: real logins lack TEMP SET ROLE and direct authority-table access',async()=>{
  for(const [pool,role] of [[reader,'gf_lab_reader'],[writer,'gf_lab_writer']]){
    const row=(await pool.query(`SELECT current_user AS role,has_database_privilege(current_database(),'TEMP') AS temp,pg_has_role(current_user,'gf_lab_runtime','SET') AS set_runtime,pg_has_role(current_user,'gf_lab_runtime','USAGE') AS inherit_runtime`)).rows[0];
    assert.deepEqual(row,{role,temp:false,set_runtime:false,inherit_runtime:role==='gf_lab_writer'});
    await assert.rejects(raw(pool,c=>c.query('CREATE TEMP TABLE gf_c4_probe(n int)')),denied);
    for(const target of ['gf_lab_runtime','gf_admin','gf_lab_auth_guard'])await assert.rejects(raw(pool,c=>c.query(`SET LOCAL ROLE ${target}`)),denied);
    for(const table of ['auth_principal','auth_workspace_grant'])await assert.rejects(raw(pool,c=>c.query(`SELECT * FROM gf_lab.${table}`)),denied);
  }
});
test('C4 SQL: trusted model residual is explicit and does not authenticate SQL context',async()=>{
  // Prueba negativa de la garantía: con una credencial SQL compartida y un principal
  // conocido autorizado, el contexto se puede fijar sin una aserción. Sólo fixtures.
  await raw(reader,async c=>{assert.equal((await c.query('SELECT count(*)::int AS n FROM gf_lab.workspace')).rows[0].n,0);await c.query("SELECT set_config('gf.workspace_id',$1,true),set_config('gf.principal_id',$2,true),set_config('gf.capability','read',true)",[a,p]);const {rows}=await c.query('SELECT workspace_id::text AS workspace FROM gf_lab.workspace');assert.deepEqual(rows,[{workspace:a}]);});
  console.log('LIMIT MODEL_A shared SQL credential remains trusted');
});
