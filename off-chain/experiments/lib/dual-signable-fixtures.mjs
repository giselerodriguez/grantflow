// Adaptación sintética D4: los hashes históricos de claves son ficticios.
// Se sustituyen antes de derivar la intención; nunca se cambia un cuerpo ya autorizado.
import assert from 'node:assert/strict';
import {syntheticKeys} from './dual-synthetic-witness.mjs';
import {prepareOwnedDualLedgerTransaction,projectOwnedDualLedger} from '../../coordination/dual-ledger-transaction.mjs';
import {prepareMaintenanceTransaction} from '../../coordination/dual-maintenance-transaction.mjs';
export function signableMaintenance(original,mesh,blake,keyHash,timeAt){
 const args=structuredClone(original),old=args.request.payer,{keys,remap}=syntheticKeys([old],keyHash),payer=remap.get(old);
 args.request.payer=payer;if(args.request.sponsor!==null){assert.equal(args.request.sponsor,old);args.request.sponsor=payer;}
 for(const u of [args.observed.funding,args.observed.collateral]){assert.equal(u.address,'60'+old);u.address='60'+payer;}
 const plan=prepareMaintenanceTransaction({...args,params:args.meshParams},mesh,blake,timeAt);
 assert.deepEqual(plan.intent.witnessKeyHashes,[payer]);return {args,plan,keys};
}
export function signableSettlement(original,oldPlan,mesh,blake,keyHash,timeAt){
 const args=structuredClone(original),{keys,remap}=syntheticKeys(oldPlan.witnessKeyHashes,keyHash);
 const replace=x=>typeof x==='string'?remap.get(x)??x:Array.isArray(x)?x.map(replace):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,replace(v)])):x;
 args.observed=replace(args.observed);args.receipt=replace(args.receipt);args.proposal=replace(args.proposal);
 for(const u of [args.funding,args.collateral]){const old=mesh.deserializeAddress(u.output.address).pubKeyHash;assert.ok(remap.has(old));u.output.address=mesh.serializeAddressObj(mesh.pubKeyAddress(remap.get(old)),0);}
 args.proposal.contextHash=projectOwnedDualLedger(args.observed,args.config,blake).projection.contextHash;
 // Con nuevas identidades se deriva una nueva propuesta y una nueva intención.
 const plan=prepareOwnedDualLedgerTransaction(args,mesh,blake,timeAt);
 assert.deepEqual(plan.witnessKeyHashes,[...keys.keys()].sort());assert.equal(plan.intent.nominalTotal,oldPlan.intent.nominalTotal);assert.equal(plan.intent.recognizedTotal,oldPlan.intent.recognizedTotal);
 return {args,plan,keys};
}
