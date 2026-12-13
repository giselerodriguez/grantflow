// B4B4C: caracterizacion contrafactual de un candidato bloqueado. Sin red ni ledger.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tieredReferenceFee} from '../coordination/reference-script-fee.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const prefix='GF-FIX-005B4B4C';
const runs='spec/experiments/allocation/runs/';
const docs='spec/experiments/cardano/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFileSync(new URL(p,new URL('../../',import.meta.url)));
const checked=(p,h)=>{const b=read(p);assert.equal(sha(b),h,p);return b;};
const git=(...args)=>execFileSync('git',args,{cwd:root});
const emit=(k,v)=>console.log(k+' '+JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x));
const roles=['policy','custody','issuance','capital','settlement','maintenance'];
const sizes=s=>Object.fromEntries(roles.map(k=>[k,s.size.scripts[k].ledger_script_bytes]));
const sum=(s,ks)=>ks.reduce((a,k)=>a+s[k],0);
const diff=(a,b)=>Object.fromEntries(roles.map(k=>[k,a[k]-b[k]]));
export function characterize(b3,a,b,parameters){
 const s3=sizes(b3),sa=sizes(a),sb=sizes(b);
 const raw=Number(parameters.max_tx_size),budget=raw-267,target=Math.floor(budget*0.9);
 assert.deepEqual([raw,budget,target],[16384,16117,14505]);
 const rate=BigInt(parameters.min_fee_ref_script_cost_per_byte);assert.equal(rate,15n);
 const cpb=BigInt(parameters.coins_per_utxo_size);assert.equal(cpb,4310n);
 const m=(s,k)=>({reference_script_bytes:sum(s,k),reference_fee_only_lovelace:tieredReferenceFee(BigInt(sum(s,k)),rate,1n)});
 const capital=['policy','custody','capital'],terminal=['policy','custody'];
 const l04={B4B3:m(s3,capital),B4B4A:m(sa,capital),B4B4B:m(sb,capital)};
 const l13={B4B4A:m(sa,terminal),B4B4B:m(sb,terminal)};
 const delta=diff(sb,s3);
 const margins=Object.fromEntries(roles.map(k=>[k,{raw:raw-sb[k],projected:budget-sb[k],reserve_target:target-sb[k]}]));
 const excess=(limit,ks)=>ks.reduce((n,k)=>n+Math.max(0,sb[k]-limit),0);
 return {sizes:{B4B3:s3,B4B4A:sa,B4B4B:sb},growth_L13:diff(sa,s3),growth_L15_L16:diff(sb,sa),cumulative_growth:delta,
  aggregate_growth:sum(delta,roles),limits:{raw,projected:budget,reserve_target:target},margins,
  required_core_reduction:{projected:excess(budget,terminal),reserve_target:excess(target,terminal)},
  required_family_reduction:{projected:excess(budget,roles),reserve_target:excess(target,roles)},
  l04,l13,l15_l16:{B4B4B:m(sb,terminal)},
  l04_fee_growth_lovelace:l04.B4B4B.reference_fee_only_lovelace-l04.B4B3.reference_fee_only_lovelace,
  l13_fee_growth_lovelace:l13.B4B4B.reference_fee_only_lovelace-l13.B4B4A.reference_fee_only_lovelace,
  script_byte_component_growth_lovelace:BigInt(sum(delta,roles))*cpb,
  counterfactual:true,full_fee_measured:false,minimum_ada_measured:false,transactions_constructed:0,transactions_evaluated:0};
}
function readReport(s,key){
 const l=s.logs[key];const t=checked(l.path,l.sha256).toString('utf8');
 assert.ok(t.includes(`Summary ${s.tests.passed} checks, 0 errors, 0 warnings`));
 assert.equal(t.trimEnd().split('\n').at(-1),'EXIT_CODE=0');
 const report=JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1));
 assert.deepEqual([report.summary.total,report.summary.passed,report.summary.failed],[s.tests.passed,s.tests.passed,0]);
 assert.equal(report.modules.length,1);const mod=report.modules[0];assert.equal(mod.name,s.tests.module);
 assert.equal(mod.tests.length,s.tests.passed);assert.ok(mod.tests.every(t=>t.status==='pass'));
 return mod.tests.filter(t=>t.on_failure==='fail_immediately');
}
function profile(t){return {test:t.title,mem:t.execution_units.mem,cpu:t.execution_units.cpu};}
function main(){
 assert.equal(process.argv.length,2);
 const manifestPath=docs+prefix+'-manifest.json';const m=JSON.parse(read(manifestPath));
 assert.equal(git('rev-parse','HEAD').toString().trim(),m.base_commit);
 assert.equal(m.base_commit,'4d5b9dff56f1639097716ca82f7b4f963d1aee8e');
 assert.equal(git('diff','--name-only').length,0);assert.equal(git('diff','--cached','--name-only').length,0);
 const expected=new Set([...Object.keys(m.new_files),manifestPath]);
 const untracked=new Set(git('ls-files','--others','--exclude-standard','-z').toString().split('\0').filter(Boolean));
 assert.deepEqual(untracked,expected);
 for(const [p,h] of Object.entries({...m.base_files_sha256,...m.new_files}))checked(p,h);
 const load=name=>JSON.parse(read(runs+'GF-FIX-005'+name+'-local-summary.json'));
 const b3=load('B4B3'),a=load('B4B4A'),b=load('B4B4B');
 assert.equal(b.status,'SPLIT_TERMINAL_L13_L15_L16_GROWTH_VALIDATED_PUBLICATION_BLOCKED');
 assert.equal(b.runner_exit_code,2);assert.equal(b.deployable,false);assert.equal(b.terminal_growth_probes_validated,true);
 assert.equal(b.terminal_transactionally_validated,false);assert.equal(b.l13_regression_on_candidate_validated,false);
 assert.equal(b.size.raw_blocked,true);assert.equal(b.size.projected_blocked,true);
 assert.deepEqual(b.size.control,a.size.scripts);assert.deepEqual(a.size.control,b3.size.scripts);
 assert.equal(b.base_summary_sha256,m.base_files_sha256[runs+'GF-FIX-005B4B4A-local-summary.json']);
 assert.equal(a.base_summary_sha256,m.base_files_sha256[runs+'GF-FIX-005B4B3-local-summary.json']);
 for(const s of [b3,a,b]){
  assert.equal(s.deployable,false);assert.equal(s.architecture_selected,false);assert.equal(s.signed,false);assert.equal(s.submitted,false);assert.equal(s.ledger_phase1,false);
  for(const l of Object.values(s.logs)){const bytes=checked(l.path,l.sha256);assert.deepEqual(git('show',`HEAD:${l.path}`),bytes);}
  for(const [p,h] of Object.entries(s.sources))checked(p,h);
 }
 assert.equal(sha(read('on-chain/plutus.json')),b.candidate_blueprint_sha256);
 assert.equal(b.candidate_blueprint_sha256,'9df846351e1eee3dc6eadd160ba09549fc013505811b8820f02ef330f114530a');
 for(const k of roles.slice(2)){assert.deepEqual(b.size.scripts[k],a.size.scripts[k]);assert.deepEqual(b.size.scripts[k],b3.size.scripts[k]);}
 const history=JSON.parse(read(runs+'GF-FIX-005B-ARCH-B3B3-local-summary.json'));
 const baseline=JSON.parse(read(runs+'GF-FIX-004C2R-local-summary.json'));
 assert.deepEqual(history.parameters,baseline.parameters);
 const data=characterize(b3,a,b,history.parameters);
 assert.deepEqual(data.sizes.B4B4B,{policy:23032,custody:16661,issuance:14184,capital:9748,settlement:16023,maintenance:10554});
 assert.equal(data.aggregate_growth,9354);assert.equal(data.required_core_reduction.projected,7459);assert.equal(data.required_core_reduction.reserve_target,10683);
 assert.equal(data.l04_fee_growth_lovelace,168372n);assert.equal(data.l13_fee_growth_lovelace,91710n);assert.equal(data.script_byte_component_growth_lovelace,40315740n);
 const at=readReport(a,'retirement_r1'),bt=readReport(b,'cleanup');assert.equal(at.length,12);assert.equal(bt.length,11);
 const select=(ts,n)=>{const t=ts.find(t=>t.title===n);assert.ok(t,n);return profile(t);};
 const evidence={L13:{source:'B4B4A R1',regression_on_B4B4B:false,profiles:at.map(profile)},L15_L16:{source:'B4B4B',profiles:bt.map(profile)},representative:{L13:select(at,'accept_closing_without_rights_holders_signatures'),L15_agreement:select(bt,'accept_agreement_head_with_tail'),L15_need:select(bt,'accept_need_head_with_tail'),L16:select(bt,'accept_receipt_head_with_tail')},unit_test_costs_only:true};
 emit('B4B4C BASE',{commit:m.base_commit,summary_sha256:m.base_files_sha256[runs+'GF-FIX-005B4B4B-local-summary.json'],blueprint_sha256:b.candidate_blueprint_sha256,parameter_source:'GF-FIX-005B-ARCH-B3B3',parameters:history.parameters});
 emit('B4B4C COSTOS',data);emit('B4B4C TESTS',evidence);
 emit('B4B4C DICTAMEN',{physical_control_rejected:true,reason:'RAW_SIZE_EXCESS_POLICY_AND_CUSTODY',publication_attempted:false,terminal_transactionally_validated:false,architecture_selected:false,deployable:false,next:'REDISTRIBUTION_WITHOUT_NEW_RETIREMENT_CREDENTIAL'});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{main();}catch(e){emit('FAIL',{message:String(e?.message??e)});process.exitCode=1;}
 finally{emit('LECTURAS',{rest:{},mesh_chain_calls:0,signed:false,submitted:false,ledger_phase1:false});}
}
