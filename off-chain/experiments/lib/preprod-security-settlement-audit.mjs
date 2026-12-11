import assert from 'node:assert/strict';
import { blake2b } from '@noble/hashes/blake2b';
import { vectors } from './preprod-multi-settlement-audit.mjs';
import { check, hex, decode, canonical, cdata as scalarData } from './preprod-cofunding-audit.mjs';
// El auditor anterior no admite listas de Plutus Data; extender sólo la conversión.
const cdata = x => Array.isArray(x) ? x.map(cdata) : x && typeof x === 'object'
    ? { tag: 121n + BigInt(x.alternative), value: x.fields.map(cdata) } : scalarData(x);
const hash = (b, n) => Buffer.from(blake2b(b, { dkLen: n })).toString('hex');
const deposit = 5000000n, amount = 6000000n;
const con0 = fields => ({ alternative: 0, fields });
const none = { alternative: 1, fields: [] };
const some = x => con0([x]);
const flat = u => con0([u.tx_hash, u.output_index]);
const refOf = u => ({ txHash: u.tx_hash, outputIndex: u.output_index });
const hasRef = (u, r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
const fields = u => decode(u.inline_datum, true).value.map(x => Buffer.isBuffer(x) ? x.toString('hex') : x);
function addressBytes(address) { const abc = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'; const i = address.lastIndexOf('1'); check(address.slice(0, i) === 'addr_test', 'Dirección fuera de testnet'); let acc = 0, bits = 0; const bytes = []; for (const ch of address.slice(i + 1, -6)) {
    const v = abc.indexOf(ch);
    check(v >= 0, 'Bech32 inválido');
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) {
        bits -= 8;
        bytes.push((acc >> bits) & 255);
    }
} check(bits < 5 && (acc & ((1 << bits) - 1)) === 0, 'Padding inválido'); return Buffer.from(bytes); }
const isRef = (a, r) => Array.isArray(a) && a.length === 2 && Buffer.isBuffer(a[0]) && a[0].toString('hex') === r.txHash && a[1] === BigInt(r.outputIndex);
function enterprise(keyHash) { const hrp = 'addr_test', abc = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l', data = []; let acc = 0, bits = 0; for (const x of Buffer.from('60' + keyHash, 'hex')) {
    acc = (acc << 8) | x;
    bits += 8;
    while (bits >= 5) {
        bits -= 5;
        data.push((acc >>> bits) & 31);
    }
} if (bits)
    data.push((acc << (5 - bits)) & 31); let chk = 1; const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]; for (const x of [...Array.from(hrp, c => c.charCodeAt(0) >> 5), 0, ...Array.from(hrp, c => c.charCodeAt(0) & 31), ...data, 0, 0, 0, 0, 0, 0]) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ x;
    for (let i = 0; i < 5; i++)
        if ((top >>> i) & 1)
            chk ^= gen[i];
} chk ^= 1; return hrp + '1' + [...data, ...Array.from({ length: 6 }, (_, i) => (chk >>> (5 * (5 - i))) & 31)].map(x => abc[x]).join(''); }
// El escenario fija las dos líneas; no pretende implementar el motor de asignación.
function defineSettlement(before, previous, first, multi, reference, split) {
    const { address, opener, policyId, scriptAddress, agreementHash, recipient, paymentAddress } = previous.definition;
    const funder = multi.definition.funder;
    const find = (us, r) => { const u = us.find(x => hasRef(x, r)); check(u, 'UTxO requerido ausente'); return u; };
    const root = find(before.project, multi.definition.root);
    const debit = find(before.project, multi.roles.COMMITMENT_A);
    const second = find(before.project, multi.roles.COMMITMENT_B);
    const credit = find(before.project, previous.roles.NEED);
    const pred = find(before.project, first.roles.RECEIPT);
    const fund = find(before.wallet, previous.roles.change);
    const col = find(before.wallet, split.roles.collateral);
    const holder = find(before.wallet, reference.reference);
    const c = fields(debit), b = fields(second), n = fields(credit);
    check(c[0] === policyId && b[0] === policyId && n[0] === policyId && c[2] === opener && b[2] === funder && opener !== funder, 'Autoridades o política distintas');
    check(c[1] < b[1] && c[4] === b[4] && b[4] === n[2] && n[5] === recipient, 'Orden canónico o categoría incorrecta');
    check(c[5] === 20000000n && c[6] === 16000000n && c[7] === 0n && c[8] === 4000000n && b[5] === 20000000n && b[6] === 8000000n && b[7] === 0n && b[8] === 12000000n && n[3] === amount && n[4] === 0n, 'Balances previos distintos');
    check(c[9] === deposit && b[9] === deposit && n[7] === deposit, 'Depósitos distintos');
    const ada = u => BigInt(u.amount.find(x => x.unit === 'lovelace').quantity);
    check(ada(debit) === 9000000n && ada(second) === 17000000n && ada(credit) === deposit && ada(pred) === deposit, 'Custodia previa distinta');
    check(ada(fund) === 16041812n && ada(col) === 10000000n && ada(holder) === 49383980n && holder.reference_script_hash === policyId, 'Fondos o referencia distintos');
    check([fund, col].every(u => u.amount.length === 1 && !u.inline_datum && !u.data_hash && !u.reference_script_hash), 'Entrada externa no es ADA puro');
    const namespace = hex('GRANTFLOW-PREPROD'), name = 'ORDER-003';
    const allocations = [{ commitment: c, amount: 2000000n }, { commitment: b, amount: 4000000n }];
    const v = vectors(policyId, agreementHash, namespace, hex(name), allocations, n);
    const orderId = v.order.hash, receiptName = v.receipt.hash, contentHash = v.content.hash;
    check(orderId > first.definition.orderId && first.definition.orderId > multi.definition.orderId, 'Orden fuera del intervalo final');
    check(canonical(decode(pred.inline_datum, true)) === canonical(cdata(con0([policyId, con0([some(first.definition.orderId), none]), some(first.definition.contentHash), deposit]))), 'Predecesor distinto');
    check(!before.project.some(u => u.amount.some(x => x.unit === policyId + receiptName)), 'Recibo ya existe');
    check(enterprise(recipient) === paymentAddress && recipient !== opener && recipient !== funder, 'Beneficiario incorrecto');
    const terms = con0([con0([namespace, hex(name)]), flat(pred), deposit]);
    const lines = [con0([flat(debit), flat(credit), 2000000n]), con0([flat(second), flat(credit), 4000000n])];
    const batch = { alternative: 2, fields: [terms, lines] }, follow = { alternative: 3, fields: [flat(debit)] };
    const nextCommitment = con0([...c.slice(0, 6), 18000000n, 0n, 2000000n, deposit]);
    const nextSecondCommitment = con0([...b.slice(0, 6), 12000000n, 0n, 8000000n, deposit]);
    const nextNeed = con0([policyId, n[1], n[2], amount, amount, n[5], n[6], deposit]);
    const nextOrder = con0([policyId, con0([some(first.definition.orderId), some(orderId)]), some(first.definition.contentHash), deposit]);
    const receipt = con0([policyId, con0([some(orderId), none]), some(contentHash), deposit]);
    const payment = con0([hex('GRANTFLOW/PAYMENT/V1'), policyId, flat(debit), orderId, n[1]]);
    return { address, opener, funder, policyId, scriptAddress, agreementHash, namespace, name, amount: String(amount), commitmentId: c[1], secondCommitmentId: b[1], needName: previous.definition.needName, obligationKey: n[1], recipient, paymentAddress, orderId, receiptName, contentHash, vectors: v, predecessorName: first.definition.receiptName, root: refOf(root), anchor: refOf(debit), second: refOf(second), need: refOf(credit), predecessor: refOf(pred), funding: refOf(fund), fundingLovelace: String(ada(fund)), collateral: refOf(col), reference: refOf(holder), nextCommitment, nextSecondCommitment, nextNeed, nextOrder, receipt, payment, batch, follow };
}
function audit(tx, d, params, fee, txHash) {
    const t = decode(tx), b = t.body, w = t.witness;
    check(hash(t.bodyBytes, 32) === txHash, 'Hash del cuerpo distinto');
    check([...b.keys()].every(k => [0n, 1n, 2n, 9n, 11n, 13n, 14n, 15n, 16n, 17n, 18n].includes(k)), 'Campos inesperados');
    if (b.has(15n))
        check(b.get(15n) === 0n, 'Network id distinto');
    const ins = b.get(0n);
    check(ins?.length === 5 && [d.anchor, d.second, d.need, d.predecessor, d.funding].every(r => ins.some(i => isRef(i, r))), 'Entradas no previstas');
    check(b.get(18n)?.length === 2 && [d.root, d.reference].every(r => b.get(18n).some(i => isRef(i, r))), 'Referencia distinta');
    check(b.get(13n)?.length === 1 && isRef(b.get(13n)[0], d.collateral), 'Colateral distinto');
    check(b.get(14n)?.length === 2 && d.opener !== d.funder && [d.opener, d.funder].every(k => b.get(14n).some(x => x.toString('hex') === k)), 'Firmante requerido distinto');
    check(b.get(2n) === fee && fee > 0n && fee < 5000000n, 'Comisión no prevista');
    const exactAsset = (m, name) => { check(m instanceof Map && m.size === 1, 'Política inesperada'); const [p, assets] = [...m][0]; check(p.toString('hex') === d.policyId && assets instanceof Map && assets.size === 1, 'Activos inesperados'); const [n, q] = [...assets][0]; check(n.toString('hex') === name && q === 1n, 'Token inesperado'); };
    const minted = b.get(9n);
    check(minted instanceof Map && minted.size === 1, 'Mint inesperado');
    const [mp, ma] = [...minted][0];
    check(mp.toString('hex') === d.policyId && ma.size === 1 && [d.receiptName].every(n => [...ma].some(([k, v]) => k.toString('hex') === n && v === 1n)), 'Mint distinto');
    const addr = addressBytes(d.scriptAddress), wallet = addressBytes(d.address), outs = b.get(1n);
    check(outs?.length === 7, 'Salidas inesperadas');
    for (const [i, name, amount, datum] of [[0, d.commitmentId, 7000000n, d.nextCommitment], [1, d.secondCommitmentId, 13000000n, d.nextSecondCommitment], [2, d.needName, deposit, d.nextNeed], [3, d.predecessorName, deposit, d.nextOrder], [4, d.receiptName, deposit, d.receipt]]) {
        const o = outs[i];
        check(o instanceof Map && o.size === 3 && o.get(0n).equals(addr), 'Dirección de estado distinta');
        const v = o.get(1n);
        check(Array.isArray(v) && v[0] === amount, 'Custodia distinta');
        exactAsset(v[1], name);
        const data = o.get(2n);
        check(data?.[0] === 1n && data[1]?.tag === 24n && canonical(decode(data[1].value.toString('hex'), true)) === canonical(cdata(datum)), 'Datum distinto');
    }
    const pay = outs[5], pd = pay.get(2n);
    check(pay instanceof Map && pay.size === 3 && pay.get(0n).equals(addressBytes(d.paymentAddress)) && pay.get(1n) === amount && pd?.[0] === 1n && pd[1]?.tag === 24n && canonical(decode(pd[1].value.toString('hex'), true)) === canonical(cdata(d.payment)), 'Pago incorrecto');
    const o = outs[6], [ca, cv] = o instanceof Map ? [o.get(0n), o.get(1n)] : o;
    check(ca.equals(wallet) && cv === BigInt(d.fundingLovelace) - deposit - fee && (o instanceof Map ? o.size === 2 : o.length === 2), 'Cambio distinto');
    check(36000000n + BigInt(d.fundingLovelace) === 35000000n + amount + cv + fee, 'Conservación de fondos distinta');
    const total = b.get(17n), ret = b.get(16n);
    check(total === (fee * BigInt(params.collateral_percent) + 99n) / 100n, 'Colateral total distinto');
    const [ra, rv] = ret instanceof Map ? [ret.get(0n), ret.get(1n)] : ret;
    check(ra.equals(wallet) && rv + total === 10000000n && (ret instanceof Map ? ret.size === 2 : ret.length === 2), 'Retorno colateral distinto');
    check(w.size === 1 && w.has(5n), 'Se esperaba exclusivamente redeemers, sin script inline ni firmas');
    const rs = w.get(5n);
    check(rs instanceof Map && rs.size === 5, 'Redeemers distintos');
    const spendIndices = [d.anchor, d.second, d.need, d.predecessor].map(r => ins.findIndex(i => isRef(i, r)));
    const spendIndex = spendIndices[0];
    let mem = 0n, steps = 0n;
    const budgets = {};
    for (const [k, [data, [m, c]]] of rs) {
        const [purpose, index] = k;
        const label = purpose === 0n && spendIndices.includes(Number(index)) ? `SPEND:${index}` : purpose === 1n && index === 0n ? 'MINT:0' : null;
        check(label && !budgets[label] && m > 0n && c > 0n, 'Redeemer inesperado');
        check(canonical(data) === canonical(cdata(purpose === 0n && index === BigInt(spendIndex) ? d.batch : d.follow)), 'Redeemer modificado');
        budgets[label] = { mem: String(m), steps: String(c) };
        mem += m;
        steps += c;
    }
    check(mem <= BigInt(params.max_tx_ex_mem) && steps <= BigInt(params.max_tx_ex_steps) && t.bytes + 207 <= Number(params.max_tx_size), 'Presupuesto excedido');
    const refFee = 11225n * BigInt(params.min_fee_ref_script_cost_per_byte);
    const execFee = (mem * 577000n + steps * 721n + 9999999n) / 10000000n;
    const expected = BigInt(params.min_fee_b) + BigInt(params.min_fee_a) * BigInt(t.bytes + 207) + refFee + execFee;
    check(fee === expected, `Comisión distinta del cálculo: ${expected}`);
    return { bodyHex: t.bodyBytes.toString('hex'), change: String(cv), collateralTotal: String(total), exUnits: { mem: String(mem), steps: String(steps) }, budgets, unsignedBytes: t.bytes, estimatedSignedBytes: t.bytes + 207, feeBreakdown: { base: String(expected - refFee - execFee), execution: String(execFee), reference: String(refFee) } };
}
export { defineSettlement, audit };

// Comparación del contexto enviado al evaluador, no de firmas criptográficas.
// El presupuesto inicial y los datos económicos deben permanecer idénticos.
function compareAuthorizationContext(control, variant, expectedControl, expectedVariant) {
    const a = decode(control), b = decode(variant);
    const signers = t => (t.body.get(14n) ?? []).map(x => x.toString('hex')).sort();
    assert.deepEqual(signers(a), [...expectedControl].sort(), 'Firmantes de control distintos');
    assert.deepEqual(signers(b), [...expectedVariant].sort(), 'Firmantes de variante distintos');
    const economic = t => {
        const body = new Map(t.body);
        const fee = body.get(2n), total = body.get(17n), ret = body.get(16n);
        const outputs = [...body.get(1n)];
        const change = outputs.pop();
        const coin = x => x instanceof Map ? x.get(1n) : x[1];
        const address = x => x instanceof Map ? x.get(0n) : x[0];
        check(typeof fee === 'bigint' && typeof coin(change) === 'bigint', 'Cambio inválido');
        check(outputs.length===6, 'Salidas distintas');
        const normalizedChange = [address(change),coin(change)+fee];
        const normalizedCollateral = [address(ret),coin(ret)+total];
        for(const k of [2n,14n,16n,17n]) body.delete(k);
        body.set(1n,outputs);
        const witness = new Map(t.witness);
        witness.delete(0n); // únicamente testigos de tamaño provisional del SDK
        return {body,witness,normalizedChange,normalizedCollateral};
    };
    assert.deepEqual(economic(a),economic(b),'Contexto económico o redeemers distintos');
    return true;
}
export { compareAuthorizationContext };
