// FIX-004B2: adaptación de laboratorio, no migración de estados reales.
import assert from 'node:assert/strict';
import {dualFixture,prepareDualVertical} from './dual-vertical-fixture.mjs';
import {decodeDualProject,decodeDualFinancialDatum} from '../../coordination/dual-ledger-data.mjs';
import {encodeOwnedRoot,encodeOwnedFinancial,encodeOwnedOrder,decodeOwnedRoot} from '../../coordination/dual-owned-data.mjs';
const key=n=>n.toString(16).padStart(2,'0').repeat(28);
export function ownedFixture(policy,scenario,window,blake){
 const old=dualFixture(policy,scenario,window,blake);
 const rootOwner=key(0x61), owners=new Map(old.before.slice(0,-1).map((s,i)=>[s.token,key(0x62+i)]));
 assert.equal(owners.size,old.before.length-1);
 const wrap=s=>({...s,data:encodeOwnedFinancial(decodeDualFinancialDatum(s.data),owners.get(s.token))});
 // Orden canónico del lote: commitments, agreements, needs. El fixture
 // histórico ya construye before en ese orden. Registro y recibo no cambian.
 const f={...old,root:{...old.root,data:encodeOwnedRoot(decodeDualProject(old.root.data),rootOwner)},
  before:old.before.map(s=>owners.has(s.token)?wrap(s):s),after:old.after.map(s=>owners.has(s.token)?wrap(s):s),
  order:encodeOwnedOrder(old.order,rootOwner,[...owners.values()])};
 return {f,old,owners,rootOwner};
}
export function prepareOwnedFixture(scripts,scenario,window,slots,mesh,blake){
 const {f,old,owners,rootOwner}=ownedFixture(scripts.core.hash,scenario,window,blake);
 const plan=prepareDualVertical(f,mesh,scripts,d=>mesh.serializeData(d,'Mesh'),slots,d=>decodeOwnedRoot(d).root.projectPolicy);
 return {f,old,owners,rootOwner,plan};
}
