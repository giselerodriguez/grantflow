import { createHash, createPublicKey, verify } from 'node:crypto';
import { blake2b } from '@noble/hashes/blake2b';
import { check, decode } from './preprod-cofunding-audit.mjs';
import { defineFunding, auditFunding, coin } from './preprod-saturation-funding-audit.mjs';
import { sameSet } from './preprod-security-need-confirmation.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const hash = (b,n) => Buffer.from(blake2b(b,{dkLen:n})).toString('hex');
const ref = u => `${u.tx_hash}#${u.output_index}`;
const equal = (a,b) => JSON.stringify(a)===JSON.stringify(b);

function auditCandidate(a, previous) {
    check(a.experiment==='GF-PREPROD-P9-A1-A' && a.status==='built_pending_independent_audit' && a.network==='preprod' && a.networkMagic===1 && a.stateUnchanged && !a.signed && !a.submitted && !a.faucetRequested,'Candidato incompatible');
    check(previous.network==='preprod' && previous.stateUnchanged && previous.positiveRepeatExact && !previous.signed && !previous.submitted,'P8 incompatible');
    check(a.policyId===previous.definition.policyId && a.costModelsSha256===previous.costModelsSha256,'Política o modelo distinto');
    const plan=defineFunding(previous,a.definition.funders);
    check(equal(plan,a.definition),'Plan distinto');
    const names=['wallet','project','funderWallet','recipient','C','D','E','F','G'];
    check(Object.keys(a.before).length===9 && Object.keys(a.after).length===9 && names.every(k=>sameSet(a.before[k],a.after[k])),'Estado modificado');
    check(a.before.project.length===13 && Object.keys(previous.after).every(k=>sameSet(a.before[k],previous.after[k])) && plan.funders.every(f=>a.before[f.role].length===0),'Continuidad distinta');
    check(sha(Buffer.from(a.unsignedCbor,'hex'))===a.unsignedCborSha256,'CBOR distinto');
    const result=auditFunding(a.unsignedCbor,plan,a.parameters,BigInt(a.fee),a.txHash);
    check(equal(result,a.cborAudit),'Auditoría distinta');
    return result;
}

// Transferencia sin scripts: sólo se permite añadir un testigo Ed25519 de A.
function verifySigned(signed,a) {
    const u=decode(a.unsignedCbor), s=decode(signed);
    check(hash(u.bodyBytes,32)===a.txHash && s.bodyBytes.equals(u.bodyBytes),'Cuerpo alterado');
    check(u.witness.size===0 && s.witness.size===1 && s.witness.has(0n),'Testigos inesperados');
    const pairs=s.witness.get(0n);
    check(pairs?.length===1 && pairs[0]?.length===2,'Cantidad de firmas distinta');
    const [pub,sig]=pairs[0];
    check(Buffer.isBuffer(pub) && pub.length===32 && Buffer.isBuffer(sig) && sig.length===64 && hash(pub,28)===a.definition.opener,'Firmante distinto');
    const key=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),pub]),format:'der',type:'spki'});
    check(verify(null,Buffer.from(a.txHash,'hex'),key,sig),'Firma Ed25519 inválida');
    check(s.bytes===a.cborAudit.estimatedSignedBytes && BigInt(a.fee)===BigInt(a.parameters.min_fee_b)+BigInt(a.parameters.min_fee_a)*BigInt(s.bytes),'Tamaño o comisión distinta');
    return s;
}
function expectedOutputs(a) {
    return Object.values(a.cborAudit.roles).map(r=>({tx_hash:a.txHash,output_index:r.outputIndex,address:r.address,amount:[{unit:'lovelace',quantity:r.lovelace}],inline_datum:null,data_hash:null,reference_script_hash:null}));
}
function reconcile(a,states) {
    const expected=expectedOutputs(a), reserve=`${a.definition.reserve.txHash}#${a.definition.reserve.outputIndex}`;
    const old=a.before.wallet.filter(u=>ref(u)!==reserve);
    const checks={
        openerReconciled:sameSet(states.wallet,[...old,...expected.filter(u=>u.address===a.definition.address)]),
        thirteenStatesLive:states.project.length===13 && sameSet(states.project,a.before.project),
        funderBUnchanged:sameSet(states.funderWallet,a.before.funderWallet),
        recipientUnchanged:sameSet(states.recipient,a.before.recipient),
    };
    for(const f of a.definition.funders) checks[`funder${f.role}Funded`]=sameSet(states[f.role],expected.filter(u=>u.address===f.address));
    return checks;
}
function verifyIndexed(a,tx,utxos) {
    check(tx.hash===a.txHash && tx.valid_contract===true && String(tx.fees)===a.fee && Number(tx.redeemer_count)===0,'Transacción indexada distinta');
    const r=a.definition.reserve, ins=utxos.inputs, outs=utxos.outputs;
    check(ins.length===1 && ins[0].tx_hash===r.txHash && ins[0].output_index===r.outputIndex && ins[0].address===a.definition.address && !ins[0].collateral && !ins[0].reference && coin(ins[0])===BigInt(r.lovelace),'Entrada indexada distinta');
    check(outs.length===12 && outs.every(o=>!o.collateral) && sameSet(outs.map(o=>({...o,tx_hash:a.txHash})),expectedOutputs(a)),'Salidas indexadas distintas');
    return true;
}
export { auditCandidate, verifySigned, expectedOutputs, reconcile, verifyIndexed };
