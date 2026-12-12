import test from 'node:test';
import assert from 'node:assert/strict';
import {projectDual,prepareDualLines} from '../../coordination/dual-projection.mjs';
import {solve} from '../../allocation-engine/solve.mjs';
const h=n=>n.toString(16).padStart(64,'0'),ref=n=>h(n)+'#0';
const policy='aa'.repeat(28),funder='bb'.repeat(28),recipient='cc'.repeat(28),authority='dd'.repeat(28);
const A=h(10),B=h(11),C=h(20),D=h(21),N=h(30),M=h(31),category='01';
const win=(validFrom=0n,validUntil=100n)=>({validFrom,validUntil});
const valuation=(amount=100n)=>({version:1n,amount,evidenceHash:h(5),...win()});
const need=(id,amount=100n,mode='PARTIAL_ALLOWED')=>({ref:ref(Number(BigInt('0x'+id))),technicalDeposit:5n,authorizedResidual:amount,state:{identity:{projectPolicy:policy,obligationKey:id,category,recipient,valuationAuthority:authority,mode},valuation:valuation(amount),paid:0n}});
const agreement=(id,limit=100n,ids=[N,M])=>({ref:ref(Number(BigInt('0x'+id))),technicalDeposit:5n,state:{identity:{projectPolicy:policy,agreementId:id,funder},terms:{version:1n,evidenceHash:h(6),...win()},budget:{totalLimit:limit,spent:0n,categories:[{category,limit,spent:0n}],needs:ids.map(obligationKey=>({obligationKey,category,limit,spent:0n}))}}});
const commitment=(id,agreementId,amount=20n)=>({id,ref:ref(Number(BigInt('0x'+id))),projectPolicy:policy,agreementId,funder,contributed:amount,disbursed:0n,refunded:0n,balance:amount,technicalDeposit:5n,window:win()});
function snapshot(){return {profile:'dual-snapshot/v1',project:{policy,ref:ref(1),phase:'Open',currency:'ARS',Q:10n,window:win()},rate:{ref:ref(2),version:1n,p:7n,q:10n,evidenceHash:h(4),window:win()},authorization:{ref:ref(3),version:1n,evidenceHash:h(7),window:win(),authorityWindow:win(),rulesWindow:win()},txWindow:win(20n,30n),agreements:[agreement(A)],commitments:[commitment(C,A),commitment(D,A)],needs:[need(N),need(M)],selectedFull:[]};}
const project=s=>projectDual(s), proposal=s=>{const p=project(s);return prepareDualLines(s,p.contextHash,s.selectedFull.length?solve(p.fullProblem):null,solve(p.problem));};
import {composeDualSettlement,validDualSettlementPlan,MAX_ORDER_LINES} from '../../coordination/dual-settlement-plan.mjs';
import {MAX_U64} from '../../coordination/dual-arithmetic.mjs';
const compose=composeDualSettlement;
const fail=fn=>assert.throws(fn,e=>['InvalidInput','Unknown','Unsupported'].includes(e.status));
// Construye líneas sin consultar AE ni sus certificados: oráculo adversarial.
function manual(s,entries){
  const p=projectDual(s);
  const lines=entries.map(([ci,ni,lovelace])=>{
    const c=s.commitments[ci],n=s.needs[ni],a=s.agreements.find(x=>x.state.identity.agreementId===c.agreementId);
    return {commitmentId:c.id,commitmentRef:c.ref,agreementId:c.agreementId,agreementRef:a.ref,agreementVersion:a.state.terms.version,needId:n.state.identity.obligationKey,needRef:n.ref,valuationVersion:n.state.valuation.version,recipient:n.state.identity.recipient,lovelace,quanta:p.k*lovelace};
  }).sort((a,b)=>(a.commitmentId+a.needId).localeCompare(b.commitmentId+b.needId));
  return {contextHash:p.contextHash,rateRef:s.rate.ref,rateVersion:s.rate.version,authorizationRef:s.authorization.ref,authorizationVersion:s.authorization.version,k:p.k,lines,nominalTotal:lines.reduce((a,l)=>a+l.lovelace,0n),recognizedTotal:lines.reduce((a,l)=>a+l.quanta,0n),mathematicalStatus:'Feasible'};
}
const one=()=>{const s=snapshot();return [s,manual(s,[[0,0,2n]])];};
const two=()=>{const s=snapshot();s.agreements.push(agreement(B));s.commitments[1].agreementId=B;return s;};
test('vertical F1→F2A: solución AE, sucesores, pagos y recibo económico',()=>{
  const s=snapshot(),p=proposal(s),before=structuredClone(s),pr=structuredClone(p),r=compose(s,p);
  assert.equal(r.receiptDraft.nominalTotal,14n);assert.equal(r.receiptDraft.recognizedTotal,98n);
  assert.equal(r.agreements[0].state.budget.spent,98n);assert.equal(r.needs[0].state.paid,98n);assert.equal(r.needs[0].authorizationResidualAfter,2n);
  assert.equal(r.commitments[0].state.balance,6n);assert.equal(r.commitments[0].state.disbursed,14n);
  assert.deepEqual(r.payments,[{recipient,lovelace:14n}]);assert.deepEqual(r.requiredFunderSigners,[funder]);
  assert.equal(r.commitments[0].state.technicalDeposit,5n);assert.equal(r.agreements[0].technicalDeposit,5n);assert.equal(r.needs[0].technicalDeposit,5n);
  assert.deepEqual(s,before);assert.deepEqual(p,pr);assert(validDualSettlementPlan(s,p,r));
  r.commitments[0].state.window.validFrom=99n;r.receiptDraft.lines[0].lovelace=0n;assert.deepEqual(s,before);assert.deepEqual(p,pr);
});
test('varias líneas a una necesidad se agrupan antes de verificar FULL_REQUIRED',()=>{const s=two();s.needs[0]=need(N,70n,'FULL_REQUIRED');s.selectedFull=[N];const r=compose(s,manual(s,[[0,0,4n],[1,0,6n]]));assert.equal(r.needs.length,1);assert.equal(r.needs[0].state.paid,70n);assert.deepEqual(r.agreements.map(x=>x.recognized),[28n,42n]);assert.equal(r.payments[0].lovelace,10n);});
test('una necesidad íntegra seleccionada no puede omitirse',()=>{const s=snapshot();s.needs[0]=need(N,70n,'FULL_REQUIRED');s.selectedFull=[N];fail(()=>compose(s,manual(s,[[0,1,2n]])));});
test('no se admite crédito a necesidad íntegra no seleccionada',()=>{const s=snapshot();s.needs[0]=need(N,70n,'FULL_REQUIRED');fail(()=>compose(s,manual(s,[[0,0,10n]])));});
test('no se admite cobertura parcial de la selección íntegra',()=>{const s=snapshot();s.needs[0]=need(N,70n,'FULL_REQUIRED');s.selectedFull=[N];fail(()=>compose(s,manual(s,[[0,0,9n]])));});
test('dos acuerdos no pueden superar demanda global aunque cada cargo quepa',()=>{const s=two();s.needs[0]=need(N,70n);fail(()=>compose(s,manual(s,[[0,0,6n],[1,0,6n]])));});
test('dos acuerdos no pueden superar autorización residual global',()=>{const s=two();s.needs[0].authorizedResidual=70n;fail(()=>compose(s,manual(s,[[0,0,6n],[1,0,6n]])));});
test('varios compromisos no duplican el máximo de acuerdo',()=>{const s=snapshot();fail(()=>compose(s,manual(s,[[0,0,10n],[1,1,10n]])));});
test('varios compromisos no duplican el máximo de categoría',()=>{const s=snapshot(),b=s.agreements[0].state.budget;b.totalLimit=200n;fail(()=>compose(s,manual(s,[[0,0,10n],[1,1,10n]])));});
test('varios compromisos no duplican máximo de relación',()=>{const s=snapshot(),b=s.agreements[0].state.budget;b.totalLimit=200n;b.categories[0].limit=200n;b.needs[0].limit=70n;s.needs[0]=need(N,200n);fail(()=>compose(s,manual(s,[[0,0,6n],[1,0,6n]])));});
test('varias necesidades no duplican saldo de un compromiso',()=>{const s=snapshot();s.commitments[0].balance=5n;s.commitments[0].contributed=5n;fail(()=>compose(s,manual(s,[[0,0,3n],[0,1,3n]])));});
test('depósito técnico no es saldo transferible',()=>{const s=snapshot();s.commitments[0].contributed=1n;s.commitments[0].balance=1n;fail(()=>compose(s,manual(s,[[0,0,2n]])));});
test('compromiso no elegible por falta de relación',()=>{const s=snapshot();s.agreements[0].state.budget.needs.pop();fail(()=>compose(s,manual(s,[[0,1,1n]])));});
test('reconocimiento anterior preservado bajo nueva tasa, devolución intacta',()=>{const s=snapshot(),b=s.agreements[0].state.budget;b.spent=21n;b.categories[0].spent=21n;b.needs[0].spent=21n;s.needs[0].state.paid=21n;s.rate.p=9n;s.rate.version++;Object.assign(s.commitments[0],{contributed:25n,disbursed:3n,refunded:2n,balance:20n});const r=compose(s,manual(s,[[0,0,2n]]));assert.equal(r.agreements[0].state.budget.spent,39n);assert.equal(r.needs[0].state.paid,39n);assert.equal(r.commitments[0].state.disbursed,5n);assert.equal(r.commitments[0].state.refunded,2n);assert.equal(r.commitments[0].state.balance,18n);});
test('agrupa destinatario común, no duplica pagos ni firmantes',()=>{const s=two();const r=compose(s,manual(s,[[0,0,2n],[1,1,3n]]));assert.deepEqual(r.payments,[{recipient,lovelace:5n}]);assert.deepEqual(r.requiredFunderSigners,[funder]);assert.equal(r.needs.length,2);});
test('dos destinatarios y dos financiadores se conservan',()=>{const s=two();s.needs[1].state.identity.recipient=authority;s.commitments[1].funder=authority;s.agreements[1].state.identity.funder=authority;const r=compose(s,manual(s,[[0,0,2n],[1,1,3n]]));assert.deepEqual(r.payments,[{recipient,lovelace:2n},{recipient:authority,lovelace:3n}]);assert.deepEqual(r.requiredFunderSigners,[funder,authority]);});
test('orden canónico de snapshot no afecta el plan',()=>{const s=two(),p=manual(s,[[0,0,2n],[1,1,3n]]),r=compose(s,p);s.commitments.reverse();s.agreements.reverse();s.needs.reverse();assert.deepEqual(compose(s,p),r);});
test('etiqueta matemática no participa en el plan ni acredita optimalidad',()=>{const [s,p]=one(),r=compose(s,p);p.mathematicalStatus='Optimal';assert.deepEqual(compose(s,p),r);assert(!Object.hasOwn(r,'mathematicalStatus'));});
test('vacío matemático no es lote financiero',()=>{const s=snapshot();fail(()=>compose(s,manual(s,[])));});
test('rechaza lote sobredimensionado sin partirlo',()=>{const [s,p]=one();p.lines=Array(MAX_ORDER_LINES+1).fill(p.lines[0]);assert.throws(()=>compose(s,p),e=>e.status==='Unknown');});
test('admite exactamente 16 líneas cuando todas las restricciones económicas caben',()=>{const s=snapshot();s.commitments=Array.from({length:16},(_,i)=>commitment(h(100+i),A,1n));s.agreements=[agreement(A,200n,[N])];s.needs=[need(N,200n)];const r=compose(s,manual(s,s.commitments.map((_,i)=>[i,0,1n])));assert.equal(r.commitments.length,16);assert.equal(r.receiptDraft.recognizedTotal,112n);});
test('agregado mayor que uint64 sin truncar líneas válidas',()=>{const s=snapshot(),b=2n*MAX_U64;s.project.Q=1n;s.rate.p=1n;s.rate.q=1n;s.commitments=[commitment(C,A,MAX_U64),commitment(D,A,MAX_U64)];s.agreements=[agreement(A,b,[N])];s.needs=[need(N,b,'FULL_REQUIRED')];s.selectedFull=[N];const r=compose(s,manual(s,[[0,0,MAX_U64],[1,0,MAX_U64]]));assert.equal(r.payments[0].lovelace,b);assert.equal(r.needs[0].state.paid,b);});
for(const [name,edit] of [
 ['contexto',p=>p.contextHash=h(100)],['tasa',p=>p.k++],['referencia tasa',p=>p.rateRef=ref(9)],['versión tasa',p=>p.rateVersion++],['referencia autorización',p=>p.authorizationRef=ref(9)],['versión autorización',p=>p.authorizationVersion++],['etiqueta desconocida',p=>p.mathematicalStatus='Unknown'],['total nominal',p=>p.nominalTotal++],['total reconocido',p=>p.recognizedTotal++],['campo adicional',p=>p.extra=1],['línea duplicada',p=>p.lines.push({...p.lines[0]})],['lista hueca',p=>delete p.lines[0]],['propiedad de array',p=>p.lines.extra=true],['línea no plana',p=>Object.setPrototypeOf(p.lines[0],null)],['línea con getter',p=>Object.defineProperty(p.lines[0],'lovelace',{get:()=>2n})],['id compromiso',p=>p.lines[0].commitmentId=h(99)],['ref compromiso',p=>p.lines[0].commitmentRef=ref(99)],['id acuerdo',p=>p.lines[0].agreementId=B],['ref acuerdo',p=>p.lines[0].agreementRef=ref(99)],['versión acuerdo',p=>p.lines[0].agreementVersion++],['id necesidad',p=>p.lines[0].needId=h(99)],['ref necesidad',p=>p.lines[0].needRef=ref(99)],['versión valoración',p=>p.lines[0].valuationVersion++],['destinatario',p=>p.lines[0].recipient=authority],['cuantos',p=>p.lines[0].quanta++],['cero',p=>p.lines[0].lovelace=0n],['negativo',p=>p.lines[0].lovelace=-1n],['Number',p=>p.lines[0].lovelace=2],['fuera de uint64',p=>p.lines[0].lovelace=MAX_U64+1n],['campo línea extra',p=>p.lines[0].extra=0]
])test(`rechaza propuesta adulterada: ${name}`,()=>{const [s,p]=one();edit(p);fail(()=>compose(s,p));});
test('rechaza líneas fuera de orden',()=>{const s=snapshot(),p=manual(s,[[0,0,1n],[1,1,1n]]);p.lines.reverse();fail(()=>compose(s,p));});
for(const [name,edit] of [['compromiso',s=>s.commitments[0].window.validUntil=29n],['acuerdo',s=>s.agreements[0].state.terms.validUntil=29n],['valoración',s=>s.needs[0].state.valuation.validUntil=29n]])test(`rechaza línea vencida aunque se recalcule contexto: ${name}`,()=>{const s=snapshot();edit(s);fail(()=>compose(s,manual(s,[[0,0,1n]])));});
for(const [name,edit] of [['tasa',s=>s.rate.version++],['valoración',s=>s.needs[0].state.valuation.version++],['autorización',s=>s.authorization.version++],['referencia',s=>s.commitments[0].ref=ref(999)]])test(`rechaza snapshot sustituido: ${name}`,()=>{const [s,p]=one();edit(s);fail(()=>compose(s,p));});
for(const [name,edit] of [['saldo',r=>r.commitments[0].state.balance++],['depósito',r=>r.commitments[0].state.technicalDeposit++],['cargo',r=>r.agreements[0].state.budget.spent++],['crédito',r=>r.needs[0].state.paid++],['residual',r=>r.needs[0].authorizationResidualAfter++],['pago',r=>r.payments[0].lovelace++],['firmantes',r=>r.requiredFunderSigners=[]],['recibo',r=>r.receiptDraft.rate.p++],['sucesor omitido',r=>r.commitments=[]],['sucesor extra',r=>r.needs.push({...r.needs[0]})]])test(`verificador rechaza plan adulterado: ${name}`,()=>{const [s,p]=one(),r=compose(s,p);edit(r);assert.equal(validDualSettlementPlan(s,p,r),false);});
test('error de la última necesidad no modifica ningún estado previo',()=>{const s=snapshot();s.needs[1].authorizedResidual=1n;const p=manual(s,[[0,0,2n],[1,1,1n]]),before=structuredClone(s);fail(()=>compose(s,p));assert.deepEqual(s,before);assert.equal(validDualSettlementPlan(s,p,{}),false);});
test('enumeración independiente: dos fuentes, acuerdo compartido, dos necesidades y autorización',()=>{
 let cases=0;
 for(let k=1n;k<=2n;k++)for(let b=0n;b<=3n;b++)for(let d=0n;d<=3n;d++)for(let auth=0n;auth<=3n;auth++)for(let x=0n;x<=2n;x++)for(let y=0n;y<=2n;y++){
   if(x+y===0n)continue;
   const s=snapshot();s.project.Q=1n;s.rate.p=k;s.rate.q=1n;s.commitments=[commitment(C,A,1n),commitment(D,A,2n)];s.agreements=[agreement(A,b)];s.needs=[need(N,d),need(M,4n)];s.needs[0].authorizedResidual=auth;
   const p=manual(s,[[0,0,x],[1,1,y]].filter(e=>e[2]>0n));
   const expected=x<=1n&&y<=2n&&k*(x+y)<=b&&k*x<=d&&k*x<=auth&&k*y<=4n;
   assert.equal(validDualSettlementPlan(s,p,expected?compose(s,p):{}),expected);
   if(!expected)fail(()=>compose(s,p));
   cases++;
 }
 assert.equal(cases,1024);
});
for(const [name,hide] of [
 ['identidad necesidad',s=>Object.defineProperty(s.needs[0].state.identity,'recipient',{enumerable:false})],
 ['valoración',s=>Object.defineProperty(s.needs[0].state.valuation,'version',{enumerable:false})],
 ['acuerdo',s=>Object.defineProperty(s.agreements[0].state.terms,'version',{enumerable:false})],
 ['ámbito categoría',s=>Object.defineProperty(s.agreements[0].state.budget.categories[0],'limit',{enumerable:false})],
 ['índice ámbito',s=>Object.defineProperty(s.agreements[0].state.budget.needs,'0',{enumerable:false})],
 ['ventana',s=>Object.defineProperty(s.commitments[0].window,'validFrom',{enumerable:false})],
 ['índice snapshot',s=>Object.defineProperty(s.commitments,'0',{enumerable:false})]
])test(`rechaza campos no enumerables que podrían perderse al copiar: ${name}`,()=>{const [s,p]=one();hide(s);fail(()=>compose(s,p));});
test('verificador no lee getters ni acepta extras ocultos',()=>{const [s,p]=one(),r=compose(s,p);Object.defineProperty(r,'hidden',{value:1});assert.equal(validDualSettlementPlan(s,p,r),false);const r2=compose(s,p);let accessed=false;Object.defineProperty(r2.payments[0],'lovelace',{get:()=>{accessed=true;return 2n;}});assert.equal(validDualSettlementPlan(s,p,r2),false);assert.equal(accessed,false);});
test('nueva instantánea con sucesores y referencias distintas conserva consumos, no reutiliza propuesta',()=>{const [s,p]=one(),r=compose(s,p),next=structuredClone(s);next.commitments[0]={...r.commitments[0].state,ref:ref(200)};next.agreements[0]={...next.agreements[0],state:r.agreements[0].state,ref:ref(201)};next.needs[0]={...next.needs[0],state:r.needs[0].state,authorizedResidual:r.needs[0].authorizationResidualAfter,ref:ref(202)};fail(()=>compose(next,p));const r2=compose(next,manual(next,[[0,0,2n]]));assert.equal(r2.needs[0].state.paid,28n);assert.equal(r2.agreements[0].state.budget.spent,28n);assert.equal(r2.commitments[0].state.balance,16n);});
test('dos acuerdos y una necesidad: oráculo independiente con tasa, demanda y autorización compartida',()=>{let cases=0;for(let k=1n;k<=2n;k++)for(let a=0n;a<=3n;a++)for(let b=0n;b<=3n;b++)for(let d=0n;d<=3n;d++)for(let u=0n;u<=3n;u++)for(let x=0n;x<=1n;x++)for(let y=0n;y<=1n;y++){if(x+y===0n)continue;const s=two();s.project.Q=1n;s.rate.p=k;s.rate.q=1n;s.agreements=[agreement(A,a,[N]),agreement(B,b,[N])];s.needs=[need(N,d)];s.needs[0].authorizedResidual=u;const p=manual(s,[[0,0,x],[1,0,y]].filter(e=>e[2]>0n));const expected=k*x<=a&&k*y<=b&&k*(x+y)<=d&&k*(x+y)<=u;if(expected){const r=compose(s,p);assert.equal(r.needs[0].recognized,k*(x+y));assert.equal(r.payments[0].lovelace,x+y);}else fail(()=>compose(s,p));cases++;}assert.equal(cases,1536);});

test('máximo aritmético de 16 líneas, sin truncar total de reconocimiento',()=>{const s=snapshot(),u=MAX_U64,k=u*u,total=16n*k*u;s.project.Q=u;s.rate.p=u;s.rate.q=1n;s.commitments=Array.from({length:16},(_,i)=>commitment(h(100+i),A,u));s.agreements=[agreement(A,total,[N])];s.needs=[need(N,total,'FULL_REQUIRED')];s.selectedFull=[N];const r=compose(s,manual(s,s.commitments.map((_,i)=>[i,0,u])));assert.equal(r.receiptDraft.recognizedTotal,total);assert.equal(r.agreements[0].state.budget.spent,total);assert.equal(r.needs[0].state.paid,total);assert.equal(r.payments[0].lovelace,16n*u);});
