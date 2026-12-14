import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {createIdentityVerifier,institutionalPrincipal,createInstitutionalGateway,InstitutionalRequestFailed} from '../institutional-gateway.mjs';
import {AuthorityDenied} from '../authority-transaction.mjs';
import {CommitOutcomeUnknown} from '../writer-connection.mjs';
import {exampleGenesis} from '../../frontend/example.mjs';
import {fixture} from './reader-fixture.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const rogue=generateKeyPairSync('ed25519');
const issuer='https://identity.example.test',audience='grantflow-lab',subject='stable-actor-1';
const config={issuer,audience,publicKey};
const workspace=randomUUID(),actor=institutionalPrincipal(issuer,subject);
const head=Buffer.from('{"alg":"EdDSA","typ":"grantflow-lab+jwt"}').toString('base64url');
const claims=overrides=>{const now=Math.floor(Date.now()/1000);return {iss:issuer,sub:subject,aud:audience,iat:now-1,exp:now+60,...overrides};};
function token(payload=claims(),key=privateKey,header=head){const body=header+'.'+Buffer.from(typeof payload==='string'?payload:JSON.stringify(payload)).toString('base64url');return body+'.'+sign(null,Buffer.from(body),key).toString('base64url');}
const req=(overrides={})=>({assertion:token(),workspace,action:'list',args:[{}],...overrides});
function fake(role,{allowed=true,fail=false,uncertain=false}={}){
  const calls=[];let n=0;const pool={query(){assert.fail('direct pool query');},async connect(){const index=++n;const c=new EventEmitter();c.release=destroy=>calls.push({op:'release',destroy});c.query=async(sql,args)=>{
    calls.push({sql,args,index});
    if(sql.startsWith('BEGIN'))return {command:'BEGIN'};
    if(sql==='ROLLBACK')return {command:'ROLLBACK'};
    if(sql==='COMMIT'){if(uncertain&&index===2)throw Error('secret connection details');return {command:'COMMIT'};}
    if(sql.includes(' AS allowed'))return {rows:[{role,clean:true,allowed}]};
    if(sql.includes('set_config('))return {rows:[{workspace:args[0],principal:args[1],capability:args[2]}]};
    if(fail)throw Error('private SQL payload');
    if(sql.includes('INSERT INTO gf_lab.origin'))return {rows:[{origin_id:fixture().origin}]};
    return {rows:[],rowCount:1};
  };return c;}};return {pool,calls};
}
const deny={name:'AuthorityDenied',message:'authority_denied'};
const verify=createIdentityVerifier(config);
test('C4 identity: stable principal derives from verified issuer and subject',()=>{
  assert.equal(verify(token()),actor);assert.equal(verify(token(claims({exp:Math.floor(Date.now()/1000)+90}))),actor);
  assert.notEqual(institutionalPrincipal(issuer,'other'),actor);assert.notEqual(institutionalPrincipal('other-issuer',subject),actor);
  assert.throws(()=>createIdentityVerifier({...config,publicKey:privateKey}),/identity_configuration/);
});
test('C4 identity: rejects wrong key signature algorithm and malformed encoding',()=>{
  const valid=token();const [a,b,c]=valid.split('.');
  const tampered=Buffer.from(c,'base64url');tampered[0]^=1;
  for(const t of [undefined,'',token(claims(),rogue.privateKey),a+'.'+b+'.'+tampered.toString('base64url'),token(claims(),privateKey,Buffer.from('{"alg":"none"}').toString('base64url')),a+'.'+b+'.'+c+'=',valid+'.x','x'.repeat(4097)])assert.throws(()=>verify(t),deny);
});
test('C4 identity: issuer audience validity and lifetime fail closed',()=>{
  const now=Math.floor(Date.now()/1000);
  for(const p of [claims({iss:'wrong'}),claims({aud:'wrong'}),claims({iat:now-20,exp:now-1}),claims({iat:now+10,exp:now+20}),claims({iat:now-1,exp:now+400}),claims({sub:''}),claims({sub:'a\nb'}),claims({exp:now+0.5})])assert.throws(()=>verify(token(p)),deny);
});
test('C4 identity: signed extra or duplicate claims cannot select authority',()=>{
  const p=claims();const json=JSON.stringify(p);
  for(const payload of [{...p,principal:'victim'},{...p,capability:'simulate'},json.replace('"sub":','"sub":"victim","sub":'),json+' ',{...p,sub:42}])assert.throws(()=>verify(token(payload)),deny);
});
test('C4 gateway: forged identity and invalid routes never acquire SQL',async()=>{
  const r=fake('gf_lab_reader'),w=fake('gf_lab_writer'),g=createInstitutionalGateway({...config,readerPool:r.pool,writerPool:w.pool});
  for(const input of [req({assertion:token(claims(),rogue.privateKey)}),req({principal:'victim'}),req({workspace:'bad'}),req({action:'constructor'}),req({action:'receipt',args:['victim',randomUUID()]}),req({action:'create',args:[]})])await assert.rejects(g.execute(input),deny);
  assert.deepEqual(r.calls,[]);assert.deepEqual(w.calls,[]);
});
test('C4 gateway: reader and receipt use only verified principal and fixed capability',async()=>{
  const r=fake('gf_lab_reader'),w=fake('gf_lab_writer'),g=createInstitutionalGateway({...config,readerPool:r.pool,writerPool:w.pool});
  assert.deepEqual(await g.execute(req()),{items:[],next:null});const key=randomUUID();assert.equal(await g.execute(req({action:'receipt',args:[key]})),null);
  assert.deepEqual(r.calls.filter(x=>x.sql?.includes(' AS allowed')).map(x=>x.args),[[workspace,actor,'read'],[workspace,actor,'own-receipt']]);
  assert.deepEqual(r.calls.find(x=>x.sql?.includes('SELECT request_digest')).args,[workspace,actor,key]);assert.deepEqual(w.calls,[]);
});
test('C4 gateway: valid signature never replaces membership or mutation capability',async()=>{
  const r=fake('gf_lab_reader',{allowed:false}),w=fake('gf_lab_writer',{allowed:false}),g=createInstitutionalGateway({...config,readerPool:r.pool,writerPool:w.pool});
  await assert.rejects(g.execute(req()),deny);
  await assert.rejects(g.execute(req({action:'create',args:[{key:randomUUID(),genesis:exampleGenesis(),metadata:{id:'new',label:'New'}}]})),deny);
  assert.deepEqual(w.calls.find(x=>x.sql?.includes(' AS allowed')).args,[workspace,actor,'simulate']);assert.ok(!w.calls.some(x=>x.sql?.includes('request_receipt')));
});
test('C4 gateway: masks internal errors but preserves unknown commit without retry',async()=>{
  const r=fake('gf_lab_reader',{fail:true}),w=fake('gf_lab_writer',{uncertain:true}),g=createInstitutionalGateway({...config,readerPool:r.pool,writerPool:w.pool});
  await assert.rejects(g.execute(req()),{name:InstitutionalRequestFailed.name,message:'institutional_request_failed'});
  await assert.rejects(g.execute(req({action:'create',args:[{key:randomUUID(),genesis:exampleGenesis(),metadata:{id:'new',label:'New'}}]})),{name:CommitOutcomeUnknown.name,message:'commit_outcome_unknown'});
  assert.equal(w.calls.filter(x=>x.sql?.startsWith('BEGIN')).length,2);assert.equal(w.calls.at(-1).destroy,true);
});
