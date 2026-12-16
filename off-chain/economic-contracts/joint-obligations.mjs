// Grupos de cobertura residual íntegra, fijos desde génesis. Sin autoridad implícita.
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const dense=(a,n)=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length<=n&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>Object.getOwnPropertyDescriptor(a,String(i))).every(d=>d?.enumerable&&'value'in d);
const shape=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&'value'in d;});
const ordered=a=>a.every((x,i)=>id(x)&&(i===0||a[i-1]<x));
export function indexJointObligations(groups,needs){
 if(!dense(groups,256))return null;
 const ns=new Map(needs.map(n=>[n.needId,n])),byNeed=new Map();let prior=null;
 for(const g of groups){
  if(!shape(g,['groupId','needIds'])||!id(g.groupId)||(prior!==null&&prior>=g.groupId)||!dense(g.needIds,512)||g.needIds.length<2||!ordered(g.needIds))return null;
  prior=g.groupId;
  for(const k of g.needIds){if(ns.get(k)?.coverage!=='FULL_REQUIRED'||byNeed.has(k))return null;byNeed.set(k,g);}
 }
 return {groups,byNeed};
}
export const residualNeed=n=>n.valuation.amount>n.paid?n.valuation.amount-n.paid:0n;
// Los miembros con residual cero no necesitan una línea de importe cero.
export function jointSelectionOK(index,demands,selected){
 const touched=new Set([...selected].map(k=>index.byNeed.get(k)).filter(Boolean));
 return [...touched].every(g=>g.needIds.every(k=>demands.get(k).demand===0n||selected.has(k)));
}
export function jointSettlementOK(index,needs,credits){
 const touched=new Set([...credits.keys()].map(k=>index.byNeed.get(k)).filter(Boolean));
 return [...touched].every(g=>g.needIds.every(k=>(credits.get(k)??0n)===residualNeed(needs.get(k))));
}
export function jointPartitionOK(index,rows){
 const byGroup=new Map();
 for(const x of rows){const g=index.byNeed.get(x.line.needId);if(!g)continue;const prior=byGroup.get(g.groupId);if(prior!==undefined&&prior!==x.partition)return false;byGroup.set(g.groupId,x.partition);}
 return true;
}
