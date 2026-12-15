import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {prefixFixture,verifyObservedPrefix} from '../experiments/lib/core11a-prefix.mjs';
import {decodeOwnedRoot,decodeOwnedFinancial} from '../coordination/dual-owned-data.mjs';
// Test-only deterministic hash, not Cardano cryptographic evidence.
const h=b=>createHash('sha256').update(b).digest('hex');
const scripts=Object.fromEntries(['policy','custody','issuance','capital'].map((k,j)=>[k,{hash:String(j+1).repeat(56)}]));
const out=(o,j,n)=>({...o,ref:{txHash:j.toString(16).padStart(64,'0'),outputIndex:n}});
function scenario(){
 const f=prefixFixture(scripts,1000000n,h),g=f.genesis(),go=g.outputs.map((o,n)=>out(o,1,n));
 const a=f.issue('agreement',go[0],go[1]),n=f.issue('need',go[0],go[2]),ao=a.outputs.map((o,n)=>out(o,2,n));
 const c=f.create(go[0],ao[2]),co=c.outputs.map((o,n)=>out(o,4,n)),e=f.expand(co[0],ao[2],co[1]),eo=e.outputs.map((o,n)=>out(o,5,n));
 // Mocked change only to exercise observation adapter. No CBOR or SDK.
 const fee=1000000n,change=(i,j,n)=>out({address:'60'+i.payer,amount:[{unit:'lovelace',quantity:499000000n}]},j,n);
 co.push(change(c,4,co.length));eo.push(change(e,5,eo.length));return {f,g,go,a,n,c,co,e,eo,fee};
}
test('11A fixture binds prefix economic amounts and maps logical time explicitly',()=>{
 const {g,a,n,c,e}=scenario(),{root}=decodeOwnedRoot(g.outputs[0].datum.data);
 assert.deepEqual([root.currency,root.Q,root.p,root.q,root.liveCommitments],['415253',10n,3n,5n,0n]);
 assert.equal(decodeOwnedFinancial(a.outputs[2].datum.data).financial.agreement.state.budget.totalLimit,100n);
 assert.equal(decodeOwnedFinancial(n.outputs[2].datum.data).financial.need.state.identity.mode,'PARTIAL_ALLOWED');
 assert.deepEqual([g,a,n,c,e].map(x=>x.slotsOffset),[0,0,0,0,1]);
 assert.equal(c.outputs[1].amount[0].quantity,5000010n);assert.equal(e.outputs[0].amount[0].quantity,5000020n);
 assert.equal(c.outputs[1].amount[1].unit,e.outputs[0].amount[1].unit);assert.equal(e.mint,null);assert.equal(e.signers.length,2);
});
test('11A observation adapter checks linked predecessor and per-owner funding',()=>{
 const {f,go,co,eo,c,e,fee}=scenario();const r=verifyObservedPrefix(f,go[0],co,eo,c,e,[fee,fee]);assert.equal(r.capital,20n);assert.equal(r.checkpoints,3);assert.equal(r.ledgerAuthenticated,false);
});
test('11A observation adapter rejects false balance or wrong refund and missing payer change',()=>{
 const {f,go,co,eo,c,e,fee}=scenario();
 for(const modify of [x=>x[0].datum.data.fields[10]=19n,x=>x[0].datum.data.fields[4]='ff'.repeat(28),x=>x.pop()]){
  const x=structuredClone(eo);modify(x);assert.throws(()=>verifyObservedPrefix(f,go[0],co,x,c,e,[fee,fee]));
 }
});
