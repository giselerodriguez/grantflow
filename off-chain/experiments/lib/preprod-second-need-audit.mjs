import { blake2b } from '@noble/hashes/blake2b';
import { check, hex, decode, canonical, cdata } from './preprod-cofunding-audit.mjs';
const deposit = 5000000n;
const hash = (b, n) => Buffer.from(blake2b(b, { dkLen: n })).toString('hex');
const isRef = (a, r) => Array.isArray(a) && a.length === 2 && Buffer.isBuffer(a[0]) && a[0].toString('hex') === r.txHash && a[1] === BigInt(r.outputIndex);
// Selección para el escenario de dos nodos (centinela y primera necesidad).
// La comparación hexadecimal de claves de longitud fija equivale al orden binario.
function chooseInterval(firstKey, newKey) {
    check([firstKey, newKey].every(k => /^[0-9a-f]{64}$/.test(k)), 'Clave de obligación inválida');
    check(firstKey !== newKey, 'Obligación duplicada');
    return newKey < firstKey ? 'sentinel' : 'tail';
}
// Construye la transición local sin consultar la red ni el SDK.
function registryInsertion(policyId, firstKey, firstNode, newKey) {
    const interval = chooseInterval(firstKey, newKey);
    const constr = (alternative, fields) => ({ alternative, fields });
    const none = constr(1, []);
    const some = key => constr(0, [key]);
    const registryDatum = (key, next) => constr(0, [policyId, constr(0, [key, next]), deposit]);
    const lower = interval === 'sentinel' ? none : some(firstKey);
    const upper = interval === 'sentinel' ? some(firstKey) : none;
    return {
        interval,
        predecessorName: interval === 'sentinel' ? hex('REGISTRY') : firstNode,
        nextPred: registryDatum(lower, some(newKey)),
        nextNode: registryDatum(some(newKey), upper),
    };
}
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
const cborBytes = h => { const n = h.length / 2; check(Number.isInteger(n) && n < 256, 'Longitud inválida'); return (n < 24 ? (0x40 + n).toString(16) : '58' + n.toString(16).padStart(2, '0')) + h; };
const hashData = cbor => ({ cbor, hash: hash(Buffer.from(cbor, 'hex'), 32) });
function vectors(namespace, name) { const obligation = hashData('d8799f' + cborBytes(hex('GRANTFLOW/OBLIGATION/V1')) + cborBytes(namespace) + cborBytes(hex(name)) + 'ff'); return { obligation, registry: hashData('d8799f' + cborBytes(hex('GRANTFLOW/REGISTRY/V1')) + cborBytes(obligation.hash) + 'ff'), need: hashData('d8799f' + cborBytes(hex('GRANTFLOW/NEED/V1')) + cborBytes(obligation.hash) + 'ff') }; }
function audit(tx, d, params, fee, txHash) {
    const t = decode(tx), b = t.body, w = t.witness;
    check(hash(t.bodyBytes, 32) === txHash, 'Hash del cuerpo distinto');
    check([...b.keys()].every(k => [0n, 1n, 2n, 9n, 11n, 13n, 14n, 15n, 16n, 17n, 18n].includes(k)), 'Campos inesperados');
    if (b.has(15n))
        check(b.get(15n) === 0n, 'Network id distinto');
    const ins = b.get(0n);
    check(ins?.length === 2 && [d.predecessor, d.funding].every(r => ins.some(i => isRef(i, r))), 'Entradas no previstas');
    check(b.get(18n)?.length === 2 && [d.root, d.reference].every(r => b.get(18n).some(i => isRef(i, r))), 'Referencia distinta');
    check(b.get(13n)?.length === 1 && isRef(b.get(13n)[0], d.collateral), 'Colateral distinto');
    check(b.get(14n)?.length === 1 && b.get(14n)[0].toString('hex') === d.opener, 'Firmante requerido distinto');
    check(b.get(2n) === fee && fee > 0n && fee < 5000000n, 'Comisión no prevista');
    const exactAsset = (m, name) => { check(m instanceof Map && m.size === 1, 'Política inesperada'); const [p, assets] = [...m][0]; check(p.toString('hex') === d.policyId && assets instanceof Map && assets.size === 1, 'Activos inesperados'); const [n, q] = [...assets][0]; check(n.toString('hex') === name && q === 1n, 'Token inesperado'); };
    const minted = b.get(9n);
    check(minted instanceof Map && minted.size === 1, 'Mint inesperado');
    const [mp, ma] = [...minted][0];
    check(mp.toString('hex') === d.policyId && ma.size === 2 && [d.nodeName, d.needName].every(n => [...ma].some(([k, v]) => k.toString('hex') === n && v === 1n)), 'Mint distinto');
    const addr = addressBytes(d.scriptAddress), wallet = addressBytes(d.address), outs = b.get(1n);
    check(outs?.length === 4, 'Salidas inesperadas');
    for (const [i, name, amount, datum] of [[0, d.predecessorName, deposit, d.nextPred], [1, d.nodeName, deposit, d.nextNode], [2, d.needName, deposit, d.nextNeed]]) {
        const o = outs[i];
        check(o instanceof Map && o.size === 3 && o.get(0n).equals(addr), 'Dirección de estado distinta');
        const v = o.get(1n);
        check(Array.isArray(v) && v[0] === amount, 'Custodia distinta');
        exactAsset(v[1], name);
        const data = o.get(2n);
        check(data?.[0] === 1n && data[1]?.tag === 24n && canonical(decode(data[1].value.toString('hex'), true)) === canonical(cdata(datum)), 'Datum distinto');
    }
    const o = outs[3], [ca, cv] = o instanceof Map ? [o.get(0n), o.get(1n)] : o;
    check(ca.equals(wallet) && cv === BigInt(d.fundingLovelace) - 2n * deposit - fee && (o instanceof Map ? o.size === 2 : o.length === 2), 'Cambio distinto');
    const total = b.get(17n), ret = b.get(16n);
    check(total === (fee * BigInt(params.collateral_percent) + 99n) / 100n, 'Colateral total distinto');
    const [ra, rv] = ret instanceof Map ? [ret.get(0n), ret.get(1n)] : ret;
    check(ra.equals(wallet) && rv + total === 10000000n && (ret instanceof Map ? ret.size === 2 : ret.length === 2), 'Retorno colateral distinto');
    check(w.size === 1 && w.has(5n), 'Se esperaba exclusivamente redeemers, sin script inline ni firmas');
    const rs = w.get(5n);
    check(rs instanceof Map && rs.size === 2, 'Redeemers distintos');
    const spendIndex = ins.findIndex(i => isRef(i, d.predecessor));
    let mem = 0n, steps = 0n;
    const budgets = {};
    for (const [k, [data, [m, c]]] of rs) {
        const [purpose, index] = k;
        const label = purpose === 0n && index === BigInt(spendIndex) ? `SPEND:${index}` : purpose === 1n && index === 0n ? 'MINT:0' : null;
        check(label && !budgets[label] && m > 0n && c > 0n, 'Redeemer inesperado');
        check(canonical(data) === canonical(cdata(purpose === 0n ? d.spendRedeemer : d.mintRedeemer)), 'Redeemer modificado');
        budgets[label] = { mem: String(m), steps: String(c) };
        mem += m;
        steps += c;
    }
    check(mem <= BigInt(params.max_tx_ex_mem) && steps <= BigInt(params.max_tx_ex_steps) && t.bytes + 106 <= Number(params.max_tx_size), 'Presupuesto excedido');
    const refFee = 11225n * BigInt(params.min_fee_ref_script_cost_per_byte);
    const execFee = (mem * 577000n + steps * 721n + 9999999n) / 10000000n;
    const expected = BigInt(params.min_fee_b) + BigInt(params.min_fee_a) * BigInt(t.bytes + 106) + refFee + execFee;
    check(fee === expected, `Comisión distinta del cálculo: ${expected}`);
    return { bodyHex: t.bodyBytes.toString('hex'), change: String(cv), collateralTotal: String(total), exUnits: { mem: String(mem), steps: String(steps) }, budgets, unsignedBytes: t.bytes, estimatedSignedBytes: t.bytes + 106, feeBreakdown: { base: String(expected - refFee - execFee), execution: String(execFee), reference: String(refFee) } };
}
export { vectors, chooseInterval, registryInsertion, audit };
