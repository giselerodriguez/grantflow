// FIX-003D: modelo puro en cuantos. No autentica ni autoriza un gasto real.
import { MAX_U64, MAX_QUANTA, MAX_RATE, recognize, debitBudget } from './dual-arithmetic.mjs';

export const MAX_CATEGORIES = 16;
export const MAX_NEEDS = 32;
export const MAX_LINES = 16;
const bounded = (n, max = MAX_QUANTA) => typeof n === 'bigint' && n >= 0n && n <= max;
const positive = (n, max) => bounded(n, max) && n > 0n;
const hex = (s, min, max = min) => typeof s === 'string' && s.length >= 2*min && s.length <= 2*max && s.length % 2 === 0 && !/[^0-9a-f]/.test(s);
const shape = (o, keys) => o !== null && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype &&
  Reflect.ownKeys(o).length === keys.length && keys.every(k => {
    const d = Object.getOwnPropertyDescriptor(o, k); return d && d.enumerable && 'value' in d;
  });
const dense = (a, max) => Array.isArray(a) && Object.getPrototypeOf(a) === Array.prototype && a.length <= max &&
  Reflect.ownKeys(a).length === a.length + 1 &&
  Array.from({length:a.length}, (_,i) => Object.getOwnPropertyDescriptor(a, String(i))).every(d=>d && d.enumerable && 'value' in d);
const identityKeys = ['projectPolicy','agreementId','funder'];
const termsKeys = ['version','evidenceHash','validFrom','validUntil'];
const budgetKeys = ['totalLimit','spent','categories','needs'];
const catKeys = ['category','limit','spent'];
const needKeys = ['obligationKey','category','limit','spent'];
const stateKeys = ['identity','terms','budget'];
const lineKeys = ['obligationKey','category','lovelace'];
const eq = (a,b,keys) => keys.every(k=>a[k]===b[k]);
export function validDualBudget(b) {
  if (!shape(b,budgetKeys) || !bounded(b.totalLimit) || !bounded(b.spent) ||
      !dense(b.categories,MAX_CATEGORIES) || !b.categories.length || !dense(b.needs,MAX_NEEDS)) return false;
  const sums = new Map(); let prev = ''; let sum = 0n;
  for (const c of b.categories) {
    if (!shape(c,catKeys) || !hex(c.category,1,32) || c.category<=prev || !bounded(c.limit) || !bounded(c.spent)) return false;
    prev=c.category; sums.set(c.category,0n); sum+=c.spent;
    if (sum>b.spent) return false;
  }
  if (sum!==b.spent) return false;
  prev='';
  for (const n of b.needs) {
    if (!shape(n,needKeys) || !hex(n.obligationKey,32) || n.obligationKey<=prev || !sums.has(n.category) || !bounded(n.limit) || !bounded(n.spent)) return false;
    prev=n.obligationKey; sums.set(n.category,sums.get(n.category)+n.spent);
  }
  return b.categories.every(c=>sums.get(c.category)===c.spent);
}
function validIdentity(i) {return shape(i,identityKeys) && hex(i.projectPolicy,28) && hex(i.agreementId,32) && hex(i.funder,28);}
function validTerms(t) {return shape(t,termsKeys) && positive(t.version,MAX_U64) && hex(t.evidenceHash,32) && bounded(t.validFrom,MAX_U64) && bounded(t.validUntil,MAX_U64) && t.validFrom<t.validUntil;}
export function validDualAgreement(s) {return shape(s,stateKeys) && validIdentity(s.identity) && validTerms(s.terms) && validDualBudget(s.budget);}
const copyBudget=b=>({...b,categories:b.categories.map(c=>({...c})),needs:b.needs.map(n=>({...n}))});
const copyState=s=>({identity:{...s.identity},terms:{...s.terms},budget:copyBudget(s.budget)});
const sameBudget=(a,b)=>a.totalLimit===b.totalLimit && a.spent===b.spent && a.categories.length===b.categories.length && a.needs.length===b.needs.length && a.categories.every((c,i)=>eq(c,b.categories[i],catKeys)) && a.needs.every((n,i)=>eq(n,b.needs[i],needKeys));
const sameState=(a,b)=>a!==null && validDualAgreement(b) && eq(a.identity,b.identity,identityKeys) && eq(a.terms,b.terms,termsKeys) && sameBudget(a.budget,b.budget);
export function initialDualAgreement(identity,terms,budget) {
  const s={identity,terms,budget};
  return validDualAgreement(s) && terms.version===1n && budget.spent===0n ? copyState(s) : null;
}
// Revisión de máximos sobre ámbitos fijos. No admite altas, bajas o relabeling.
export function reviseAgreement(before,expectedVersion,terms,budget) {
  if (!validDualAgreement(before) || before.terms.version!==expectedVersion || expectedVersion===MAX_U64 || !validTerms(terms) || terms.version!==expectedVersion+1n || !validDualBudget(budget)) return null;
  const b=before.budget;
  if (b.spent!==budget.spent || b.categories.length!==budget.categories.length || b.needs.length!==budget.needs.length ||
      !b.categories.every((c,i)=>eq(c,budget.categories[i],['category','spent'])) || !b.needs.every((n,i)=>eq(n,budget.needs[i],['obligationKey','category','spent']))) return null;
  return copyState({identity:before.identity,terms,budget});
}
export function validAgreementRevision(before,expectedVersion,after) {
  return validDualAgreement(after) && sameState(reviseAgreement(before,expectedVersion,after.terms,after.budget),after);
}
// Las líneas son de UN acuerdo autenticado, a UNA tasa común autenticada.
// El caller debe probar origen, unicidad, cantidad y totalidad de líneas.
export function debitDualAgreement(before,expectedVersion,k,lines) {
  if (!validDualAgreement(before) || before.terms.version!==expectedVersion || !positive(k,MAX_RATE) || !dense(lines,MAX_LINES) || lines.length===0) return null;
  const s=copyState(before), b=s.budget;
  const cats=new Map(b.categories.map(c=>[c.category,c]));
  const needs=new Map(b.needs.map(n=>[n.obligationKey,n]));
  for (const l of lines) {
    if (!shape(l,lineKeys) || !positive(l.lovelace,MAX_U64)) return null;
    const n=needs.get(l.obligationKey), c=cats.get(l.category);
    if (!n || !c || n.category!==l.category) return null;
    const delta=recognize(k,l.lovelace);
    const t=debitBudget(b.totalLimit,b.spent,delta), cs=debitBudget(c.limit,c.spent,delta), ns=debitBudget(n.limit,n.spent,delta);
    if (t===null || cs===null || ns===null) return null;
    b.spent=t; c.spent=cs; n.spent=ns;
  }
  return s;
}
export function validDualAgreementDebit(before,expectedVersion,k,lines,after) {return sameState(debitDualAgreement(before,expectedVersion,k,lines),after);}

// Fórmulas puras; base explícita en cuantos, autenticada externamente.
// Perfil inicial 0<=p<=q, q>0, ambos uint64, razón reducida.
function gcd(a,b) {while(b!==0n) [a,b]=[b,a%b]; return a;}
function evaluate(formula,base,rounding) {
  if (!bounded(base) || !['FLOOR','CEIL'].includes(rounding)) return null;
  if (shape(formula,['kind','amount']) && formula.kind==='FIXED') return bounded(formula.amount)?formula.amount:null;
  const pct=shape(formula,['kind','p','q']) && formula.kind==='PERCENTAGE';
  const capped=shape(formula,['kind','p','q','cap']) && formula.kind==='CAPPED_PERCENTAGE';
  if ((!pct&&!capped) || !bounded(formula.p,MAX_U64) || !positive(formula.q,MAX_U64) || formula.p>formula.q || gcd(formula.p,formula.q)!==1n || (capped&&!bounded(formula.cap))) return null;
  const {p,q}=formula;
  // Evita multiplicar base uint256 por p uint64: el término grande <= base.
  const small=(base%q)*p;
  let amount=(base/q)*p+small/q;
  if (rounding==='CEIL' && small%q!==0n) amount+=1n;
  return capped && amount>formula.cap ? formula.cap : amount;
}
export function evaluateAuthorization(formula,base) {return evaluate(formula,base,'FLOOR');}
export function evaluateObligation(formula,base,rounding) {return evaluate(formula,base,rounding);}
