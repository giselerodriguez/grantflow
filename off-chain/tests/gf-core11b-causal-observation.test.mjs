import {test} from 'node:test';
import assert from 'node:assert/strict';
import {observeCausalTrace,replayHypotheticalSettlement} from '../conformance/cardano-causal-observation.mjs';
import {dualGenesis,dualScope} from '../conformance/dual-vector.mjs';
import * as sp from '../settlement-reference/v2.mjs';

const scope={...dualScope,profile:'dual-adaptive/v1'};
const h=i=>i.toString(16).padStart(64,'0');
const r=(i,j=0)=>`${h(i)}#${j}`;
const state=(kind,id,i,j=0,version=1n)=>({...scope,kind,id,ref:r(i,j),version});
const ident=(kind,id)=>({kind,id});
const tx=(i,operation,intentId,consumed,referenced,produced,newIdentities=[])=>({...scope,txId:h(i),blockHeight:1n,txIndex:BigInt(i),operation,intentId,intentDigest:h(999),consumed,referenced,produced,newIdentities});
const initialStates=[state('Root','P',1),state('Rate','R',2),state('Commitment','C',3),state('Commitment','D',4),state('OrderCapacity','A',5),state('OrderCapacity','B',6),state('OrderRegistry','regA',7),state('OrderRegistry','regB',8)];
const initialIdentities=[ident('Commitment','C'),ident('Commitment','D'),ident('Evidence','H1')];
const o1=tx(10,'Settle','O1',[r(3),r(5),r(7)],[r(1),r(2)],[state('Commitment','C',10,0,2n),state('OrderCapacity','A',10,1),state('OrderRegistry','regA',10,2)],[ident('Order','O1'),ident('Evidence','consent-1')]);
const o2=tx(11,'Settle','O2',[r(4),r(6),r(8)],[r(1),r(2)],[state('Commitment','D',11,0,2n),state('OrderCapacity','B',11,1),state('OrderRegistry','regB',11,2)],[ident('Order','O2'),ident('Evidence','consent-2')]);
const run=(transactions,overrides={})=>observeCausalTrace({scope,initialStates,initialIdentities,transactions,...overrides});

test('11B dos órdenes sobre referencias independientes no adquieren dependencia causal global',()=>{
 const x=run([o1,o2]);assert.deepEqual(x.events.map(e=>e.physicalParents),[[],[]]);assert.equal(x.ledgerAuthenticated,false);assert.equal(x.effectiveAuthorization,false);
 const y=run([o1,o2,tx(12,'ReviseRate','R2',[r(2)],[r(1)],[state('Rate','R',12,0,2n)],[ident('Evidence','R2')])]);
 assert.deepEqual(y.events[2].economicParents,[h(10),h(11)]);
});
test('11B cambiar lane no evita replay de orden ni de evidencia',()=>{
 assert.throws(()=>run([o1,{...o2,intentId:'O1',newIdentities:[ident('Order','O1')]}]),/replay económico/);
 assert.throws(()=>run([o1,{...o2,newIdentities:[ident('Order','O2'),ident('Evidence','consent-1')]}]),/replay económico/);
});
test('11B reconstrucción con otro hash físico no evita replay de ingreso',()=>{
 const x=tx(10,'ExpandFunds','H1',[r(3)],[r(1)],[state('Commitment','C',10,0,2n)],[ident('Evidence','H1')]);
 assert.throws(()=>run([x]),/replay económico/);
});
test('11B una ampliación no puede sustituir la identidad del ingreso reconstruido',()=>{
 const x=tx(10,'ExpandFunds','H2',[r(3)],[r(1)],[state('Commitment','C',10,0,2n)],[ident('Evidence','H3')]);
 assert.throws(()=>run([x]),/ingreso\/intención/);
});
test('11B compromiso retirado no se recrea con nueva referencia',()=>{
 const close=tx(10,'RetireCommitment','C',[r(3)],[r(1)],[]);
 const create=tx(11,'CommitFunds','C',[],[r(1)],[state('Commitment','C',11)],[ident('Commitment','C'),ident('Evidence','H2')]);
 assert.throws(()=>run([close,create]),/replay económico/);
});
test('11B referencias consumidas, doble gasto y conflictos de registro fallan cerrado',()=>{
 assert.throws(()=>run([o1,{...o2,consumed:[r(3),r(6),r(8)]}]),/consumido/);
 assert.throws(()=>run([o1,{...o2,referenced:[r(1),r(3)]}]),/obsoleta/);
 assert.throws(()=>run([o1,{...o2,consumed:[r(4),r(6),r(7)]}]),/consumido/);
});
test('11B sucesor de registro compartido crea arista física, no autoridad económica',()=>{
 const two={...o2,consumed:[r(4),r(6),r(10,2)],produced:[...o2.produced.slice(0,2),state('OrderRegistry','regA',11,2)]};
 const result=run([o1,two]);assert.deepEqual(result.events[1].physicalParents,[h(10)]);assert.deepEqual(result.events[1].economicParents,[]);
});
test('11B mezcla de ámbitos, salida ajena, orden invertido y versiones regresivas se rechazan',()=>{
 assert.throws(()=>run([{...o1,projectId:'other'}]),/ámbito/);
 assert.throws(()=>run([{...o1,produced:[state('Commitment','C',99)]}]),/otra transacción/);
 assert.throws(()=>run([o2,o1]),/orden de ledger/);
 assert.throws(()=>run([o1,{...o2,consumed:[r(10),r(6),r(8)],produced:[state('Commitment','C',11)]}]),/regresiva/);
});
test('11B identidades opacas no se normalizan y el ámbito de otro proyecto es independiente',()=>{
 assert.throws(()=>run([{...o1,intentId:'O1\n'}]),/identidad opaca/);
 const s={...scope,projectId:'Other'};const reScope=x=>({...x,projectId:s.projectId});
 const result=run([reScope({...o1,produced:o1.produced.map(reScope)})],{scope:s,initialStates:initialStates.map(reScope)});assert.equal(result.events[0].intentId,'O1');
});
test('11B se rechazan alias simultáneos y altas sin identidad del ancla',()=>{
 assert.throws(()=>run([],{initialStates:[...initialStates,state('Commitment','C',99)]}),/dos estados vivos/);
 assert.throws(()=>run([],{initialIdentities:[]}),/identidad histórica/);
});

// Dos acuerdos y necesidades distintos en el Reference real, sin cambiar el motor.
function referenceFixture(){
 const g=dualGenesis();const a=structuredClone(g.agreements[0]),n=structuredClone(g.needs[0]);
 g.agreements.push({...a,agreementId:'B',funderId:'uni2',evidenceId:'AG2',needs:[{...a.needs[0],needId:'M'}]});
 g.needs.push({...n,needId:'M',beneficiaryId:'uni2',recipientId:'supplier2',authorizationAuthorityId:'auth2',valuation:{...n.valuation,evidenceId:'V2'},authorization:{...n.authorization,needId:'M',evidenceId:'U2',valuationEvidenceId:'V2'}});
 const applied=x=>{assert.equal(x.status,'Applied',x.reason);return x.state;};
 let s=applied(sp.openProject(g));
 for(const [i,aid,funder] of [['C','A','uni'],['D','B','uni2']]){
  const x=sp.readSnapshot(s),a=x.agreements.find(a=>a.agreementId===aid);
  s=applied(sp.commitFunds(s,{...dualScope,mode:'Hypothetical',expectedSnapshotId:x.snapshotId,at:0n,commitmentId:i,agreementId:aid,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,funderId:funder,refundOwnerId:'refund',amount:10n,validFrom:0n,validUntil:30n,hypothesis:{kind:'HypotheticalContribution',id:`H-${i}`,actorId:funder}}));
 }
 function prepare(cid,nid,oid){const x=sp.readSnapshot(s),c=x.commitments.find(c=>c.commitmentId===cid),a=x.agreements.find(a=>a.agreementId===c.agreementId),n=x.needs.find(n=>n.needId===nid);
  const order={...dualScope,mode:'Hypothetical',expectedSnapshotId:x.snapshotId,at:10n,validUntil:11n,orderId:oid,atomicity:'Atomic',rateVersion:x.rate.version,rateEvidenceId:x.rate.evidenceId,lines:[{commitmentId:cid,needId:nid,recipientId:n.recipientId,amount:2n,recognizedQuanta:12n,commitmentVersion:c.version,agreementVersion:a.version,agreementEvidenceId:a.evidenceId,valuationVersion:n.valuation.version,valuationEvidenceId:n.valuation.evidenceId,authorizationVersion:n.authorization.version,authorizationEvidenceId:n.authorization.evidenceId}]};
  const p=sp.prepareSettlement(s,order);assert.equal(p.status,'Prepared',p.reason);
  return {order,expectedIntentDigest:p.intentDigest,consents:p.requiredActors.map(actorId=>({kind:'HypotheticalSettlementConsent',id:`${oid}-${actorId}`,actorId,intentDigest:p.intentDigest}))};
 }
 return {s,a:prepare('C','N','O1'),b:prepare('D','M','O2'),conflict:prepare('C','N','O3')};
}
test('11B reanclar cabeza lógica de orden independiente preserva digest y consentimientos originales',()=>{
 const {s,a,b}=referenceFixture();const first=replayHypotheticalSettlement(s,a);assert.notEqual(first.snapshotId,b.order.expectedSnapshotId);
 const second=replayHypotheticalSettlement(first.state,b);assert.equal(second.receipt.intentDigest,b.expectedIntentDigest);assert.equal(second.receipt.previousSnapshotId,first.snapshotId);assert.equal(second.receipt.recognizedTotal,12n);assert.deepEqual(sp.readSnapshot(second.state).needs.map(n=>n.paid),[12n,12n]);assert.equal(second.physicalLedgerReplayed,false);
 const reverse=replayHypotheticalSettlement(replayHypotheticalSettlement(s,b).state,a);
 assert.deepEqual(sp.readSnapshot(reverse.state).needs,sp.readSnapshot(second.state).needs);
});
test('11B reanclaje no modifica versiones, importes ni reemplaza consentimientos de orden dependiente',()=>{
 const {s,a,conflict}=referenceFixture(),first=replayHypotheticalSettlement(s,a);
 assert.throws(()=>replayHypotheticalSettlement(first.state,conflict),/dual_line_binding_or_conversion/);
 assert.throws(()=>replayHypotheticalSettlement(s,{...a,expectedIntentDigest:h(42)}),/intención económica/);
 assert.throws(()=>replayHypotheticalSettlement(s,{...a,consents:[]}),/settlement_consent/);
});
