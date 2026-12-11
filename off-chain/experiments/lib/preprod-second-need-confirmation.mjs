import { createPublicKey, verify } from 'node:crypto';
import { blake2b } from '@noble/hashes/blake2b';
import { check, decode } from './preprod-cofunding-audit.mjs';

const hash = (bytes, size) => Buffer.from(blake2b(bytes, { dkLen: size })).toString('hex');
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const hasRef = (u,r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
const value = u => Object.fromEntries(u.amount.map(x => [x.unit,String(x.quantity)]).sort((a,b) => a[0].localeCompare(b[0])));

// Verificación estricta del único testigo de clave previsto para P7-C-B.
function verifySigned(signed, candidate) {
    const u = decode(candidate.unsignedCbor);
    const s = decode(signed);
    check(hash(u.bodyBytes,32) === candidate.txHash && s.bodyBytes.equals(u.bodyBytes), 'Cuerpo alterado');
    const required = u.body.get(14n);
    check(required?.length === 1 && required[0].toString('hex') === candidate.definition.opener, 'Autoridad requerida distinta');
    check(u.witness.size === 1 && u.witness.has(5n) && s.witness.size === 2 && s.witness.has(0n) && s.witness.has(5n), 'Testigos inesperados');
    const pairs = s.witness.get(0n);
    check(pairs?.length === 1 && pairs[0]?.length === 2, 'Cantidad de firmas distinta');
    const [pub,sig] = pairs[0];
    check(Buffer.isBuffer(pub) && pub.length === 32 && Buffer.isBuffer(sig) && sig.length === 64 && hash(pub,28) === candidate.definition.opener, 'Firmante distinto');
    const key = createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),pub]),format:'der',type:'spki'});
    check(verify(null,Buffer.from(candidate.txHash,'hex'),key,sig), 'Firma Ed25519 inválida');
    const unsigned = Buffer.from(candidate.unsignedCbor,'hex');
    const final = Buffer.from(signed,'hex');
    const offset = 1 + u.bodyBytes.length;
    check(unsigned[offset] === 0xa1 && unsigned[offset+1] === 5 && final.subarray(offset+107).equals(unsigned.subarray(offset+1)), 'Redeemers o envoltorio alterados');
    check(s.bytes === candidate.cborAudit.estimatedSignedBytes, 'Tamaño firmado distinto');
    return s;
}

function sameOutput(a,b) {
    return a.output_index === b.output_index && a.address === b.address && equal(value(a),value(b)) && (a.inline_datum ?? null) === (b.inline_datum ?? null) && (a.data_hash ?? null) === (b.data_hash ?? null) && (a.reference_script_hash ?? null) === (b.reference_script_hash ?? null);
}
function retainedMatch(actual,old) {
    return old.every(e => e && actual.some(u => u.tx_hash === e.tx_hash && sameOutput(u,e)));
}
function sameSet(actual,old) {
    return actual.length === old.length && retainedMatch(actual,old) && retainedMatch(old,actual);
}
function expectedOutputs(a) {
    const d = a.definition;
    return decode(a.unsignedCbor).body.get(1n).map((o,i) => {
        if (i === 3) return {output_index:i,address:d.address,amount:[{unit:'lovelace',quantity:a.cborAudit.change}],inline_datum:null,data_hash:null,reference_script_hash:null};
        const datum = o.get(2n)[1].value;
        return {output_index:i,address:d.scriptAddress,amount:[{unit:'lovelace',quantity:'5000000'},{unit:d.policyId+[d.predecessorName,d.nodeName,d.needName][i],quantity:'1'}],inline_datum:datum.toString('hex'),data_hash:hash(datum,32),reference_script_hash:null};
    });
}
// Función pura: concilia los cuatro conjuntos sin consultar al proveedor.
function reconcile(a,states) {
    const d = a.definition;
    const expected = expectedOutputs(a).map(o => ({...o,tx_hash:a.txHash}));
    const wallet = a.before.wallet.filter(u => !hasRef(u,d.funding));
    const project = a.before.project.filter(u => !hasRef(u,d.predecessor));
    return {
        referenceAndCollateralPreserved: sameSet(states.wallet,[...wallet,expected[3]]),
        tenStatesLive: states.project.length === 10 && sameSet(states.project,[...project,...expected.slice(0,3)]),
        funderUnchanged: sameSet(states.funderWallet,a.before.funderWallet),
        recipientUnchanged: sameSet(states.recipient,a.before.recipient),
    };
}
export { verifySigned, sameOutput, retainedMatch, expectedOutputs, reconcile };
