// FIX-004C2. Cálculo puro; no acredita emisión ni firma.
import assert from 'node:assert/strict';
import {decodeOwnedRoot,encodeOwnedRoot,decodeOwnedFinancial,encodeOwnedFinancial,depositOwner} from './dual-owned-data.mjs';
import {decodeDualOrderNode,encodeDualOrderNode} from './dual-ledger-data.mjs';
import {MAX_U64} from './dual-arithmetic.mjs';
export const STATE_KINDS=Object.freeze(['root','agreement','need','sentinel','receipt']);
export function stateTopup(datum,kind,sponsor,increase,policy){
 const i=STATE_KINDS.indexOf(kind);assert.ok(i>=0,'Tipo técnico inválido');depositOwner(sponsor);depositOwner(policy);
 assert.ok(typeof increase==='bigint'&&increase>0n&&increase<=MAX_U64,'Incremento inválido');
 const inc=n=>{assert.ok(n>0n&&n+increase<=MAX_U64,'Depósito fuera de dominio');return n+increase;};
 let successor,depositBefore,deposit_owner;
 if(i===0){const {root,depositOwner:owner}=decodeOwnedRoot(datum);assert.equal(root.projectPolicy,policy);assert.ok(['Open','Closing'].includes(root.phase));depositBefore=root.technicalDeposit;deposit_owner=owner;successor=encodeOwnedRoot({...root,technicalDeposit:inc(depositBefore)},owner);}
 else if(i===1||i===2){const {financial,depositOwner:owner}=decodeOwnedFinancial(datum);assert.equal(financial.kind,kind);const state=financial[kind];assert.equal(state.state.identity.projectPolicy,policy);depositBefore=state.technicalDeposit;deposit_owner=owner;successor=encodeOwnedFinancial({...financial,[kind]:{...state,technicalDeposit:inc(depositBefore)}},owner);}
 else {const n=decodeDualOrderNode(datum);assert.equal(n.projectPolicy,policy);assert.equal(n.key===null,i===3);depositBefore=n.technicalDeposit;deposit_owner=n.depositOwner;successor=encodeDualOrderNode({...n,technicalDeposit:inc(depositBefore)});}
 return {successor,successorCoin:depositBefore+increase,depositBefore,depositOwner:deposit_owner,increase,paymentSupplement:0n,principal:0n,payment:null,sponsor,redeemer:{alternative:5,fields:[sponsor,increase,BigInt(i)]}};
}
