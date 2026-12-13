// Adaptación exclusivamente de laboratorio. No es lector de ledger.
import assert from 'node:assert/strict';
import {ownedFixture} from './dual-owned-fixture.mjs';
import {decodeDualLine} from '../../coordination/dual-ledger-data.mjs';
import {projectSplitSettlementLedger,prepareSplitSettlementTransaction} from '../../coordination/dual-split-transaction-probe.mjs';
import {ref} from './linked-settlement-fixture.mjs';
export function splitCanonicalFixture(scripts,scenario,txWindow,slots,mesh,blake,timeAt,maxFee,holderCoins=null){
 const policy=scripts.policy.hash,custody=scripts.custody.hash,{f,old,owners}=ownedFixture(policy,scenario,txWindow,blake);
 const output=(s,address='70'+custody)=>({address,amount:[{unit:'lovelace',quantity:s.coin},...(s.token?[{unit:policy+s.token,quantity:1n}]:[])],datum:{type:'inline',data:s.data},referenceScript:null});
 const input=s=>({ref:s.ref,...output(s)});
 const config={policy,custody,agreementHash:'55'.repeat(32),projectSeed:ref(100),networkId:0};
 const observed={root:input(f.root),financial:f.before.slice(0,-1).map(input),txWindow:{...txWindow},selectedFull:[...old.order.fields[1].fields[4]]};
 const receipt={predecessor:input(f.before.at(-1)),orderId:f.orderId,technicalDeposit:f.receiptDeposit,depositOwner:f.payer};
 const {snapshot:s,projection:p}=projectSplitSettlementLedger(observed,config,blake);
 const cs=new Map(s.commitments.map(x=>[x.id,x])),as=new Map(s.agreements.map(x=>[x.state.identity.agreementId,x])),ns=new Map(s.needs.map(x=>[x.state.identity.obligationKey,x]));
 const lines=old.order.fields[1].fields[5].map(decodeDualLine).map(l=>({...l,commitmentRef:cs.get(l.commitmentId).ref,agreementRef:as.get(l.agreementId).ref,needRef:ns.get(l.needId).ref}));
 const proposal={contextHash:p.contextHash,rateRef:s.rate.ref,rateVersion:s.rate.version,authorizationRef:s.authorization.ref,authorizationVersion:s.authorization.version,k:p.k,lines,nominalTotal:f.total,recognizedTotal:f.recognized,mathematicalStatus:'Feasible'};
 const wallet=mesh.serializeAddressObj(mesh.pubKeyAddress(f.payer),0);
 const utxo=(n,coin)=>({input:ref(n),output:{address:wallet,amount:[{unit:'lovelace',quantity:String(coin)}]}});
 const holder=(n,s)=>{const coin=holderCoins===null?100000000n:BigInt(holderCoins[s.hash]);assert.ok(coin>0n);const u=utxo(n,coin);u.output.scriptHash=s.hash;u.output.scriptRef=mesh.resolveScriptRef(s.script);return u;};
 const args={observed,config,proposal,receipt,scripts,funding:utxo(80,500000000n),collateral:utxo(81,100000000n),policyReference:holder(82,scripts.policy),custodyReference:holder(84,scripts.custody),specialistReference:holder(83,scripts.settlement),slots,maxFee};
 const plan=prepareSplitSettlementTransaction(args,mesh,blake,timeAt);
 assert.deepEqual(plan.intent.order,f.order);assert.equal(plan.intent.contentHash,f.content);assert.equal(plan.intent.receiptToken,f.receiptToken);assert.deepEqual(plan.intent.financialRefs,f.financialRefs);
 assert.equal(plan.intent.nominalTotal,f.total);assert.equal(plan.intent.recognizedTotal,f.recognized);
 assert.deepEqual(plan.intent.requiredSigners,f.signers);
 // Independently compare expected economic states and payments from historical fixture, at C.
 const expected=[...f.after.map(s=>({address:'70'+custody,amount:[{unit:'lovelace',quantity:s.coin},{unit:policy+s.token,quantity:1n}],datum:{type:'inline',data:s.data}})),...f.payments.map(p=>({address:'60'+p.recipient,amount:[{unit:'lovelace',quantity:p.lovelace}],datum:{type:'inline',data:p.data}}))];
 assert.deepEqual(plan.intent.outputs,expected.map(o=>({...o,referenceScript:null})));
 return {f,args,plan,owners};
}
