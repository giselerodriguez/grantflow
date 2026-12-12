import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {dualFixture} from '../lib/dual-vertical-fixture.mjs';
import {encodeDualProject,decodeDualProject,encodeDualFinancialDatum,decodeDualFinancialDatum,encodeDualOrderNode,decodeDualOrderNode,encodeDualLine,decodeDualLine} from '../../coordination/dual-ledger-data.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const f=s=>dualFixture('aa'.repeat(28),s,{validFrom:1700000000000n,validUntil:1700000060000n},hash);
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v);
const con=(alternative,...fields)=>({alternative,fields});
const roundtrip=(data,read,write)=>assert.deepEqual(write(read(data)),data);
const reject=(data,read,mutations)=>{for(const mutate of mutations){const d=structuredClone(data);mutate(d);assert.throws(()=>read(d));}};
const single=f('single');
const [c,a,n,r]=single.before.map(x=>x.data);

test('raíz: orden y tipos de los 19 campos según Aiken',()=>{
 const p=decodeDualProject(single.root.data);assert.equal(p.projectPolicy,'aa'.repeat(28));assert.equal(p.currency,'415253');assert.equal(p.phase,'Open');assert.equal(p.Q,10n);assert.equal(p.p,7n);assert.equal(p.q,10n);assert.equal(p.technicalDeposit,10000000n);roundtrip(single.root.data,decodeDualProject,encodeDualProject);
 for(const phase of ['Closing','Closed'])assert.equal(decodeDualProject(encodeDualProject({...p,phase})).phase,phase);
});
test('datum financiero: alternativas, semilla, importes y autorización',()=>{
 const C=decodeDualFinancialDatum(c),A=decodeDualFinancialDatum(a),N=decodeDualFinancialDatum(n);
 assert.equal(C.kind,'commitment');assert.equal(C.seed.outputIndex,0);assert.equal(C.commitment.contributed,20000000n);assert.equal(A.kind,'agreement');assert.equal(A.agreement.state.budget.totalLimit,70000000n);assert.equal(N.kind,'need');assert.equal(N.need.authorization.limit,70000000n);assert.equal(N.need.state.paid,0n);
 for(const d of [c,a,n])roundtrip(d,decodeDualFinancialDatum,encodeDualFinancialDatum);
});
test('registro: None/Some, recibo y propietario',()=>{
 assert.equal(decodeDualOrderNode(r).key,null);assert.equal(decodeDualOrderNode(r).receipt,null);
 const d=single.after.at(-1).data,x=decodeDualOrderNode(d);assert.equal(x.key,single.orderId);assert.equal(x.receipt.contentHash,single.content);assert.equal(x.receipt.nominalTotal,single.total);assert.equal(x.depositOwner,single.payer);
 for(const d of [r,...single.after.slice(-2).map(x=>x.data)])roundtrip(d,decodeDualOrderNode,encodeDualOrderNode);
});
test('línea: importes bigint y orden explícito',()=>{const d=single.order.fields[1].fields[5][0];const l=decodeDualLine(d);assert.equal(l.lovelace,10000000n);assert.equal(l.quanta,70000000n);roundtrip(d,decodeDualLine,encodeDualLine);reject(d,decodeDualLine,[x=>x.fields[6]=0n,x=>x.fields[7]=-1n,x=>x.fields[2]=1,x=>x.fields[5]='aa']);});
test('raíz: rechaza aridad, fase, moneda, ventana y tasa no canónica',()=>reject(single.root.data,decodeDualProject,[x=>x.fields.pop(),x=>x.alternative=1,x=>x.fields[1]=con(3),x=>x.fields[5]='616161',x=>x.fields[2]=1,x=>x.fields[8]=3n,x=>x.fields[14]=con(0,2n,1n),x=>x.extra=1]));
test('compromiso: rechaza semilla, saldo adulterado y referencias fuera de dominio',()=>reject(c,decodeDualFinancialDatum,[x=>x.fields[0].fields[1]=65536n,x=>x.fields[0].fields[0]='aa',x=>x.fields[1].fields[7]++,x=>x.fields[1].fields[8]=0n,x=>x.fields[1].fields[4]=1]));
test('acuerdo: rechaza presupuesto inconsistente y categorías duplicadas',()=>reject(a,decodeDualFinancialDatum,[x=>x.fields[0].fields[0].fields[2].fields[1]=1n,x=>{const cats=x.fields[0].fields[0].fields[2].fields[2];cats.push(structuredClone(cats[0]));},x=>x.fields[0].fields[1]=0n]));
test('necesidad: rechaza modo, vínculo autorización y versiones inválidas',()=>reject(n,decodeDualFinancialDatum,[x=>x.fields[0].fields[0].fields[0].fields[5]=con(2),x=>x.fields[0].fields[2].fields[1]='bb'.repeat(32),x=>x.fields[0].fields[2].fields[2]=0n,x=>x.fields[0].fields[1]=0n]));
test('registro: rechaza recibo sin clave, clave sin recibo y sucesor no creciente',()=>{const d=single.after.at(-1).data;reject(d,decodeDualOrderNode,[x=>x.fields[1].fields[0]=con(1),x=>x.fields[2]=con(1),x=>x.fields[1].fields[1]=structuredClone(x.fields[1].fields[0]),x=>x.fields[4]='aa']);});
test('historial reconocido por encima de límite revisado no se borra',()=>{const x=decodeDualFinancialDatum(n);x.need.state.paid=10n;x.need.authorization.limit=5n;assert.deepEqual(decodeDualFinancialDatum(encodeDualFinancialDatum(x)),x);});
test('rechaza arrays dispersos y constructores no canónicos',()=>{reject(c,decodeDualFinancialDatum,[x=>delete x.fields[0],x=>x.fields.foo=1,x=>x.alternative=3]);});
const baseline=JSON.parse(readFileSync(new URL('../fixtures/dual-ledger-data-c5h.json',import.meta.url),'utf8'));
for(const [scenario,digest] of Object.entries(baseline))test(`compatibilidad C5H ${scenario}`,()=>{
 const x=f(scenario);assert.equal(hash(json(x)),digest);
 roundtrip(x.root.data,decodeDualProject,encodeDualProject);
 for(const y of x.before.slice(0,-1).concat(x.after.slice(0,-2)))roundtrip(y.data,decodeDualFinancialDatum,encodeDualFinancialDatum);
 for(const y of [x.before.at(-1),...x.after.slice(-2)])roundtrip(y.data,decodeDualOrderNode,encodeDualOrderNode);
 for(const l of x.order.fields[1].fields[5])roundtrip(l,decodeDualLine,encodeDualLine);
});
