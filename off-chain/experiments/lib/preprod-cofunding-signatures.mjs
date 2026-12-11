import { createPublicKey, verify } from 'node:crypto';
import { blake2b } from '@noble/hashes/blake2b';
import { check, decode } from './preprod-cofunding-audit.mjs';

const hash = (bytes, size) => Buffer.from(blake2b(bytes, { dkLen: size })).toString('hex');

// Solamente se admite el formato de testigo vkey previsto para este experimento.
function verifyWitness(pair, authority, txHash) {
    check(Array.isArray(pair) && pair.length === 2, 'Testigo inválido');
    const [pub, sig] = pair;
    check(Buffer.isBuffer(pub) && pub.length === 32 && Buffer.isBuffer(sig) && sig.length === 64, 'Formato de firma inválido');
    check(hash(pub, 28) === authority, 'Autoridad de firma distinta');
    const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), pub]), format: 'der', type: 'spki' });
    check(verify(null, Buffer.from(txHash, 'hex'), key, sig), 'Firma Ed25519 inválida');
    return pair;
}

function verifySigned(signed, candidate) {
    const unsigned = decode(candidate.unsignedCbor);
    const final = decode(signed);
    const authorities = [candidate.definition.opener, candidate.definition.funder];
    check(new Set(authorities).size === 2, 'Autoridades repetidas');
    const required = unsigned.body.get(14n);
    check(Array.isArray(required) && required.length === 2 && authorities.every(a => required.some(k => k.toString('hex') === a)), 'Autoridades del cuerpo distintas');
    check(hash(unsigned.bodyBytes, 32) === candidate.txHash && final.bodyBytes.equals(unsigned.bodyBytes), 'Cuerpo alterado');
    check(final.witness.size === 2 && final.witness.has(0n) && final.witness.has(5n), 'Testigos inesperados');
    const pairs = final.witness.get(0n);
    check(Array.isArray(pairs) && pairs.length === 2, 'Se requieren dos firmas');
    const seen = new Set();
    for (const pair of pairs) {
        const authority = hash(pair[0], 28);
        check(authorities.includes(authority) && !seen.has(authority), 'Autoridad inesperada o repetida');
        verifyWitness(pair, authority, candidate.txHash);
        seen.add(authority);
    }
    // Comparamos bytes originales del mapa de redeemers, no una reserialización.
    const u = Buffer.from(candidate.unsignedCbor, 'hex');
    const s = Buffer.from(signed, 'hex');
    const offset = 1 + unsigned.bodyBytes.length;
    check(u[offset] === 0xa1 && u[offset + 1] === 5, 'Mapa de testigos original inesperado');
    check(s.subarray(offset + 208).equals(u.subarray(offset + 1)), 'Redeemers o envoltorio alterados');
    check(final.bytes === candidate.cborAudit.estimatedSignedBytes, 'Tamaño firmado distinto');
    return final;
}

// Une exclusivamente dos firmas parciales verificadas. Preserva el cuerpo y redeemers byte a byte.
function mergeSignatures(candidate, partialA, partialB) {
    const unsigned = decode(candidate.unsignedCbor);
    check(unsigned.witness.size === 1 && unsigned.witness.has(5n), 'Candidato no firmado inesperado');
    const authorities = [candidate.definition.opener, candidate.definition.funder];
    const pairs = [partialA, partialB].map((partial, i) => {
        const w = decode(partial, true);
        check(w instanceof Map && w.size === 1 && w.has(0n), 'Testigo parcial inesperado');
        const list = w.get(0n);
        check(Array.isArray(list) && list.length === 1, 'Cantidad de testigos parciales distinta');
        return verifyWitness(list[0], authorities[i], candidate.txHash);
    });
    const u = Buffer.from(candidate.unsignedCbor, 'hex');
    const offset = 1 + unsigned.bodyBytes.length;
    check(u[offset] === 0xa1 && u[offset + 1] === 5, 'Mapa original inesperado');
    const signed = Buffer.concat([
        u.subarray(0, offset), Buffer.from('a200d9010282', 'hex'),
        ...pairs.flatMap(([pub, sig]) => [Buffer.from('825820', 'hex'), pub, Buffer.from('5840', 'hex'), sig]),
        u.subarray(offset + 1)
    ]).toString('hex');
    verifySigned(signed, candidate);
    return signed;
}

export { mergeSignatures, verifySigned };
