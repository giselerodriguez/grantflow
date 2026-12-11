import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blake2b } from '@noble/hashes/blake2b';
import { defineSettlement, audit, compareAuthorizationContext } from '../lib/preprod-security-settlement-audit.mjs';
const f = JSON.parse(readFileSync(new URL('./preprod-security-settlement-audit.fixture.json', import.meta.url)));
const define = (x = f) => defineSettlement(x.before, x.previous, x.first, x.multi, x.reference, x.split);
const d = define();
const params = { max_tx_ex_mem: 17500000, max_tx_ex_steps: 10000000000, max_tx_size: 16384, min_fee_a: 44, min_fee_b: 155381, collateral_percent: 150, min_fee_ref_script_cost_per_byte: 15 };
const B = x => Buffer.from(x, 'hex');
const concat = xs => Buffer.concat(xs);
// Codificador mínimo e independiente para construir únicamente fixtures sintéticos.
function head(m, n) { n = BigInt(n); if (n < 24n)
    return Buffer.from([m * 32 + Number(n)]); const sizes = [[24, 1, 255n], [25, 2, 65535n], [26, 4, 4294967295n], [27, 8, 18446744073709551615n]]; for (const [a, len, max] of sizes) {
    if (n <= max) {
        const buf = Buffer.alloc(len + 1);
        buf[0] = m * 32 + a;
        for (let i = len; i > 0; i--) {
            buf[i] = Number(n & 255n);
            n >>= 8n;
        }
        return buf;
    }
} throw Error('entero fuera de rango'); }
function enc(x) { if (x === null)
    return B('f6'); if (x === true)
    return B('f5'); if (typeof x === 'bigint' || typeof x === 'number')
    return head(0, x); if (Buffer.isBuffer(x))
    return concat([head(2, x.length), x]); if (Array.isArray(x))
    return concat([head(4, x.length), ...x.map(enc)]); if (x instanceof Map)
    return concat([head(5, x.size), ...[...x].flatMap(([k, v]) => [enc(k), enc(v)])]); if (x.tag !== undefined)
    return concat([head(6, x.tag), enc(x.value)]); throw Error('tipo no previsto'); }
const data = x => Array.isArray(x) ? x.map(data) : typeof x === 'string' ? B(x) : typeof x === 'object' ? { tag: 121 + x.alternative, value: x.fields.map(data) } : x;
const ref = r => [B(r.txHash), r.outputIndex];
const map = (...pairs) => new Map(pairs);
const pol = B(d.policyId), script = B('70' + d.policyId), wallet = B('00' + d.opener + '94d0efd103c3a0bea39bd749ce5079fd3a62b949c1139a44b8317657');
const datum = x => [1, { tag: 24, value: enc(data(x)) }];
const state = (name, ada, x) => map([0, script], [1, [ada, map([pol, map([B(name), 1])])]], [2, datum(x)]);
function candidate(change) {
    const ins = [d.anchor, d.second, d.need, d.predecessor, d.funding].map(ref).sort((a, b) => Buffer.compare(a[0], b[0]) || a[1] - b[1]);
    const rs = map(...[d.anchor, d.second, d.need, d.predecessor].map(r => [[0, ins.findIndex(x => x[0].equals(B(r.txHash)) && x[1] === r.outputIndex)], [data(r === d.anchor ? d.batch : d.follow), [100000, 10000000]]]), [[1, 0], [data(d.follow), [100000, 10000000]]]);
    let fee = 500000n, body, witness = map([5, rs]);
    for (let i = 0; i < 10; i++) {
        const total = (fee * 150n + 99n) / 100n;
        body = map([0, ins], [1, [state(d.commitmentId, 7000000, d.nextCommitment), state(d.secondCommitmentId, 13000000, d.nextSecondCommitment), state(d.needName, 5000000, d.nextNeed), state(d.predecessorName, 5000000, d.nextOrder), state(d.receiptName, 5000000, d.receipt), map([0, B('60' + d.recipient)], [1, 6000000], [2, datum(d.payment)]), [wallet, 16041812n - 5000000n - fee]]], [2, fee], [9, map([pol, map([B(d.receiptName), 1])])], [11, Buffer.alloc(32)], [13, [ref(d.collateral)]], [14, [B(d.opener), B(d.funder)]], [16, [wallet, 10000000n - total]], [17, total], [18, [ref(d.root), ref(d.reference)]]);
        if (change)
            change(body, witness);
        const tx = enc([body, witness, true, null]);
        const calculated = 155381n + 44n * BigInt(tx.length + 207) + 168375n + 32455n; // 500000*0.0577 + 50000000*0.0000721
        if (calculated === fee)
            return { tx: tx.toString('hex'), fee, hash: Buffer.from(blake2b(enc(body), { dkLen: 32 })).toString('hex') };
        fee = calculated;
    }
    throw Error('fee no converge');
}
const verify = x => audit(x.tx, d, params, x.fee, x.hash);
test('Identidad ORDER-003, nuevo recibo y orden canónico', () => {
    assert.equal(d.orderId, 'fd54a70e77f66ee41fb78afaff6e25d0a466ac53131722bb636e72dc4d243f55');
    assert.ok(d.orderId > f.first.definition.orderId && d.commitmentId < d.secondCommitmentId);
    assert.equal(d.predecessorName, f.first.definition.receiptName);
});
test('Transiciones financieras y contenido histórico', () => {
    assert.equal(d.nextCommitment.fields[8], 2000000n);
    assert.equal(d.nextSecondCommitment.fields[8], 8000000n);
    assert.equal(d.nextNeed.fields[4], 6000000n);
    assert.equal(d.nextOrder.fields[2].fields[0], f.first.definition.contentHash);
    assert.equal(d.receipt.fields[1].fields[1].alternative, 1);
});
test('Rechaza autoridad duplicada', () => { const x = structuredClone(f); x.multi.definition.funder = d.opener; assert.throws(() => define(x)); });
test('Rechaza referencia ausente', () => { const x = structuredClone(f); x.before.wallet = x.before.wallet.filter(u => !u.reference_script_hash); assert.throws(() => define(x)); });
test('Audita candidato sintético de cinco redeemers', () => { const a = verify(candidate()); assert.equal(Object.keys(a.budgets).length, 5); });
test('Rechaza firmante faltante', () => assert.throws(() => verify(candidate(b => b.set(14, [B(d.opener)])))));
test('Rechaza pago incorrecto', () => assert.throws(() => verify(candidate(b => b.get(1)[5].set(1, 5000000)))));
test('Rechaza cambio de sucesor', () => assert.throws(() => verify(candidate(b => b.get(1)[4].set(2, datum(d.nextOrder))))));

test('Compara variante de autorización sin cambiar el contexto económico',()=>{
    const a=candidate(), b=candidate(body=>body.set(14,[B(d.funder)]));
    assert.ok(compareAuthorizationContext(a.tx,b.tx,[d.opener,d.funder],[d.funder]));
});
test('Detecta firmante adicional en variante',()=>{
    const a=candidate();
    assert.throws(()=>compareAuthorizationContext(a.tx,a.tx,[d.opener,d.funder],[d.funder]));
});
test('Detecta modificación económica en variante',()=>{
    const a=candidate(), b=candidate(body=>{body.set(14,[B(d.funder)]);body.get(1)[5].set(1,5000000);});
    assert.throws(()=>compareAuthorizationContext(a.tx,b.tx,[d.opener,d.funder],[d.funder]));
});
