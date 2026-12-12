// FIX-003F3A. Modelo de autorización acumulada por necesidad; NO autentica ledger.
import {MAX_U64, MAX_QUANTA, residualBudget} from './dual-arithmetic.mjs';
import {validDualNeed} from './dual-valuation.mjs';
import {validWindow} from './dual-time.mjs';
import {composeDualSettlement} from './dual-settlement-plan.mjs';
import {requireValid, requireBudget, OPERATING_LIMITS} from '../allocation-engine/model.mjs';
const shape=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&d.enumerable&&'value' in d;});
const hex=(x,n)=>typeof x==='string'&&x.length===2*n&&!/[^0-9a-f]/.test(x);
const uint=(x,max)=>typeof x==='bigint'&&x>=0n&&x<=max;
const version=x=>uint(x,MAX_U64)&&x>0n;
const windowEqual=(a,b)=>validWindow(a)&&validWindow(b)&&a.validFrom===b.validFrom&&a.validUntil===b.validUntil;
const keys=['projectPolicy','obligationKey','version','limit','evidenceHash','window'];
export function validNeedAuthorization(a){
  return shape(a,keys)&&hex(a.projectPolicy,28)&&hex(a.obligationKey,32)&&version(a.version)&&uint(a.limit,MAX_QUANTA)&&hex(a.evidenceHash,32)&&validWindow(a.window);
}
const matches=(n,a)=>validDualNeed(n)&&validNeedAuthorization(a)&&n.identity.projectPolicy===a.projectPolicy&&n.identity.obligationKey===a.obligationKey;
// Todo reconocimiento dual cuenta contra el máximo vitalicio de la necesidad.
// Una reducción por debajo de paid es válida pero deja residual cero.
export function authorizationResidual(n,a){
  return matches(n,a)?residualBudget(a.limit,n.paid):null;
}
// No crea otra necesidad, no modifica paid, no acredita facultad de revisión.
export function reviseNeedAuthorization(n,before,after){
  if(!matches(n,before)||!matches(n,after)||before.version===MAX_U64||after.version!==before.version+1n)return null;
  return {...after,window:{...after.window}};
}
// Identidad, versión, evidencia y ventana deben concordar con el contexto común.
// El máximo individual debe proceder del datum auténtico, NO de la evidencia por sí sola.
export function boundAuthorizationResidual(n,a,common){
  if(!shape(common,['ref','version','evidenceHash','window','authorityWindow','rulesWindow'])||!version(common.version)||!hex(common.evidenceHash,32)||!validWindow(common.authorityWindow)||!validWindow(common.rulesWindow)||!matches(n,a)||a.version!==common.version||a.evidenceHash!==common.evidenceHash||!windowEqual(a.window,common.window))return null;
  return residualBudget(a.limit,n.paid);
}
// La lista es la de necesidades del snapshot completo, no el lote on-chain.
// No se confía en el residual de planificación. Sólo datos previamente decodificados.
export function composeAuthorizedSettlement(snapshot,proposal,authorizations){
  requireValid(shape(snapshot,['profile','project','rate','authorization','txWindow','agreements','commitments','needs','selectedFull']),'snapshot inválido');
  requireValid(Array.isArray(snapshot.needs)&&Array.isArray(authorizations)&&Object.getPrototypeOf(authorizations)===Array.prototype,'autorizaciones inválidas');
  requireBudget(snapshot.needs.length<=OPERATING_LIMITS.demands&&authorizations.length<=OPERATING_LIMITS.demands,'cantidad de autorizaciones');
  requireValid(authorizations.length===snapshot.needs.length&&Reflect.ownKeys(authorizations).length===authorizations.length+1,'autorizaciones no exhaustivas');
  const byId=new Map();
  for(let i=0;i<authorizations.length;i++){
    const d=Object.getOwnPropertyDescriptor(authorizations,String(i));
    requireValid(d&&d.enumerable&&'value' in d&&validNeedAuthorization(d.value),'autorización inválida');
    const a=d.value;requireValid(!byId.has(a.obligationKey),'autorización duplicada');byId.set(a.obligationKey,a);
  }
  const seen=new Set();
  for(let i=0;i<snapshot.needs.length;i++){
    const d=Object.getOwnPropertyDescriptor(snapshot.needs,String(i));
    requireValid(d&&d.enumerable&&'value' in d&&shape(d.value,['ref','state','technicalDeposit','authorizedResidual'])&&validDualNeed(d.value.state),'necesidad inválida');
    const n=d.value,id=n.state.identity.obligationKey,a=byId.get(id);
    requireValid(!seen.has(id),'necesidad duplicada');seen.add(id);
    const r=boundAuthorizationResidual(n.state,a,snapshot.authorization);
    requireValid(r!==null&&r===n.authorizedResidual,'residual no derivado de autorización');
  }
  const plan=composeDualSettlement(snapshot,proposal);
  const authorizedNeeds=plan.needs.map(n=>{
    const a=byId.get(n.state.identity.obligationKey);
    requireValid(authorizationResidual(n.state,a)===n.authorizationResidualAfter,'residual sucesor incoherente');
    return {inputRef:n.inputRef,state:n.state,technicalDeposit:n.technicalDeposit,authorization:{...a,window:{...a.window}}};
  });
  return {plan,authorizedNeeds};
}
