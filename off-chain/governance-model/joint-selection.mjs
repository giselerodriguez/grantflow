// GM: selección explícita, sin optimización combinatoria ni autorización efectiva.
import {indexJointObligations,jointSelectionOK} from '../economic-contracts/joint-obligations.mjs';
export function evaluateJointSelection(groups,needs,demands,selection){
 const index=indexJointObligations(groups,needs);
 if(!index)return {status:'Invalid',reason:'joint_obligations'};
 if(!jointSelectionOK(index,demands,selection))return {status:'Invalid',reason:'joint_selection_incomplete'};
 return {status:'Evaluated',index,effectiveAuthorization:false};
}
