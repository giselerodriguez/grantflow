import test from 'node:test';
import assert from 'node:assert/strict';
import {cases,evaluate,renderVectors} from '../dual-settlement-vectors.mjs';
for(const c of cases())test(`vector F2B ${c.name}`,()=>{
  const r=evaluate(c);
  assert.equal(r!==null,c.accepted);
  if(r!==null){
    assert.equal(r.receiptDraft.nominalTotal,c.nominal);
    assert.equal(r.receiptDraft.recognizedTotal,c.recognized);
    const sum=(xs,f)=>xs.reduce((t,x)=>t+f(x),0n);
    assert.equal(sum(r.payments,x=>x.lovelace),c.nominal);
    assert.equal(sum(r.commitments,x=>x.debitedLovelace),c.nominal);
    assert.equal(sum(r.agreements,x=>x.recognized),c.recognized);
    assert.equal(sum(r.needs,x=>x.recognized),c.recognized);
    for(const x of r.commitments){const before=c.s.commitments.find(z=>z.id===x.state.id);assert.equal(x.state.balance,before.balance-x.debitedLovelace);assert.equal(x.state.technicalDeposit,before.technicalDeposit);}
    for(const x of r.needs){const before=c.s.needs.find(z=>z.state.identity.obligationKey===x.state.identity.obligationKey);assert.equal(x.state.paid,before.state.paid+x.recognized);assert.equal(x.authorizationResidualAfter,before.authorizedResidual-x.recognized);}
  }
});
test('generador determinista; 46 vectores comunes, 15 casos propios y 46 proyecciones de estados por variante y 10 rechazos propios y un caso cruzado C5C y 60 vectores C5D',()=>{
  const a=renderVectors(),b=renderVectors();assert.equal(a,b);
  assert.equal((a.match(/^test vector_/gm)??[]).length,46);
  assert.equal((a.match(/^test lean_vector_/gm)??[]).length,46);
  assert.equal((a.match(/^test once_vector_/gm)??[]).length,46);
  assert.equal((a.match(/^test grouped_vector_/gm)??[]).length,46);
  assert.equal((a.match(/^test fused_vector_/gm)??[]).length,57);
  assert.equal((a.match(/^test resolved_vector_/gm)??[]).length,60);
  assert.equal((a.match(/^test /gm)??[]).length,316);
  assert.equal(new Set([...a.matchAll(/^test (\w+)/gm)].map(x=>x[1])).size,316);
});
