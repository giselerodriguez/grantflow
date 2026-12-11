import { blake2b } from '@noble/hashes/blake2b';
const check = (ok, msg) => { if (!ok)
    throw new Error(msg); };
const hash = (b, n) => Buffer.from(blake2b(b, { dkLen: n })).toString('hex');
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const deposit = 5000000n;
const principal = 20000000n;
function decode(hex, dataOnly = false) {
    check(typeof hex === 'string' && /^(?:[0-9a-f]{2})+$/i.test(hex), 'CBOR inválido');
    const b = Buffer.from(hex, 'hex');
    let p = 0;
    function take(n) { check(Number.isSafeInteger(n) && n >= 0 && p + n <= b.length, 'CBOR truncado'); const q = b.subarray(p, p + n); p += n; return q; }
    function item() {
        const h = take(1)[0], m = h >> 5, a = h & 31;
        let n;
        if (a < 24)
            n = BigInt(a);
        else if (a <= 27) {
            n = 0n;
            for (const x of take(1 << (a - 24)))
                n = n * 256n + BigInt(x);
        }
        else if (a === 31)
            n = null;
        else
            throw new Error('CBOR adicional no permitido');
        if (m === 0 || m === 1) {
            check(n !== null, 'Entero indefinido');
            return m === 0 ? n : -1n - n;
        }
        if (m === 2 || m === 3) {
            check(n !== null, 'Cadena indefinida no prevista');
            const q = take(Number(n));
            return m === 2 ? q : q.toString('utf8');
        }
        if (m === 4 || m === 5) {
            const v = m === 4 ? [] : new Map();
            let i = 0;
            while (n === null ? b[p] !== 255 : BigInt(i) < n) {
                check(i < 10000, 'CBOR demasiado extenso');
                const k = item();
                if (m === 4)
                    v.push(k);
                else {
                    check(!v.has(k), 'Clave CBOR duplicada');
                    v.set(k, item());
                }
                i++;
            }
            if (n === null)
                take(1);
            return v;
        }
        if (m === 6) {
            const v = item();
            return n === 258n ? v : { tag: n, value: v };
        }
        if (m === 7 && a === 20)
            return false;
        if (m === 7 && a === 21)
            return true;
        if (m === 7 && a === 22)
            return null;
        throw new Error('CBOR no previsto');
    }
    if (dataOnly) {
        const data = item();
        check(p === b.length, 'Datum con bytes sobrantes');
        return data;
    }
    check(take(1)[0] === 0x84, 'Se esperaba transacción de cuatro campos');
    const start = p, body = item(), bodyBytes = b.subarray(start, p), witness = item(), valid = item(), aux = item();
    check(p === b.length && body instanceof Map && witness instanceof Map && valid === true && aux === null, 'Envoltorio no previsto');
    return { body, bodyBytes, witness, bytes: b.length };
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
const isRef = (a, r) => Array.isArray(a) && a.length === 2 && Buffer.isBuffer(a[0]) && a[0].toString('hex') === r.txHash && a[1] === BigInt(r.outputIndex);
const cdata = x => typeof x === 'bigint' || typeof x === 'number' ? BigInt(x) : typeof x === 'string' ? Buffer.from(x, 'hex') : { tag: 121n + BigInt(x.alternative), value: x.fields.map(cdata) };
const canonical = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v);
function vector(r) { check(/^[0-9a-f]{64}$/.test(r.txHash) && r.outputIndex === 0, 'Referencia raíz no prevista'); const cbor = 'd8799f57' + hex('GRANTFLOW/COMMITMENT/V1') + 'd8799f5820' + r.txHash + '00ffff'; return { cbor, hash: hash(Buffer.from(cbor, 'hex'), 32) }; }
function audit(tx, d, params, fee, txHash) {
    const t = decode(tx), b = t.body, w = t.witness;
    check(hash(t.bodyBytes, 32) === txHash, 'Hash del cuerpo distinto');
    check([...b.keys()].every(k => [0n, 1n, 2n, 9n, 11n, 13n, 14n, 15n, 16n, 17n, 18n].includes(k)), 'Campos inesperados');
    if (b.has(15n))
        check(b.get(15n) === 0n, 'Network id distinto');
    const ins = b.get(0n);
    check(ins?.length === 2 && [d.root, d.funding].every(r => ins.some(i => isRef(i, r))), 'Entradas no previstas');
    check(b.get(18n)?.length === 1 && isRef(b.get(18n)[0], d.reference), 'Referencia distinta');
    check(b.get(13n)?.length === 1 && isRef(b.get(13n)[0], d.collateral), 'Colateral distinto');
    const signers = b.get(14n);
    check(d.opener !== d.funder && signers?.length === 2 && [d.opener, d.funder].every(k => signers.some(v => v.toString('hex') === k)), 'Firmantes requeridos distintos');
    check(b.get(2n) === fee && fee > 0n && fee < 5000000n, 'Comisión no prevista');
    const exactAsset = (m, name) => { check(m instanceof Map && m.size === 1, 'Política inesperada'); const [p, assets] = [...m][0]; check(p.toString('hex') === d.policyId && assets instanceof Map && assets.size === 1, 'Activos inesperados'); const [n, q] = [...assets][0]; check(n.toString('hex') === name && q === 1n, 'Token inesperado'); };
    exactAsset(b.get(9n), d.commitmentId);
    const addr = addressBytes(d.scriptAddress), wallet = addressBytes(d.address), outs = b.get(1n);
    check(outs?.length === 3, 'Salidas inesperadas');
    for (const [i, name, amount, datum] of [[0, hex('PROJECT'), deposit, d.nextRoot], [1, d.commitmentId, principal + deposit, d.commitment]]) {
        const o = outs[i];
        check(o instanceof Map && o.size === 3 && o.get(0n).equals(addr), 'Dirección de estado distinta');
        const v = o.get(1n);
        check(Array.isArray(v) && v[0] === amount, 'Custodia distinta');
        exactAsset(v[1], name);
        const data = o.get(2n);
        check(data?.[0] === 1n && data[1]?.tag === 24n && canonical(decode(data[1].value.toString('hex'), true)) === canonical(cdata(datum)), 'Datum distinto');
    }
    const o = outs[2], [ca, cv] = o instanceof Map ? [o.get(0n), o.get(1n)] : o;
    check(ca.equals(wallet) && cv === BigInt(d.fundingLovelace) - principal - deposit - fee && (o instanceof Map ? o.size === 2 : o.length === 2), 'Cambio distinto');
    const total = b.get(17n), ret = b.get(16n);
    check(total === (fee * BigInt(params.collateral_percent) + 99n) / 100n, 'Colateral total distinto');
    const [ra, rv] = ret instanceof Map ? [ret.get(0n), ret.get(1n)] : ret;
    check(ra.equals(wallet) && rv + total === 10000000n && (ret instanceof Map ? ret.size === 2 : ret.length === 2), 'Retorno colateral distinto');
    check(w.size === 1 && w.has(5n), 'Se esperaba exclusivamente redeemers, sin script inline ni firmas');
    const rs = w.get(5n);
    check(rs instanceof Map && rs.size === 2, 'Redeemers distintos');
    const spendIndex = ins.findIndex(i => isRef(i, d.root));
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
    check(mem <= BigInt(params.max_tx_ex_mem) && steps <= BigInt(params.max_tx_ex_steps) && t.bytes + 207 <= Number(params.max_tx_size), 'Presupuesto excedido');
    check(String(params.price_mem) === '0.0577' && String(params.price_step) === '0.0000721', 'Precios de ejecución distintos');
    const refFee = 11225n * BigInt(params.min_fee_ref_script_cost_per_byte);
    const execFee = (mem * 577000n + steps * 721n + 9999999n) / 10000000n;
    const expected = BigInt(params.min_fee_b) + BigInt(params.min_fee_a) * BigInt(t.bytes + 207) + refFee + execFee;
    check(fee === expected, `Comisión distinta del cálculo: ${expected}`);
    return { bodyHex: t.bodyBytes.toString('hex'), change: String(cv), collateralTotal: String(total), exUnits: { mem: String(mem), steps: String(steps) }, budgets, unsignedBytes: t.bytes, estimatedSignedBytes: t.bytes + 207, feeBreakdown: { base: String(expected - refFee - execFee), execution: String(execFee), reference: String(refFee) } };
}
export { check, hex, decode, canonical, cdata, vector, audit };
