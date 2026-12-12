import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonicalFixture} from '../lib/dual-ledger-transaction-fixture.mjs';
import {dualIdentityPreimage,prepareDualLedgerTransaction} from '../../coordination/dual-ledger-transaction.mjs';
import {dualPreimage} from '../lib/dual-vertical-fixture.mjs';
const blake=b=>createHash('sha256').update(b).digest('hex'); // doble sólo para suite offline
const core='aa'.repeat(28),specialist='bb'.repeat(28),scripts={core:{hash:core,script:{code:core,version:'V3'}},specialist:{hash:specialist,script:{code:specialist,version:'V3'}}};
const part=kind=>args=>({kind,args});
const mesh={resolveScriptHash:c=>c,resolveScriptRef:s=>s.code,serializeData:dualPreimage,serializePlutusScript:s=>({address:'70'+s.code}),pubKeyAddress:k=>k,serializeAddressObj:k=>'60'+k,deserializeAddress:a=>({pubKeyHash:a.slice(2)}),serializeRewardAddress:k=>'f0'+k,spend:{pubKey:part('key'),plutus:part('spend')},collateral:part('collateral'),referenceInput:part('reference'),validity:part('validity'),output:part('output'),guard:{pubKey:part('guard')},mint:{plutus:part('mint')},withdrawal:{plutus:part('withdraw')}};
const slots={invalidBefore:130000000,invalidHereafter:130000060},timeAt=n=>1785683200000+(n-slots.invalidBefore)*1000;
const txWindow={validFrom:BigInt(timeAt(slots.invalidBefore)),validUntil:BigInt(timeAt(slots.invalidHereafter))};
// Mock serialización de datums: puede incluir constructors ajenos a las preimágenes;
// basta un registro determinista de los argumentos, no se presenta como CBOR.
mesh.serializeData=d=>JSON.stringify(d,(_,v)=>typeof v==='bigint'?String(v):v);
const setup=(s='single')=>canonicalFixture(scripts,s,txWindow,slots,mesh,blake,timeAt);
const baseline=JSON.parse(readFileSync(new URL('../fixtures/dual-ledger-data-c5h.json',import.meta.url),'utf8'));
for(const s of Object.keys(baseline))test(`partes canónicas ${s}`,()=>{
 const {plan,historical}=setup(s);
 assert.equal(plan.parts.length,historical.parts.length);
 const group=xs=>xs.map(x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v)).sort();
 assert.deepEqual(group(plan.parts),group(historical.parts));
 assert.deepEqual(group(plan.options.knownUtxos),group(historical.options.knownUtxos));
 assert.equal(plan.witnessKeyHashes.length,new Set([...plan.expected.signers,'33'.repeat(28)]).size);
});
for(const [name,edit] of [
 ['política ajena',a=>a.scripts={...a.scripts,core:{...a.scripts.core,hash:'cc'.repeat(28)}}],
 ['script de referencia adulterado',a=>a.coreReference.output.scriptRef='00'],
 ['hash especialista adulterado',a=>a.specialistReference.output.scriptHash='00'.repeat(28)],
 ['referencias solapadas',a=>a.collateral.input=a.funding.input],
 ['colateral con NFT',a=>a.collateral.output.amount.push({unit:'aa',quantity:'1'})],
 ['pagador con datum',a=>a.funding.output.plutusData='00'],
 ['colateral de tercero',a=>a.collateral.output.address='60'+'99'.repeat(28)],
 ['ventana no corresponde',a=>a.slots={...a.slots,invalidHereafter:a.slots.invalidHereafter+1}],
 ['propuesta obsoleta',a=>a.proposal.contextHash='00'.repeat(32)],
 ['raíz falsa',a=>a.observed.root.amount[1].unit='bb'.repeat(28)+'00'],
 ['referencia de red incompatible',a=>a.config.networkId=1],
])test(`rechazo ${name}`,()=>{const {args}=setup();edit(args);assert.throws(()=>prepareDualLedgerTransaction(args,mesh,blake,timeAt));});
test('preimagen de constructores y listas vacías',()=>{const d={alternative:0,fields:[[],{alternative:1,fields:[]},24n,'00']};assert.equal(dualIdentityPreimage(d),'d8799f80d87a8018184100ff');assert.equal(dualIdentityPreimage(d),dualPreimage(d));});
