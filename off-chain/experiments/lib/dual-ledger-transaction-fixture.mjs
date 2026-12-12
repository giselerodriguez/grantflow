// Adaptación exclusivamente de laboratorio. No es lector de ledger.
import assert from 'node:assert/strict';
import {dualFixture,prepareDualVertical} from './dual-vertical-fixture.mjs';
import {decodeDualLine} from '../../coordination/dual-ledger-data.mjs';
import {projectDualLedger,prepareDualLedgerTransaction} from '../../coordination/dual-ledger-transaction.mjs';
import {ref} from './linked-settlement-fixture.mjs';
export function canonicalFixture(scripts,scenario,txWindow,slots,mesh,blake,timeAt){
 const policy=scripts.core.hash,f=dualFixture(policy,scenario,txWindow,blake);
 const historical=prepareDualVertical(f,mesh,scripts,d=>mesh.serializeData(d,'Mesh'),slots);
 const output=(s,address='70'+policy)=>({address,amount:[{unit:'lovelace',quantity:s.coin},...(s.token?[{unit:policy+s.token,quantity:1n}]:[])],datum:{type:'inline',data:s.data},referenceScript:null});
 const input=s=>({ref:s.ref,...output(s)});
 const config={policy,agreementHash:'55'.repeat(32),projectSeed:ref(100),networkId:0};
 const observed={root:input(f.root),financial:f.before.slice(0,-1).map(input),txWindow:{...txWindow},selectedFull:[...f.order.fields[1].fields[4]]};
 const receipt={predecessor:input(f.before.at(-1)),orderId:f.orderId,technicalDeposit:f.receiptDeposit,depositOwner:f.payer};
 const {snapshot:s,projection:p}=projectDualLedger(observed,config,blake);
 const cs=new Map(s.commitments.map(x=>[x.id,x])),as=new Map(s.agreements.map(x=>[x.state.identity.agreementId,x])),ns=new Map(s.needs.map(x=>[x.state.identity.obligationKey,x]));
 const lines=f.order.fields[1].fields[5].map(decodeDualLine).map(l=>({...l,commitmentRef:cs.get(l.commitmentId).ref,agreementRef:as.get(l.agreementId).ref,needRef:ns.get(l.needId).ref}));
 const proposal={contextHash:p.contextHash,rateRef:s.rate.ref,rateVersion:s.rate.version,authorizationRef:s.authorization.ref,authorizationVersion:s.authorization.version,k:p.k,lines,nominalTotal:f.total,recognizedTotal:f.recognized,mathematicalStatus:'Feasible'};
 const args={observed,config,proposal,receipt,scripts,funding:historical.input.funding,collateral:historical.input.collateral,coreReference:historical.input.referenceScript,specialistReference:historical.options.knownUtxos.find(u=>u.output.scriptHash===scripts.specialist.hash),slots};
 const plan=prepareDualLedgerTransaction(args,mesh,blake,timeAt);
 assert.deepEqual(plan.intent.order,f.order);assert.equal(plan.intent.contentHash,f.content);assert.equal(plan.intent.receiptToken,f.receiptToken);assert.deepEqual(plan.intent.financialRefs,f.financialRefs);
 assert.deepEqual(plan.expected.outputs,historical.expected.outputs);assert.deepEqual(plan.expected.signers,historical.expected.signers);assert.deepEqual(plan.expected.mint,historical.expected.mint);assert.deepEqual(plan.expected.mintRedeemer,historical.expected.mintRedeemer);assert.deepEqual(plan.expected.withdrawal,historical.expected.withdrawal);
 const sort=x=>[...x].sort((a,b)=>a.ref.txHash.localeCompare(b.ref.txHash)||a.ref.outputIndex-b.ref.outputIndex);
 assert.deepEqual(sort(plan.expected.spends),sort(historical.expected.spends));
 return {f,args,plan,historical};
}
