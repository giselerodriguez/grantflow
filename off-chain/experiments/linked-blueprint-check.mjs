// Evaluación sintética; no hay credenciales de firma, wallets ni envío.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as mesh from '@meshsdk/core';
import {blake2b} from '@noble/hashes/blake2b';
import {decode} from './lib/preprod-cofunding-audit.mjs';
import {createPreprodReader} from './lib/preprod-reader.mjs';
import {PREPROD_API_BASE,isPreprodProjectId,readPreprodProjectId,redactProjectId} from './lib/preprod-context.mjs';
import {con,hashPreimage,hex,prepareLinkedSettlement} from '../coordination/linked-settlement-builder.mjs';
import {linkedFixture,ada} from './lib/linked-settlement-fixture.mjs';
const blake=b=>Buffer.from(blake2b(b,{dkLen:32})).toString('hex');
function fromCbor(d) {
 if (Buffer.isBuffer(d)) return d.toString('hex');
 if (typeof d === 'bigint') return d;
 if (Array.isArray(d)) return d.map(fromCbor);
 assert.ok(d && typeof d.tag === 'bigint' && Array.isArray(d.value), 'Plutus Data fuera del perfil');
 const {tag, value} = d;
 if (tag >= 121n && tag <= 127n) return con(Number(tag - 121n), value.map(fromCbor));
 if (tag >= 1280n && tag <= 1400n) return con(Number(tag - 1280n + 7n), value.map(fromCbor));
 if (tag === 102n) {
  const [index, fields] = value;
  assert.ok(value.length === 2 && typeof index === 'bigint' && index >= 0n && index <= BigInt(Number.MAX_SAFE_INTEGER) && Array.isArray(fields), 'Constructor extendido inválido');
  return con(Number(index), fields.map(fromCbor));
 }
 throw new Error(`Etiqueta Plutus no admitida: ${tag}`);
}
const codec={blake,decodeData:s=>fromCbor(decode(s,true))};
const encodeData=d=>mesh.serializeData(d,'Mesh');
const key=r=>`${r.txHash}#${r.outputIndex}`;
const keyDecoded=([h,i])=>`${h.toString('hex')}#${i}`;
const addressBytes=a=>{const decoded=mesh.deserializeAddress(a);return Buffer.from(decoded.scriptHash?'70'+decoded.scriptHash:'60'+decoded.pubKeyHash,'hex');};
const normal=d=>typeof d==='number'?BigInt(d):typeof d==='bigint'||typeof d==='string'?d:Array.isArray(d)?d.map(normal):con(d.alternative,d.fields.map(normal));
function audit(built,plan,input,params){
 const t=decode(built.tx),b=t.body,w=t.witness,e=plan.expected;
 assert.equal(blake(t.bodyBytes),built.txHash);assert.ok(!w.has(0n),'Testigos de firma inesperados');
 assert.ok([...b.keys()].every(k=>[0n,1n,2n,9n,11n,13n,14n,15n,16n,17n,18n].includes(k)),'Campo no previsto');
 if(b.has(15n))assert.equal(b.get(15n),0n);
 assert.deepEqual(b.get(0n).map(keyDecoded).sort(),[key(input.funding.input),...e.spends.map(s=>key(s.ref))].sort());
 assert.deepEqual(b.get(18n).map(keyDecoded).sort(),[key(input.root.input),key(input.referenceScript.input)].sort());
 assert.deepEqual(b.get(13n).map(keyDecoded),[key(input.collateral.input)]);
 assert.deepEqual(b.get(14n).map(x=>x.toString('hex')).sort(),e.signers);
 assert.deepEqual(b.get(9n),new Map([[Buffer.from(plan.policyId,'hex'),new Map(Object.entries(e.mint).map(([k,v])=>[Buffer.from(k,'hex'),v]))]]));
 const outs=b.get(1n);assert.equal(outs.length,e.outputs.length+1);
 for(const [i,o] of e.outputs.entries()){
  const actual=outs[i];assert.ok(actual instanceof Map&&actual.size===3);assert.deepEqual(actual.get(0n),addressBytes(o.address));
  const nft=Object.keys(o.value).find(k=>k!=='lovelace');const coin=o.value.lovelace;
  assert.deepEqual(actual.get(1n),nft?[coin,new Map([[Buffer.from(plan.policyId,'hex'),new Map([[Buffer.from(nft.slice(56),'hex'),1n]])]])]:coin);
  const datum=actual.get(2n);assert.equal(datum[0],1n);assert.equal(datum[1].tag,24n);assert.deepEqual(codec.decodeData(datum[1].value.toString('hex')),normal(o.data));
 }
 const fee=BigInt(built.fee);assert.ok(fee>0n);assert.equal(b.get(2n),fee);
 const change=outs.at(-1),fields=change instanceof Map?[change.get(0n),change.get(1n)]:change;
 assert.equal(change instanceof Map?change.size:change.length,2);assert.deepEqual(fields,[addressBytes(input.changeAddress),100n*ada-input.receiptDeposit-fee]);
 const redeemers=w.get(5n);assert.ok(redeemers instanceof Map&&redeemers.size===e.spends.length+1);
 let mem=0n,steps=0n;const seen=new Set();
 for(const [[purpose,index],[d,[m,s]]] of redeemers){
  const id=`${purpose}:${index}`;assert.ok(!seen.has(id));seen.add(id);assert.ok(m>0n&&s>0n);
  const exp=purpose===0n?e.spends.find(x=>key(x.ref)===keyDecoded(b.get(0n)[Number(index)]))?.data:purpose===1n&&index===0n?e.mintRedeemer:null;
  assert.ok(exp,'Redeemer inesperado');assert.deepEqual(fromCbor(d),normal(exp));mem+=m;steps+=s;console.log(`  redeemer ${id}: mem=${m} steps=${s}`);
 }
 assert.ok(mem<=BigInt(params.max_tx_ex_mem)&&steps<=BigInt(params.max_tx_ex_steps),'ExUnits totales superan parámetros');
 // Margen conservador para los testigos vkey (pagador y financiadores).
 const estimatedSigned=t.bytes+16+110*(e.signers.length+1);
 assert.ok(estimatedSigned<=Number(params.max_tx_size),'Tamaño estimado firmado excedido');
 console.log(`PASS CBOR: ${t.bytes} bytes sin firmar; estimación firmada ${estimatedSigned}; fee=${fee}; mem=${mem}; steps=${steps}; hash=${built.txHash}`);
}
async function main(){
 const [path,expected,mode,...rest]=process.argv.slice(2);assert.ok(path&&expected&&(!mode||mode==='--evaluate')&&!rest.length,'Uso: node experiments/linked-blueprint-check.mjs <blueprint> <sha256> [--evaluate]');
 const bp=readFileSync(path);assert.equal(createHash('sha256').update(bp).digest('hex'),expected,'SHA-256 distinto');
 for (const [cbor,index] of [['d87980',0],['d87f80',6],['d9050080',7],['d9050380',10],['d9057880',127],['d86682188080',128]]) {
  assert.deepEqual(codec.decodeData(cbor),con(index));
 }
 assert.deepEqual(codec.decodeData('d905039fd8798101ff'),con(10,[con(0,[1n])]));
 assert.throws(()=>codec.decodeData('d81880'));
 console.log('PASS vectores CBOR de constructores Plutus');
 // Vector independiente (Python hashlib.blake2b, digest_size=32).
 const pre=hashPreimage(con(0,[hex('GRANTFLOW/ORDER/V1'),con(0,['41','42'])]));
 assert.equal(blake(Buffer.from(pre,'hex')),'e6060807f93f1d8476c8c9e612d26ea360a1eafd9afe120e0cff888b14d931b1');
 const {input,c}=linkedFixture(bp,mesh,codec,encodeData);const plan=prepareLinkedSettlement(input,mesh,codec);
 assert.equal(input.solution.total,130n*ada);assert.equal(plan.expected.spends.length,6);assert.equal(plan.expected.outputs.length,9);
 for(const d of [...plan.expected.spends.map(x=>x.data),...plan.expected.outputs.map(x=>x.data),plan.expected.mintRedeemer])assert.deepEqual(codec.decodeData(encodeData(d)),normal(d));
 console.log(`Blueprint ${expected}\nPolítica sintética ${c.policy}\nScript aplicado ${c.script.code.length/2} bytes\nPASS proyección, composición y round-trip Mesh: 130 ADA, 6 spends, 7 redeemers, 9 salidas explícitas.`);
 if(mode==='--evaluate'){
  const projectId=readPreprodProjectId();assert.ok(isPreprodProjectId(projectId),'Se requiere credencial preprod ya configurada localmente');
  const reads={};const reader=createPreprodReader({base:PREPROD_API_BASE,projectId,getReads:()=>reads});assert.equal(Number((await reader.get('genesis')).network_magic),1);
  const params=await reader.get('epochs/latest/parameters');const chain=await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(projectId)}).chain();assert.ok(chain.params&&chain.costModels,'Parámetros incompletos');
  const offline=new mesh.TxBuilder({network:'preprod',params:chain.params,costModels:chain.costModels});
  console.log('Evaluación local con UTxOs inventados; únicamente lectura de parámetros preprod. SIN ENVÍO.');
  const built=await offline.build(plan.parts,plan.options);audit(built,plan,input,params);
 }
 console.log('No firmado, no enviado. No demuestra procedencia ni inclusión real en ledger.');
}
try{await main();}catch(e){console.error(redactProjectId(String(e?.stack??e),readPreprodProjectId()));process.exitCode=1;}
