// Comparación experimental, no recomendación de inversión ni autorización.
import assert from 'node:assert/strict';
const coin=n=>{assert.ok(typeof n==='bigint'&&n>=0n);return n;};
const ceil=(a,b)=>(a+b-1n)/b;
export function compareInfrastructure({publications,registrations,c1,c2,operations}){
 assert.deepEqual(Object.keys(publications).sort(),['core','maintenance','specialist']);
 assert.deepEqual(Object.keys(registrations).sort(),['maintenance','specialist']);
 const total=(xs,key)=>Object.values(xs).reduce((s,x)=>s+coin(BigInt(x[key])),0n);
 const referenceCapital=total(publications,'deposit_lovelace'),stakeCapital=total(registrations,'stake_deposit');
 const publicationFees=total(publications,'fee_lovelace'),registrationFees=total(registrations,'fee_lovelace');
 const c1Reference=BigInt(c1.publication_core.deposit_lovelace)+BigInt(c1.publication_specialist_inherited.deposit_lovelace);
 const c1Stake=BigInt(c1.parameters.key_deposit),deltaCapital=referenceCapital+stakeCapital-c1Reference-c1Stake;
 const c1PublicationFees=BigInt(c1.publication_core.fee_lovelace)+BigInt(c1.publication_specialist_inherited.fee_lovelace);
 // Contrafactual C2: misma geometría de output que C1, no publicación real.
 const hypotheticalC2=c1.size&&c2.size?c1Reference+c1Stake+BigInt(c2.size.candidate_core.ledger_script_bytes-c1.size.candidate_core.ledger_script_bytes)*BigInt(c1.parameters.coins_per_utxo_size):null;
 const deltaC2=hypotheticalC2===null?null:referenceCapital+stakeCapital-hypotheticalC2;
 const rows={};
 const baseFee=(base,name)=>base.maintenance[name]?.fee_lovelace??base.scenarios[name]?.measurement.fee_lovelace;
 for(const [name,m] of Object.entries(operations)){
  const fee=coin(BigInt(m.fee_lovelace)),old1=baseFee(c1,name),old2=baseFee(c2,name);assert.notEqual(old2,undefined);
  const saving1=old1===undefined?null:BigInt(old1)-fee,saving2=BigInt(old2)-fee;
  rows[name]={fee,saving_vs_c1:saving1,saving_vs_unpublishable_c2:saving2,
   capital_equivalent_operations_vs_c1:deltaCapital>0n&&saving1!==null&&saving1>0n?ceil(deltaCapital,saving1):null,capital_equivalent_operations_vs_unpublishable_c2:deltaC2!==null&&deltaC2>0n&&saving2>0n?ceil(deltaC2,saving2):null};
 }
 return {reference_capital:referenceCapital,stake_capital:stakeCapital,total_capital:referenceCapital+stakeCapital,publication_fees:publicationFees,registration_fees:registrationFees,total_setup_fees:publicationFees+registrationFees,c1_capital: c1Reference+c1Stake,delta_capital_vs_c1:deltaCapital,delta_publication_fees_vs_c1:publicationFees-c1PublicationFees,operations:rows,hypothetical_c2_capital:hypotheticalC2,delta_capital_vs_hypothetical_c2:deltaC2,comparison_c2_counterfactual:true,capital_is_not_fee:true,stake_refund_not_guaranteed:true};
}
