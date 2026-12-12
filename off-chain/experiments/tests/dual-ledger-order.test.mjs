import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {dualFixture,dualPreimage} from '../lib/dual-vertical-fixture.mjs';
import {projectObservedDual,prepareObservedDualOrder} from '../../coordination/dual-ledger-order.mjs';
import {decodeDualFinancialDatum,encodeDualFinancialDatum,decodeDualOrderNode,encodeDualOrderNode,decodeDualProject,encodeDualProject,decodeDualLine} from '../../coordination/dual-ledger-data.mjs';
import {projectDual,prepareDualLines} from '../../coordination/dual-projection.mjs';
import {solveBounded} from '../../allocation-engine/solve.mjs';
// Doble determinista de hash para comparar exactamente el mismo Data del
// laboratorio F4A. No acredita BLAKE2b ni serialización general/CBOR real.
const blake=b=>createHash('sha256').update(b).digest('hex');
const hashData=d=>blake(Buffer.from(dualPreimage(d),'hex'));
const h=n=>n.toString(16).padStart(64,'0');
const policy='aa'.repeat(28),config={policy,agreementHash:'55'.repeat(32),projectSeed:{txHash:h(100),outputIndex:0},networkId:0};
const txWindow={validFrom:1700000000000n,validUntil:1700000060000n};
const key=r=>`${r.txHash}#${r.outputIndex}`;
const output=(s,address='70'+policy)=>({address,amount:[{unit:'lovelace',quantity:s.coin},...(s.token?[{unit:policy+s.token,quantity:1n}]:[])],datum:{type:'inline',data:s.data},referenceScript:null});
const input=s=>({ref:s.ref,...output(s)});
function setup(s='single'){
 const f=dualFixture(policy,s,txWindow,blake);
 const observed={root:input(f.root),financial:f.before.slice(0,-1).map(input),txWindow:{...txWindow},selectedFull:[...f.order.fields[1].fields[4]]};
 const receipt={predecessor:input(f.before.at(-1)),orderId:f.orderId,technicalDeposit:f.receiptDeposit,depositOwner:f.payer};
 return {f,observed,receipt};
}
const project=o=>projectObservedDual(o,config,hashData);
function proposal(observed,f){
 const {snapshot:s,projection:p}=project(observed);
 const cs=new Map(s.commitments.map(x=>[x.id,x])),as=new Map(s.agreements.map(x=>[x.state.identity.agreementId,x])),ns=new Map(s.needs.map(x=>[x.state.identity.obligationKey,x]));
 const lines=f.order.fields[1].fields[5].map(decodeDualLine).map(l=>({...l,commitmentRef:cs.get(l.commitmentId).ref,agreementRef:as.get(l.agreementId).ref,needRef:ns.get(l.needId).ref}));
 return {contextHash:p.contextHash,rateRef:s.rate.ref,rateVersion:s.rate.version,authorizationRef:s.authorization.ref,authorizationVersion:s.authorization.version,k:p.k,lines,nominalTotal:f.total,recognizedTotal:f.recognized,mathematicalStatus:'Feasible'};
}
const prepare=(o,p,r)=>prepareObservedDualOrder(o,config,hashData,p,r);
const baseline=JSON.parse(readFileSync(new URL('../fixtures/dual-ledger-data-c5h.json',import.meta.url),'utf8'));
for(const s of Object.keys(baseline))test(`equivalencia de orden y sucesores ${s}`,()=>{
 const {f,observed,receipt}=setup(s),before=structuredClone({observed,receipt});
 const p=proposal(observed,f),actual=prepare(observed,p,receipt);
 assert.deepEqual(actual.order,f.order);assert.equal(actual.contentHash,f.content);assert.equal(actual.receiptToken,f.receiptToken);
 assert.deepEqual(actual.financialRefs,f.financialRefs);assert.deepEqual(actual.anchor,f.anchor);
 assert.deepEqual(actual.outputs,[...f.after.map(x=>output(x)),...f.payments.map(x=>output({coin:x.lovelace,data:x.data},'60'+x.recipient))]);
 assert.deepEqual(actual.mint,{assets:{[f.receiptToken]:1n},data:f.mintRedeemer});assert.deepEqual(actual.withdraw,{amount:0n,data:f.forward});assert.deepEqual(actual.requiredSigners,f.signers);
 assert.equal(actual.spends.length,f.before.length);assert.equal(actual.spends.filter(x=>x.data.alternative===0).length,1);
 for(const spend of actual.spends)assert.deepEqual(spend.data,key(spend.ref)===key(f.anchor)?{alternative:0,fields:[f.order]}:f.follow);
 assert.deepEqual({observed,receipt},before);
});
test('raíz compartida, ancla de autorización real, ninguna referencia ficticia',()=>{
 const {observed}=setup('distributed-3'),{snapshot:s}=project(observed);
 assert.equal(s.project.ref,s.rate.ref);assert.equal(s.project.ref,key(observed.root.ref));assert.equal(s.authorization.ref,s.needs.map(n=>n.ref).sort()[0]);
 assert.equal(new Set([...s.commitments,...s.agreements,...s.needs].map(x=>x.ref)).size,observed.financial.length);
 const legacy={...s,profile:'dual-snapshot/v1'};assert.throws(()=>projectDual(legacy));
 const bad=structuredClone(s);bad.authorization.ref=bad.project.ref;assert.throws(()=>projectDual(bad));bad.authorization.ref=s.authorization.ref;bad.rate.ref=key(observed.financial[0].ref);assert.throws(()=>projectDual(bad));
});
test('AE real independiente: solución de cobertura íntegra, SP deriva orden',()=>{
 const {observed,receipt}=setup('full-3'),{snapshot:s,projection:p}=project(observed);
 const prop=prepareDualLines(s,p.contextHash,solveBounded(p.fullProblem),solveBounded(p.problem));
 const result=prepare(observed,prop,receipt);assert.equal(result.nominalTotal,30000000n);assert.equal(result.recognizedTotal,210000000n);
});
test('permutar observación no cambia contexto ni orden',()=>{
 const {f,observed,receipt}=setup('independent-3'),p=proposal(observed,f),expected=prepare(observed,p,receipt);
 observed.financial.reverse();assert.deepEqual(prepare(observed,p,receipt),expected);
});
test('referencias del mismo tx se ordenan por índice numérico',()=>{
 const {f,observed,receipt}=setup('single');observed.financial[0].ref={txHash:h(1000),outputIndex:10};observed.financial[1].ref={txHash:h(1000),outputIndex:2};
 const actual=prepare(observed,proposal(observed,f),receipt);assert.deepEqual(actual.financialRefs.filter(r=>r.txHash===h(1000)).map(r=>r.outputIndex),[2,10]);
});
test('cambio físico de raíz exige reproyección, no revoca autorización',()=>{
 const {f,observed,receipt}=setup(),p=proposal(observed,f),old=project(observed);
 observed.root.ref={txHash:h(999),outputIndex:0};const now=project(observed);
 assert.equal(old.projection.context.problemHash,now.projection.context.problemHash);assert.notEqual(old.projection.contextHash,now.projection.contextHash);assert.equal(old.snapshot.authorization.version,now.snapshot.authorization.version);
 assert.throws(()=>prepare(observed,p,receipt));assert.doesNotThrow(()=>prepare(observed,proposal(observed,f),receipt));
});
const changeDatum=(u,fn)=>{const d=decodeDualFinancialDatum(u.datum.data);fn(d);u.datum.data=encodeDualFinancialDatum(d);};
for(const [name,edit] of [
 ['NFT raíz ajeno',o=>o.root.amount[1].unit='bb'.repeat(28)+o.root.amount[1].unit.slice(56)],
 ['raíz con depósito incorrecto',o=>o.root.amount[0].quantity++],
 ['raíz con credencial stake',o=>o.root.address='10'+policy+'bb'.repeat(28)],
 ['raíz con script de referencia',o=>o.root.referenceScript='aa'],
 ['raíz sin datum inline',o=>o.root.datum.type='hash'],
 ['raíz Closing',o=>{const d=decodeDualProject(o.root.datum.data);d.phase='Closing';o.root.datum.data=encodeDualProject(d);}],
 ['agreementHash de otra instancia',o=>{const d=decodeDualProject(o.root.datum.data);d.agreementHash=h(999);o.root.datum.data=encodeDualProject(d);}],
 ['UTxO repetido',o=>o.financial.push(structuredClone(o.financial[0]))],
 ['NFT repetido en ref distinta',o=>{const u=structuredClone(o.financial[0]);u.ref.txHash=h(999);o.financial.push(u);}],
 ['referencia raíz consumida',o=>o.financial[0].ref=o.root.ref],
 ['token de compromiso falso',o=>o.financial[0].amount[1].unit=policy+h(999)],
 ['semilla distinta',o=>changeDatum(o.financial[0],d=>d.seed.txHash=h(999))],
 ['principal físico incorrecto',o=>o.financial[0].amount[0].quantity--],
 ['activo extra',o=>o.financial[0].amount.push({unit:'aa',quantity:1n})],
 ['valor Number',o=>o.financial[0].amount[0].quantity=1],
 ['cantidad NFT incorrecta',o=>o.financial[0].amount[1].quantity=2n],
 ['acuerdo faltante',o=>o.financial.splice(1,1)],
 ['referencia inválida',o=>o.financial[0].ref.outputIndex=65536],
 ['necesidad ajena',o=>changeDatum(o.financial[2],d=>{d.need.state.identity.projectPolicy='bb'.repeat(28);d.need.authorization.projectPolicy='bb'.repeat(28);})],
 ['ventana transaccional vencida',o=>o.txWindow.validUntil+=100000n],
 ['selección no elegible',o=>o.selectedFull=[h(999)]],
 ['sin necesidades',o=>o.financial.pop()]
])test(`rechazo: ${name}`,()=>{const {observed}=setup();edit(observed);assert.throws(()=>project(observed));});
test('contexto común no se fabrica mezclando versiones',()=>{const {observed}=setup('distributed-2');changeDatum(observed.financial.at(-1),d=>d.need.authorization.version++);assert.throws(()=>project(observed),/contextos distintos/);});
test('contexto común no se fabrica mezclando evidencia o ventanas',()=>{for(const mutate of [a=>a.evidenceHash=h(999),a=>a.window.validUntil++]){const {observed}=setup('distributed-2');changeDatum(observed.financial.at(-1),d=>mutate(d.need.authorization));assert.throws(()=>project(observed),/contextos distintos/);}});
test('residual se deriva del historial, nunca del cliente',()=>{const {observed}=setup();changeDatum(observed.financial[2],d=>{d.need.state.paid=10n;d.need.authorization.limit=5n;});const {snapshot}=project(observed);assert.equal(snapshot.needs[0].state.paid,10n);assert.equal(snapshot.needs[0].authorizedResidual,0n);});
for(const [name,edit] of [
 ['referencia del predecesor repetida',(r,o)=>r.predecessor.ref=o.financial[0].ref],
 ['depósito del predecesor adulterado',r=>r.predecessor.amount[0].quantity++],
 ['NFT del predecesor adulterado',r=>r.predecessor.amount[1].unit=policy+h(999)],
 ['recibo fuera de intervalo',r=>{const d=decodeDualOrderNode(r.predecessor.datum.data);d.nextKey=r.orderId;r.predecessor.datum.data=encodeDualOrderNode(d);}],
 ['depósito de nuevo recibo nulo',r=>r.technicalDeposit=0n],
 ['titular inválido',r=>r.depositOwner='aa']
])test(`recibo: ${name}`,()=>{const {f,observed,receipt}=setup();const p=proposal(observed,f);edit(receipt,observed);assert.throws(()=>prepare(observed,p,receipt));});
test('inserción intermedia preserva depósito, propietario y contenido del predecesor',()=>{
 const {f,observed,receipt}=setup(),d=decodeDualOrderNode(receipt.predecessor.datum.data);d.key=h(10);d.nextKey=h(60);d.receipt={contentHash:h(100),nominalTotal:10n,recognizedTotal:70n};d.depositOwner='99'.repeat(28);
 receipt.predecessor.datum.data=encodeDualOrderNode(d);receipt.predecessor.amount[1].unit=policy+hashData({alternative:0,fields:[Buffer.from('GRANTFLOW/DUAL/RECEIPT/V1').toString('hex'),d.key]});
 const result=prepare(observed,proposal(observed,f),receipt),before=decodeDualOrderNode(result.outputs.at(-3).datum.data),inserted=decodeDualOrderNode(result.outputs.at(-2).datum.data);
 assert.deepEqual(before,{...d,nextKey:receipt.orderId});assert.equal(inserted.nextKey,d.nextKey);assert.equal(inserted.depositOwner,receipt.depositOwner);
});
test('propuesta adulterada no se convierte en orden',()=>{const {f,observed,receipt}=setup(),p=proposal(observed,f);p.lines[0].quanta++;assert.throws(()=>prepare(observed,p,receipt));});
test('snapshot puede contener compromiso no tocado, no se lo consume',()=>{
 const {f,observed,receipt}=setup();const extra=structuredClone(observed.financial[0]);extra.ref.txHash=h(999);changeDatum(extra,d=>{d.seed.txHash=h(998);d.commitment.id=hashData({alternative:0,fields:[Buffer.from('GRANTFLOW/DUAL/COMMITMENT/V1').toString('hex'),{alternative:0,fields:[d.seed.txHash,0n]}]});});extra.amount[1].unit=policy+decodeDualFinancialDatum(extra.datum.data).commitment.id;observed.financial.push(extra);
 const result=prepare(observed,proposal(observed,f),receipt);assert.equal(result.financialRefs.length,3);assert.ok(result.spends.every(x=>key(x.ref)!==key(extra.ref)));
});
test('sucesores conservan principal e histórico ya reconocido',()=>{
 const {observed,receipt}=setup();
 changeDatum(observed.financial[0],d=>{d.commitment.disbursed=1000000n;d.commitment.balance-=1000000n;});observed.financial[0].amount[0].quantity-=1000000n;
 changeDatum(observed.financial[1],d=>{const b=d.agreement.state.budget;b.spent=7000000n;b.categories[0].spent=7000000n;b.needs[0].spent=7000000n;});
 changeDatum(observed.financial[2],d=>{d.need.state.paid=7000000n;});
 const {snapshot:s,projection:p}=project(observed),prop=prepareDualLines(s,p.contextHash,null,solveBounded(p.problem));
 const result=prepare(observed,prop,receipt);assert.equal(result.nominalTotal,9000000n);assert.equal(result.recognizedTotal,63000000n);
 const [c,a,n]=result.outputs.slice(0,3).map(x=>decodeDualFinancialDatum(x.datum.data));
 assert.equal(c.commitment.disbursed,10000000n);assert.equal(c.commitment.contributed,20000000n);assert.equal(c.commitment.balance,10000000n);assert.equal(a.agreement.state.budget.spent,70000000n);assert.equal(n.need.state.paid,70000000n);assert.equal(n.need.authorization.limit,70000000n);
});
test('orden de activos físicos no cambia la composición',()=>{const {f,observed,receipt}=setup(),p=proposal(observed,f),expected=prepare(observed,p,receipt);observed.root.amount.reverse();for(const u of observed.financial)u.amount.reverse();receipt.predecessor.amount.reverse();assert.deepEqual(prepare(observed,p,receipt),expected);});
