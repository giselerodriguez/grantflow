// FIX-004B2: codec ABI v2. Sin alta, migración ni prueba de procedencia.
import assert from 'node:assert/strict';
import {encodeDualProject,decodeDualProject,encodeDualFinancialDatum,decodeDualFinancialDatum,decodeDualCommitment,decodeDualAgreementPosition,decodeDualAuthorizedNeed} from './dual-ledger-data.mjs';
const con=(alternative,fields)=>({alternative,fields});
const own=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);return !!d&&d.enumerable&&Object.hasOwn(d,'value');};
function dense(a,max){
 assert.ok(Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length<=max&&Reflect.ownKeys(a).length===a.length+1,'Lista ABI v2 inválida');
 for(let i=0;i<a.length;i++)assert.ok(own(a,String(i)),'Lista ABI v2 no densa');
 return a;
}
function fields(d,n,alt=0){
 assert.ok(d&&Object.getPrototypeOf(d)===Object.prototype&&Reflect.ownKeys(d).length===2&&own(d,'alternative')&&own(d,'fields')&&d.alternative===alt,'Constructor ABI v2 inválido');
 const a=dense(d.fields,n);assert.equal(a.length,n,'Aridad ABI v2 inválida');return a;
}
export function depositOwner(owner){assert.ok(typeof owner==='string'&&/^[0-9a-f]{56}$/.test(owner),'Titular técnico explícito inválido');return owner;}
export function encodeOwnedRoot(root,owner){return con(0,[encodeDualProject(root),depositOwner(owner)]);}
export function decodeOwnedRoot(d){const [payload,owner]=fields(d,2);return {root:decodeDualProject(payload),depositOwner:depositOwner(owner)};}
export function encodeOwnedFinancial(financial,owner){return con(1,[encodeDualFinancialDatum(financial),depositOwner(owner)]);}
export function decodeOwnedFinancial(d){const [payload,owner]=fields(d,2,1);return {financial:decodeDualFinancialDatum(payload),depositOwner:depositOwner(owner)};}
// Sólo envoltura del redeemer: la validación financiera y autenticación de
// las observaciones sigue en los componentes canónicos y los validadores.
function ownerCount(order){
 const [root,batch,,needs]=fields(order,6),[,commitments,agreements,positions]=fields(batch,8);
 decodeDualProject(root);
 for(const a of [commitments,agreements,positions,needs])dense(a,16);
 assert.equal(positions.length,needs.length);
 commitments.forEach(decodeDualCommitment);agreements.forEach(decodeDualAgreementPosition);needs.forEach(decodeDualAuthorizedNeed);
 return commitments.length+agreements.length+needs.length;
}
export function encodeOwnedOrder(order,rootOwner,owners){
 const n=ownerCount(order);assert.equal(dense(owners,n).length,n,'Cardinalidad de titulares inválida');
 return con(0,[order,depositOwner(rootOwner),Array.from(owners,depositOwner)]);
}
export function decodeOwnedOrder(d){const [order,rootOwner,owners]=fields(d,3);const canonical=encodeOwnedOrder(order,rootOwner,owners);return {order,rootOwner:canonical.fields[1],owners:canonical.fields[2]};}
