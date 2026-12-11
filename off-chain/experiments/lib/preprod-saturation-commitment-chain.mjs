import { check, hex } from './preprod-cofunding-audit.mjs';
import { defineCommitment } from './preprod-saturation-commitment-audit.mjs';
import { sameSet } from './preprod-security-need-confirmation.mjs';

const roles = ['C','D','E','F','G'];
const names = ['wallet','project','funderWallet','recipient',...roles];
const digest = /^[0-9a-f]{64}$/;
const cEvidence = 'preprod-saturation-commitment-c-submit-2026-12-11T18-06-22-715Z.json';
const cSha = '220df85a4f11d8ffc03b4a950fe6c8d87995a811b72f70a6ee56ff48757e25b6';

// Cada evaluación requiere el hash de una evidencia anterior ya auditada.
function parseEvaluationArgs(args) {
    check(args.length === 6 && args[0] === '--evaluate-preprod' && args[2] === '--previous' && args[4] === '--previous-sha', 'Uso: --evaluate-preprod D|E|F|G --previous archivo.json --previous-sha SHA256');
    const [,role,,previousName,,previousSha] = args;
    const i = roles.indexOf(role);
    check(i >= 1 && digest.test(previousSha), 'Rol o SHA-256 inválido');
    const previousRole = roles[i-1];
    const pattern = new RegExp(`^preprod-saturation-commitment-${previousRole.toLowerCase()}-submit-[0-9TZ-]+\\.json$`);
    check(pattern.test(previousName), 'Archivo del predecesor inválido');
    if (role === 'D') check(previousName === cEvidence && previousSha === cSha, 'Evidencia C distinta de la auditada');
    return {role, previousRole, previousName, previousSha, counter:2+i};
}
function sameSnapshot(actual, expected) {
    return actual && expected && Object.keys(actual).length === names.length && Object.keys(expected).length === names.length && names.every(k=>Array.isArray(actual[k]) && Array.isArray(expected[k]) && sameSet(actual[k],expected[k]));
}
function defineNextCommitment(state, opening, publication, funding, previous, role) {
    const i = roles.indexOf(role), counter=2+i;
    check(i>=1, 'Rol fuera de la secuencia');
    const priorRole=roles[i-1], d=previous.definition;
    check(previous.experiment===`GF-PREPROD-P9-A2-${priorRole}-B` && previous.status==='observed_and_checked' && previous.network==='preprod' && previous.networkMagic===1 && previous.signed===true && previous.submitted===true && previous.submissionObserved===true, 'Predecesor no conciliado');
    check(previous.checks && Object.keys(previous.checks).length>=14 && Object.values(previous.checks).every(v=>v===true), 'Controles anteriores incompletos');
    check(d?.role===priorRole && d.counter===counter-1 && d.policyId===opening.definition.policyId && previous.policyId===d.policyId && digest.test(previous.txHash), 'Identidad anterior inválida');
    check(previous.after?.project?.length===11+counter && previous.before?.project?.length===10+counter && sameSnapshot(state,previous.after), 'Continuidad de nueve conjuntos inválida');
    for (const k of roles.slice(i)) check(sameSet(state[k],funding.after[k]), `Fondos originales de ${k} modificados`);
    const next=defineCommitment(state,opening,publication,funding,role,counter);
    check(next.root.txHash===previous.txHash && next.root.outputIndex===0, 'Raíz no procede del registro anterior');
    check(state.project.some(u=>u.tx_hash===previous.txHash && u.output_index===1 && u.amount.some(a=>a.unit===next.policyId+d.commitmentId&&a.quantity==='1')), 'Compromiso anterior ausente');
    check(state.project.filter(u=>u.amount.some(a=>a.unit===next.policyId+hex('PROJECT'))).length===1, 'Raíz no única');
    return next;
}
export {parseEvaluationArgs,sameSnapshot,defineNextCommitment};
