// C4B: fixtures y plan sintético con dobles, NO medición de Plutus.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {dualFixture,scenarioDimensions,prepareDualVertical} from '../lib/dual-vertical-fixture.mjs';
import {dataRef} from '../../coordination/linked-settlement-builder.mjs';
import {ada} from '../lib/linked-settlement-fixture.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const policy='aa'.repeat(28),window={validFrom:1700000000000n,validUntil:1700000060000n};
const encode=d=>JSON.stringify(d,(_,v)=>typeof v==='bigint'?String(v):v);
const fixture=s=>dualFixture(policy,s,window,hash);
const sum=xs=>xs.reduce((a,b)=>a+b,0n);
const unique=xs=>assert.equal(new Set(xs).size,xs.length);
const refKey=r=>`${r.txHash}#${r.outputIndex}`;
const part=kind=>args=>({kind,...args});
const scripts={core:{hash:policy,script:{code:'aa',version:'V3'}},specialist:{hash:'bb'.repeat(28),script:{code:'bb',version:'V3'}}};
const mesh={serializePlutusScript:()=>({address:'script'}),serializeAddressObj:k=>'wallet'+k,pubKeyAddress:k=>k,resolveScriptRef:s=>s.code,serializeRewardAddress:h=>'stake'+h,spend:{pubKey:part('pubKey'),plutus:part('spend')},collateral:part('collateral'),referenceInput:part('reference'),validity:part('validity'),output:part('out'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')}};
const slots={invalidBefore:130000000,invalidHereafter:130000060};
const families=['shared','independent','full','distributed','recipients'];
for(const family of families)for(let N=1;N<=16;N++)test(`${family}-${N}: conservación, cardinalidades y plan exactos`,()=>{
 const name=`${family}-${N}`,d=scenarioDimensions(name),f=fixture(name),p=prepareDualVertical(f,mesh,scripts,encode,slots);
 const C=['distributed','recipients'].includes(family)?1:N,A=['independent','full'].includes(family)?N:1,D=['distributed','recipients'].includes(family)?N:1,R=family==='recipients'?N:1;
 assert.deepEqual(d,{lines:N,commitments:C,agreements:A,needs:D,recipients:R,full:family==='full',extended:true});
 const batch=f.order.fields[1].fields,lines=batch[5];
 assert.equal(batch[1].length,C);assert.equal(batch[2].length,A);assert.equal(batch[3].length,D);assert.equal(lines.length,N);
 assert.equal(batch[4].length,family==='full'?D:0);
 const lineKeys=lines.map(l=>l.fields[0]+l.fields[3]);unique(lineKeys);assert.deepEqual(lineKeys,[...lineKeys].sort());
 assert.equal(f.total,BigInt(N)*10n*ada);assert.equal(f.recognized,f.total*7n);
 assert.equal(sum(lines.map(l=>l.fields[6])),f.total);assert.equal(sum(lines.map(l=>l.fields[7])),f.recognized);
 assert.equal(f.payments.length,R);unique(f.payments.map(x=>x.recipient));assert.equal(sum(f.payments.map(x=>x.lovelace)),f.total);
 assert.equal(f.signers.length,A+2);unique(f.signers);
 const spends=C+A+D+1;assert.equal(f.before.length,spends);assert.equal(f.after.length,spends+1);
 unique(f.before.map(x=>x.token));unique(f.after.map(x=>x.token));
 assert.deepEqual(f.after.map(x=>x.token).sort(),[...f.before.map(x=>x.token),f.receiptToken].sort());
 assert.equal(sum(f.before.map(x=>x.coin))+f.receiptDeposit,sum(f.after.map(x=>x.coin))+f.total);
 unique(p.options.knownUtxos.map(x=>refKey(x.input)));assert.equal(p.options.knownUtxos.length,spends+5);
 assert.equal(f.financialRefs.length,C+A+D);assert.deepEqual(f.financialRefs.map(refKey),f.financialRefs.map(refKey).sort());
 assert.equal(p.expected.spends.length,spends);assert.equal(p.expected.outputs.length,spends+1+R);
 assert.equal(p.parts.filter(x=>x.kind==='spend'&&x.redeemer.data.alternative===0).length,1);
 assert.deepEqual(f.forward.fields[1],dataRef(f.anchor));assert.deepEqual(f.mintRedeemer.fields[0],dataRef(f.anchor));
 assert.equal(p.parts.filter(x=>x.kind==='mint').length,1);assert.equal(p.parts.filter(x=>x.kind==='withdraw').length,1);
 assert.equal(p.parts.find(x=>x.kind==='withdraw').amount,0n);
 assert.deepEqual(p.expected.validity,slots);assert.deepEqual(f,fixture(name));
});
for(const [s,digest] of Object.entries({single:'2fa2ea7c242d7399d67bb13652e7df7309dbab0a34a0befc8eb48ea153887460',shared:'a203bb680381b13a14c13f590392585351d183fca2c869bf8b1ac820b52bc307',cooperative:'a09c8771d65e68889e1dc677318a05ce811fb569cdca6f04910a7dbb8bab2965'}))test(`${s}: fixture C4A completo preservado (SHA256 del JSON con doble)`,()=>assert.equal(hash(encode(fixture(s))),digest));
test('rechazo estricto de familias y N fuera de cota',()=>{for(const s of ['shared-0','shared-17','shared-01','shared-1.0','shared-1\n','independent--1','full-','recipients-9999999999999999999999','other-3','__proto__',null,{},[],1])assert.throws(()=>scenarioDimensions(s));});
test('pares controlados: destinatarios y modo íntegro no agregan estados financieros',()=>{
 for(const N of [2,8,16]){
 const a=fixture(`distributed-${N}`),b=fixture(`recipients-${N}`),c=fixture(`independent-${N}`),d=fixture(`full-${N}`);
 assert.equal(a.before.length,b.before.length);assert.equal(a.signers.length,b.signers.length);assert.equal(a.total,b.total);assert.equal(a.payments.length,1);assert.equal(b.payments.length,N);
 assert.equal(c.before.length,d.before.length);assert.equal(c.signers.length,d.signers.length);assert.equal(c.total,d.total);assert.equal(c.order.fields[1].fields[4].length,0);assert.equal(d.order.fields[1].fields[4].length,1);
 }
});
