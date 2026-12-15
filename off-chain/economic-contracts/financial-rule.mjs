// Fórmulas del perfil inicial ECON-001 §3. No constituyen aportes ni permisos.
export const FINANCIAL_RULE_API_VERSION='governance-financial-rule/v1';
const MAX=(1n<<256n)-1n;
const uint=x=>typeof x==='bigint'&&x>=0n&&x<=MAX;
const pos=x=>uint(x)&&x>0n;
const id=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[^A-Za-z0-9._:-]/.test(x);
const shape=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&'value'in d;});
const scope=['scenarioId','projectId','unitId'];
const eq=(a,b,ks)=>ks.every(k=>a[k]===b[k]);
const gcd=(a,b)=>{while(b!==0n)[a,b]=[b,a%b];return a;};
const min=(a,b)=>a<b?a:b;
function formulaAmount(f,base,rounding) {
  if(shape(f,['kind','amount'])&&f.kind==='FIXED')return uint(f.amount)?f.amount:null;
  const pct=shape(f,['kind','p','q'])&&f.kind==='PERCENTAGE';
  const capped=shape(f,['kind','p','q','cap'])&&f.kind==='CAPPED_PERCENTAGE';
  if((!pct&&!capped)||!uint(f.p)||!pos(f.q)||f.p>f.q||gcd(f.p,f.q)!==1n||(capped&&!uint(f.cap)))return null;
  const product=base*f.p; // máximo 512 bits por operandos previamente acotados
  const amount=product/f.q+(rounding==='CEIL'&&product%f.q!==0n?1n:0n);
  return capped?min(amount,f.cap):amount;
}
const fields=[...scope,'mode','ruleId','version','agreementId','scopeKind','scopeId','baseId','baseVersion','authorityId','evidenceId','validFrom','validUntil','effect','formula','rounding','exigibility'];
const invalid=reason=>({status:'Invalid',reason,effectiveAuthorization:false});
// base: agregado versionado, no una línea. La procedencia del agregado y los
// hechos de exigibilidad los aporta la aplicación hipotética, no esta función.
export function evaluateFinancialRule(rule,base,context) {
  if(!shape(rule,fields)||!shape(base,[...scope,'baseId','version','amount'])||!shape(context,[...scope,'at'])||![...scope,'ruleId','agreementId','scopeId','baseId','authorityId','evidenceId'].every(k=>id(rule[k]))||!eq(rule,base,[...scope,'baseId'])||!eq(rule,context,scope)||rule.mode!=='Hypothetical'||!pos(rule.version)||!pos(rule.baseVersion)||base.version!==rule.baseVersion||!uint(base.amount)||!uint(context.at)||!uint(rule.validFrom)||!uint(rule.validUntil)||rule.validFrom>=rule.validUntil||!['Agreement','Category','Need'].includes(rule.scopeKind)||(rule.scopeKind==='Agreement'&&rule.scopeId!==rule.agreementId)||!['FLOOR','CEIL'].includes(rule.rounding))return invalid('rule_base_or_context');
  const auth=rule.effect==='AuthorizationMaximum', obligation=rule.effect==='ContributionObligation';
  if(!auth&&!obligation)return invalid('effect');
  if(auth&&(rule.rounding!=='FLOOR'||rule.exigibility!==null))return invalid('authorization_rule');
  const e=rule.exigibility;
  if(obligation&&(!shape(e,['conditionId','exigibleFrom','dueAt'])||!id(e.conditionId)||!uint(e.exigibleFrom)||!uint(e.dueAt)||e.exigibleFrom>e.dueAt))return invalid('obligation_condition');
  const amount=formulaAmount(rule.formula,base.amount,rule.rounding);
  if(amount===null)return invalid('formula');
  if(context.at<rule.validFrom||context.at>=rule.validUntil)return {status:'Inactive',effectiveAuthorization:false};
  return {status:'Evaluated',ruleId:rule.ruleId,version:rule.version,effect:rule.effect,amount,exigibility:obligation?{...e}:null,effectiveAuthorization:false};
}
