// Frontera de aplicación: proyección de datos normalizados, NO autenticación de ledger.
import { createHash } from 'node:crypto';
import { array, quantity, record, requireBudget, requireValid, ContractError, OPERATING_LIMITS as L } from '../allocation-engine/model.mjs';
import { encodeProblem, decodeProblem, encodeSolution } from '../allocation-engine/shared-exchange.mjs';

const PROFILE = 'nominal-snapshot/v1';
const cmp = (a,b)=>a<b?-1:a>b?1:0;
const byId = (a,b)=>cmp(a.id,b.id);
const residual = (limit,spent)=>limit>spent?limit-spent:0n;
const hash = text=>createHash('sha256').update(text,'utf8').digest('hex');
function hex(value,min,max=min){
  requireValid(typeof value==='string' && value.length>=2*min && value.length<=2*max && value.length%2===0 && !/[^0-9a-f]/.test(value),'identidad hexadecimal inválida');
  return value;
}
function ref(value){
  requireValid(typeof value==='string' && !/\s/.test(value) && /^[0-9a-f]{64}#(?:0|[1-9][0-9]{0,4})$/.test(value) && Number(value.split('#')[1])<=65535,'referencia inválida');
  return value;
}
function q(value){const n=quantity(value,'cantidad nominal');requireBudget(n<2n**256n,'magnitud nominal');return n;}
function bounded(value,max){const a=array(value,'estados');requireBudget(a.length<=max,'cantidad de estados');return a;}
function add(m,key,value){m.set(key,(m.get(key)??0n)+value);}
function unique(map,key,value){requireValid(!map.has(key),'identidad duplicada');map.set(key,value);}

export function projectNominal(snapshot){
  record(snapshot,['profile','projectPolicy','rootRef','phase','agreements','commitments','needs'],'snapshot','Unsupported');
  if(snapshot.profile!==PROFILE || snapshot.phase!=='Open') throw new ContractError('Unsupported','sólo snapshot nominal de proyecto Open');
  const policy=hex(snapshot.projectPolicy,28), rootRef=ref(snapshot.rootRef), refs=new Set([rootRef]);
  const agreements=new Map(), needs=new Map(), sources=new Map();
  function state(s,fields){
    record(s,['id','ref','projectPolicy',...fields],'estado','Unsupported');
    const id=hex(s.id,32), r=ref(s.ref);
    requireValid(s.projectPolicy===policy && !refs.has(r),'proyecto incorrecto o referencia repetida');
    refs.add(r);return id;
  }
  for(const n of bounded(snapshot.needs,L.demands)){
    const id=state(n,['categoryId','approved','paid','technicalDeposit']);
    hex(n.categoryId,1,32);
    requireValid(q(n.approved)>0n && q(n.paid)<=n.approved && q(n.technicalDeposit)>0n,'necesidad inválida');
    unique(needs,id,n);
  }
  let relationCount=0, categoryCount=0;
  const reportedPaid=new Map();
  for(const a of bounded(snapshot.agreements,L.sources)){
    const id=state(a,['version','funder','totalLimit','spent','categories','needs','technicalDeposit']);
    requireValid(a.version===3 && q(a.technicalDeposit)>0n,'acuerdo inválido');hex(a.funder,28);q(a.totalLimit);q(a.spent);
    const categories=new Map(), relations=new Map(), sums=new Map();let last='',total=0n;
    const cats=bounded(a.categories,16);requireValid(cats.length>0,'categorías vacías');
    categoryCount+=cats.length;requireBudget(categoryCount<=L.relations,'categorías totales');
    for(const c of cats){
      record(c,['id','limit','spent'],'categoría','Unsupported');hex(c.id,1,32);
      requireValid(last<c.id,'categorías no canónicas');last=c.id;q(c.limit);q(c.spent);total+=c.spent;categories.set(c.id,c);
    }
    requireValid(total===a.spent,'consumo total inconsistente');last='';
    const rs=bounded(a.needs,32);relationCount+=rs.length;requireBudget(relationCount<=L.relations,'relaciones totales');
    for(const r of rs){
      record(r,['id','categoryId','limit','spent'],'relación','Unsupported');hex(r.id,32);hex(r.categoryId,1,32);
      requireValid(last<r.id && categories.has(r.categoryId),'relación no canónica o categoría ausente');last=r.id;q(r.limit);q(r.spent);
      const n=needs.get(r.id);
      if(n){requireValid(n.categoryId===r.categoryId,'categoría de necesidad incompatible');add(reportedPaid,r.id,r.spent);}
      add(sums,r.categoryId,r.spent);relations.set(r.id,r);
    }
    for(const c of cats)requireValid((sums.get(c.id)??0n)===c.spent,'consumo de categoría inconsistente');
    unique(agreements,id,{a,categories,relations});
  }
  for(const [id,paid] of reportedPaid)requireValid(paid<=needs.get(id).paid,'consumo de acuerdos superior a pagos de necesidad');
  const disbursed=new Map();
  for(const s of bounded(snapshot.commitments,L.sources)){
    const id=state(s,['version','agreementId','funder','contributed','disbursed','refunded','balance','technicalDeposit']);
    hex(s.agreementId,32);hex(s.funder,28);const entry=agreements.get(s.agreementId);
    requireValid(entry && entry.a.funder===s.funder && s.version===1,'vínculo de compromiso inválido');
    requireValid(q(s.contributed)>0n && q(s.technicalDeposit)>0n && q(s.refunded)===0n && s.contributed===q(s.disbursed)+q(s.balance),'conservación del compromiso inválida');
    add(disbursed,s.agreementId,s.disbursed);unique(sources,id,s);
  }
  for(const [id,spent] of disbursed)requireValid(spent<=agreements.get(id).a.spent,'consumo de compromisos superior al acuerdo');
  const problem={profile:'max-flow/v2',sources:[],demands:[],agreements:[],eligibility:[]};
  for(const s of sources.values())problem.sources.push({id:s.id,agreementId:s.agreementId,capacity:s.balance});
  for(const n of needs.values())problem.demands.push({id:n.id,categoryId:n.categoryId,amount:n.approved-n.paid});
  for(const {a,categories,relations} of agreements.values()){
    problem.agreements.push({id:a.id,capacity:residual(a.totalLimit,a.spent),categories:[...categories.values()].map(c=>({id:c.id,capacity:residual(c.limit,c.spent)}))});
    for(const r of relations.values())if(needs.has(r.id))problem.eligibility.push({agreementId:a.id,demandId:r.id,capacity:residual(r.limit,r.spent)});
  }
  // El mismo formato canónico fija el orden de exploración de AE y la huella.
  const text=encodeProblem(problem), canonical=decodeProblem(text), digest=hash(text);
  const bindings=map=>[...map.values()].map(s=>({id:s.id,ref:s.ref})).sort(byId);
  const context={version:'nominal-projection/v1',projectPolicy:policy,rootRef,problemHash:digest,
    agreements:bindings(new Map([...agreements].map(([id,e])=>[id,e.a]))),sources:bindings(sources),demands:bindings(needs)};
  return {problem:canonical,context,contextHash:hash(JSON.stringify(context))};
}

// Sólo propuesta de líneas, sin redeemer, firma, autorización ni prueba de vigencia.
// Se vuelve a proyectar el snapshot y se exige el mismo contexto observado.
export function prepareNominalLines(snapshot, contextHash, solution){
  const p=projectNominal(snapshot);
  requireValid(p.contextHash===contextHash,'contexto observado diferente; recalcular o revalidar');
  const canonical=JSON.parse(encodeSolution(p.problem,solution)).solution;
  const sources=new Map(p.context.sources.map(s=>[s.id,s.ref])),demands=new Map(p.context.demands.map(d=>[d.id,d.ref]));
  return {contextHash,lines:canonical.allocations.map(l=>({commitmentRef:sources.get(l.sourceId),needRef:demands.get(l.demandId),amount:BigInt(l.amount)}))};
}
