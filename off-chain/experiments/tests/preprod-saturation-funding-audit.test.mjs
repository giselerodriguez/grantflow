import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addressBytes, defineFunding, auditFunding } from '../lib/preprod-saturation-funding-audit.mjs';
const f=JSON.parse(readFileSync(new URL('./preprod-saturation-funding-audit.fixture.json',import.meta.url),'utf8'));
const audit=(name)=>{const c=f.cases[name];return auditFunding(c.cbor,f.plan,f.params,BigInt(c.fee),c.txHash);};
test('Plan fijo: cinco autoridades y 800 ADA de preparación',()=>{
    assert.deepEqual(defineFunding(f.previous,f.funders),f.plan);
    assert.equal(f.plan.outputs.reduce((s,o)=>s+BigInt(o.lovelace),0n),800000000n);
});
test('Rechaza autoridad repetida',()=>{
    const a=structuredClone(f.funders);a[1]={...a[0],role:'D'};
    assert.throws(()=>defineFunding(f.previous,a),/Autoridad no independiente/);
});
test('Rechaza checksum Bech32 alterado',()=>{
    const address=f.funders[0].address;
    assert.throws(()=>addressBytes(address.slice(0,-1)+(address.endsWith('q')?'p':'q')),/Checksum/);
});
test('Audita candidato sintético de doce salidas',()=>{
    const r=audit('positive');assert.equal(Object.keys(r.roles).length,12);
    assert.equal(r.roles.infrastructure.lovelace,'250000000');
    assert.equal(Object.values(r.roles).reduce((s,o)=>s+BigInt(o.lovelace),0n)+BigInt(r.fee),9699654786n);
});
for(const name of ['wrong_amount','wrong_input','mint','duplicate_output','wrong_destination']){
    test(`Rechaza ${name}`,()=>assert.throws(()=>audit(name)));
}
test('Regresión CBOR real P7-A',()=>{
    const h=f.historical,r=auditFunding(h.cbor,h.plan,f.params,BigInt(h.fee),h.txHash);
    assert.deepEqual(r.roles,h.roles);assert.equal(r.estimatedSignedBytes,359);
});
