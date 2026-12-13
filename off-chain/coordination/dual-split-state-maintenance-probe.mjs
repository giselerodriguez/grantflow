// Experimental B3B2: pure technical effect, including the registry nodes.
import assert from 'node:assert/strict';
import {stateTopup,STATE_KINDS as OLD} from './dual-state-maintenance.mjs';
import {decodeOwnedRoot,encodeOwnedRoot,depositOwner} from './dual-owned-data.mjs';
import {MAX_U64} from './dual-arithmetic.mjs';
import {lifecycleRegistryToken} from './dual-lifecycle-identity.mjs';
export const STATE_KINDS=Object.freeze([...OLD,'agreement-registry','need-registry']);
const hex=(x,n)=>typeof x==='string'&&x.length===2*n&&/^[0-9a-f]+$/.test(x);
function fields(d,n,alt=0){assert.ok(d&&Object.getPrototypeOf(d)===Object.prototype&&Object.keys(d).length===2&&d.alternative===alt&&Array.isArray(d.fields)&&d.fields.length===n&&Object.keys(d.fields).length===n);return d.fields;}
function opt(d){if(d?.alternative===1){fields(d,0,1);return null;}const [k]=fields(d,1);assert.ok(hex(k,32));return k;}
export function registryInfo(d,kind,policy,blake){
 const i=STATE_KINDS.indexOf(kind);assert.ok(i===5||i===6);const [p,k,node,coin,owner]=fields(d,5);assert.equal(p,policy);depositOwner(policy);fields(k,0,i-5);const [a,b]=fields(node,2),key=opt(a),next=opt(b);assert.ok(key===null||next===null||key<next);depositOwner(owner);assert.ok(typeof coin==='bigint'&&coin>0n&&coin<=MAX_U64);return {token:lifecycleRegistryToken(i===5?'agreement':'need',key,blake),coin,owner};
}
export function splitStateTopup(d,kind,sponsor,increase,policy,blake){
 const i=STATE_KINDS.indexOf(kind);assert.ok(i>=0);depositOwner(sponsor);assert.ok(typeof increase==='bigint'&&increase>0n&&increase<=MAX_U64);
 if(i>=5){const {coin,owner}=registryInfo(d,kind,policy,blake);assert.ok(coin+increase<=MAX_U64);const successor=structuredClone(d);successor.fields[3]=coin+increase;return {successor,successorCoin:coin+increase,depositBefore:coin,depositOwner:owner,increase,paymentSupplement:0n,principal:0n,payment:null,sponsor};}
 if(i===0){const {root,depositOwner:owner}=decodeOwnedRoot(d);if(root.phase==='Closed'){assert.equal(root.projectPolicy,policy);assert.ok(root.technicalDeposit+increase<=MAX_U64);return {successor:encodeOwnedRoot({...root,technicalDeposit:root.technicalDeposit+increase},owner),successorCoin:root.technicalDeposit+increase,depositBefore:root.technicalDeposit,depositOwner:owner,increase,paymentSupplement:0n,principal:0n,payment:null,sponsor};}}
 return stateTopup(d,kind,sponsor,increase,policy);
}
