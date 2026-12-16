// GM evalúa las condiciones declaradas; SP revalida con su estado propio.
import {validateAuthoritySuccessor} from '../economic-contracts/authority-mandates.mjs';
export function evaluateAuthorityMandate(snapshot,mandates,targetId,after,at){
 const v=validateAuthoritySuccessor(snapshot,mandates,targetId,after,at);
 return v?{status:'Evaluated',requiredActors:[v.holderId],effectiveAuthorization:false}:{status:'Denied',reason:'authority_mandate',effectiveAuthorization:false};
}
