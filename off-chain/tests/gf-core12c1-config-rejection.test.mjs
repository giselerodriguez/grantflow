import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createFinancialSessionGateway,FinancialConfigurationRejected} from '../settlement-postgres/session-gateway-v2.mjs';
import {CommitOutcomeUnknown} from '../persistence-postgres/writer-connection.mjs';
import {institutionalPrincipal} from '../persistence-postgres/institutional-gateway.mjs';
import {termsCommand} from '../frontend-vue/src/api/financial-terms-form.ts';
import {termsFixture,termsObservation,actors} from '../frontend-vue/src/api/financial-terms-fixture.mjs';
import {canonicalWire} from '../frontend/archive-verification.mjs';
import {decodeCanonical} from '../persistence-postgres/codec.mjs';
const issuer='https://id.example/realm',who={principal:institutionalPrincipal(issuer,'alice'),subject:'alice',epoch:'1',expires:Math.floor(Date.now()/1000)+300};
const now=Date.now(),command=decodeCanonical(Buffer.from(canonicalWire(termsCommand('W',termsObservation(now),termsFixture(now),actors,now))));
const args=['W','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','configureTerms',command];
const pgError=(code,message)=>Object.assign(Error(message),{code});
function fixture(fail,when='port'){
 const calls=[],releases=[];const writer={async connect(){const c=new EventEmitter();c.release=d=>releases.push(d);c.query=async(q,a)=>{calls.push(q);if(q.startsWith('SELECT current_user'))return {rows:[{role:'login',login:'login',restricted:true,clean:true,memberships:['gf_fin_runtime_writer','gf_fin_config','gf_fin_attestor','gf_fin_writer','gf_fin_consenter']}]};if(q==='DISCARD ALL')return {command:'DISCARD'};if(q.startsWith('BEGIN'))return {command:'BEGIN'};if(q.startsWith('SELECT set_config'))return {rows:[{principal:a[0],workspace:a[1]}]};if(q.includes('lock_session_epoch'))return {rows:[{}]};if(q.includes('execute_operational')){if(when==='port'&&fail)throw fail;return {rows:[{result:{status:'Configured',head:'0',externalTransfer:false}}]};}if(q==='COMMIT'){if(when==='commit'&&fail)throw fail;return {command:'COMMIT'};}if(q==='ROLLBACK')return {command:'ROLLBACK'};throw Error('unexpected SQL');};return c;}};
 const gateway=createFinancialSessionGateway({issuer,readerPool:{},writerPool:writer,recovery:true,operational:true});return {gateway,calls,releases,run:()=>gateway.execute(who,'W','executeOperational',args)};
}
test('rechazo conocido del puerto de condiciones no inicia COMMIT y descarta conexión',async()=>{for(const e of [pgError('P0001','configuration_state'),pgError('P0001','rate_fraction'),pgError('23505','duplicate')]){const f=fixture(e);await assert.rejects(f.run(),FinancialConfigurationRejected);assert.equal(f.calls.at(-1),'ROLLBACK');assert(!f.calls.includes('COMMIT'));assert.deepEqual(f.releases,[true]);assert.equal(f.calls.filter(x=>x.includes('execute_operational')).length,1);}});
test('identidad reutilizada y otros fallos no se clasifican como rechazo conocido',async()=>{for(const e of [pgError('P0001','operational_identity_used'),pgError('08006','connection lost'),Error('unexpected')]){const f=fixture(e);await assert.rejects(f.run(),{message:'financial_request_failed'});assert(!f.calls.includes('COMMIT'));assert.deepEqual(f.releases,[true]);}});
test('mismo error en COMMIT permanece incierto; camino feliz conserva siete llamadas',async()=>{const f=fixture(pgError('23505','duplicate'),'commit');await assert.rejects(f.run(),CommitOutcomeUnknown);assert.equal(f.calls.at(-1),'COMMIT');assert.deepEqual(f.releases,[true]);const ok=fixture(null);assert.equal((await ok.run()).status,'Configured');assert.equal(ok.calls.length,7);assert.deepEqual(ok.releases,[false]);});
