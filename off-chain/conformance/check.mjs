// Verificador de ensayo, no autoridad financiera ni dependencia de los núcleos.
import assert from 'node:assert/strict';
const fields=['validFrom','validUntil','at','version','valuationVersion','agreementVersion','capital','disbursed','returned','remaining','amount','limit','totalLimit','spent','paid','total','beforeVersion','afterVersion','Q','p','q'];
const quantities=new Set(fields);
export const isQuantityField=key=>quantities.has(key);
export function canonicalQuantity(value,key='quantity'){
  assert(typeof value==='string' && value.length>0 && value.length<=78 && !/[^0-9]/.test(value) && (value.length===1 || value[0]!=='0') && BigInt(value)<(1n<<256n),`cantidad no canónica: ${key}`);
  return value;
}
export function canonicalObservation(value,key='') {
  if(isQuantityField(key)) return canonicalQuantity(value,key);
  if(Array.isArray(value)) {
    const a=value.map(v=>canonicalObservation(v));
    const keys={agreements:['agreementId'],needs:['needId'],commitments:['commitmentId'],categories:['categoryId'],grants:['grantId'],agreementRevisionPolicies:['agreementId'],payments:['recipientId'],consents:['evidenceId'],lines:['commitmentId','needId']};
    if(keys[key]) {
      const id=x=>JSON.stringify(keys[key].map(k=>{assert(typeof x[k]==='string' && x[k].length>0,`identidad ${k}`);return x[k];}));
      const ids=a.map(id);assert.equal(new Set(ids).size,ids.length,`identidades duplicadas: ${key}`);
      a.sort((x,y)=>id(x)<id(y)?-1:id(x)>id(y)?1:0);
    } else if(['actors','closingAuthorities','requiredParties'].includes(key)){
      assert(a.every(x=>typeof x==='string'&&x.length>0));assert.equal(new Set(a).size,a.length);a.sort();
    }
    return a;
  }
  if(value!==null&&typeof value==='object'){
    assert.equal(Object.getPrototypeOf(value),Object.prototype);
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalObservation(value[k],k)]));
  }
  assert(value===null||typeof value==='string'||typeof value==='boolean'||(typeof value==='number'&&Number.isSafeInteger(value)),'valor no serializable');
  return value;
}
const sum=xs=>xs.reduce((a,b)=>a+BigInt(b),0n);
const eq=(a,b,label)=>assert.equal(BigInt(a),BigInt(b),label);
const unique=(rows,key)=>{const m=new Map(rows.map(r=>[r[key],r]));assert.equal(m.size,rows.length,`duplicado ${key}`);return m;};
const add=(m,k,n)=>m.set(k,(m.get(k)??0n)+BigInt(n));
export function verifyNominalInvariants(s){
  canonicalObservation(s);
  assert.deepEqual([s.denomination.Q,s.denomination.p,s.denomination.q],['1','1','1']);
  const cs=unique(s.commitments,'commitmentId'),ns=unique(s.needs,'needId'),as=unique(s.agreements,'agreementId');
  const contributions=unique(s.contributions,'commitmentId');assert.equal(contributions.size,cs.size);
  const debits=new Map(),credits=new Map(),charges=new Map(),cat=new Map(),rel=new Map(),refunds=new Map();
  unique(s.settlements,'orderId');
  const seen=new Set([s.genesisEvidence.evidenceId]);
  for(const e of [...s.contributions,...[...s.settlements,...s.revisions,...s.lifecycle].flatMap(r=>r.consents??[])]){assert(typeof e.evidenceId==='string'&&e.evidenceId.length>0);assert(!seen.has(e.evidenceId),'evidencia reutilizada');seen.add(e.evidenceId);}
  for(const r of [...s.settlements,...s.revisions,...s.lifecycle.filter(r=>r.kind==='BeginClosing')])assert.deepEqual([...r.actors].sort(),r.consents.map(e=>e.actorId).sort());
  for(const o of s.settlements){
    assert.equal(o.atomicity,'Atomic');assert(o.lines.length>0);
    const payments=new Map();
    for(const l of o.lines){const c=cs.get(l.commitmentId),n=ns.get(l.needId);assert(c&&n);assert.equal(l.recipientId,n.recipientId);assert(BigInt(l.amount)>0n);add(debits,c.commitmentId,l.amount);add(credits,n.needId,l.amount);add(charges,c.agreementId,l.amount);add(cat,JSON.stringify([c.agreementId,n.categoryId]),l.amount);add(rel,JSON.stringify([c.agreementId,n.needId]),l.amount);add(payments,l.recipientId,l.amount);}
    eq(o.total,sum(o.lines.map(l=>l.amount)),'total orden');assert.equal(payments.size,o.payments.length);for(const p of o.payments)eq(p.amount,payments.get(p.recipientId),'destino histórico');
  }
  const retired=new Set();
  for(const r of s.lifecycle.filter(r=>r.kind==='Retirement')){const c=cs.get(r.commitmentId);assert(c);assert(!retired.has(c.commitmentId));retired.add(c.commitmentId);assert.equal(r.refundOwnerId,c.refundOwnerId);assert.equal(r.agreementId,c.agreementId);add(refunds,c.commitmentId,r.amount);assert.deepEqual(r.payments,BigInt(r.amount)===0n?[]:[{recipientId:c.refundOwnerId,amount:r.amount}]);}
  for(const c of cs.values()) {assert(as.has(c.agreementId));assert.equal(c.funderId,as.get(c.agreementId).funderId);assert.equal(contributions.get(c.commitmentId).actorId,c.funderId);eq(c.capital,sum([c.disbursed,c.returned,c.remaining]),'C=D+R+S');eq(c.disbursed,debits.get(c.commitmentId)??0n,'D histórico');eq(c.returned,refunds.get(c.commitmentId)??0n,'R histórico');assert.equal(c.status==='Retired',retired.has(c.commitmentId));if(c.status==='Retired')eq(c.remaining,0n,'saldo terminal');}
  for(const n of ns.values())eq(n.paid,credits.get(n.needId)??0n,'P histórico');
  for(const a of as.values()){eq(a.spent,charges.get(a.agreementId)??0n,'H acuerdo');for(const x of a.categories)eq(x.spent,cat.get(JSON.stringify([a.agreementId,x.categoryId]))??0n,'H categoría');for(const x of a.needs)eq(x.spent,rel.get(JSON.stringify([a.agreementId,x.needId]))??0n,'H relación');eq(a.spent,sum(a.categories.map(x=>x.spent)),'conciliación categoría');eq(a.spent,sum(a.needs.map(x=>x.spent)),'conciliación relación');}
  if(s.project.phase==='Closed')assert([...cs.values()].every(c=>c.status==='Retired'));
  return {capital:String(sum([...cs.values()].map(c=>c.capital))),disbursed:String(sum([...cs.values()].map(c=>c.disbursed))),returned:String(sum([...cs.values()].map(c=>c.returned))),remaining:String(sum([...cs.values()].map(c=>c.remaining)))};
}
export function verifyCheckpoint(expected,actual){
  const a=canonicalObservation(actual),e=canonicalObservation(expected);
  verifyNominalInvariants(a);assert.deepEqual(a,e);return true;
}
export async function runNominalVector(vector,adapter){
  assert.equal(vector.contract,'grantflow/conformance/v1');assert.equal(vector.profile,'nominal-absolute/v1');
  assert.equal(adapter.profile,vector.profile);assert.equal(adapter.mode,'Hypothetical'); // único adaptador acreditable en 09A
  const results=[];
  for(const step of vector.steps){
    const r=await adapter.apply(structuredClone(step.operation),step.id);
    assert.equal(r.status,'Applied',step.id+': '+r.reason);assert.equal(r.effectiveAuthorization,false);assert.equal(r.externalEffect,false);
    assert.deepEqual([...r.actors].sort(),[...step.expectedActors].sort());
    const observed=await adapter.observe();verifyCheckpoint(step.expected,observed);
    results.push({id:step.id,totals:verifyNominalInvariants(observed)});
  }
  return results;
}
