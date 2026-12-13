// FIX-004C1: representación y aritmética de mantenimiento de un compromiso.
// No acredita procedencia, firma, min-ADA ni admisión por sí sola.
import assert from 'node:assert/strict';
import {decodeOwnedFinancial,encodeOwnedFinancial,depositOwner} from './dual-owned-data.mjs';
import {encodeDualCommitment} from './dual-ledger-data.mjs';
import {MAX_U64} from './dual-arithmetic.mjs';
const con=(alternative,fields)=>({alternative,fields});
const uint=n=>typeof n==='bigint'&&n>=0n&&n<=MAX_U64;
const hex=s=>Buffer.from(s,'utf8').toString('hex');
const ref=r=>{assert.ok(r&&typeof r.txHash==='string'&&/^[0-9a-f]{64}$/.test(r.txHash)&&Number.isInteger(r.outputIndex)&&r.outputIndex>=0&&r.outputIndex<=65535);return con(0,[r.txHash,BigInt(r.outputIndex)]);};
export function commitmentMaintenance(datum,ownRef,{refund,increase,paymentSupplement,sponsor=null}){
 assert.ok(typeof refund==='boolean'&&uint(increase)&&uint(paymentSupplement),'Importes/operación inválidos');
 const {financial,depositOwner:owner}=decodeOwnedFinancial(datum);
 assert.equal(financial.kind,'commitment');const c=financial.commitment;
 assert.ok(refund?c.balance>0n:increase>0n&&paymentSupplement===0n,'Operación vacía o suplemento sin refund');
 const sponsored=increase>0n||paymentSupplement>0n;
 assert.equal(sponsor!==null,sponsored,'Consentimiento explícito del aportante requerido sólo en suplemento');
 if(sponsored)depositOwner(sponsor);
 assert.ok(uint(c.balance+paymentSupplement));
 const next={...c,technicalDeposit:c.technicalDeposit+increase,balance:refund?0n:c.balance,refunded:c.refunded+(refund?c.balance:0n)};
 encodeDualCommitment(next);
 const redeemer=!sponsored?con(2,[0n]):refund?con(4,[sponsor,increase,paymentSupplement]):con(3,[sponsor,increase]);
 const payment=refund?{recipient:c.funder,coin:c.balance+paymentSupplement,datum:con(0,[hex('GRANTFLOW/DUAL/REFUND/V1'),c.projectPolicy,ref(ownRef),c.id,c.balance])}:null;
 return {successor:encodeOwnedFinancial({...financial,commitment:next},owner),successorCoin:next.balance+next.technicalDeposit,principal:refund?c.balance:0n,depositOwner:owner,increase,paymentSupplement,sponsor,redeemer,payment};
}
export function sponsoredChange(funding,fee,increase,paymentSupplement){
 assert.ok([funding,fee,increase,paymentSupplement].every(uint),'Importe inválido');
 const change=funding-fee-increase-paymentSupplement;
 assert.ok(uint(change),'Fondeo externo insuficiente');return change;
}
