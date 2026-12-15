// Verificación de ensayos nominales ordenados; no autentica evidencias externas.
import assert from 'node:assert/strict';
import {canonicalQuantity,canonicalObservation,verifyNominalInvariants,verifyCheckpoint} from './check.mjs';
const n=x=>BigInt(canonicalQuantity(x));
const same=(a,b)=>assert.deepEqual(canonicalObservation(a),canonicalObservation(b));
const rows=(xs,key)=>{const m=new Map();for(const x of xs){assert(typeof x[key]==='string'&&x[key].length>0&&!m.has(x[key]),`identidad ${key}`);m.set(x[key],x);}return m;};
const plus=(m,k,q)=>m.set(k,(m.get(k)??0n)+q);
const active=(x,t)=>assert(n(x.validFrom)<=t&&t<n(x.validUntil),'vigencia histórica');
const residual=(l,p)=>l>p?l-p:0n;
const within=(amount,limit,spent)=>assert(amount<=residual(n(limit),n(spent)),'límite histórico');
export function verifyIncome(s){
  const cs=rows(s.commitments,'commitmentId'), seen=new Set(), totals=new Map();
  for(const r of s.contributions){
    assert(typeof r.evidenceId==='string'&&r.evidenceId.length>0&&!seen.has(r.evidenceId),'ingreso duplicado');seen.add(r.evidenceId);
    const c=cs.get(r.commitmentId);assert(c&&c.funderId===r.actorId,'ingreso sin titular');
    const amount=n(r.amount);assert(amount>0n,'ingreso no positivo');plus(totals,c.commitmentId,amount);
  }
  for(const c of cs.values()){
    assert.equal(n(c.capital),totals.get(c.commitmentId)??0n,'capital sin ingresos');
    assert.equal(n(c.capital),n(c.disbursed)+n(c.returned)+n(c.remaining),'conservación');
  }
}
// Recibo y predecesor deben proceder de una traza anclada, no de un estado final.
export function verifyHistoricalSettlement(before,receipt){
  canonicalObservation(before);canonicalObservation(receipt);
  const t=n(receipt.at);assert(t>=n(before.at));assert.equal(before.project.phase,'Open');active(before.project,t);
  assert.equal(receipt.atomicity,'Atomic');assert(receipt.lines.length>0);
  assert(!before.settlements.some(o=>o.orderId===receipt.orderId),'orden repetida');
  const cs=rows(before.commitments,'commitmentId'),ns=rows(before.needs,'needId'),as=rows(before.agreements,'agreementId');
  const debit=new Map(),credit=new Map(),charges=new Map(),categories=new Map(),relations=new Map(),payments=new Map(),actors=new Set(),pairs=new Set(),scopes=new Map();
  for(const l of receipt.lines){
    const c=cs.get(l.commitmentId),need=ns.get(l.needId),a=c&&as.get(c.agreementId);
    assert(c&&need&&a&&c.status==='Live'&&c.funderId===a.funderId&&l.recipientId===need.recipientId,'identidad histórica');
    for(const w of [c,a,need.valuation,need.authorization])active(w,t);
    assert.equal(need.authorization.valuationVersion,need.valuation.version,'versión histórica');
    assert.equal(need.authorization.valuationEvidenceId,need.valuation.evidenceId,'evidencia de valoración histórica');
    if(!scopes.has(a))scopes.set(a,{categories:rows(a.categories,'categoryId'),needs:rows(a.needs,'needId')});
    const scope=scopes.get(a),cat=scope.categories.get(need.categoryId),rel=scope.needs.get(need.needId);
    assert(cat&&rel&&rel.categoryId===need.categoryId,'elegibilidad histórica');
    const key=JSON.stringify([l.commitmentId,l.needId]);assert(!pairs.has(key),'par duplicado');pairs.add(key);
    const amount=n(l.amount);assert(amount>0n);plus(debit,c,amount);plus(credit,need,amount);plus(charges,a,amount);plus(categories,cat,amount);plus(relations,rel,amount);plus(payments,l.recipientId,amount);
    actors.add(c.funderId);actors.add(need.authorizationAuthorityId);
  }
  for(const [c,amount] of debit)assert(amount<=n(c.remaining),'saldo histórico');
  for(const [need,amount] of credit){
    within(amount,need.valuation.amount,need.paid);within(amount,need.authorization.limit,need.paid);
    assert(['PARTIAL_ALLOWED','FULL_REQUIRED'].includes(need.coverage));
    if(need.coverage==='FULL_REQUIRED')assert.equal(amount,residual(n(need.valuation.amount),n(need.paid)),'cobertura íntegra histórica');
  }
  for(const [a,amount] of charges)within(amount,a.totalLimit,a.spent);
  for(const map of [categories,relations])for(const [row,amount] of map)within(amount,row.limit,row.spent);
  assert.equal(n(receipt.total),[...debit.values()].reduce((a,b)=>a+b,0n));
  const actual=rows(receipt.payments,'recipientId');assert.equal(actual.size,payments.size);for(const [id,amount] of payments){assert(actual.has(id));assert.equal(n(actual.get(id).amount),amount);}
  assert.deepEqual([...actors].sort(),[...receipt.actors].sort(),'autoridades históricas');
  assert.deepEqual([...actors].sort(),receipt.consents.map(e=>e.actorId).sort(),'consentimientos históricos');
}
export function verifyHistoricalRevision(before,r){
  const t=n(r.at);assert(t>=n(before.at));assert.equal(before.project.phase,'Open');active(before.project,t);
  const revision=r.kind==='Agreement';assert(revision||['Valuation','Authorization'].includes(r.kind));
  const current=revision?before.agreements.find(a=>a.agreementId===r.targetId):before.needs.find(a=>a.needId===r.targetId);
  assert(current);same(current,r.before);
  const old=revision?current:current[r.kind==='Valuation'?'valuation':'authorization'];
  active(old,t);assert.equal(n(r.after.version),n(old.version)+1n);assert.notEqual(r.after.evidenceId,old.evidenceId);
  if(revision){
    const policy=before.agreementRevisionPolicies.find(p=>p.agreementId===r.targetId);assert(policy);active(policy,t);
    const grants=rows(policy.grants,'grantId'),seen=new Set();
    for(const e of r.consents){
      const g=grants.get(e.grantId);assert(g&&g.partyId===e.partyId&&g.actorId===e.actorId&&g.action==='ReviseAgreementLimits');
      assert(!seen.has(e.partyId));seen.add(e.partyId);active(g,t);active(e,t);
      assert(n(e.validFrom)>=n(g.validFrom)&&n(e.validUntil)<=n(g.validUntil));assert.equal(e.bundleId,r.after.evidenceId);
    }
    assert.deepEqual([...seen].sort(),[...policy.requiredParties].sort());assert.deepEqual(r.consents.map(e=>e.actorId).sort(),[...r.actors].sort());
    for(const k of ['agreementId','funderId','validFrom','validUntil','spent'])assert.equal(r.after[k],old[k]);
    for(const [collection,id] of [['categories','categoryId'],['needs','needId']]){
      const oldRows=rows(old[collection],id),newRows=rows(r.after[collection],id);
      for(const [key,v] of newRows){const o=oldRows.get(key);assert.equal(v.spent,o?.spent??'0');if(o&&collection==='needs')assert.equal(v.categoryId,o.categoryId);}
      for(const key of oldRows.keys())assert(newRows.has(key),'ámbito histórico eliminado');
    }
  }else{
    const actor=r.kind==='Valuation'?current.valuationAuthorityId:current.authorizationAuthorityId;
    assert.deepEqual(r.actors,[actor]);assert.deepEqual(r.consents.map(e=>e.actorId),[actor]);
    assert.equal(n(r.after.validFrom),t);assert(n(r.after.validUntil)>t&&n(r.after.validUntil)<=n(old.validUntil));
    if(r.kind==='Authorization'){active(current.valuation,t);assert.equal(r.after.valuationVersion,current.valuation.version);assert.equal(r.after.valuationEvidenceId,current.valuation.evidenceId);}
  }
}
function verifyContribution(before,after,operation){
  const c=after.commitments.find(x=>x.commitmentId===operation.commitmentId),r=after.contributions.at(-1),a=before.agreements.find(x=>x.agreementId===operation.agreementId);
  assert(c&&r&&a);const t=n(operation.at);assert.equal(before.project.phase,'Open');for(const w of [before.project,a,c])active(w,t);
  assert.equal(r.commitmentId,c.commitmentId);assert.equal(r.actorId,a.funderId);assert.equal(r.amount,operation.amount);assert.equal(r.at,operation.at);assert.equal(r.agreementVersion,a.version);assert.equal(r.agreementEvidenceId,a.evidenceId);
  assert.equal(c.capital,r.amount);assert.equal(c.refundOwnerId,operation.refundOwnerId);assert.equal(c.agreementId,a.agreementId);
}
// La comparación completa de checkpoints sigue siendo necesaria: esta función
// añade controles independientes, no pretende validar cualquier transición SP.
export async function runHistoricalVector(vector,adapter){
  assert.equal(vector.contract,'grantflow/conformance/v1');assert.equal(vector.profile,'nominal-absolute/v1');assert.equal(adapter.profile,vector.profile);assert.equal(adapter.mode,'Hypothetical');
  const accepted=new Map();let before;
  for(const step of vector.steps){
    const r=await adapter.apply(structuredClone(step.operation),step.id);
    assert.equal(r.status,'Applied',r.reason);assert.equal(r.effectiveAuthorization,false);assert.equal(r.externalEffect,false);
    assert.deepEqual([...r.actors].sort(),[...step.expectedActors].sort());
    if(step.operation.kind==='CommitFunds')accepted.set(step.operation.commitmentId,step.operation);
    const after=await adapter.observe();verifyIncome(after);verifyNominalInvariants(after);
    // Comparar también todos los campos de evidencia nuevos contra el corpus,
    // no contra el saldo observado ni contra una respuesta del adaptador.
    const expected=structuredClone(step.expected);
    for(const row of expected.contributions){const op=accepted.get(row.commitmentId);assert(op);Object.assign(row,{amount:op.amount,agreementVersion:op.agreementVersion,agreementEvidenceId:op.agreementEvidenceId});}
    verifyCheckpoint(expected,after);
    if(before){
      assert(n(after.at)>=n(before.at));
      for(const k of ['contributions','settlements','revisions','lifecycle'])same(before[k],after[k].slice(0,before[k].length));
      if(step.operation.kind==='CommitFunds')verifyContribution(before,after,step.operation);
      if(step.operation.kind==='Settlement')verifyHistoricalSettlement(before,after.settlements.at(-1));
      if(step.operation.kind==='Revision')verifyHistoricalRevision(before,after.revisions.at(-1));
    }
    before=structuredClone(after);
  }
  return before;
}
