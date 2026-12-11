import { createHash } from 'node:crypto';
import { blake2b } from '@noble/hashes/blake2b';
import { check, hex, decode, canonical, cdata, vector } from './preprod-cofunding-audit.mjs';
import { addressBytes, coin } from './preprod-saturation-funding-audit.mjs';
const hash = (b,n) => Buffer.from(blake2b(b,{dkLen:n})).toString('hex');
const deposit = 5000000n;
const con = (alternative,...fields) => ({alternative,fields});
const refOf = u => ({txHash:u.tx_hash,outputIndex:u.output_index});
const hasRef = (u,r) => u.tx_hash===r.txHash && u.output_index===r.outputIndex;
// Construcción pura de términos; el snapshot debe corresponder a un estado conciliado.
function defineCommitment(state, opening, publication, funding, role, counter) {
    check(['C','D','E','F','G'].includes(role) && counter===2+['C','D','E','F','G'].indexOf(role),'Orden experimental inválido');
    const {opener,address:openerAddress,policyId,scriptAddress,agreementHash}=opening.definition;
    const f=funding.definition.funders.find(f=>f.role===role);
    check(f && f.keyHash!==opener && addressBytes(f.address).subarray(1,29).toString('hex')===f.keyHash,'Autoridad inválida');
    check(addressBytes(openerAddress).subarray(1,29).toString('hex')===opener,'Opener inválido');
    const roots=state.project.filter(u=>u.amount.some(a=>a.unit===policyId+hex('PROJECT')));
    check(roots.length===1,'Raíz ausente o duplicada');
    const r=roots[0], expectedRoot=con(0,1,agreementHash,con(0),counter,deposit);
    check(r.address===scriptAddress && r.amount.length===2 && r.amount.some(a=>a.unit==='lovelace'&&a.quantity==='5000000') && r.amount.some(a=>a.unit===policyId+hex('PROJECT')&&a.quantity==='1') && canonical(decode(r.inline_datum,true))===canonical(cdata(expectedRoot)),'Raíz inválida');
    const fund=state[role].find(u=>hasRef(u,funding.roles[role+'_operating']));
    const col=state[role].find(u=>hasRef(u,funding.roles[role+'_collateral']));
    const holder=state.wallet.find(u=>hasRef(u,publication.reference));
    check(fund && col && fund.address===f.address && col.address===f.address && coin(fund)===100000000n && coin(col)===10000000n,'Fondeo distinto');
    check(holder && holder.address===openerAddress && holder.reference_script_hash===policyId && holder.amount.length===1 && holder.amount[0].unit==='lovelace' && holder.amount[0].quantity==='49383980','Referencia distinta');
    const v=vector(refOf(r)), name=v.hash, principal=40000000n, category=hex('EQUIPMENT');
    const commitmentAgreement=createHash('sha256').update(`GRANTFLOW/PREPROD/COMMITMENT/${role}/001`).digest('hex');
    check(!state.project.some(u=>u.amount.some(a=>a.unit===policyId+name)),'Compromiso duplicado');
    return {role,counter,address:f.address,openerAddress,opener,funder:f.keyHash,policyId,scriptAddress,agreementHash,commitmentAgreement,category,principal:String(principal),deposit:String(deposit),root:refOf(r),funding:refOf(fund),fundingLovelace:String(coin(fund)),collateral:refOf(col),reference:refOf(holder),vector:v,commitmentId:name,nextRoot:con(0,1,agreementHash,con(0),counter+1,deposit),commitment:con(0,policyId,name,f.keyHash,commitmentAgreement,category,principal,0,0,principal,deposit),spendRedeemer:con(0),mintRedeemer:con(1,con(0,f.keyHash,commitmentAgreement,category,principal,deposit))};
}
// Sólo los campos numéricos conocidos se restauran desde evidencia JSON.
function restoreDefinition(d) {
    const x=structuredClone(d);
    for(const [o,indices] of [[x.nextRoot,[0,3,4]],[x.commitment,[5,6,7,8,9]],[x.mintRedeemer.fields[0],[3,4]]]) {
        for(const i of indices) {check(/^\d+$/.test(String(o.fields[i])),'Entero inválido');o.fields[i]=BigInt(o.fields[i]);}
    }
    return x;
}
const isRef = (a, r) => Array.isArray(a) && a.length === 2 && Buffer.isBuffer(a[0]) && a[0].toString('hex') === r.txHash && a[1] === BigInt(r.outputIndex);
function auditCommitment(tx, d, params, fee, txHash) {
    const principal = BigInt(d.principal);
    check(principal === 40000000n || principal === 20000000n, "Capital fuera del alcance experimental");
    check(vector(d.root).hash === d.commitmentId, "Identidad de compromiso distinta");
    check(addressBytes(d.address).subarray(1,29).toString("hex") === d.funder, "Dirección del financiador distinta");
    check(d.commitment.fields[5] == principal && d.commitment.fields[8] == principal && d.commitment.fields[2] === d.funder && d.commitment.fields[1] === d.commitmentId, "Términos distintos");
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
    const addr = Buffer.from("70" + d.policyId, "hex"), wallet = addressBytes(d.address), outs = b.get(1n);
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

export { defineCommitment, restoreDefinition, auditCommitment };
