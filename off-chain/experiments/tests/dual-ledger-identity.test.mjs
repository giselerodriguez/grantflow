// Vectores calculados independientemente con Python hashlib.blake2b(digest_size=32).
import test from 'node:test';
import assert from 'node:assert/strict';
import {blake2b} from '@noble/hashes/blake2b';
import * as mesh from '@meshsdk/core';
import {dualIdentityPreimage,dualIdentityHash} from '../../coordination/dual-ledger-transaction.mjs';
import {decode} from '../lib/preprod-cofunding-audit.mjs';
import {fromCbor,normal} from '../lib/linked-cbor-audit.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
const vectors=[
 [{alternative:0,fields:[[],{alternative:1,fields:[]},24n,'00']},'d8799f80d87a8018184100ff','3303aed8b1a3e3d0a82f28971939a01d786e6baf28b81597463458725fec9b31'],
 [{alternative:0,fields:['00'.repeat(31)+'c8',0n]},'d8799f5820'+'00'.repeat(31)+'c8'+'00ff','95912129d6881846b065d50674f723db7a996d749107b0800f49eb7b72d05e83'],
 [[], '80','45b0cfc220ceec5b7c1c62c4d4193d38e4eba48e8815729ce75f9c0ab0e4c1c0'],
 [0n,'00','03170a2e7597b7b7e3d84c05391d139a62b157e78786d8c082f29dcf4c111314']
];
for(const [i,[data,preimage,expected]] of vectors.entries())test(`BLAKE2b-256 real vector ${i}`,()=>{
 assert.equal(dualIdentityPreimage(data),preimage);
 assert.equal(dualIdentityHash(blake)(data),expected);
 assert.deepEqual(fromCbor(decode(mesh.serializeData(data,'Mesh'),true)),normal(data));
});
