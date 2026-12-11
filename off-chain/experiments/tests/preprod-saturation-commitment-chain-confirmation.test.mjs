import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSubmissionArgs,auditCandidate,expectedOutputs,reconcile,verifyIndexed} from '../lib/preprod-saturation-commitment-chain-confirmation.mjs';
import {verifySigned} from '../lib/preprod-cofunding-signatures.mjs';
const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));
const a=read('./preprod-saturation-commitment-chain-confirmation.fixture.json');
const c=read('./preprod-saturation-commitment-chain.fixture.json');
const f=read('./preprod-saturation-commitment-confirmation.fixture.json');
const args=['--register-preprod','D','--candidate','preprod-saturation-commitment-d-evaluation-2026-12-11T18-13-08-561Z.json','--candidate-sha','cf05e23e313c96c5b63c64f1af100813ccc891cdbe800f05f5f178747d351891','--previous',a.previousName,'--previous-sha',a.previousSha];
const opts=parseSubmissionArgs(args),d=a.definition;
const audit=(x=a,p=c,o=opts)=>auditCandidate(x,f.funding,f.publication,f.opening,p,o);
const ref=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
function after(){const s=structuredClone(a.before),o=expectedOutputs(a);s.D=s.D.filter(u=>!ref(u,d.funding)).concat(o[2]);s.project=s.project.filter(u=>!ref(u,d.root)).concat(o.slice(0,2));return s;}
function indexed(){return {hash:a.txHash,inputs:[{...a.before.project.find(u=>ref(u,d.root)),collateral:false,reference:false},{...a.before.D.find(u=>ref(u,d.funding)),collateral:false,reference:false},{...a.before.D.find(u=>ref(u,d.collateral)),collateral:true,reference:false},{...a.before.wallet.find(u=>ref(u,d.reference)),collateral:false,reference:true}],outputs:expectedOutputs(a).map(u=>({...u,collateral:false}))};}
const tx={hash:a.txHash,valid_contract:true,fees:a.fee,redeemer_count:2};
test('Audita candidato real D y continuidad C',()=>assert.equal(audit().change,'54573993'));
test('Rechaza candidato o rol incompatible',()=>{const x=structuredClone(a);x.definition.role='E';assert.throws(()=>audit(x));x.definition.role='D';x.definition.counter=4;assert.throws(()=>audit(x));});
test('Rechaza cambio en snapshot o SHA anterior',()=>{const x=structuredClone(a);x.after.D.pop();assert.throws(()=>audit(x));x.after=a.after;x.previousSha='0'.repeat(64);assert.throws(()=>audit(x));});
test('Verifica dos firmas reales de C con candidato histórico',()=>assert.equal(verifySigned(c.signedCbor,f.candidate).bytes,1220));
test('Concilia nueve conjuntos y quince estados',()=>{const s=after();assert.equal(s.project.length,15);const r=reconcile(a,s);assert.equal(Object.keys(r).length,9);assert.ok(Object.values(r).every(Boolean));});
test('Rechaza raíz anterior o colateral ausente',()=>{const s=after();s.project.push(a.before.project.find(u=>ref(u,d.root)));s.D=s.D.filter(u=>!ref(u,d.collateral));const r=reconcile(a,s);assert.equal(r.expectedStatesLive,false);assert.equal(r.funderDReconciled,false);});
test('Preserva C y los financiadores futuros y pagos',()=>{for(const k of ['C','E','F','G','recipient','wallet','funderWallet']){const s=after();s[k].pop();assert.ok(Object.values(reconcile(a,s)).includes(false));}});
test('Rechaza conjunto ausente o duplicado',()=>{const s=after();s.project.push(s.project[0]);assert.equal(reconcile(a,s).expectedStatesLive,false);delete s.C;assert.throws(()=>reconcile(a,s));});
test('Verifica entradas y salidas indexadas simuladas D',()=>assert.equal(verifyIndexed(a,tx,indexed()),true));
test('Rechaza entrada de C, referencia o salida alterada',()=>{const x=indexed();x.inputs[1]={...a.before.C[0],reference:false,collateral:false};assert.throws(()=>verifyIndexed(a,tx,x));const y=indexed();y.inputs[3].reference=false;assert.throws(()=>verifyIndexed(a,tx,y));const z=indexed();z.outputs[1].amount[0].quantity='44000000';assert.throws(()=>verifyIndexed(a,tx,z));});
test('Argumentos D-G, observación y protección de rutas',()=>{assert.equal(opts.counter,3);assert.equal(parseSubmissionArgs(['--observe-preprod',...args.slice(1)]).mode,'--observe-preprod');for(const [i,r] of ['E','F','G'].entries()){const prev=String.fromCharCode(r.charCodeAt(0)-1).toLowerCase();assert.equal(parseSubmissionArgs(['--register-preprod',r,'--candidate',`preprod-saturation-commitment-${r.toLowerCase()}-evaluation-2026-12-11T18-13-08-561Z.json`,'--candidate-sha','a'.repeat(64),'--previous',`preprod-saturation-commitment-${prev}-submit-2026-12-11T18-06-22-715Z.json`,'--previous-sha','b'.repeat(64)]).counter,4+i);}const x=[...args];x[3]='../'+x[3];assert.throws(()=>parseSubmissionArgs(x));x[3]=args[3];x[5]='x';assert.throws(()=>parseSubmissionArgs(x));});
