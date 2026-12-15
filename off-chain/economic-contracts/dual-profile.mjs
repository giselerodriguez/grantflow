// Perfil económico común. Predicados puros: no autentican hechos ni ejecutan pagos.
import {evaluateFinancialRule} from './financial-rule.mjs';
import {deriveRate,MAX_U64} from '../coordination/dual-arithmetic.mjs';
export const DUAL_PROFILE='dual-adaptive/v1';
export const DUAL_LIMITS=Object.freeze({lines:16,rules:512,incomes:4096});
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const shape=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&'value' in d;});
const u=x=>typeof x==='bigint'&&x>=0n&&x<=MAX_U64;
export const contains=(o,from,until)=>o.validFrom<=from&&from<until&&until<=o.validUntil;
export function rateFactor(rate,Q){
  if(!shape(rate,['rateId','sourceId','authorityId','evidenceId','version','p','q','validFrom','validUntil'])||!['rateId','sourceId','authorityId','evidenceId'].every(k=>id(rate[k]))||!u(rate.version)||rate.version===0n||!u(rate.validFrom)||!u(rate.validUntil)||rate.validFrom>=rate.validUntil)return null;
  return deriveRate(Q,rate.p,rate.q);
}
// Cada máximo se aplica al ámbito completo, por intersección con los máximos
// absolutos. Una regla inactiva no se transforma en autorización ilimitada.
export function evaluateProfileRules(rows,agreements,context,until=context.at+1n){
  if(!Array.isArray(rows)||Object.getPrototypeOf(rows)!==Array.prototype||rows.length>DUAL_LIMITS.rules||Reflect.ownKeys(rows).length!==rows.length+1)return null;
  const as=new Map(agreements.map(a=>[a.agreementId,{a,categories:new Set(a.categories.map(c=>c.categoryId)),needs:new Set(a.needs.map(n=>n.needId))}])),seen=new Set(),bases=new Map(),caps=new Map(),evaluations=[];
  for(let i=0;i<rows.length;i++){
    const d=Object.getOwnPropertyDescriptor(rows,String(i));if(!d||!('value'in d)||!d.enumerable||!shape(d.value,['rule','base']))return null;
    const {rule,base}=d.value,ev=evaluateFinancialRule(rule,base,context);
    if(ev.status==='Invalid'||seen.has(rule.ruleId)||!u(rule.validFrom)||!u(rule.validUntil)||rule.exigibility!==null&&(!u(rule.exigibility.exigibleFrom)||!u(rule.exigibility.dueAt)))return null;
    const link=as.get(rule.agreementId),a=link?.a;
    if(!a||rule.authorityId!==a.funderId||rule.scopeKind==='Category'&&!link.categories.has(rule.scopeId)||rule.scopeKind==='Need'&&!link.needs.has(rule.scopeId))return null;
    const baseKey=JSON.stringify([base.baseId,String(base.version)]);
    if(bases.has(baseKey)&&bases.get(baseKey)!==base.amount)return null;
    bases.set(baseKey,base.amount);
    seen.add(rule.ruleId);evaluations.push({...ev,agreementId:a.agreementId,scopeKind:rule.scopeKind,scopeId:rule.scopeId});
    if(rule.effect==='AuthorizationMaximum'){
      const key=JSON.stringify([a.agreementId,rule.scopeKind,rule.scopeId]),amount=ev.status==='Evaluated'&&contains(rule,context.at,until)?ev.amount:0n;
      caps.set(key,caps.has(key)&&caps.get(key)<amount?caps.get(key):amount);
    }
  }
  return {caps,evaluations};
}
export function profileMaximum(rules,a,kind,key,limit){const value=rules.caps.get(JSON.stringify([a,kind,key]));return value===undefined||limit<value?limit:value;}
