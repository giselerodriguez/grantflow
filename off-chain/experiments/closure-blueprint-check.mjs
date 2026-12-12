// Laboratorio sintético: NO se firma, no se envía y no se crea un proyecto real.
// Por defecto sólo comprueba ABI + partes Mesh. --evaluate lee parámetros de
// preprod y construye/evalúa localmente con UTxOs inventados, nunca con capital real.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as mesh from '@meshsdk/core';
import { prepareClosure } from './lib/closure-builder.mjs';
import { createPreprodReader } from './lib/preprod-reader.mjs';
import { PREPROD_API_BASE, isPreprodProjectId, readPreprodProjectId, redactProjectId } from './lib/preprod-context.mjs';

const con = (alternative, fields = []) => ({ alternative, fields });
const ref = n => ({ txHash: n.toString(16).padStart(64, '0'), outputIndex: 0 });
const dataRef = r => con(0, [r.txHash, r.outputIndex]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ada = 1_000_000n;
const rootName = hex('PROJECT');
const deposit = 5n * ada, contributed = 100n * ada, disbursed = 70n * ada, residual = contributed - disbursed;
const opener = '11'.repeat(28), funder = '22'.repeat(28), payer = '33'.repeat(28), agreement = '44'.repeat(32), commitmentAgreement = '55'.repeat(32), commitmentId = '66'.repeat(32);
const seed = ref(100);
const cborData = d => mesh.serializeData(d, 'Mesh');
const normalize = d => typeof d?.constructor === 'number' || typeof d?.constructor === 'bigint'
  ? con(Number(d.constructor), d.fields.map(normalize)) : Object.hasOwn(d, 'int') ? BigInt(d.int) : d.bytes;
const normalizeExpected = d => typeof d === 'number' || typeof d === 'bigint' ? BigInt(d) : typeof d === 'string' ? d : con(d.alternative, d.fields.map(normalizeExpected));
function checkDatum(data) {
  const encoded = cborData(data);
  assert.deepEqual(normalize(mesh.deserializeDatum(encoded)), normalizeExpected(data));
  return encoded;
}
function paymentAddress(key) { return mesh.serializeAddressObj(mesh.pubKeyAddress(key), 0); }
function utxo(input, address, amount, token, datum) {
  return { input, output: { address, amount: [{ unit:'lovelace', quantity:String(amount) }, ...(token ? [{ unit:token, quantity:'1' }] : [])], ...(datum ? { plutusData:checkDatum(datum) } : {}) } };
}
function expectedState(address, lovelace, token, datum) { return { address, value:{lovelace, ...(token?{[token]:1n}:{})}, datum:{type:'inline',data:datum} }; }
function captureParts() {
  const trace = { spend:[], mint:[], outputs:[], references:[], guards:[] };
  const capture = (key, fn) => args => { trace[key].push(args); return fn(args); };
  return { trace, sdk:{...mesh,
    spend:{...mesh.spend,plutus:capture('spend',mesh.spend.plutus)},
    mint:{...mesh.mint,plutus:capture('mint',mesh.mint.plutus)},
    output:capture('outputs',mesh.output), referenceInput:capture('references',mesh.referenceInput),
    guard:{...mesh.guard,pubKey:capture('guards',mesh.guard.pubKey)},
  } };
}

async function main() {
  const args = process.argv.slice(2);
  assert.ok(args.length === 2 || (args.length === 3 && args[2] === '--evaluate'), 'Uso: node experiments/closure-blueprint-check.mjs <blueprint nuevo> <sha256> [--evaluate]');
  const evaluate = args[2] === '--evaluate';
  const blueprintBytes = readFileSync(resolve(args[0])), expectedBlueprintSha256 = args[1];
  assert.equal(sha(blueprintBytes), expectedBlueprintSha256, 'Hash no coincide');
  const b = JSON.parse(blueprintBytes.toString('utf8'));
  const validator = b.validators.find(v => v.title === 'project.project.mint');
  assert.ok(validator);
  const code = mesh.applyParamsToScript(validator.compiledCode, [dataRef(seed), opener, agreement]);
  const script = { code, version:'V3' }, policyId = mesh.resolveScriptHash(code,'V3');
  const changeAddress = paymentAddress(payer), beneficiary = paymentAddress(funder);
  const serialized = mesh.serializePlutusScript(script, 0);
  const scriptAddress = typeof serialized === 'string' ? serialized : serialized.address;
  assert.equal(new mesh.TxBuilder({network:'preprod'}).scriptAddress(script), scriptAddress);
  assert.equal(mesh.deserializeAddress(beneficiary).pubKeyHash, funder);
  const rootToken = policyId + rootName, commitmentToken = policyId + commitmentId;
  const rootData = (phase,count) => con(0,[1,agreement,con(phase),count,deposit]);
  const commitmentData = (balance, refunded) => con(0,[policyId,commitmentId,funder,commitmentAgreement,hex('EQUIPMENT'),contributed,disbursed,refunded,balance,deposit]);
  const paymentData = (domain,r,amount) => con(0,[hex(domain),policyId,dataRef(r),commitmentId,amount]);
  const common = {blueprintBytes,expectedBlueprintSha256,seed,opener,agreementHash:agreement,networkMagic:1,changeAddress};
  const holderRef = ref(900), referenceScript = {reference:holderRef,scriptHash:policyId};
  let offline, holder, decode, blake2b;
  if (evaluate) {
    const key = readPreprodProjectId();
    assert.ok(isPreprodProjectId(key),'Se requiere BLOCKFROST_PROJECT_ID de preprod ya configurado');
    const reads = {};
    const reader = createPreprodReader({base:PREPROD_API_BASE,projectId:key,getReads:()=>reads});
    assert.equal(Number((await reader.get('genesis')).network_magic),1);
    const snapshot = await new mesh.TxBuilder({network:'preprod',provider:new mesh.BlockfrostProvider(key)}).chain();
    assert.ok(snapshot.params && snapshot.costModels,'Snapshot de parámetros incompleto');
    offline = new mesh.TxBuilder({network:'preprod',params:snapshot.params,costModels:snapshot.costModels});
    holder = utxo(holderRef,changeAddress,100n*ada);
    holder.output.scriptRef = mesh.resolveScriptRef(script);
    holder.output.scriptHash = policyId;
    ({decode} = await import('./lib/preprod-cofunding-audit.mjs'));
    ({blake2b} = await import('@noble/hashes/blake2b'));
    console.log('Parámetros de preprod leídos. Evaluación local, UTxOs sintéticos; SIN ENVÍO.');
  }
  console.log(`Blueprint: ${expectedBlueprintSha256}\nPolítica sintética: ${policyId}\nScript aplicado: ${code.length/2} bytes`);
  let root = utxo(ref(1),scriptAddress,deposit,rootToken,rootData(0,1));
  let commitment = utxo(ref(2),scriptAddress,residual+deposit,commitmentToken,commitmentData(residual,0n));
  for (const [i,operation] of ['beginClosing','refund','retireCommitment','finishClosing'].entries()) {
    const financial = operation === 'refund' || operation === 'retireCommitment';
    const input = {...common,operation,root,...(financial?{commitment}:{}),funding:utxo(ref(10+i),changeAddress,100n*ada),collateral:utxo(ref(20+i),changeAddress,20n*ada),referenceScript,supplement:0n};
    const {trace,sdk} = captureParts();
    const {parts,options} = prepareClosure(input,sdk);
    let expectedOutputs, expectedSpend, expectedMint = [];
    if (operation === 'beginClosing') {
      expectedOutputs=[expectedState(scriptAddress,deposit,rootToken,rootData(1,1))];
      expectedSpend=[con(4)];
    } else if (operation === 'refund') {
      expectedOutputs=[expectedState(scriptAddress,deposit,commitmentToken,commitmentData(0n,residual)),expectedState(beneficiary,residual,null,paymentData('GRANTFLOW/REFUND/V1',commitment.input,residual))];
      expectedSpend=[con(5,[0n])];
    } else if (operation === 'retireCommitment') {
      expectedOutputs=[expectedState(scriptAddress,deposit,rootToken,rootData(1,0)),expectedState(beneficiary,deposit,null,paymentData('GRANTFLOW/DEPOSIT/V1',commitment.input,deposit))];
      expectedSpend=[con(6,[dataRef(commitment.input),0n]),con(7,[dataRef(root.input)])];
      expectedMint=[con(4,[dataRef(root.input)])];
      assert.deepEqual(trace.mint[0].assets,{[commitmentId]:-1n});
    } else {
      expectedOutputs=[expectedState(scriptAddress,deposit,rootToken,rootData(2,0))];
      expectedSpend=[con(8)];
    }
    assert.deepEqual(trace.outputs.map(x=>({...x,datum:{...x.datum,data:normalizeExpected(x.datum.data)}})),expectedOutputs.map(x=>({...x,datum:{...x.datum,data:normalizeExpected(x.datum.data)}})));
    assert.deepEqual(trace.spend.map(x=>normalizeExpected(x.redeemer.data)),expectedSpend.map(normalizeExpected));
    assert.deepEqual(trace.mint.map(x=>normalizeExpected(x.redeemer.data)),expectedMint.map(normalizeExpected));
    assert.deepEqual(trace.guards.map(x=>x.keyHash),operation==='beginClosing'?[opener]:[]);
    assert.deepEqual(trace.references.map(x=>x.utxo.input),operation==='refund'?[root.input]:[]);
    for (const x of [...trace.spend,...trace.mint]) checkDatum(x.redeemer.data);
    for (const x of trace.outputs) checkDatum(x.datum.data);
    assert.ok(parts.every(Boolean));
    let txHash = ref(30+i).txHash;
    if (evaluate) {
      const built = await offline.build(parts,{...options,knownUtxos:[root,...(financial?[commitment]:[]),input.funding,input.collateral,holder]});
      const decoded = decode(built.tx);
      assert.ok(!decoded.witness.has(0n),'Candidato contiene firmas');
      const redeemers = decoded.witness.get(5n);
      assert.ok(redeemers instanceof Map && redeemers.size === expectedSpend.length+expectedMint.length,'Cantidad de redeemers distinta');
      for (const [, [, [mem, steps]]] of redeemers) assert.ok(mem>0n && steps>0n,'ExUnits ausentes');
      const body = decoded.body;
      assert.equal(Buffer.from(blake2b(decoded.bodyBytes,{dkLen:32})).toString('hex'),built.txHash,'Hash de cuerpo distinto');
      const actualRefs = xs => (xs ?? []).map(([h,n])=>`${h.toString('hex')}#${n}`).sort();
      const expectedRefs = xs => xs.map(r=>`${r.txHash}#${r.outputIndex}`).sort();
      assert.deepEqual(actualRefs(body.get(0n)),expectedRefs([input.funding.input,...trace.spend.map(x=>x.utxo.input)]));
      assert.deepEqual(actualRefs(body.get(18n)),expectedRefs([holderRef,...trace.references.map(x=>x.utxo.input)]));
      assert.deepEqual(actualRefs(body.get(13n)),expectedRefs([input.collateral.input]));
      assert.deepEqual((body.get(14n)??[]).map(x=>x.toString('hex')),operation==='beginClosing'?[opener]:[]);
      assert.deepEqual(body.get(9n),operation==='retireCommitment'?new Map([[Buffer.from(policyId,'hex'),new Map([[Buffer.from(commitmentId,'hex'),-1n]])]]):undefined);
      const outs=body.get(1n);
      assert.equal(outs.length,expectedOutputs.length+1,'Se esperaba sucesor, pago si corresponde y cambio');
      for(const [j,e] of expectedOutputs.entries()) {
        const o=outs[j];
        assert.ok(o instanceof Map && o.size===3,'Salida con datum inesperada');
        const addr=Buffer.from(e.address===scriptAddress?'70'+policyId:'60'+funder,'hex');
        assert.deepEqual(o.get(0n),addr);
        const unit=Object.keys(e.value).find(k=>k!=='lovelace');
        const value=unit?[e.value.lovelace,new Map([[Buffer.from(policyId,'hex'),new Map([[Buffer.from(unit.slice(56),'hex'),1n]])]])]:e.value.lovelace;
        assert.deepEqual(o.get(1n),value);
        const d=o.get(2n);
        assert.equal(d?.[0],1n);assert.equal(d?.[1]?.tag,24n);
        assert.deepEqual(decode(d[1].value.toString('hex'),true),decode(cborData(e.datum.data),true));
      }
      const change=outs.at(-1), changeFields=change instanceof Map?[change.get(0n),change.get(1n)]:change;
      assert.equal(change instanceof Map?change.size:change.length,2,'Cambio no ordinario');
      assert.deepEqual(changeFields,[Buffer.from('60'+payer,'hex'),100n*ada-BigInt(built.fee)]);
      assert.equal(body.get(2n),BigInt(built.fee));
      for (const [k,[d]] of redeemers) {
        const [purpose,index]=k;
        let expected;
        if(purpose===0n) {
          const [h,n]=body.get(0n)[Number(index)];
          expected=trace.spend.find(x=>x.utxo.input.txHash===h.toString('hex')&&BigInt(x.utxo.input.outputIndex)===n)?.redeemer.data;
        } else if(purpose===1n && index===0n) expected=expectedMint[0];
        assert.ok(expected,'Propósito inesperado');
        assert.deepEqual(d,decode(cborData(expected),true));
      }
      txHash = built.txHash;
      console.log(`${operation}: BUILD local, ${built.tx.length/2} bytes, fee=${built.fee}, redeemers=${redeemers.size}, hash=${txHash}`);
    }
    const successor = {txHash,outputIndex:0};
    // Esta secuencia no es un historial del ledger: los sucesores siguientes
    // se reconstruyen de las salidas esperadas. No prueba conciliación real.
    if (operation === 'beginClosing') root = utxo(successor,scriptAddress,deposit,rootToken,rootData(1,1));
    else if (operation === 'refund') commitment = utxo(successor,scriptAddress,deposit,commitmentToken,commitmentData(0n,residual));
    else if (operation === 'retireCommitment') {root=utxo(successor,scriptAddress,deposit,rootToken,rootData(1,0));commitment=null;}
    else root=utxo(successor,scriptAddress,deposit,rootToken,rootData(2,0));
    console.log(`${operation}: PASS composición y round-trip de datos con Mesh real`);
  }
  console.log('4/4 transiciones sintéticas. No firmadas, no enviadas. No certifica ledger ni auditoría completa del CBOR.');
}
try { await main(); }
catch (error) { console.error(redactProjectId(String(error?.message ?? error),readPreprodProjectId()));process.exitCode=1; }
