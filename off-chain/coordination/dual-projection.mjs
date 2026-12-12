// FIX-003F1. Proyección de snapshot normalizado; NO autentica ledger, permisos ni firmas.
// Un contexto de autorización común ya interpretado por el futuro autenticador.
import {createHash} from 'node:crypto';
import {requireValid, requireBudget, OPERATING_LIMITS as L} from '../allocation-engine/model.mjs';
import {encodeProblem, decodeProblem, problemHash, encodeSolution} from '../allocation-engine/shared-exchange.mjs';
import {deriveRate, recognize, residualBudget, fullRequiredLovelace, MAX_U64, MAX_QUANTA} from './dual-arithmetic.mjs';
import {validDualNeed, needAmounts} from './dual-valuation.mjs';
import {validDualAgreement} from './dual-agreement.mjs';
import {validWindow, withinWindow} from './dual-time.mjs';

const require = requireValid;
const min=(a,b)=>a<b?a:b;
const hex=(s,n)=>typeof s==='string' && s.length===n*2 && !/[^0-9a-f]/.test(s);
const uint=(n,max)=>typeof n==='bigint' && n>=0n && n<=max;
const version=n=>uint(n,MAX_U64)&&n>0n;
const windowOf=s=>({validFrom:s.validFrom,validUntil:s.validUntil});
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function shape(o,keys){
  require(o!==null && typeof o==='object' && Object.getPrototypeOf(o)===Object.prototype &&
    Reflect.ownKeys(o).length===keys.length && keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&d.enumerable&&'value' in d;}),'estructura no soportada');
}
function list(a,max){
  require(Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype,'lista inválida');
  requireBudget(a.length<=max,'cantidad de estados');
  require(Reflect.ownKeys(a).length===a.length+1 && Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d&&d.enumerable&&'value' in d),'lista no densa');
  return a;
}
function reference(r,refs){
  require(typeof r==='string' && r.length<=70 && !/\s/.test(r) && /^[0-9a-f]{64}#(?:0|[1-9][0-9]{0,4})$/.test(r)&&Number(r.split('#')[1])<=65535&&!refs.has(r),'referencia inválida o repetida');refs.add(r);
}
function put(m,id,v){require(!m.has(id),'identidad duplicada');m.set(id,v);}
const sorted=m=>[...m.entries()].sort(([a],[b])=>cmp(a,b)).map(([,v])=>v);
// Sólo se invoca después de validar el esquema completo. BigInt decimal exacto.
const canonical=v=>typeof v==='bigint'?v.toString():Array.isArray(v)?v.map(canonical):v!==null&&typeof v==='object'?Object.fromEntries(Reflect.ownKeys(v).sort(cmp).map(k=>[k,canonical(v[k])])):v;
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v)),'utf8').digest('hex');
const canonProblem=p=>decodeProblem(encodeProblem(p));

export function projectDual(s){
  shape(s,['profile','project','rate','authorization','txWindow','agreements','commitments','needs','selectedFull']);
  // v2: raíz física compartida por proyecto/tasa; referencia común de autorización
  // es el ancla de identificación de una necesidad, no un UTxO adicional.
  const rootBound=s.profile==='dual-snapshot/root-bound-v2';
  require(rootBound||s.profile==='dual-snapshot/v1','perfil no soportado');
  const p=s.project,r=s.rate,a=s.authorization,t=s.txWindow,refs=new Set();
  shape(p,['policy','ref','phase','currency','Q','window']);
  require(hex(p.policy,28)&&p.phase==='Open'&&typeof p.currency==='string'&&p.currency.length===3&&/^[A-Z]{3}$/.test(p.currency)&&validWindow(p.window),'proyecto inválido');reference(p.ref,refs);
  shape(r,['ref','version','p','q','evidenceHash','window']);
  if(rootBound)require(r.ref===p.ref,'tasa no ligada a raíz');else reference(r.ref,refs);
  require(version(r.version)&&hex(r.evidenceHash,32)&&validWindow(r.window),'cotización inválida');
  const k=deriveRate(p.Q,r.p,r.q);require(k!==null,'cotización no representable');
  shape(a,['ref','version','evidenceHash','window','authorityWindow','rulesWindow']);
  if(!rootBound)reference(a.ref,refs);
  require(version(a.version)&&hex(a.evidenceHash,32)&&[a.window,a.authorityWindow,a.rulesWindow].every(validWindow),'autorización inválida');
  require(validWindow(t)&&[p.window,r.window,a.window,a.authorityWindow,a.rulesWindow].every(w=>withinWindow(t,w)),'contexto común fuera de vigencia');
  const agreements=new Map(), sources=new Map(), needs=new Map(), reported=new Map();
  const selected=new Set();
  for(const id of list(s.selectedFull,L.demands)){require(hex(id,32)&&!selected.has(id),'selección íntegra inválida');selected.add(id);}
  for(const n of list(s.needs,L.demands)){
    shape(n,['ref','state','technicalDeposit','authorizedResidual']);reference(n.ref,refs);
    require(validDualNeed(n.state)&&n.state.identity.projectPolicy===p.policy&&uint(n.technicalDeposit,MAX_U64)&&n.technicalDeposit>0n&&uint(n.authorizedResidual,MAX_QUANTA),'necesidad inválida');
    put(needs,n.state.identity.obligationKey,n);
  }
  if(rootBound){
    let anchor=null;
    for(const n of needs.values())if(anchor===null||n.ref<anchor)anchor=n.ref;
    require(anchor!==null&&a.ref===anchor,'ancla de autorización no ligada a necesidad');
  }
  let relations=0,categories=0;
  for(const e of list(s.agreements,L.sources)){
    shape(e,['ref','state','technicalDeposit']);reference(e.ref,refs);
    require(validDualAgreement(e.state)&&e.state.identity.projectPolicy===p.policy&&uint(e.technicalDeposit,MAX_U64)&&e.technicalDeposit>0n,'acuerdo inválido');
    const b=e.state.budget; relations+=b.needs.length;categories+=b.categories.length;
    requireBudget(relations<=L.relations&&categories<=L.relations,'ámbitos totales');
    for(const x of b.needs){const n=needs.get(x.obligationKey);if(n){require(n.state.identity.category===x.category,'categoría incompatible');const paid=(reported.get(x.obligationKey)??0n)+x.spent;require(paid<=n.state.paid,'consumo presupuestario superior al reconocimiento histórico');reported.set(x.obligationKey,paid);}}
    put(agreements,e.state.identity.agreementId,e);
  }
  for(const c of list(s.commitments,L.sources)){
    shape(c,['id','ref','projectPolicy','agreementId','funder','contributed','disbursed','refunded','balance','technicalDeposit','window']);reference(c.ref,refs);
    const e=agreements.get(c.agreementId);
    require(hex(c.id,32)&&c.projectPolicy===p.policy&&e&&c.funder===e.state.identity.funder&&validWindow(c.window),'compromiso inválido');
    require([c.contributed,c.disbursed,c.refunded,c.balance,c.technicalDeposit].every(n=>uint(n,MAX_U64))&&c.contributed>0n&&c.technicalDeposit>0n&&c.contributed===c.disbursed+c.refunded+c.balance,'conservación nominal inválida');
    put(sources,c.id,c);
  }
  // Nunca comparar disbursed (lovelace) con spent (cuantos).
  const problem={profile:'max-flow/v2',sources:[],demands:[],agreements:[],eligibility:[]};
  const activeA=new Set(),activeN=new Set(), diagnostics=[];
  for(const [id,e] of agreements){
    if(!withinWindow(t,windowOf(e.state.terms)))continue;
    activeA.add(id);const b=e.state.budget;
    problem.agreements.push({id,capacity:residualBudget(b.totalLimit,b.spent)/k,categories:b.categories.map(c=>({id:c.category,capacity:residualBudget(c.limit,c.spent)/k}))});
  }
  for(const [id,c] of sources)if(activeA.has(c.agreementId)&&withinWindow(t,c.window))problem.sources.push({id,agreementId:c.agreementId,capacity:c.balance});
  for(const [id,n] of needs){
    const {demand,excess}=needAmounts(n.state),full=n.state.identity.mode==='FULL_REQUIRED',live=withinWindow(t,windowOf(n.state.valuation));
    const allowed=min(demand,n.authorizedResidual);
    let amount=allowed/k,reason=null;
    if(selected.has(id))require(full&&live&&demand>0n&&fullRequiredLovelace(k,demand,n.authorizedResidual)!==null,'selección íntegra vencida, satisfecha, no representable o insuficientemente autorizada');
    if(!live)reason='valuation-outside-window';else if(full&&!selected.has(id))reason='full-not-selected';
    if(reason===null){activeN.add(id);problem.demands.push({id,categoryId:n.state.identity.category,amount});}else amount=0n;
    diagnostics.push({id,demand,excess,authorizedResidual:n.authorizedResidual,unrepresentable:demand%k,projected:amount,reason});
  }
  for(const id of selected)require(activeN.has(id),'necesidad íntegra desconocida');
  for(const [id,e] of agreements)if(activeA.has(id))for(const x of e.state.budget.needs)if(activeN.has(x.obligationKey))problem.eligibility.push({agreementId:id,demandId:x.obligationKey,capacity:residualBudget(x.limit,x.spent)/k});
  const projected=canonProblem(problem);
  const fullProblem=canonProblem({...projected,demands:projected.demands.map(d=>({...d,amount:selected.has(d.id)?d.amount:0n}))});
  const context={profile:'dual-projection/v1',snapshotHash:digest({...s,agreements:sorted(agreements),commitments:sorted(sources),needs:sorted(needs),selectedFull:[...selected].sort(cmp)}),problemHash:problemHash(projected),fullProblemHash:problemHash(fullProblem)};
  return {problem:projected,fullProblem,context,contextHash:digest(context),k,diagnostics:diagnostics.sort((a,b)=>cmp(a.id,b.id))};
}

// El resultado íntegro se verifica primero; una extensión puede reasignar sus
// líneas pero jamás reducir su cobertura. No se busca el subconjunto óptimo.
// Devuelve propuesta económica, no orden autorizada, no CBOR ni ejecutabilidad.
export function prepareDualLines(snapshot,contextHash,fullSolution,solution){
  const p=projectDual(snapshot);require(p.contextHash===contextHash,'contexto observado diferente');
  const selected=new Set(snapshot.selectedFull);
  const check=(problem,result)=>JSON.parse(encodeSolution(problem,result)).solution;
  const covers=r=>require(r.uncoveredDemands.every(d=>!selected.has(d.id)||d.amount==='0'),'cobertura íntegra insuficiente');
  if(selected.size>0 || fullSolution!==null) covers(check(p.fullProblem,fullSolution));
  const final=check(p.problem,solution);covers(final);
  const cs=new Map(snapshot.commitments.map(c=>[c.id,c])),ns=new Map(snapshot.needs.map(n=>[n.state.identity.obligationKey,n])),as=new Map(snapshot.agreements.map(a=>[a.state.identity.agreementId,a]));
  const lines=final.allocations.map(l=>{
    const c=cs.get(l.sourceId),n=ns.get(l.demandId),a=as.get(c.agreementId),lovelace=BigInt(l.amount),quanta=recognize(p.k,lovelace);
    require(quanta!==null&&lovelace>0n,'línea fuera del dominio');
    return {commitmentId:c.id,commitmentRef:c.ref,agreementId:c.agreementId,agreementRef:a.ref,agreementVersion:a.state.terms.version,needId:l.demandId,needRef:n.ref,valuationVersion:n.state.valuation.version,recipient:n.state.identity.recipient,lovelace,quanta};
  });
  return {contextHash,rateRef:snapshot.rate.ref,rateVersion:snapshot.rate.version,authorizationRef:snapshot.authorization.ref,authorizationVersion:snapshot.authorization.version,k:p.k,lines,nominalTotal:BigInt(final.total),recognizedTotal:p.k*BigInt(final.total),mathematicalStatus:final.status};
}
