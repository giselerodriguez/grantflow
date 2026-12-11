import { blake2b } from '@noble/hashes/blake2b';
import { decode, hex, check } from './preprod-cofunding-audit.mjs';
import { retainedMatch } from './preprod-second-need-confirmation.mjs';
import { defineSettlement, audit } from './preprod-multi-settlement-audit.mjs';

const sameSet = (a,b) => a.length === b.length && retainedMatch(a,b) && retainedMatch(b,a);
const hasRef = (u,r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;
const stringify = x => JSON.stringify(x, (_,v) => typeof v === 'bigint' ? String(v) : v);
const hash = b => Buffer.from(blake2b(b,{dkLen:32})).toString('hex');

// Reconstruye sólo la definición económica esperada, nunca el cuerpo transaccional.
function auditCandidate(a, previous, first, registration, reference, split) {
    check(a.experiment === 'GF-PREPROD-P7-D' && a.status === 'built_pending_independent_audit' && a.network === 'preprod' && a.networkMagic === 1 && a.stateUnchanged && !a.signed && !a.submitted, 'Candidato incompatible');
    check(Object.keys(a.before).every(k => sameSet(a.before[k],a.after[k]) && sameSet(a.before[k],previous[k+'After'])), 'Continuidad de estados inválida');
    const definition = defineSettlement(a.before,previous,first,registration,reference,split);
    check(stringify(definition) === stringify(a.definition), 'Definición económica distinta');
    const result = audit(a.unsignedCbor,definition,a.parameters,BigInt(a.fee),a.txHash);
    check(stringify(result) === stringify(a.cborAudit) && a.evaluatorCalls.length === 2 && a.evaluatorCalls.every(c => c.status === 'returned' && stringify(c.result) === stringify(result.budgets)), 'Presupuestos distintos');
    return result;
}

// Salidas esperadas: cinco estados, pago y cambio. El auditor verifica el CBOR previamente.
function expectedOutputs(a) {
    const d = a.definition;
    const names = [d.commitmentId,d.secondCommitmentId,d.needName,hex('ORDERS'),d.receiptName];
    const values = ['9000000','17000000','5000000','5000000','5000000','12000000',a.cborAudit.change];
    return decode(a.unsignedCbor).body.get(1n).map((o,i) => {
        const datum = i < 6 ? o.get(2n)[1].value : null;
        const amount = [{unit:'lovelace',quantity:values[i]}];
        if(i < 5) amount.push({unit:d.policyId+names[i],quantity:'1'});
        return {output_index:i,address:i<5?d.scriptAddress:i===5?d.paymentAddress:d.address,amount,inline_datum:datum?.toString('hex')??null,data_hash:datum?hash(datum):null,reference_script_hash:null};
    });
}

function reconcile(a,states) {
    const d = a.definition;
    const outputs = expectedOutputs(a).map(o=>({...o,tx_hash:a.txHash}));
    const wallet = a.before.wallet.filter(u=>!hasRef(u,d.funding));
    const project = a.before.project.filter(u=>![d.anchor,d.second,d.need,d.predecessor].some(r=>hasRef(u,r)));
    return {
        referenceAndCollateralPreserved:sameSet(states.wallet,[...wallet,outputs[6]]),
        elevenStatesLive:states.project.length===11 && sameSet(states.project,[...project,...outputs.slice(0,5)]),
        funderUnchanged:sameSet(states.funderWallet,a.before.funderWallet),
        paymentsLive:sameSet(states.recipient,[...a.before.recipient,outputs[5]])
    };
}
export { auditCandidate, expectedOutputs, reconcile };
