import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, TxBuilder, customNetwork, output, mint, spend, guard, referenceInput, mConStr2, applyParamsToScript, mConStr0, mConStr1, deserializeAddress, resolveScriptHash } from '@meshsdk/core';

// Laboratorio local: se reutiliza únicamente la billetera experimental; no se firma ni se envía.
const base = 'http://localhost:8080/api/v1/';
const admin = 'http://localhost:10000';
const provider = new YaciProvider(base, admin);
const deposit = 5_000_000n;
const directory = resolve('../spec/experiments/cardano/runs');
const paramsFile = resolve('../spec/experiments/cardano/devnet-protocol-parameters.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(directory, { recursive: true });
const file = resolve(directory, `replay-evaluation-r2-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-007C', instrumentationRevision: 2, startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'inline_witness', technicalDeposit: deposit.toString(), amountLovelace: '3000000', roleMode: 'same_opener_and_funder_distinct_recipient', status: 'preparing', timingsMs: {}, cases: {}, submitted: false, signed: false };
const save = () => writeFileSync(file, stringify(record) + '\n');
const digest = (s) => createHash('sha256').update(s).digest('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
async function get(path, optional = false) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(10000), redirect: 'error' });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error(`GET ${path}: HTTP ${response.status}`);
  return response.json();
}
async function timed(name, fn) {
  const t = performance.now();
  try { return await fn(); }
  finally { record.timingsMs[name] = +(performance.now() - t).toFixed(3); }
}
// Registrar las fronteras del proveedor y del builder por separado.
// La evaluación offline de Scalus no pasa necesariamente por el proveedor.
let activeCase = null;
const snapshot = value => {
  const seen = new WeakSet();
  return JSON.parse(JSON.stringify(value ?? null, (_, v) => {
    if (typeof v === 'bigint') return v.toString();
    if (v instanceof Map) return Object.fromEntries(v);
    if (v instanceof Error) return { name:v.name, message:v.message, stack:v.stack,
      code:v.code, details:v.details, cause:v.cause, response:v.response && {status:v.response.status,data:v.response.data} };
    if (v && typeof v === 'object') {
      if (seen.has(v)) return '[repeated object]';
      seen.add(v);
    }
    return v;
  }));
};
function instrumentProvider() {
  const names = new Set();
  for (let obj=provider; obj && obj!==Object.prototype; obj=Object.getPrototypeOf(obj)) {
    for (const key of Object.getOwnPropertyNames(obj)) if (key!=='constructor') names.add(key);
  }
  const evaluators=[], blocked=[];
  for (const name of names) {
    if (!/evaluat|submit|faucet|top.?up/i.test(name) || typeof provider[name]!=='function') continue;
    const original = provider[name].bind(provider);
    if (/submit|faucet|top.?up/i.test(name)) {
      Object.defineProperty(provider,name,{configurable:true,value:()=>{throw new Error(`Operación mutante bloqueada: ${name}`);}});
      blocked.push(name);
    } else {
      Object.defineProperty(provider,name,{configurable:true,value:async (...args)=>{
        if (!activeCase) throw new Error('Evaluación fuera de candidato');
        const entry={boundary:'provider',method:name,arguments:snapshot(args),status:'called'};
        activeCase.evaluatorCalls.push(entry); save();
        const t=performance.now();
        try {
          const result=await original(...args);
          entry.status='returned'; entry.result=snapshot(result); return result;
        } catch (error) {
          entry.status='threw'; entry.error=snapshot(error); throw error;
        } finally { entry.elapsedMs=+(performance.now()-t).toFixed(3); save(); }
      }});
      evaluators.push(name);
    }
  }
  record.providerInstrumentation={evaluators,blocked};
}
// Instrumentar la instancia, no modificar node_modules ni el prototipo global.
// No almacenar objetos arbitrarios de argumentos: solo CBOR hex reconocible.
function instrumentBuilder(builder, result) {
  const original = builder.evaluate;
  check(typeof original === 'function', 'TxBuilder.evaluate no es observable en esta versión del SDK');
  const txCandidates = args => {
    const values = args.flatMap(a => typeof a === 'string' ? [a] :
      a && typeof a === 'object' ? ['tx','cbor','txHex','unsignedCbor'].map(k=>a[k]) : []);
    return [...new Set(values.filter(v=>typeof v==='string' && v.length>=100 && v.length%2===0 && /^[0-9a-f]+$/i.test(v)))];
  };
  Object.defineProperty(builder, 'evaluate', {configurable:true, value:async function(...args) {
    const entry={boundary:'builder',method:'TxBuilder.evaluate',status:'called',
      argumentTypes:args.map(a=>a===null?'null':Array.isArray(a)?'array':typeof a),
      candidateCbors:txCandidates(args)};
    result.evaluatorCalls.push(entry); save();
    const t=performance.now();
    try {
      const returned=await original.apply(this,args);
      entry.status='returned'; entry.result=snapshot(returned); return returned;
    } catch(error) {
      entry.status='threw'; entry.error=snapshot(error); throw error;
    } finally { entry.elapsedMs=+(performance.now()-t).toFixed(3); save(); }
  }});
}
function isScalusSpendFailure(error) {
  // Exigir el error estructurado y su cadena causal; no basta un mensaje genérico.
  const failures=error?.details?.failures;
  return error?.name==='TxBuildError' && error.code==='EVALUATION_FAILED' &&
    error.cause?.name==='ScriptEvaluationError' &&
    error.cause?.cause?.name==='PlutusScriptEvaluationError' &&
    error.cause.cause.code==='SCRIPT_FAILURE' &&
    typeof error.cause.stack==='string' && error.cause.stack.includes('OfflineEvaluatorScalus.evaluateTx') &&
    Array.isArray(failures) && failures.some(f=>f.tag==='SPEND' && f.index===0 && f.budget?.mem>0 && f.budget?.steps>0);
}
try {
  save();
  instrumentProvider();
  const previousRun=readFileSync(resolve(directory,'replay-evaluation-2026-12-11T10-40-18-282Z.json'));
  record.previousRunSha256=digest(previousRun);
  check(record.previousRunSha256==='90570d03a056e32b1184f6f7f766f54cedb9f6a0b880c086fb67be05c6b21ecd', 'La evidencia original 007C no coincide');
  const savedParams = readFileSync(paramsFile);
  record.savedParametersSha256 = digest(savedParams);
  const params = await get('epochs/latest/parameters');
  const previous = JSON.parse(savedParams.toString('utf8'));
  const fields = ['protocol_major_ver','protocol_minor_ver','min_fee_a','min_fee_b','max_tx_size',
    'max_tx_ex_mem','max_tx_ex_steps','coins_per_utxo_size','price_mem','price_step',
    'collateral_percent','max_collateral_inputs','min_fee_ref_script_cost_per_byte'];
  record.parameters = Object.fromEntries(fields.map(k => [k, params[k]]));
  record.parameterDifferences = fields.filter(k => String(params[k]) !== String(previous[k]));
  check(record.parameterDifferences.length === 0, 'Cambiaron los parámetros de referencia');
  const block = await get('blocks/latest');
  const genesis = await get('genesis');
  check(Number(genesis.network_magic) === 42, 'Se requiere el devnet experimental magic 42');
  const slotLengthMs = Number(genesis.slot_length) * 1000;
  const epochLength = Number(genesis.epoch_length);
  check(slotLengthMs > 0 && epochLength > 0 && Number.isFinite(Number(block.time)) && Number.isFinite(Number(block.slot)), 'Reloj de red inválido');
  const network = customNetwork({ name: 'devnet', magic: 42,
    systemStart: Number(block.time) * 1000 - Number(block.slot) * slotLengthMs, slotLengthMs, epochLength });
  record.network = { magic: 42, slotLengthMs, epochLength, initialBlock: { hash: block.hash, height: block.height, slot: block.slot, protocolVersion: block.protocol_version } };
  const blueprintBytes = readFileSync(resolve('../blueprint/plutus.json'));
  record.blueprintSha256 = digest(blueprintBytes);
  check(record.blueprintSha256 === '81f7eedbeb58312aed7d36268a3a28e3ee6e75bf889716aca36549a5db23bcd4', 'Blueprint diferente de la línea base 04-F');
  const blueprint = JSON.parse(blueprintBytes);
  const validator = blueprint.validators.find(v => v.title === 'project.project.mint');
  check(blueprint.preamble.plutusVersion === 'v3' && validator?.parameters?.map(p => p.title).join(',') === 'seed,opener,agreement_hash', 'Esquema inesperado del blueprint');
  record.unappliedScriptBytes = validator.compiledCode.length / 2;
  record.unappliedScriptHash = validator.hash;
  // Se continúa exactamente la apertura exitosa. No se crean nuevas billeteras.
  const openingPath = resolve(directory, 'project-opening-2026-12-11T02-08-12-311Z.json');
  const openingBytes = readFileSync(openingPath);
  const opening = JSON.parse(openingBytes);
  record.openingEvidenceSha256 = digest(openingBytes);
  check(opening.status === 'observed_and_checked' && Object.values(opening.checks).every(Boolean), 'Apertura no verificada');
  check(opening.txHash === 'd7e6ec068b80536221a73bbebe0ec08531e35a4d2cc543360910796ff61131c7' && opening.blueprintSha256 === record.blueprintSha256, 'Apertura distinta de la referencia');
  const privatePath = resolve(homedir(), '.local/state/grantflow/devnet', `${opening.localWalletId}.json`);
  const local = JSON.parse(readFileSync(privatePath, 'utf8'));
  check(local.networkMagic === 42 && local.address === opening.openerAddress, 'Billetera experimental incompatible');
  const w = new MeshWallet({ networkId: 0, fetcher: provider, submitter: provider, key: { type: 'mnemonic', words: local.words } });
  await w.init();
  const address = await w.getChangeAddress();
  const opener = deserializeAddress(address).pubKeyHash;
  check(address === opening.openerAddress && opener === opening.opener && address.startsWith('addr_test1'), 'Identidad de la billetera no coincide');
  record.opener = opener; record.openerAddress = address; record.localWalletId = opening.localWalletId;
  const agreement = opening.agreementHash;
  const seed = opening.seed;
  const code = await timed('parameterize', async () => applyParamsToScript(validator.compiledCode, [mConStr0([seed.txHash, seed.outputIndex]), opener, agreement]));
  const script = { code, version: 'V3' };
  const policy = resolveScriptHash(code, 'V3');
  const builder = new TxBuilder({ network, provider });
  const scriptAddress = builder.scriptAddress(script);
  check(policy === opening.policyId && scriptAddress === opening.scriptAddress && digest(Buffer.from(code,'hex')) === opening.appliedScriptCborSha256, 'Script parametrizado diferente');
  record.policyId = policy; record.scriptAddress = scriptAddress; record.appliedScriptBytes = code.length / 2;
  record.appliedScriptCborSha256 = digest(Buffer.from(code,'hex'));
  const hex = n => Buffer.from(n,'utf8').toString('hex');
  const projectUnit = policy + hex('PROJECT');
  const registryUnit = policy + hex('REGISTRY');
  const commitmentPath = resolve(directory, 'project-commitment-2026-12-11T02-14-52-208Z.json');
  const commitmentBytes = readFileSync(commitmentPath);
  const commitment = JSON.parse(commitmentBytes);
  record.commitmentEvidenceSha256 = digest(commitmentBytes);
  check(commitment.status === 'observed_and_checked' && Object.values(commitment.checks).every(Boolean), 'Compromiso no verificado');
  check(commitment.txHash === '7ec25b44c790977cf73d5a33f171b54a992112cf52790a20b539aa81f0b09663' && commitment.policyId === policy && commitment.blueprintSha256 === record.blueprintSha256 && commitment.openingEvidenceSha256 === record.openingEvidenceSha256, 'Compromiso fuera de la línea base');
  const needBytes = readFileSync(resolve(directory, 'project-need-2026-12-11T02-21-50-815Z.json'));
  const oldNeed = JSON.parse(needBytes);
  record.needEvidenceSha256 = digest(needBytes);
  check(oldNeed.status === 'observed_and_checked' && Object.values(oldNeed.checks).every(Boolean) && oldNeed.txHash === 'a197c99774f2110226affad98f4d6c40f6cf7309eea72bb086b0dca3a4302a5b' && oldNeed.policyId === policy && oldNeed.blueprintSha256 === record.blueprintSha256 && oldNeed.commitmentEvidenceSha256 === record.commitmentEvidenceSha256 && oldNeed.openingEvidenceSha256 === record.openingEvidenceSha256, 'Necesidad fuera de la línea base');
  const settlementBytes = readFileSync(resolve(directory, 'project-settlement-2026-12-11T02-27-04-601Z.json'));
  const settlement = JSON.parse(settlementBytes);
  record.settlementEvidenceSha256 = digest(settlementBytes);
  check(settlement.status === 'observed_and_checked' && Object.values(settlement.checks).every(Boolean) && settlement.txHash === 'd7bd96b00781f29ff8f87a0b332e80283ced288ae240511c35a308e187806fc3' && settlement.policyId === policy && settlement.needEvidenceSha256 === record.needEvidenceSha256 && settlement.commitmentEvidenceSha256 === record.commitmentEvidenceSha256 && settlement.openingEvidenceSha256 === record.openingEvidenceSha256 && settlement.blueprintSha256 === record.blueprintSha256, 'Liquidación anterior no verificada');
  const setupBytes = readFileSync(resolve(directory, 'replay-setup-2026-12-11T02-40-09-869Z.json'));
  const need = JSON.parse(setupBytes);
  record.setupEvidenceSha256 = digest(setupBytes);
  check(record.setupEvidenceSha256 === '03c2388597e2dba6a456270485f13f5ad1d9eba77329808f432b5d4b1ff1416d' && need.status === 'observed_and_checked' && Object.values(need.checks).every(Boolean) && need.policyId === policy && need.blueprintSha256 === record.blueprintSha256 && need.settlementEvidenceSha256 === record.settlementEvidenceSha256 && need.needEvidenceSha256 === record.needEvidenceSha256 && need.commitmentEvidenceSha256 === record.commitmentEvidenceSha256 && need.openingEvidenceSha256 === record.openingEvidenceSha256, 'Escenario de replay no verificado');
  const firstBytes = readFileSync(resolve(directory, 'replay-first-payment-2026-12-11T02-44-14-996Z.json'));
  const first = JSON.parse(firstBytes);
  record.firstPaymentEvidenceSha256 = digest(firstBytes);
  check(record.firstPaymentEvidenceSha256 === 'fc3bf204d0f30536b2c149ae297be5affab81a4d442c509f2fe7d5af2731c69a' && first.status==='observed_and_checked' && first.indexedTransaction.invalid===false && Object.values(first.checks).every(Boolean), '007B no coincide con evidencia auditada');
  for (const key of ['openingEvidenceSha256','commitmentEvidenceSha256','needEvidenceSha256','settlementEvidenceSha256','setupEvidenceSha256','blueprintSha256','policyId','appliedScriptCborSha256']) check(first[key]===record[key], `Cadena de evidencia incompatible: ${key}`);
  const refs = first.stateReferences;
  const rootRef=refs.PROJECT[0], orderRef=refs.PREVIOUS_RECEIPT[0], commitmentRef=refs.COMMITMENT[0], needRef=refs.NEED[0];
  record.rootReference=rootRef; record.predecessorBefore=orderRef; record.commitmentReference=commitmentRef; record.needReference=needRef;
  const sameRef=(u,r)=>u.input.txHash===r.txHash && u.input.outputIndex===r.outputIndex;
  const current=await timed('readProject',()=>provider.fetchAddressUTxOs(scriptAddress));
  const orderUnit=policy+settlement.receiptTokenName, commitmentUnit=policy+commitment.commitmentId, needUnit=policy+need.needTokenName;
  const expected=[
    ['PROJECT',commitment,projectUnit,deposit], ['REGISTRY',need,registryUnit,deposit],
    ['REGISTRY_NODE',need,policy+need.registryNodeTokenName,deposit], ['ORDERS',settlement,policy+hex('ORDERS'),deposit],
    ['PREVIOUS_RECEIPT',first,orderUnit,deposit], ['RECEIPT',first,policy+first.receiptTokenName,deposit],
    ['COMMITMENT',first,commitmentUnit,10_000_000n], ['NEED',first,needUnit,deposit],
    ['PREVIOUS_NEED',settlement,policy+oldNeed.needTokenName,deposit], ['PREVIOUS_REGISTRY_NODE',oldNeed,policy+oldNeed.registryNodeTokenName,deposit]
  ];
  check(current.length===expected.length,'Estado del proyecto distinto al esperado; no reconstruir a ciegas');
  for (const [label,evidence,unit,ada] of expected) {
    const r=refs[label][0], u=current.find(x=>sameRef(x,r));
    const original=evidence.indexedUtxos.outputs.find(x=>x.tx_hash===r.txHash && x.output_index===r.outputIndex);
    check(u && original && u.output.address===scriptAddress && u.output.amount.length===2 && u.output.amount.some(a=>a.unit===unit && BigInt(a.quantity)===1n) && u.output.amount.some(a=>a.unit==='lovelace' && BigInt(a.quantity)===ada) && u.output.plutusData===original.inline_datum,`Estado ${label} no coincide`);
  }
  const root=current.find(u=>sameRef(u,rootRef)), predecessor=current.find(u=>sameRef(u,orderRef)), debit=current.find(u=>sameRef(u,commitmentRef)), credit=current.find(u=>sameRef(u,needRef));
  const amount=3_000_000n, principal=20_000_000n, priorDisbursed=15_000_000n, priorBalance=5_000_000n, approved=6_000_000n, priorPaid=3_000_000n;
  check(commitment.funder===opener && commitment.category===need.category && BigInt(first.financial.balance)===priorBalance && BigInt(first.financial.disbursed)===priorDisbursed && BigInt(first.financial.contributed)===principal && BigInt(first.financial.refunded)===0n && BigInt(first.financial.approved)===approved && BigInt(first.financial.paid)===priorPaid && priorBalance>=amount && approved-priorPaid>=amount,'Escenario financiero incompatible');
  const paymentAddress=first.paymentAddress;
  check(first.recipient===need.recipient && deserializeAddress(paymentAddress).pubKeyHash===need.recipient,'Destinatario incompatible');
  const namespace=hex('GRANTFLOW-DEVNET');
  const lower=settlement.orderId, upper=first.orderId;
  const control={"name":"ORDER-005","vectors":{"order":{"cbor":"d8799f524752414e54464c4f572f4f524445522f5631d8799f504752414e54464c4f572d4445564e4554494f524445522d303035ffff","hash":"6c6a753ba076f239cb015135ddd032cee2b86ce774b69e7be363ac3962a08f1f"},"receipt":{"cbor":"d8799f581a4752414e54464c4f572f4f524445522d524543454950542f563158206c6a753ba076f239cb015135ddd032cee2b86ce774b69e7be363ac3962a08f1fff","hash":"637bd0464c4ad96b985dd997d54d91b2fa8f3889a01b76a1c2ae25e02085a19e"},"content":{"cbor":"d8799f581a4752414e54464c4f572f4f524445522d434f4e54454e542f5631581c7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42582062a946e161a48cdc536290f658847e1f1e384112683bf8f55528d29f92b1dcde4341444158206c6a753ba076f239cb015135ddd032cee2b86ce774b69e7be363ac3962a08f1f9fd8799f5820591304bfc2ddfc503923cf8e12f4df7645af5624163e82a85a612d62f9a4a11258202f77f3b0febc5237087d1853bb98636be0c93954b0d4a178efdf576227b35f541a002dc6c0581c56f50e6b09ed92a538af4408fa146d760bc6c1694f42f2e424b64a7f58207ee38882dc483235c28ddcc66b3524c6ce765c9a652d3e364b923765e810ade64945515549504d454e54581caa7f32e6c5d26b483d4dc9d6904e3a41af56dd565c651b4f5a4a2d395820d388eb05e4a8137306915f62ad12fb3472fa9cfa159db33051b408d1d22f06151a005b8d80ffffff","hash":"aaf5a2936213d73cadeda8f30b7a169d2281237e1047740b1aaeea38ba199d2d"}}};
  check(lower<control.vectors.order.hash && control.vectors.order.hash<upper && first.identityVectors.order.hash===upper,'Intervalo de control inválido');
  record.interval={lower,upper,predecessor:orderRef,duplicateReceipt:refs.RECEIPT[0]};
  record.hypotheticalFinancial={contributed:principal,disbursed:priorDisbursed+amount,refunded:0,balance:priorBalance-amount,approved,paid:priorPaid+amount,technicalLocked:11n*deposit};
  const flat=r=>mConStr0([r.txHash,r.outputIndex]);
  const con3=fields=>({alternative:3,fields});
  const none=mConStr1([]), some=x=>mConStr0([x]);
  const stateOutput=(unit,value,data)=>output({address:scriptAddress,value:{lovelace:value,[unit]:1n},datum:{type:'inline',data}});
  // La comparación utiliza el mismo predecesor auténtico y el mismo límite superior.
  // El replay viola estrictamente id < upper; no se lo rechaza off-chain.
  function candidate(name,vectors) {
    const id=vectors.order.hash, receiptName=vectors.receipt.hash, contentHash=vectors.content.hash;
    const terms=mConStr0([mConStr0([namespace,hex(name)]),flat(orderRef),deposit]);
    const line=mConStr0([flat(commitmentRef),flat(needRef),amount]);
    const batch=mConStr2([terms,[line]]), follow=con3([flat(commitmentRef)]);
    const nextOrder=mConStr0([policy,mConStr0([some(lower),some(id)]),some(settlement.contentHash),deposit]);
    const receipt=mConStr0([policy,mConStr0([some(id),some(upper)]),some(contentHash),deposit]);
    const nextCommitment=mConStr0([policy,commitment.commitmentId,commitment.funder,commitment.commitmentAgreementHash,commitment.category,principal,priorDisbursed+amount,0,priorBalance-amount,deposit]);
    const nextNeed=mConStr0([policy,need.obligationKey,need.category,approved,priorPaid+amount,need.recipient,need.evidenceHash,deposit]);
    const payment=mConStr0([hex('GRANTFLOW/PAYMENT/V1'),policy,flat(commitmentRef),id,need.obligationKey]);
    const parts=[referenceInput({utxo:root}),spend.plutus({utxo:debit,script,redeemer:{data:batch}}),spend.plutus({utxo:credit,script,redeemer:{data:follow}}),spend.plutus({utxo:predecessor,script,redeemer:{data:follow}}),guard.pubKey({keyHash:opener}),mint.plutus({script,redeemer:{data:con3([flat(commitmentRef)])},assets:{[receiptName]:1n}}),stateOutput(commitmentUnit,priorBalance-amount+deposit,nextCommitment),stateOutput(needUnit,deposit,nextNeed),stateOutput(orderUnit,deposit,nextOrder),stateOutput(policy+receiptName,deposit,receipt),output({address:paymentAddress,value:{lovelace:amount},datum:{type:'inline',data:payment}})];
    return {parts,definition:{name,id,receiptName,contentHash,vectors,terms,line,batch,follow,nextOrder,receipt,nextCommitment,nextNeed,payment,requiredSigner:opener,paymentAddress,amount,rootRef,orderRef,commitmentRef,needRef}};
  }
  const fingerprint=utxos=>digest(stringify(utxos.map(u=>({input:u.input,output:{address:u.output.address,amount:[...u.output.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),plutusData:u.output.plutusData??null,scriptRef:u.output.scriptRef??null}})).sort((a,b)=>a.input.txHash.localeCompare(b.input.txHash)||a.input.outputIndex-b.input.outputIndex)));
  const walletBefore=await provider.fetchAddressUTxOs(address);
  record.snapshots={before:{project:fingerprint(current),wallet:fingerprint(walletBefore)}};
  async function verifyUnchanged(label) {
    const project=await provider.fetchAddressUTxOs(scriptAddress), wallet=await provider.fetchAddressUTxOs(address);
    const observed={project:fingerprint(project),wallet:fingerprint(wallet)};
    record.snapshots[label]=observed; save();
    check(observed.project===record.snapshots.before.project && observed.wallet===record.snapshots.before.wallet,'El estado observado cambió durante el experimento');
  }
  async function runCase(label,name,vectors) {
    const {parts,definition}=candidate(name,vectors);
    const result={definition,status:'building',evaluatorCalls:[]};
    record.cases[label]=result; activeCase=result; save();
    const t=performance.now();
    try {
      const candidateBuilder=new TxBuilder({network,provider});
      instrumentBuilder(candidateBuilder,result);
      const built=await candidateBuilder.build(parts,{payer:w,topUpCollateral:false});
      result.txHash=built.txHash; result.unsignedCbor=built.tx; result.unsignedBytes=Buffer.from(built.tx,'hex').length;
      result.fee=String(built.fee); result.exUnits=built.exUnits??null;
      result.status=result.evaluatorCalls.some(c=>c.boundary==='builder' && c.status==='returned') && result.exUnits && BigInt(result.exUnits.mem)>0n && BigInt(result.exUnits.steps)>0n ? 'built_after_evaluation' : 'built_without_observed_evaluation';
      // No invocar sign ni submit: la evaluación no verifica testigos criptográficos.
    } catch(error) {
      result.error=snapshot(error);
      result.status=result.evaluatorCalls.some(c=>c.boundary==='builder' && c.status==='threw') && isScalusSpendFailure(result.error) ? 'scalus_spend_failure_observed' : result.evaluatorCalls.length ? 'failure_after_observed_call_unclassified' : 'failure_without_observed_call';
    } finally { result.elapsedMs=+(performance.now()-t).toFixed(3); activeCase=null; save(); }
    await verifyUnchanged(label);
  }
  record.status='evaluating'; save();
  await runCase('positive',control.name,control.vectors);
  await runCase('replay','ORDER-003',first.identityVectors);
  const positive=record.cases.positive, replay=record.cases.replay;
  if (replay.unsignedCbor) record.status='unexpected_replay_build_success_review_required';
  else if (positive.status==='built_after_evaluation' && replay.status==='scalus_spend_failure_observed') record.status='differential_observed_pending_attribution';
  else record.status='inconclusive';
  // Nunca declarar rechazo del ledger: hace falta atribuir el error del evaluador.
  record.stateUnchanged=true;
  if (record.status!=='differential_observed_pending_attribution') process.exitCode=1;
} catch(error) {
  record.error={stage:record.status,...snapshot(error)}; record.status='error'; process.exitCode=1;
} finally {
  record.finishedAt=new Date().toISOString(); save();
  console.log(stringify({experiment:record.experiment,status:record.status,submitted:record.submitted,signed:record.signed,stateUnchanged:record.stateUnchanged,cases:Object.fromEntries(Object.entries(record.cases).map(([key,c])=>[key,{order:c.definition.name,status:c.status,evaluatorCalls:c.evaluatorCalls.map(e=>({boundary:e.boundary,method:e.method,status:e.status})),unsignedBytes:c.unsignedBytes,fee:c.fee,exUnits:c.exUnits,error:c.error?.message?.slice(0,500)}])),error:record.error?.message,evidence:file}));
}
