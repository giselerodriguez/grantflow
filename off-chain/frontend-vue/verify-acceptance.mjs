// Verifica cuatro exportaciones del caso de aceptación, no quién las generó ni las interacciones DOM.
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {importScenario,exportScenario,inspectScenario,verifyScenarioComparison} from '../application/scenario-lab.mjs';
const q=n=>BigInt(n)*100000000n;
const hash=s=>createHash('sha256').update(s).digest('hex');
function load(archive){
  const restored=importScenario(archive);assert.equal(restored.status,'Restored',restored.reason);
  const exported=exportScenario(restored.scenario);assert.equal(exported.archive,archive,'Archivo no canónico');
  const v=inspectScenario(restored.scenario);assert.equal(v.status,'Inspected');
  assert.equal(v.project.profile,'nominal-absolute/v1');assert.equal(v.project.snapshot.context.unitId,'ARS-centavo');
  return {scenario:restored.scenario,info:v.info,project:v.project,body:JSON.parse(archive).body,digest:exported.archiveDigest,sha256:hash(archive)};
}
function amounts(s,phase,ops,disbursed,returned,remaining,demand){
  assert.equal(s.project.snapshot.project.phase,phase);assert.equal(s.info.operationCount,ops);
  assert.deepEqual(s.project.totals,{capital:q(12),disbursed:q(disbursed),returned:q(returned),remaining:q(remaining)});
  assert.equal(s.project.economicDemand,q(demand));assert.equal(s.project.snapshot.commitments.length,4);
}
const kinds=s=>s.body.entries.map(e=>e.operation.kind);
export function verifyAcceptance(baseArchive,adaptedArchive,comparisonArchive,closedArchive){
  const base=load(baseArchive),adapted=load(adaptedArchive),closed=load(closedArchive);
  amounts(base,'Open',5,8,0,4,2);amounts(adapted,'Open',8,8,0,4,3);amounts(closed,'Closed',15,10,2,0,1);
  assert.equal(base.info.parent,null);assert.equal(adapted.info.root,base.info.root);
  assert.deepEqual(adapted.info.parent,{id:base.info.id,head:base.info.head,operationCount:5});
  assert.equal(adapted.info.id,closed.info.id);assert.equal(adapted.info.label,closed.info.label);assert.equal(closed.info.root,adapted.info.root);assert.deepEqual(closed.info.parent,adapted.info.parent);
  assert.deepEqual(adapted.body.entries.slice(0,5),base.body.entries);assert.deepEqual(closed.body.entries.slice(0,8),adapted.body.entries);
  assert.deepEqual(kinds(base),['CommitFunds','CommitFunds','CommitFunds','CommitFunds','Settlement']);
  assert.deepEqual(kinds(adapted).slice(5),['Revision','Revision','Revision']);
  assert.deepEqual(kinds(closed).slice(8),['Settlement','BeginClosing','RetireCommitment','RetireCommitment','RetireCommitment','RetireCommitment','FinishClosing']);
  const revisions=adapted.body.entries.slice(5).map(e=>e.operation.command.kind);assert.deepEqual(revisions,['Valuation','Authorization','Agreement']);
  const n=adapted.project.snapshot.needs.find(n=>n.needId==='Infraestructura');assert.equal(n.valuation.amount,q(6));assert.equal(n.authorization.limit,q(6));
  assert.equal(n.authorization.valuationVersion,n.valuation.version);const a=adapted.project.snapshot.agreements.find(a=>a.agreementId==='A');assert.equal(a.totalLimit,q(5));assert.equal(a.categories.find(c=>c.categoryId==='infra').limit,q(2));assert.equal(a.needs.find(n=>n.needId==='Infraestructura').limit,q(2));
  const comparison=verifyScenarioComparison(base.scenario,adapted.scenario,comparisonArchive);assert.equal(comparison.status,'ComparisonVerified',comparison.reason);
  const report=JSON.parse(comparisonArchive);assert.deepEqual(report.request.at,{$bigint:'1'});assert.deepEqual(report.request.selection,[]);assert.equal(report.commonPrefix.operationCount,5);
  assert.deepEqual(report.left.projected,{assignable:{$bigint:'0'},uncovered:{$bigint:'200000000'},cutCapacity:{$bigint:'0'}});
  assert.deepEqual(report.right.projected,{assignable:{$bigint:'200000000'},uncovered:{$bigint:'100000000'},cutCapacity:{$bigint:'200000000'}});
  assert.equal(closed.project.liveCommitments,0);
  const c=closed.project.snapshot.commitments;assert.equal(c.every(c=>c.status==='Retired'&&c.remaining===0n),true);
  assert.equal(c.filter(c=>c.returned>0n).length,1);assert.equal(c.find(c=>c.returned>0n).refundOwnerId,'foundation');assert.equal(c.find(c=>c.returned>0n).returned,q(2));
  return {scope:'verified-scenario-exports-not-browser-attestation',base:{sha256:base.sha256,head:base.info.head,operations:5},adapted:{sha256:adapted.sha256,head:adapted.info.head,operations:8},comparison:{sha256:hash(comparisonArchive),digest:comparison.comparisonDigest,commonOperations:5},closed:{sha256:closed.sha256,head:closed.info.head,operations:15,capital_ARS:12000000,disbursed_ARS:10000000,returned_ARS:2000000,remaining_ARS:0,deficit_ARS:1000000,retired:4}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  assert.equal(process.argv.length,6,'Uso: node verify-acceptance.mjs base-post-O1.json adaptado-pre-O2.json comparacion.json adaptado-cerrado.json');
  const paths=process.argv.slice(2),files=paths.map(p=>{assert.ok(statSync(p).size<=16*1024*1024,'Archivo superior a 16 MiB');return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(p));});
  console.log(JSON.stringify(verifyAcceptance(...files)));
  console.log('PASS caso adaptativo exportado y reproducido; no certifica interacción DOM');
}
