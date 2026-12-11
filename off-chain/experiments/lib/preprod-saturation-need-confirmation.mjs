import {createHash} from 'node:crypto';
import {check} from './preprod-cofunding-audit.mjs';
import {audit} from './preprod-second-need-audit.mjs';
import {expectedOutputs} from './preprod-second-need-confirmation.mjs';
import {sameSet} from './preprod-security-need-confirmation.mjs';
import {parseArgs,defineNeed,sameSnapshot} from './preprod-saturation-need-plan.mjs';
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v);
const eq=(a,b)=>json(a)===json(b);
const sha=x=>createHash('sha256').update(x).digest('hex');
const has=(u,r)=>u.tx_hash===r.txHash&&u.output_index===r.outputIndex;
function parseSubmitArgs(args){
 check(args.length===10&&['--register-preprod','--observe-preprod'].includes(args[0])&&args[2]==='--candidate'&&args[4]==='--candidate-sha'&&args[6]==='--previous'&&args[8]==='--previous-sha','Uso: modo paso --candidate archivo --candidate-sha SHA --previous archivo --previous-sha SHA');
 const p=parseArgs(['--evaluate-preprod',args[1],'--previous',args[7],'--previous-sha',args[9]]);
 check(new RegExp(`^preprod-saturation-need-${p.id}-evaluation-[0-9TZ-]+\\.json$`).test(args[3])&&/^[0-9a-f]{64}$/.test(args[5]),'Candidato o SHA inválido');
 return {...p,mode:args[0],candidateName:args[3],candidateSha:args[5]};
}
function auditCandidate(a,opening,publication,funding,base,previous,args){
 check(a.experiment===`GF-PREPROD-P9-B-${args.id}-A`&&a.network==='preprod'&&a.networkMagic===1&&a.scriptMode==='reference_only'&&a.status==='built_pending_independent_audit'&&a.signed===false&&a.submitted===false&&a.stateUnchanged===true,'Candidato incompatible');
 check(a.previousName===args.previousName&&a.previousSha===args.previousSha,'Predecesor distinto');
 check(sameSnapshot(a.before,a.after),'Snapshot cambiado');
 const d=defineNeed(a.before,opening,publication,funding,base,previous,args.index);
 check(eq(d,a.definition),'Definición distinta');
 check(a.serializationCalls.length===9&&a.serializationCalls.every((c,i)=>c.index===i&&c.bytes===c.cbor.length/2&&sha(Buffer.from(c.cbor,'hex'))===c.sha256)&&a.serializationCalls.at(-1).cbor===a.unsignedCbor&&sha(Buffer.from(a.unsignedCbor,'hex'))===a.unsignedCborSha256,'Serialización distinta');
 check(String(a.parameters.price_mem)==='0.0577'&&String(a.parameters.price_step)==='0.0000721','Precios distintos');
 const result=audit(a.unsignedCbor,d,a.parameters,BigInt(a.fee),a.txHash);
 check(eq(result,a.cborAudit)&&a.evaluatorCalls.length===2&&a.evaluatorCalls.every(c=>c.status==='returned'&&eq(c.result,result.budgets)&&c.candidateCbors.length===1&&a.serializationCalls.some(s=>s.cbor===c.candidateCbors[0]))&&eq(a.evaluatorCalls[1].candidateCbors,[a.unsignedCbor]),'Evaluación distinta');
 return result;
}
function reconcile(a,states){
 const d=a.definition,expected=expectedOutputs(a).map(o=>({...o,tx_hash:a.txHash}));
 const expectedState={...a.before,wallet:[...a.before.wallet.filter(u=>!has(u,d.funding)),expected[3]],project:[...a.before.project.filter(u=>!has(u,d.predecessor)),...expected.slice(0,3)]};
 return {expectedStatesLive:states.project.length===18+2*Number(d.step)&&sameSet(states.project,expectedState.project),walletReconciled:sameSet(states.wallet,expectedState.wallet),otherSetsPreserved:Object.keys(states).length===9&&Object.keys(expectedState).filter(k=>!['wallet','project'].includes(k)).every(k=>Array.isArray(states[k])&&sameSet(states[k],expectedState[k]))};
}
function verifyIndexed(a,u){
 const d=a.definition,find=(k,r)=>a.before[k].find(x=>has(x,r));
 check(u.hash===a.txHash&&u.inputs.length===5&&u.inputs.every(x=>typeof x.collateral==='boolean'&&typeof x.reference==='boolean'&&!(x.collateral&&x.reference)),'Entradas indexadas inválidas');
 check(sameSet(u.inputs.filter(x=>!x.collateral&&!x.reference),[find('project',d.predecessor),find('wallet',d.funding)])&&sameSet(u.inputs.filter(x=>x.reference),[find('project',d.root),find('wallet',d.reference)])&&sameSet(u.inputs.filter(x=>x.collateral),[find('wallet',d.collateral)]),'Entradas indexadas distintas');
 check(u.outputs.every(x=>typeof x.collateral==='boolean')&&sameSet(u.outputs.filter(x=>!x.collateral).map(o=>({...o,tx_hash:a.txHash})),expectedOutputs(a).map(o=>({...o,tx_hash:a.txHash}))),'Salidas indexadas distintas');
 const ret=u.outputs.filter(x=>x.collateral);check(ret.length===1&&ret[0].output_index===4&&ret[0].address===d.address&&ret[0].amount.length===1&&ret[0].amount[0].unit==='lovelace'&&BigInt(ret[0].amount[0].quantity)===10000000n-BigInt(a.cborAudit.collateralTotal)&&!ret[0].inline_datum&&!ret[0].data_hash&&!ret[0].reference_script_hash,'Retorno colateral distinto');
 return true;
}
export {parseSubmitArgs,auditCandidate,reconcile,verifyIndexed};
