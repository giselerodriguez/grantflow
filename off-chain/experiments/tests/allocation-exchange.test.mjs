import test from 'node:test';
import assert from 'node:assert/strict';
import { solveBounded } from '../../allocation-engine/solve.mjs';
import {
  encodeProblem, decodeProblem, problemHash, encodeSolution, decodeSolution, solutionHash,
  MAX_MESSAGE_BYTES,
} from '../../allocation-engine/exchange.mjs';

const example = () => ({ profile: 'max-flow/v1',
  sources: [{ id: 'A', capacity: 70n }, { id: 'B', capacity: 60n }],
  demands: [{ id: 'E', amount: 100n }, { id: 'S', amount: 30n }],
  eligibility: [{ sourceId: 'A', demandId: 'E' }, { sourceId: 'A', demandId: 'S' }, { sourceId: 'B', demandId: 'E' }],
});
const error = (fn, status = 'InvalidInput') => assert.throws(fn, { status });
const change = (text, fn) => { const parsed = JSON.parse(text); fn(parsed); return JSON.stringify(parsed); };
const canonical = '{"version":"allocation-exchange/v1","kind":"problem","problem":{"profile":"max-flow/v1","sources":[{"id":"A","capacity":"70"},{"id":"B","capacity":"60"}],"demands":[{"id":"E","amount":"100"},{"id":"S","amount":"30"}],"eligibility":[{"sourceId":"A","demandId":"E"},{"sourceId":"A","demandId":"S"},{"sourceId":"B","demandId":"E"}]}}';

test('vector canónico con SHA-256 independiente', () => {
  assert.equal(encodeProblem(example()), canonical);
  assert.equal(problemHash(example()), '130f3e130133717e85e4a67c490e26566b62e7032665a0cdec055e1c8e3c392a');
  assert.deepEqual(decodeProblem(canonical), example());
});
test('permutación de fuentes, demandas, aristas y campos no altera la huella', () => {
  const p = example();
  p.sources.reverse(); p.demands.reverse(); p.eligibility.reverse();
  p.sources = p.sources.map(({id,capacity}) => ({capacity,id}));
  assert.equal(encodeProblem(p), canonical);
  assert.deepEqual(solveBounded(decodeProblem(encodeProblem(p))), solveBounded(example()));
});
test('cambiar capacidad, demanda, relación o identidad altera la huella', () => {
  for (const mutate of [p=>p.sources[0].capacity++, p=>p.demands[0].amount++, p=>p.eligibility.pop(), p=>{p.sources[0].id='C'; for(const e of p.eligibility) if(e.sourceId==='A')e.sourceId='C';}]) {
    const p=example(); mutate(p); assert.notEqual(problemHash(p), problemHash(example()));
  }
});
test('cantidades superiores a entero seguro y total superior a 256 bits', () => {
  const max=(1n<<256n)-1n; const p=example();
  for(const s of p.sources)s.capacity=max;
  for(const d of p.demands)d.amount=max;
  const decoded=decodeProblem(encodeProblem(p)); assert.deepEqual(decoded,p);
  const s=solveBounded(decoded); assert.equal(s.total,2n*max);
  assert.deepEqual(decodeSolution(p,encodeSolution(p,s)),s);
});
for (const value of [70, '070', '-1', '+1', '1e2', '1.0', ' 1', '1\n', '', null]) {
  test(`rechaza cantidad JSON ${JSON.stringify(value)}`, () => error(()=>decodeProblem(change(canonical,x=>x.problem.sources[0].capacity=value))));
}
test('rechaza cantidad demasiado grande antes de convertirla', () => error(()=>decodeProblem(change(canonical,x=>x.problem.sources[0].capacity='9'.repeat(1000))), 'Unknown'));
test('rechaza claves duplicadas aunque tengan el mismo valor', () => error(()=>decodeProblem(canonical.replace('"capacity":"70"','"capacity":"70","capacity":"70"'))));
test('rechaza JSON no canónico: espacios, orden, escapes alternativos', () => {
  for (const text of [canonical+'\n', canonical.replace('"id":"A","capacity":"70"','"capacity":"70","id":"A"'), canonical.replace('"A"','"\\u0041"')]) error(()=>decodeProblem(text));
});
test('rechaza JSON inválido, tipo de mensaje distinto y versión desconocida', () => {
  error(()=>decodeProblem('{')); error(()=>decodeProblem(canonical.replace('"problem"','"solution"')));
  error(()=>decodeProblem(canonical.replace('allocation-exchange/v1','allocation-exchange/v2')), 'Unsupported');
});
test('no descarta restricciones desconocidas', () => error(()=>decodeProblem(change(canonical,x=>x.problem.minimum='1')), 'Unsupported'));
test('rechaza relaciones duplicadas y referencias huérfanas', () => {
  error(()=>decodeProblem(change(canonical,x=>x.problem.eligibility.push(x.problem.eligibility[0]))));
  error(()=>decodeProblem(change(canonical,x=>x.problem.eligibility[0].sourceId='Z')));
});
test('identidades Unicode opacas: sin normalización ni orden regional', () => {
  const p={ profile:'max-flow/v1',sources:['é','e\u0301','😀','Z','a'].map(id=>({id,capacity:0n})),demands:[],eligibility:[] };
  assert.deepEqual(decodeProblem(encodeProblem(p)).sources.map(x=>x.id),['Z','a','e\u0301','é','😀']);
  p.sources[0].id='\ud800'; error(()=>encodeProblem(p));
});
test('limita tamaño del mensaje e identidades', () => {
  error(()=>decodeProblem(' '.repeat(MAX_MESSAGE_BYTES+1)), 'Unknown');
  const p=example(); p.sources[0].id='x'.repeat(129); error(()=>encodeProblem(p),'Unknown');
});
test('resultado óptimo verificado, ligado al problema y reproducible', () => {
  const p=example(), s=solveBounded(p), text=encodeSolution(p,s);
  assert.equal(s.total,130n); assert.deepEqual(decodeSolution(p,text),s);
  assert.equal(JSON.parse(text).problemHash,problemHash(p));
  assert.equal(solutionHash(p,s).length,64); assert.notEqual(solutionHash(p,s),problemHash(p));
  s.allocations.reverse(); s.remainingSources.reverse(); s.uncoveredDemands.reverse(); s.certificate.sourceIds.reverse(); s.certificate.demandIds.reverse();
  assert.equal(encodeSolution(p,s),text);
});
test('rechaza solución asociada a otro problema y huella adulterada', () => {
  const p=example(), text=encodeSolution(p,solveBounded(p)); const other=example(); other.sources[0].capacity++;
  error(()=>decodeSolution(other,text)); error(()=>decodeSolution(p,change(text,x=>x.problemHash='0'.repeat(64))));
});
test('rechaza total, saldo, asignación y certificado adulterados', () => {
  const p=example(), text=encodeSolution(p,solveBounded(p));
  for(const mutate of [x=>x.solution.total='129', x=>x.solution.remainingSources[0].amount='1', x=>x.solution.allocations[0].amount='0', x=>x.solution.certificate.sourceIds.push('A')]) error(()=>decodeSolution(p,change(text,mutate)));
});
test('soluciones factibles no se presentan como óptimas', () => {
  const p=example(); const s={status:'Feasible',allocations:[],total:0n,remainingSources:p.sources.map(x=>({id:x.id,amount:x.capacity})),uncoveredDemands:p.demands};
  assert.deepEqual(decodeSolution(p,encodeSolution(p,s)),s);
  error(()=>encodeSolution(p,{...s,status:'Optimal',certificate:{sourceIds:[],demandIds:[]}}));
  error(()=>encodeSolution(p,{...s,certificate:{sourceIds:[],demandIds:[]}}));
});
test('resultados óptimos distintos tienen distintas huellas de solución', () => {
  const p={profile:'max-flow/v1',sources:[{id:'A',capacity:1n},{id:'B',capacity:1n}],demands:[{id:'X',amount:1n}],eligibility:[{sourceId:'A',demandId:'X'},{sourceId:'B',demandId:'X'}]};
  const a=solveBounded(p), b=solveBounded({...p,sources:[...p.sources].reverse()});
  assert.equal(a.total,b.total); assert.notEqual(solutionHash(p,a),solutionHash(p,b));
});
test('no serializa Unknown, InvalidInput ni Unsupported como soluciones', () => {
  for(const status of ['Unknown','InvalidInput','Unsupported']) error(()=>encodeSolution(example(),{status,reason:'prueba'}));
});
test('no modifica las entradas y no admite campos ajenos al dominio matemático', () => {
  const p=example(), s=solveBounded(p), before=structuredClone({p,s});
  encodeSolution(p,s); assert.deepEqual({p,s},before);
  error(()=>encodeProblem({...p,projectId:'P'}),'Unsupported');
  error(()=>encodeSolution(p,{...s,authorized:true}));
});
