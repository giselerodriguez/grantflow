import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as v1 from '../../allocation-engine/exchange.mjs';
import * as v2 from '../../allocation-engine/shared-exchange.mjs';
import { solveBounded } from '../../allocation-engine/solve.mjs';
import { verifyOptimality } from '../../allocation-engine/verify.mjs';
import { projectNominal, prepareNominalLines } from '../../coordination/nominal-projection.mjs';

const problem=()=>({profile:'max-flow/v2',
  sources:[{id:'a1',agreementId:'A',capacity:50n},{id:'a2',agreementId:'A',capacity:50n}],
  demands:[{id:'e1',categoryId:'E',amount:40n},{id:'e2',categoryId:'E',amount:40n},{id:'s1',categoryId:'S',amount:50n}],
  agreements:[{id:'A',capacity:100n,categories:[{id:'E',capacity:60n},{id:'S',capacity:50n}]}],
  eligibility:[{agreementId:'A',demandId:'e1',capacity:40n},{agreementId:'A',demandId:'e2',capacity:40n},{agreementId:'A',demandId:'s1',capacity:50n}]});
const reject=(f,status='InvalidInput')=>assert.throws(f,e=>e.status===status);
const h=n=>n.toString(16).padStart(64,'0');const ref=n=>`${h(n)}#0`;
const policy='ab'.repeat(28),funder='cd'.repeat(28),A=h(10),E1=h(21),E2=h(22),S1=h(23),C1=h(31),C2=h(32);
const st=(id,r)=>({id,ref:ref(r),projectPolicy:policy,technicalDeposit:2_000_000n});
const snapshot=()=>({profile:'nominal-snapshot/v1',projectPolicy:policy,rootRef:ref(1),phase:'Open',
  agreements:[{...st(A,10),version:3,funder,totalLimit:100n,spent:0n,
    categories:[{id:'45',limit:60n,spent:0n},{id:'53',limit:50n,spent:0n}],
    needs:[{id:E1,categoryId:'45',limit:40n,spent:0n},{id:E2,categoryId:'45',limit:40n,spent:0n},{id:S1,categoryId:'53',limit:50n,spent:0n}]}],
  commitments:[{...st(C1,31),version:1,agreementId:A,funder,contributed:50n,disbursed:0n,refunded:0n,balance:50n},{...st(C2,32),version:1,agreementId:A,funder,contributed:50n,disbursed:0n,refunded:0n,balance:50n}],
  needs:[{...st(E1,21),categoryId:'45',approved:40n,paid:0n},{...st(E2,22),categoryId:'45',approved:40n,paid:0n},{...st(S1,23),categoryId:'53',approved:50n,paid:0n}]});
const solve=p=>{const r=solveBounded(p);assert.equal(r.status,'Optimal');return r;};

test('v2 roundtrip canónico de problema y solución',()=>{const p=problem(),r=solve(p);assert.deepEqual(v2.decodeProblem(v2.encodeProblem(p)),p);assert.deepEqual(v2.decodeSolution(p,v2.encodeSolution(p,r)),r);});
test('huellas de problema y solución calculadas sobre los bytes UTF-8',()=>{const p=problem(),r=solve(p);for(const [text,hash] of [[v2.encodeProblem(p),v2.problemHash(p)],[v2.encodeSolution(p,r),v2.solutionHash(p,r)]])assert.equal(createHash('sha256').update(text).digest('hex'),hash);});
test('huella independiente del orden de todos los conjuntos',()=>{const p=problem(),q=structuredClone(p),r=solve(p),s=structuredClone(r);for(const k of ['sources','demands','agreements','eligibility'])q[k].reverse();q.agreements[0].categories.reverse();for(const k of ['allocations','remainingSources','uncoveredDemands'])s[k].reverse();for(const k of ['agreementIds','categories','demandIds'])s.certificate[k].reverse();assert.equal(v2.problemHash(p),v2.problemHash(q));assert.equal(v2.solutionHash(p,r),v2.solutionHash(q,s));});
test('certificado no trivial por categoría también se intercambia',()=>{const p=problem();p.agreements[0].categories[1].capacity=0n;const r=solve(p);assert.equal(r.total,60n);assert.deepEqual(v2.decodeSolution(p,v2.encodeSolution(p,r)),r);});
test('solución factible no óptima intercambiable sin certificado',()=>{const p=problem(),r={status:'Feasible',allocations:[],total:0n,remainingSources:p.sources.map(s=>({id:s.id,amount:s.capacity})),uncoveredDemands:p.demands.map(d=>({id:d.id,amount:d.amount}))};assert.deepEqual(v2.decodeSolution(p,v2.encodeSolution(p,r)),r);});
test('problema vacío y resultado cero',()=>{const p={profile:'max-flow/v2',sources:[],demands:[],agreements:[],eligibility:[]},r=solve(p);assert.equal(r.total,0n);assert.deepEqual(v2.decodeSolution(p,v2.encodeSolution(p,r)),r);});
test('total superior a 256 bits sin pérdida de precisión',()=>{const p=problem(),m=2n**256n-1n; p.sources=[{id:'a',agreementId:'A',capacity:m},{id:'b',agreementId:'B',capacity:m}];p.demands=[{id:'x',categoryId:'E',amount:m},{id:'y',categoryId:'E',amount:m}];p.agreements=['A','B'].map(id=>({id,capacity:m,categories:[{id:'E',capacity:m}]}));p.eligibility=[{agreementId:'A',demandId:'x',capacity:m},{agreementId:'B',demandId:'y',capacity:m}];const r=solve(p);assert.equal(r.total,2n*m);assert.equal(v2.decodeSolution(p,v2.encodeSolution(p,r)).total,2n*m);});
test('v1 y v2 no se degradan ni se confunden',()=>{const p=problem(),old={profile:'max-flow/v1',sources:[],demands:[],eligibility:[]};reject(()=>v1.encodeProblem(p),'Unsupported');reject(()=>v2.encodeProblem(old),'Unsupported');reject(()=>v2.decodeProblem(v1.encodeProblem(old)),'Unsupported');reject(()=>v1.decodeProblem(v2.encodeProblem(p)),'Unsupported');});
for(const [name,edit,status] of [
 ['espacio extra',s=>s+' '],['clave duplicada',s=>s.replace('"kind":"problem"','"kind":"problem","kind":"problem"')],['decimal con cero inicial',s=>s.replace('"50"','"050"')],['decimal numérico',s=>s.replace('"50"','50')],['decimal negativo',s=>s.replace('"50"','"-50"')],['versión desconocida',s=>s.replace('allocation-exchange/v2','allocation-exchange/v9'),'Unsupported'],['Unicode inválido',s=>s.replace('"a1"','"\\ud800"')],['exceso individual de 256 bits',s=>s.replace('"50"',`"${2n**256n}"`),'Unknown'],
])test(`rechaza mensaje: ${name}`,()=>reject(()=>v2.decodeProblem(edit(v2.encodeProblem(problem()))),status));
test('rechaza categorías no ordenadas en el mensaje',()=>{const p=JSON.parse(v2.encodeProblem(problem()));p.problem.agreements[0].categories.reverse();reject(()=>v2.decodeProblem(JSON.stringify(p)));});
test('rechaza solución de otro problema y saldo adulterado',()=>{const p=problem(),r=solve(p),q=structuredClone(p);q.sources[0].capacity=49n;reject(()=>v2.decodeSolution(q,v2.encodeSolution(p,r)));r.remainingSources[0].amount+=1n;reject(()=>v2.encodeSolution(p,r));});
test('rechaza corte adulterado aun con total correcto',()=>{const p=problem(),r=solve(p);r.certificate.categories.push({agreementId:'A',categoryId:'inventada'});reject(()=>v2.encodeSolution(p,r));});
test('rechaza Unknown y Feasible con certificado',()=>{const p=problem(),r=solve(p);reject(()=>v2.encodeSolution(p,{status:'Unknown'}));r.status='Feasible';reject(()=>v2.encodeSolution(p,r));});
test('límite de mensaje antes de JSON.parse',()=>reject(()=>v2.decodeProblem(' '.repeat(v2.MAX_MESSAGE_BYTES+1)),'Unknown'));
test('proyección nominal excluye depósitos y respeta los tres niveles',()=>{const s=snapshot(),before=structuredClone(s),p=projectNominal(s),r=solve(p.problem);assert.equal(r.total,100n);assert.equal(r.allocations.filter(l=>[E1,E2].includes(l.demandId)).reduce((x,l)=>x+l.amount,0n),60n);assert.deepEqual(s,before);assert.equal(p.context.problemHash,v2.problemHash(p.problem));assert.equal(prepareNominalLines(s,p.contextHash,r).lines.reduce((x,l)=>x+l.amount,0n),100n);});
test('mismas referencias y distinto orden de entrada mantienen contexto',()=>{const s=snapshot(),p=projectNominal(s);s.commitments.reverse();s.needs.reverse();assert.deepEqual(projectNominal(s),p);});
test('una nueva referencia cambia contexto aunque el problema sea idéntico',()=>{const s=snapshot(),p=projectNominal(s),r=solve(p.problem);s.commitments[0].ref=ref(333);const q=projectNominal(s);assert.equal(q.context.problemHash,p.context.problemHash);assert.notEqual(q.contextHash,p.contextHash);reject(()=>prepareNominalLines(s,p.contextHash,r));});
test('cambio de raíz invalida esta instantánea de planificación',()=>{const s=snapshot(),p=projectNominal(s),r=solve(p.problem);s.rootRef=ref(2);reject(()=>prepareNominalLines(s,p.contextHash,r));});
test('líneas canónicas se vinculan por identidad económica, no orden de UTxO',()=>{const s=snapshot();s.commitments[0].ref=ref(999);const p=projectNominal(s),r=solve(p.problem),out=prepareNominalLines(s,p.contextHash,r);assert.equal(out.lines[0].commitmentRef,ref(999));assert.ok(out.lines.every(l=>l.amount>0n));});
test('prepara líneas de solución verificada, rechaza línea alterada',()=>{const s=snapshot(),p=projectNominal(s),r=solve(p.problem);r.allocations[0].amount+=1n;reject(()=>prepareNominalLines(s,p.contextHash,r));});
test('necesidad futura no registrada: no genera arista ni demanda ficticia',()=>{const s=snapshot();s.needs.pop();const p=projectNominal(s);assert.equal(p.problem.eligibility.length,2);assert.equal(solve(p.problem).total,60n);});
test('no se suma capital prometido, ni se aceptan restricciones omitidas',()=>{const s=snapshot();s.commitments[0].promise=50n;reject(()=>projectNominal(s),'Unsupported');});
// Estado posterior construido con aritmética independiente del proyector y AE.
function applyObserved(s,payments){
  for(const [cid,nid,amount] of payments){
    const c=s.commitments.find(c=>c.id===cid),n=s.needs.find(n=>n.id===nid),a=s.agreements.find(a=>a.id===c.agreementId);
    c.balance-=amount;c.disbursed+=amount;n.paid+=amount;a.spent+=amount;
    a.categories.find(k=>k.id===n.categoryId).spent+=amount;a.needs.find(r=>r.id===nid).spent+=amount;
  }
  for(const x of [...s.commitments,...s.needs,...s.agreements])x.ref=x.ref.replace('#0','#1');
}
test('vertical nominal: pago parcial, reobservación y consumo compartido residual',()=>{const s=snapshot();const old=projectNominal(s);applyObserved(s,[[C1,E1,40n],[C2,E2,20n]]);const p=projectNominal(s),r=solve(p.problem);assert.equal(r.total,40n);assert.equal(p.problem.agreements[0].categories[0].capacity,0n);assert.equal(p.problem.eligibility.find(e=>e.demandId===E1).capacity,0n);assert.ok(r.allocations.every(l=>l.demandId===S1));assert.notEqual(p.contextHash,old.contextHash);assert.equal(verifyOptimality(p.problem,r).status,'Optimal');});
test('nuevo aporte con historial conservado no reinicia los límites',()=>{const s=snapshot();applyObserved(s,[[C1,E1,40n],[C2,E2,20n]]);s.commitments=[{...st(h(33),33),version:1,agreementId:A,funder,contributed:100n,disbursed:0n,refunded:0n,balance:100n}];const p=projectNominal(s);assert.equal(solve(p.problem).total,40n);assert.equal(p.problem.agreements[0].capacity,40n);});
test('reducción de límite bajo consumo conserva historial y bloquea nuevo gasto',()=>{const s=snapshot();applyObserved(s,[[C1,E1,40n]]);s.agreements[0].totalLimit=30n;const p=projectNominal(s);assert.equal(p.problem.agreements[0].capacity,0n);assert.equal(solve(p.problem).total,0n);});
test('dos acuerdos independientes no comparten el contador por error',()=>{const s=snapshot(),b=structuredClone(s.agreements[0]);b.id=h(11);b.ref=ref(11);b.totalLimit=30n;s.agreements.push(b);s.commitments[1].agreementId=b.id;const p=projectNominal(s);assert.equal(solve(p.problem).total,80n);});
for(const [name,mutate,status] of [
 ['fase Closing',s=>s.phase='Closing','Unsupported'],['perfil desconocido',s=>s.profile='dual','Unsupported'],['proyecto ajeno',s=>s.needs[0].projectPolicy='ff'.repeat(28)],['UTxO repetido',s=>s.needs[0].ref=s.rootRef],['identidad repetida',s=>s.needs[1].id=s.needs[0].id],['referencia no canónica',s=>s.needs[0].ref=h(1)+'#01'],['compromiso histórico',s=>s.commitments[0].version=0],['acuerdo inexistente',s=>s.commitments[0].agreementId=h(55)],['financiador incorrecto',s=>s.commitments[0].funder='00'.repeat(28)],['saldo inventado',s=>s.commitments[0].balance+=1n],['devolución previa',s=>{s.commitments[0].refunded=1n;s.commitments[0].balance-=1n;}],['depósito cero',s=>s.commitments[0].technicalDeposit=0n],['necesidad sobrepagada',s=>s.needs[0].paid=41n],['categoría incompatible',s=>s.needs[0].categoryId='53'],['consumo total incoherente',s=>s.agreements[0].spent=1n],['consumo de categoría incoherente',s=>{s.agreements[0].spent=1n;s.agreements[0].categories[0].spent=1n;}],['categorías desordenadas',s=>s.agreements[0].categories.reverse()],['relaciones duplicadas',s=>s.agreements[0].needs.push({...s.agreements[0].needs[0]})],['consumo de acuerdos superior al pagado',s=>{s.agreements[0].spent=1n;s.agreements[0].categories[0].spent=1n;s.agreements[0].needs[0].spent=1n;}],['consumo de compromiso superior al acuerdo',s=>{s.commitments[0].balance-=1n;s.commitments[0].disbursed=1n;}],['cantidad Number',s=>s.commitments[0].balance=50],['cantidad demasiado grande',s=>s.agreements[0].totalLimit=2n**256n,'Unknown'],['regla particular no soportada',s=>s.commitments[0].allowedCategories=['45'],'Unsupported'],['moneda dual no soportada',s=>s.currency='ARS','Unsupported'],
])test(`proyección rechaza ${name}`,()=>{const s=snapshot();mutate(s);reject(()=>projectNominal(s),status);});
test('vector canónico v2 fijo: problema, solución y SHA-256',()=>{
  const p={profile:'max-flow/v2',sources:[{id:'A',agreementId:'G',capacity:5n}],demands:[{id:'N',categoryId:'E',amount:6n}],agreements:[{id:'G',capacity:4n,categories:[{id:'E',capacity:3n}]}],eligibility:[{agreementId:'G',demandId:'N',capacity:2n}]},r=solve(p);
  assert.equal(v2.problemHash(p),'163dcf2a9d629411e7a8677f9906324e0fa12930890a3a195a6e54fb88fe8335');
  assert.equal(v2.solutionHash(p,r),'8c48a9aee3e79f0e1f108acb2401a1db30913cbc36513fcf79fabada7d4eada5');
});
test('identidades y referencias con salto final se rechazan',()=>{const s=snapshot();s.needs[0].ref+='\n';reject(()=>projectNominal(s));const q=snapshot();q.needs[0].categoryId='4\n';reject(()=>projectNominal(q));});
test('729 instancias: ida y vuelta, corte y hash estable sin alterar cantidades',()=>{
  for(let i=0;i<729;i++){
    let t=i;const v=Array.from({length:6},()=>{const n=BigInt(t%3);t=Math.floor(t/3);return n;});
    const p={profile:'max-flow/v2',sources:[{id:'A',agreementId:'G',capacity:v[0]},{id:'B',agreementId:'G',capacity:v[1]}],demands:[{id:'N',categoryId:'E',amount:v[2]},{id:'M',categoryId:'E',amount:v[3]}],agreements:[{id:'G',capacity:v[4],categories:[{id:'E',capacity:v[5]}]}],eligibility:[{agreementId:'G',demandId:'N',capacity:2n},{agreementId:'G',demandId:'M',capacity:2n}]};
    const q=v2.decodeProblem(v2.encodeProblem(p)),r=solve(q),wire=v2.encodeSolution(q,r),decoded=v2.decodeSolution(p,wire);
    assert.equal(r.total,[v[0]+v[1],v[2]+v[3],v[4],v[5]].reduce((a,b)=>a<b?a:b));
    assert.equal(v2.encodeSolution(p,decoded),wire);assert.equal(v2.problemHash(p),v2.problemHash(q));
  }
});
