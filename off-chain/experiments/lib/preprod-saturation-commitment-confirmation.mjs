import { createHash } from 'node:crypto';
import { blake2b } from '@noble/hashes/blake2b';
import { check, decode, hex } from './preprod-cofunding-audit.mjs';
import { defineCommitment, restoreDefinition, auditCommitment } from './preprod-saturation-commitment-audit.mjs';
import { sameSet } from './preprod-security-need-confirmation.mjs';

const json = x => JSON.stringify(x, (_,v)=>typeof v==='bigint'?String(v):v);
const equal = (a,b) => json(a)===json(b);
const sha = b => createHash('sha256').update(b).digest('hex');
const matches = (u,r) => u.tx_hash===r.txHash && u.output_index===r.outputIndex;
const names = ['wallet','project','funderWallet','recipient','C','D','E','F','G'];
function auditCandidate(a,funding,publication,opening) {
    check(a.experiment==='GF-PREPROD-P9-A2-C-A' && a.status==='built_pending_independent_audit' && a.network==='preprod' && a.networkMagic===1 && a.scriptMode==='reference_only' && a.stateUnchanged && !a.signed && !a.submitted && !a.faucetRequested,'Candidato incompatible');
    check(funding.status==='observed_and_checked' && funding.networkMagic===1 && Object.values(funding.checks).every(Boolean) && publication.status==='observed_and_checked','Antecedente no conciliado');
    check(Object.keys(a.before).length===9 && Object.keys(a.after).length===9 && a.before.project.length===13 && names.every(k=>sameSet(a.before[k],funding.after[k]) && sameSet(a.before[k],a.after[k])),'Continuidad inválida');
    const d=defineCommitment(a.before,opening,publication,funding,'C',2);
    check(equal(d,a.definition),'Definición modificada');
    check(a.serializationCalls.length===9 && a.serializationCalls.every((c,i)=>c.index===i && c.cbor.length/2===c.bytes && sha(Buffer.from(c.cbor,'hex'))===c.sha256) && a.serializationCalls.at(-1).cbor===a.unsignedCbor,'Serializaciones distintas');
    check(sha(Buffer.from(a.unsignedCbor,'hex'))===a.unsignedCborSha256,'CBOR distinto');
    const result=auditCommitment(a.unsignedCbor,restoreDefinition(a.definition),a.parameters,BigInt(a.fee),a.txHash);
    check(equal(result,a.cborAudit) && a.evaluatorCalls.length===2 && a.evaluatorCalls.every(c=>c.status==='returned' && equal(c.result,result.budgets)) && equal(a.evaluatorCalls[1].candidateCbors,[a.unsignedCbor]),'Auditoría o evaluación distinta');
    return result;
}
function expectedOutputs(a) {
    const d=a.definition, outs=decode(a.unsignedCbor).body.get(1n);
    return outs.map((o,i)=>{
        const datum=i<2?o.get(2n)[1].value:null;
        return {tx_hash:a.txHash,output_index:i,address:i<2?d.scriptAddress:d.address,amount:[{unit:'lovelace',quantity:['5000000',String(BigInt(d.principal)+BigInt(d.deposit)),a.cborAudit.change][i]},...(i<2?[{unit:d.policyId+(i===0?hex('PROJECT'):d.commitmentId),quantity:'1'}]:[])],inline_datum:datum?.toString('hex')??null,data_hash:datum?Buffer.from(blake2b(datum,{dkLen:32})).toString('hex'):null,reference_script_hash:null};
    });
}
function reconcile(a,states) {
    const d=a.definition,o=expectedOutputs(a);
    const checks={
        funderCReconciled:sameSet(states.C,[...a.before.C.filter(u=>!matches(u,d.funding)),o[2]]),
        fourteenStatesLive:states.project.length===14 && sameSet(states.project,[...a.before.project.filter(u=>!matches(u,d.root)),...o.slice(0,2)]),
        openerUnchanged:sameSet(states.wallet,a.before.wallet),
        recipientUnchanged:sameSet(states.recipient,a.before.recipient),
        funderBUnchanged:sameSet(states.funderWallet,a.before.funderWallet),
    };
    for(const k of ['D','E','F','G']) checks[`funder${k}Unchanged`]=sameSet(states[k],a.before[k]);
    return checks;
}
function verifyIndexed(a,tx,utxos) {
    const d=a.definition;
    check(tx.hash===a.txHash && tx.valid_contract===true && String(tx.fees)===a.fee && Number(tx.redeemer_count)===2,'Transacción indexada distinta');
    check(utxos.hash===a.txHash && utxos.inputs.length===4,'Entradas indexadas distintas');
    const inputs=utxos.inputs.filter(u=>!u.reference&&!u.collateral),refs=utxos.inputs.filter(u=>u.reference&&!u.collateral),cols=utxos.inputs.filter(u=>u.collateral&&!u.reference);
    check(sameSet(inputs,[a.before.project.find(u=>matches(u,d.root)),a.before.C.find(u=>matches(u,d.funding))]),'Entradas consumibles distintas');
    check(sameSet(refs,[a.before.wallet.find(u=>matches(u,d.reference))]) && sameSet(cols,[a.before.C.find(u=>matches(u,d.collateral))]),'Referencia o colateral distinto');
    const outs=utxos.outputs.filter(u=>!u.collateral).map(u=>({...u,tx_hash:a.txHash}));
    check(sameSet(outs,expectedOutputs(a)),'Salidas indexadas distintas');
    return true;
}
export { auditCandidate, expectedOutputs, reconcile, verifyIndexed };
