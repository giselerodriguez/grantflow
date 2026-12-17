import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newOpeningDraft,openingSteps,openingIssue} from './financial-opening-form.ts';
import {openingCommand} from './financial-institutional.ts';
const at=Date.parse('2026-12-16T00:00:00Z');
const actors=[{actorId:'promoter',organizationId:'U1'}];
const valid=()=>({...newOpeningDraft(),projectId:'COOP-ENSAYO',openerId:'promoter',currencyId:'ARS',unitId:'ARS-centavo',assetId:'test-asset:minor',Q:'7',validUntil:'2027-12-31T12:00',agreementId:'A01',funderId:'UNI-ENSAYO',agreementEvidenceId:'E-1',agreementValidUntil:'2027-11-30T12:00',totalLimit:'900719925474099301'});
test('asistente usa todos y sólo los campos de apertura ya acreditados',()=>{
 const keys=openingSteps(actors).flatMap(s=>s.fields.map(f=>f.key));assert.equal(keys.length,12);assert.deepEqual([...keys].sort(),Object.keys(newOpeningDraft()).sort());
 const d=valid();assert.equal(openingIssue('W',d,actors,at),null);const c=openingCommand('W',d,at);
 assert.deepEqual(c.totalLimit,{$bigint:d.totalLimit});assert.deepEqual(c.Q,{$bigint:'7'});assert.equal(c.funderId,'UNI-ENSAYO');assert.notEqual(c.funderId,actors[0].organizationId);assert.notEqual(c.validUntil.$bigint,c.agreementValidUntil.$bigint);assert.equal(c.assetId,'test-asset:minor');
});
test('revisión rechaza campos incompletos, facultad ajena, cantidad y vigencia inválidas',()=>{
 for(const [k,value] of [['projectId',''],['openerId','other'],['totalLimit','1.1'],['totalLimit','01'],['Q','0'],['Q',(1n<<64n).toString()],['validUntil','invalid'],['agreementValidUntil','2020-01-01T00:00']])assert.ok(openingIssue('W',{...valid(),[k]:value},actors,at),k);
 assert.ok(openingIssue('W',valid(),[],at));
});
test('cableado compartido de presentación, revisión explícita y frontera financiera separada',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const f=read('FinancialWorkspace.vue'),s=read('App.vue'),r=read('FinancialRoot.vue');
 assert.match(f,/import WorkspaceShell from '\.\/components\/WorkspaceShell.vue'/);assert.match(s,/import WorkspaceShell from '\.\/components\/WorkspaceShell.vue'/);
 for(const file of [f,read('views/ProjectDraftView.vue')]){assert.match(file,/<DraftSteps /);assert.match(file,/<DraftFields /);}
 assert.match(read('components/WorkspaceShell.vue'),/navigation:true/);assert.match(f,/<MetricCard /);assert.match(f,/raw-units/);assert.match(f,/client\.open\(snapshot\)/);assert.match(f,/client\.reconcile\(\)/);assert.match(f,/openingIssue\(/);assert.match(f,/step\.value!==steps\.value\.length/);assert.match(f,/disposed\|\|!canOpen\.value/);assert.match(f,/v-show="!blocked" :inert="blocked"/);assert.match(r,/:blocked="blocked\|\|loggingOut"/);
 assert.doesNotMatch(f,/useLab\(|createInstitutionalClient\(|Hypothetical|v-html|innerHTML|type="number"/);
});
