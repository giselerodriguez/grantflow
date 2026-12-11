import { createHash } from 'node:crypto';
import { check } from './preprod-cofunding-audit.mjs';
import { audit, vectors } from './preprod-second-need-audit.mjs';
import { chooseRegistryInterval } from './preprod-registry-interval.mjs';
import { expectedOutputs, sameOutput } from './preprod-second-need-confirmation.mjs';

const json = x => JSON.stringify(x, (_, v) => typeof v === 'bigint' ? String(v) : v);
const equal = (a,b) => json(a) === json(b);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const ref = u => `${u.tx_hash}#${u.output_index}`;
const matchesRef = (u,r) => u.tx_hash === r.txHash && u.output_index === r.outputIndex;

// Comparación indexada: rechaza referencias repetidas y modificaciones de contenido.
function sameSet(actual, expected) {
    if (actual.length !== expected.length) return false;
    const byRef = new Map(actual.map(u => [ref(u),u]));
    if (byRef.size !== actual.length || new Set(expected.map(ref)).size !== expected.length) return false;
    return expected.every(u => byRef.has(ref(u)) && sameOutput(byRef.get(ref(u)),u));
}

function auditCandidate(a, previous, publication, opening, first) {
    check(a.experiment === 'GF-PREPROD-P8-A' && a.status === 'built_pending_independent_audit' && a.stateUnchanged && !a.signed && !a.submitted && a.network === 'preprod' && a.networkMagic === 1, 'Candidato incompatible');
    check(previous.status === 'observed_and_checked' && Object.values(previous.checks).every(Boolean) && publication.status === 'observed_and_checked', 'Evidencia previa no conciliada');
    const d = a.definition;
    check(d.opener === opening.definition.opener && d.address === opening.definition.address && d.policyId === previous.definition.policyId && d.scriptAddress === opening.definition.scriptAddress, 'Identidad distinta');
    check(d.name === 'EQUIPMENT-003' && d.approved === '6000000' && d.deposit === '5000000' && d.recipient === previous.definition.recipient && d.paymentAddress === previous.definition.paymentAddress && d.namespace === previous.definition.namespace, 'Términos distintos');
    const previousSets = {wallet:previous.walletAfter,project:previous.projectAfter,funderWallet:previous.funderWalletAfter,recipient:previous.recipientAfter};
    check(a.before.project.length === 11 && Object.keys(previousSets).every(k => sameSet(a.before[k],previousSets[k]) && sameSet(a.after[k],a.before[k])), 'Continuidad inválida');
    const v = vectors(d.namespace,d.name);
    check(equal(v,d.vectors) && v.obligation.hash === d.obligationKey && v.registry.hash === d.nodeName && v.need.hash === d.needName, 'Identidad distinta');
    check(d.firstKey === first.definition.obligationKey && d.secondKey === previous.definition.obligationKey, 'Identidades históricas distintas');
    const interval = chooseRegistryInterval(a.before.project,d.policyId,[d.firstKey,d.secondKey],d.obligationKey,d.scriptAddress);
    check(matchesRef(interval.predecessor,d.predecessor) && ['interval','predecessorName','nextPred','nextNode'].every(k => equal(interval[k],d[k])), 'Intervalo distinto');
    check(d.nextNeed.fields[3] === d.approved && Number(d.nextNeed.fields[4]) === 0, 'Necesidad distinta');
    check(a.serializationCalls.length === 9 && a.serializationCalls.every(c => sha(Buffer.from(c.cbor,'hex')) === c.sha256 && c.cbor.length / 2 === c.bytes) && a.serializationCalls.at(-1).cbor === a.unsignedCbor, 'Serializaciones distintas');
    check(sha(Buffer.from(a.unsignedCbor,'hex')) === a.unsignedCborSha256, 'CBOR distinto');
    const restored = structuredClone(d);
    for (const [obj, indexes] of [[restored.nextPred,[2]], [restored.nextNode,[2]], [restored.nextNeed,[3,4,7]], [restored.mintRedeemer.fields[0],[3,6,7]]]) {
        for (const i of indexes) obj.fields[i] = BigInt(obj.fields[i]);
    }
    check(String(a.parameters.price_mem) === '0.0577' && String(a.parameters.price_step) === '0.0000721', 'Precios distintos');
    const result = audit(a.unsignedCbor,restored,a.parameters,BigInt(a.fee),a.txHash);
    check(equal(result,a.cborAudit) && a.evaluatorCalls.length === 2 && a.evaluatorCalls.every(c => c.status === 'returned' && equal(c.result,result.budgets)), 'Auditoría o evaluación distinta');
    return result;
}

// Conciliación pura; no realiza llamadas de red.
function reconcile(a, states) {
    const d = a.definition;
    const expected = expectedOutputs(a).map(o => ({...o,tx_hash:a.txHash}));
    const wallet = a.before.wallet.filter(u => !matchesRef(u,d.funding));
    const project = a.before.project.filter(u => !matchesRef(u,d.predecessor));
    return {
        referenceAndCollateralPreserved: sameSet(states.wallet,[...wallet,expected[3]]),
        thirteenStatesLive: states.project.length === 13 && sameSet(states.project,[...project,...expected.slice(0,3)]),
        funderUnchanged: sameSet(states.funderWallet,a.before.funderWallet),
        recipientUnchanged: sameSet(states.recipient,a.before.recipient),
    };
}
export { auditCandidate, reconcile, sameSet };
