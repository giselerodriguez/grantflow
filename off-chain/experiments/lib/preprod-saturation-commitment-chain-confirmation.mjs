import { createHash } from 'node:crypto';
import { check } from './preprod-cofunding-audit.mjs';
import { restoreDefinition, auditCommitment } from './preprod-saturation-commitment-audit.mjs';
import { sameSet } from './preprod-security-need-confirmation.mjs';

const json = x => JSON.stringify(x, (_,v)=>typeof v==='bigint'?String(v):v);
const equal = (a,b) => json(a)===json(b);
const sha = b => createHash('sha256').update(b).digest('hex');
const matches = (u,r) => u.tx_hash===r.txHash && u.output_index===r.outputIndex;
import { defineNextCommitment, sameSnapshot, parseEvaluationArgs } from './preprod-saturation-commitment-chain.mjs';
import { expectedOutputs } from './preprod-saturation-commitment-confirmation.mjs';
const roles = ['C','D','E','F','G'];
const names = ['wallet','project','funderWallet','recipient',...roles];

// Los dos archivos deben haber sido auditados antes de autorizar el envío.
function parseSubmissionArgs(args) {
    check(args.length===10 && ['--register-preprod','--observe-preprod'].includes(args[0]) && args[2]==='--candidate' && args[4]==='--candidate-sha' && args[6]==='--previous' && args[8]==='--previous-sha','Argumentos de registro inválidos');
    const [mode,role,,candidateName,,candidateSha,,previousName,,previousSha]=args;
    const chain=parseEvaluationArgs(['--evaluate-preprod',role,'--previous',previousName,'--previous-sha',previousSha]);
    check(new RegExp(`^preprod-saturation-commitment-${role.toLowerCase()}-evaluation-[0-9TZ-]+\\.json$`).test(candidateName) && /^[0-9a-f]{64}$/.test(candidateSha),'Candidato o SHA-256 inválido');
    return {...chain,mode,candidateName,candidateSha};
}
function auditCandidate(a,funding,publication,opening,previous,options) {
    const {role,previousName,previousSha}=options;
    check(a.previousName===previousName && a.previousSha===previousSha && a.definition?.role===role,'Continuidad de evidencia distinta');
    check(a.experiment===`GF-PREPROD-P9-A2-${role}-A` && a.status==='built_pending_independent_audit' && a.network==='preprod' && a.networkMagic===1 && a.scriptMode==='reference_only' && a.stateUnchanged && !a.signed && !a.submitted && !a.faucetRequested,'Candidato incompatible');
    check(funding.status==='observed_and_checked' && funding.networkMagic===1 && Object.values(funding.checks).every(Boolean) && publication.status==='observed_and_checked','Antecedente no conciliado');
    check(sameSnapshot(a.before,a.after),'Estado cambiado durante evaluación');
    const d=defineNextCommitment(a.before,opening,publication,funding,previous,role);
    check(equal(d,a.definition),'Definición modificada');
    check(a.serializationCalls.length===9 && a.serializationCalls.every((c,i)=>c.index===i && c.cbor.length/2===c.bytes && sha(Buffer.from(c.cbor,'hex'))===c.sha256) && a.serializationCalls.at(-1).cbor===a.unsignedCbor,'Serializaciones distintas');
    check(sha(Buffer.from(a.unsignedCbor,'hex'))===a.unsignedCborSha256,'CBOR distinto');
    const result=auditCommitment(a.unsignedCbor,restoreDefinition(a.definition),a.parameters,BigInt(a.fee),a.txHash);
    check(equal(result,a.cborAudit) && a.evaluatorCalls.length===2 && a.evaluatorCalls.every(c=>c.status==='returned' && equal(c.result,result.budgets)) && equal(a.evaluatorCalls[1].candidateCbors,[a.unsignedCbor]),'Auditoría o evaluación distinta');
    return result;
}
// Cada transición consume una raíz y el fondeo de un único financiador.
function reconcile(a,states) {
    const d=a.definition,o=expectedOutputs(a),role=d.role;
    check(roles.slice(1).includes(role),'Rol inválido');
    check(states && Object.keys(states).length===names.length && names.every(k=>Array.isArray(states[k])),'Snapshot incompleto');
    const checks={
        [`funder${role}Reconciled`]:sameSet(states[role],[...a.before[role].filter(u=>!matches(u,d.funding)),o[2]]),
        expectedStatesLive:states.project.length===12+d.counter && sameSet(states.project,[...a.before.project.filter(u=>!matches(u,d.root)),...o.slice(0,2)]),
        openerUnchanged:sameSet(states.wallet,a.before.wallet),
        recipientUnchanged:sameSet(states.recipient,a.before.recipient),
        funderBUnchanged:sameSet(states.funderWallet,a.before.funderWallet),
    };
    for(const k of roles.filter(k=>k!==role)) checks[`funder${k}Unchanged`]=sameSet(states[k],a.before[k]);
    return checks;
}
function verifyIndexed(a,tx,utxos) {
    const d=a.definition;
    check(tx.hash===a.txHash && tx.valid_contract===true && String(tx.fees)===a.fee && Number(tx.redeemer_count)===2,'Transacción indexada distinta');
    check(utxos.hash===a.txHash && utxos.inputs.length===4,'Entradas indexadas distintas');
    const inputs=utxos.inputs.filter(u=>!u.reference&&!u.collateral),refs=utxos.inputs.filter(u=>u.reference&&!u.collateral),cols=utxos.inputs.filter(u=>u.collateral&&!u.reference);
    check(sameSet(inputs,[a.before.project.find(u=>matches(u,d.root)),a.before[d.role].find(u=>matches(u,d.funding))]),'Entradas consumibles distintas');
    check(sameSet(refs,[a.before.wallet.find(u=>matches(u,d.reference))]) && sameSet(cols,[a.before[d.role].find(u=>matches(u,d.collateral))]),'Referencia o colateral distinto');
    const outs=utxos.outputs.filter(u=>!u.collateral).map(u=>({...u,tx_hash:a.txHash}));
    check(sameSet(outs,expectedOutputs(a)),'Salidas indexadas distintas');
    return true;
}
export { parseSubmissionArgs, auditCandidate, expectedOutputs, reconcile, verifyIndexed };
