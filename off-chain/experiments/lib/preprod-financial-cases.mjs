import assert from 'node:assert/strict';
import { decode } from './preprod-cofunding-audit.mjs';
import { vectors } from './preprod-multi-settlement-audit.mjs';

const con = fields => ({ alternative: 0, fields });
const some = x => con([x]);
const none = { alternative: 1, fields: [] };
const data = x => Array.isArray(x) ? x.map(data) : typeof x === 'bigint' || typeof x === 'number' ? BigInt(x) : typeof x === 'string' ? Buffer.from(x, 'hex') : { tag: 121n + BigInt(x.alternative), value: x.fields.map(data) };
export const labels = ['positive','excess_commitment','excess_need','wrong_payment','repeated_order','positive_repeat'];

// Solo escenarios de evaluación sobre el fixture de prueba P8-B.
export function financialCase(baseline, label) {
    assert.ok(labels.includes(label));
    const d = structuredClone(baseline);
    let a = 2000000n, b = 4000000n;
    if (label === 'excess_commitment') { a = 5000000n; b = 1000000n; }
    if (label === 'excess_need') b = 5000000n;
    const total = a+b;
    const payment = label === 'wrong_payment' ? total-1000000n : total;
    if (label === 'repeated_order') d.name = 'ORDER-001';
    const name = Buffer.from(d.name).toString('hex');
    const ac = d.nextCommitment.fields, bc = d.nextSecondCommitment.fields, n = d.nextNeed.fields;
    const v = vectors(d.policyId,d.agreementHash,d.namespace,name,[{commitment:ac,amount:a},{commitment:bc,amount:b}],n);
    d.vectors=v; d.orderId=v.order.hash; d.receiptName=v.receipt.hash; d.contentHash=v.content.hash;
    ac[6]=16000000n+a; ac[8]=4000000n-a;
    bc[6]=8000000n+b; bc[8]=12000000n-b;
    n[4]=total;
    d.batch.fields[0].fields[0].fields[1]=name;
    d.batch.fields[1][0].fields[2]=a;
    d.batch.fields[1][1].fields[2]=b;
    d.nextOrder.fields[1].fields[1]=some(d.orderId);
    d.receipt=con([d.policyId,con([some(d.orderId),none]),some(d.contentHash),5000000n]);
    d.payment.fields[3]=d.orderId;
    d.amount=String(total);
    return {definition:d, a, b, total, payment, outputs:[[d.commitmentId,9000000n-a,d.nextCommitment],[d.secondCommitmentId,17000000n-b,d.nextSecondCommitment],[d.needName,5000000n,d.nextNeed],[d.predecessorName,5000000n,d.nextOrder],[d.receiptName,5000000n,d.receipt]]};
}

// Comprueba el CBOR realmente entregado al evaluador, no solo la intención.
export function verifyFinancialContext(control, candidate, scenario) {
    const c=decode(control), t=decode(candidate), d=scenario.definition;
    for (const k of c.body.keys()) {
        if (![1n,2n,9n,11n,16n,17n].includes(k)) assert.deepEqual(t.body.get(k),c.body.get(k),`Campo ${k} distinto`);
    }
    assert.deepEqual([...t.body.keys()].sort(),[...c.body.keys()].sort());
    const out=t.body.get(1n), prior=c.body.get(1n);
    assert.equal(out.length,7);
    const datum=o=>decode(o.get(2n)[1].value.toString('hex'),true);
    const asset=(name,value)=>[value,new Map([[Buffer.from(d.policyId,'hex'),new Map([[Buffer.from(name,'hex'),1n]])]])];
    for (const [i,[name,value,dt]] of scenario.outputs.entries()) {
        assert.equal(out[i].size,3);
        assert.deepEqual(out[i].get(0n),prior[i].get(0n));
        assert.deepEqual(out[i].get(1n),asset(name,value));
        assert.deepEqual(datum(out[i]),data(dt));
    }
    assert.equal(out[5].size,3);
    assert.deepEqual(out[5].get(0n),prior[5].get(0n));
    assert.equal(out[5].get(1n),scenario.payment);
    assert.deepEqual(datum(out[5]),data(d.payment));
    assert.deepEqual(t.body.get(9n),new Map([[Buffer.from(d.policyId,'hex'),new Map([[Buffer.from(d.receiptName,'hex'),1n]])]]));
    const value=o=>o instanceof Map?o.get(1n):o[1];
    const address=o=>o instanceof Map?o.get(0n):o[0];
    assert.equal(out[6] instanceof Map ? out[6].size : out[6].length,2);
    assert.deepEqual(address(out[6]),address(prior[6]));
    assert.equal(scenario.outputs.reduce((s,x)=>s+x[1],0n)+scenario.payment+value(out[6])+t.body.get(2n),52041812n);
    assert.equal(t.body.get(17n),(t.body.get(2n)*150n+99n)/100n);
    assert.deepEqual(address(t.body.get(16n)),address(c.body.get(16n)));
    assert.equal(value(t.body.get(16n))+t.body.get(17n),10000000n);
    assert.deepEqual([...t.witness.keys()],[5n]);
    const rs=t.witness.get(5n), prev=c.witness.get(5n);
    assert.equal(rs.size,5);
    for (const [k,[dt,budget]] of rs) {
        const old=[...prev].find(([p])=>p[0]===k[0]&&p[1]===k[1]);
        assert.ok(old); assert.deepEqual(budget,old[1][1]);
        assert.deepEqual(dt,data(k[0]===0n&&k[1]===2n?d.batch:d.follow));
    }
    return true;
}
