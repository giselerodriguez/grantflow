import test from 'node:test';
import assert from 'node:assert/strict';
import {tieredReferenceFee,MAX_REFERENCE_BYTES} from '../../coordination/reference-script-fee.mjs';
const fee=n=>tieredReferenceFee(n,15n,1n);
for(const [bytes,expected] of [[0n,0n],[1n,15n],[25333n,379995n],[25600n,384000n],[25601n,384018n],[28153n,429954n],[28895n,443310n],[51200n,844800n],[51201n,844821n],[76800n,1397760n]])test(`tarifa ${bytes} bytes`,()=>assert.equal(fee(bytes),expected));
test('floor al final, no por tramo',()=>assert.equal(tieredReferenceFee(25601n,1n,7n),3657n));
test('precio fraccional conserva racional hasta el final',()=>assert.equal(tieredReferenceFee(51203n,1n,10n),5632n));
test('ocho escalones contrastados por suma racional independiente',()=>{const denom=5n**7n;let sum=0n;for(let i=0n;i<8n;i++)sum+=25600n*15n*6n**i*5n**(7n-i);assert.equal(fee(MAX_REFERENCE_BYTES),sum/denom);});
for(const [label,b,n,d] of [['fuera de tope',204801n,15n,1n],['bytes negativos',-1n,15n,1n],['bytes Number',1,15n,1n],['precio negativo',1n,-1n,1n],['denominador cero',1n,15n,0n]])test(`rechaza ${label}`,()=>assert.throws(()=>tieredReferenceFee(b,n,d)));
