import { blake2b } from '@noble/hashes/blake2b';
import { check, decode } from './preprod-cofunding-audit.mjs';

const hash = (bytes, size) => Buffer.from(blake2b(bytes, { dkLen: size })).toString('hex');
const alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const roles = ['C','D','E','F','G'];
const operating = 100000000n;
const collateral = 10000000n;
const infrastructure = 250000000n;

// Comprueba el checksum Bech32, el tipo de dirección y la red.
function addressBytes(address) {
    check(typeof address === 'string' && address.startsWith('addr_test1') && address === address.toLowerCase(), 'Dirección de testnet inválida');
    const i = address.lastIndexOf('1');
    const hrp = address.slice(0,i);
    const values = [...address.slice(i+1)].map(c => alphabet.indexOf(c));
    check(hrp === 'addr_test' && values.length > 6 && values.every(v => v >= 0), 'Bech32 inválido');
    let chk = 1;
    const generators = [0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];
    for (const v of [...Array.from(hrp,c=>c.charCodeAt(0)>>5),0,...Array.from(hrp,c=>c.charCodeAt(0)&31),...values]) {
        const top = chk >>> 25;
        chk = ((chk & 0x1ffffff) << 5) ^ v;
        for (let j=0;j<5;j++) if ((top >>> j)&1) chk ^= generators[j];
    }
    check(chk === 1, 'Checksum Bech32 incorrecto');
    let acc=0, bits=0;
    const bytes=[];
    for (const v of values.slice(0,-6)) {
        acc=(acc<<5)|v; bits+=5;
        if (bits>=8) { bits-=8; bytes.push((acc>>bits)&255); }
    }
    check(bits<5 && (acc&((1<<bits)-1))===0 && bytes.length===57 && bytes[0]===0, 'Se requiere dirección base de clave en testnet');
    return Buffer.from(bytes);
}
const ref = u => `${u.tx_hash}#${u.output_index}`;
const coin = u => {
    check(u.amount?.length===1 && u.amount[0].unit==='lovelace' && /^\d+$/.test(u.amount[0].quantity) && !u.inline_datum && !u.data_hash && !u.reference_script_hash, 'Se requiere ADA puro sin datum ni script');
    return BigInt(u.amount[0].quantity);
};

// Plan económico fijo: el capital de preparación no es todavía capital comprometido.
function defineFunding(previous, funders) {
    const d=previous.definition;
    const reserve=previous.after.wallet.find(u=>ref(u)==='34c4f674af8fc548106d1130636288f38a5bc9da6dc70c261ce5fee7aa09de5a#2');
    check(reserve && coin(reserve)===9699654786n && reserve.address===d.address, 'Reserva histórica distinta');
    check(funders.length===roles.length && funders.every((f,i)=>f.role===roles[i]), 'Financiadores distintos del plan');
    check(addressBytes(d.address).subarray(1,29).toString('hex')===d.opener, 'Opener distinto');
    const authorities=[d.opener,d.funder,d.recipient];
    for (const f of funders) {
        check(addressBytes(f.address).subarray(1,29).toString('hex')===f.keyHash && !authorities.includes(f.keyHash), 'Autoridad no independiente');
        authorities.push(f.keyHash);
    }
    const outputs=funders.flatMap(f=>[
        {role:`${f.role}_operating`,address:f.address,lovelace:String(operating)},
        {role:`${f.role}_collateral`,address:f.address,lovelace:String(collateral)},
    ]);
    outputs.push({role:'infrastructure',address:d.address,lovelace:String(infrastructure)});
    return {opener:d.opener,address:d.address,reserve:{txHash:reserve.tx_hash,outputIndex:reserve.output_index,lovelace:String(coin(reserve))},funders,outputs};
}

// Auditor genérico de transferencia simple. No acepta mint, scripts ni colateral.
function auditFunding(cbor, plan, params, fee, txHash) {
    const t=decode(cbor), b=t.body;
    check(hash(t.bodyBytes,32)===txHash, 'Hash transaccional distinto');
    check([...b.keys()].every(k=>[0n,1n,2n,3n,8n,15n].includes(k)) && t.witness.size===0, 'Campos o testigos no permitidos');
    if (b.has(15n)) check(b.get(15n)===0n,'Red distinta');
    const inputs=b.get(0n);
    check(inputs?.length===1 && Array.isArray(inputs[0]) && inputs[0].length===2 && Buffer.isBuffer(inputs[0][0]) && inputs[0][0].toString('hex')===plan.reserve.txHash && inputs[0][1]===BigInt(plan.reserve.outputIndex),'Entrada distinta');
    check(b.get(2n)===fee && fee>0n && fee<1000000n,'Comisión fuera del presupuesto');
    const expected=[...plan.outputs,{role:'reserve',address:plan.address,lovelace:String(BigInt(plan.reserve.lovelace)-plan.outputs.reduce((s,o)=>s+BigInt(o.lovelace),0n)-fee)}];
    check(expected.every(o=>BigInt(o.lovelace)>0n) && new Set(expected.map(o=>o.role)).size===expected.length,'Plan de salidas inválido');
    const outputs=b.get(1n);
    check(outputs?.length===expected.length,'Cantidad de salidas distinta');
    const expectedByValue=new Map(expected.map(e=>[`${addressBytes(e.address).toString('hex')}:${e.lovelace}`,e]));
    check(expectedByValue.size===expected.length,'Salidas esperadas ambiguas');
    const matched={};
    for (const [i,o] of outputs.entries()) {
        const [addr,value]=o instanceof Map?[o.get(0n),o.get(1n)]:o;
        check((o instanceof Map?o.size===2:o.length===2) && Buffer.isBuffer(addr) && typeof value==='bigint','Salida no prevista');
        const e=expectedByValue.get(`${addr.toString('hex')}:${value}`);
        check(e && !matched[e.role],'Destino o importe distinto');
        matched[e.role]={txHash,outputIndex:i,address:e.address,lovelace:e.lovelace};
    }
    check(Object.keys(matched).length===expected.length,'Roles incompletos');
    const estimatedSignedBytes=t.bytes+106;
    check(estimatedSignedBytes<=Number(params.max_tx_size) && fee===BigInt(params.min_fee_b)+BigInt(params.min_fee_a)*BigInt(estimatedSignedBytes),'Comisión o tamaño distinto');
    return {unsignedBytes:t.bytes,estimatedSignedBytes,fee:String(fee),roles:matched};
}
export { addressBytes, coin, defineFunding, auditFunding };
