// Laboratorio exclusivamente: claves Ed25519 efímeras en RAM, sin wallets.
// No exportar claves privadas, ni usar estos UTxOs ficticios para enviar.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {cborSpans} from '../../coordination/dual-cbor-metrics.mjs';
export function syntheticKeys(oldHashes,keyHash){
 const keys=new Map(),remap=new Map();
 for(const old of oldHashes){assert.ok(!remap.has(old));const {publicKey,privateKey}=generateKeyPairSync('ed25519');const pk=publicKey.export({type:'spki',format:'der'}).subarray(-32);const hash=keyHash(pk);assert.match(hash,/^[0-9a-f]{56}$/);assert.ok(!keys.has(hash));remap.set(old,hash);keys.set(hash,{publicKey:Buffer.from(pk),sign:msg=>sign(null,msg,privateKey)});}
 return {keys,remap};
}
export function attachSyntheticWitnesses(unsigned,keys,blake){
 const t=cborSpans(unsigned),body=t.children[0],w=t.children[1];assert.equal(w.raw[0],0xa1);assert.equal(w.children[0].arg,5n);assert.ok(keys.length>0&&keys.length<=64);
 const message=Buffer.from(blake(body.raw),'hex');assert.equal(message.length,32);
 const count=keys.length,header=count<24?Buffer.from([0x80+count]):Buffer.from([0x98,count]);
 const witnesses=keys.map(k=>Buffer.concat([Buffer.from('825820','hex'),k.publicKey,Buffer.from('5840','hex'),k.sign(message)]));
 return Buffer.concat([Buffer.from('84','hex'),body.raw,Buffer.from('a200d90102','hex'),header,...witnesses,w.children[0].raw,w.children[1].raw,t.children[2].raw,t.children[3].raw]).toString('hex');
}
