import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, TxBuilder, customNetwork, output, mint, spend, guard, applyParamsToScript, mConStr0, mConStr1, mConStr2, referenceInput, deserializeAddress, resolveScriptHash } from '@meshsdk/core';

// Laboratorio local magic 42: comparación pareada de una necesidad; C cubre gastos externos.
const base = 'http://localhost:8080/api/v1/';
const admin = 'http://localhost:10000';
const provider = new YaciProvider(base, admin);
const deposit = 5_000_000n;
const directory = resolve('../spec/experiments/cardano/runs');
const paramsFile = resolve('../spec/experiments/cardano/devnet-protocol-parameters.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(directory, { recursive: true });
const file = resolve(directory, `reference-script-comparison-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-011B', instrumentationRevision: 1, startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'paired_inline_reference', technicalDeposit: deposit.toString(), roleMode: 'two_funders_one_need', status: 'preparing', timingsMs: {}, reads: {}, cases: {}, submitted: false, signed: false };
const save = () => writeFileSync(file, stringify(record) + '\n');
const digest = (s) => createHash('sha256').update(s).digest('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
async function get(path, optional = false) {
  record.reads[path]=(record.reads[path]??0)+1;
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
try {
  save();
  for (const name of ['submitTx','addressTopup']) {
    check(typeof provider[name]==='function','Falta método esperado del proveedor: '+name);
    Object.defineProperty(provider,name,{value:()=>{throw new Error('Operación mutante no habilitada: '+name);}});
  }
  const originalRead=provider.fetchAddressUTxOs.bind(provider);
  Object.defineProperty(provider,'fetchAddressUTxOs',{value:(...args)=>{record.reads.fetchAddressUTxOs=(record.reads.fetchAddressUTxOs??0)+1;return originalRead(...args);}});
  console.log('011B: verificando evidencia y estado');
  check(process.argv.length===3 && process.argv[2]==='--evaluate-devnet', 'Se requiere --evaluate-devnet');
  const previousRun=readFileSync(resolve(directory,'authorization-evaluation-2026-12-11T11-04-13-861Z.json'));
  record.previousRunSha256=digest(previousRun);
  check(record.previousRunSha256==='d10b571e590dcf9dce68fdb2da7479513afc9c59f4204ea7c3392ef27d12bb5c', 'La evidencia auditada 008 no coincide');
  const prior=JSON.parse(previousRun);
  check(prior.experiment==='GF-CARDANO-008' && prior.stateUnchanged===true && !prior.signed && !prior.submitted && prior.cases.positive.status==='built_after_evaluation','008 incompatible');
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
  const address=opening.openerAddress, opener=deserializeAddress(address).pubKeyHash;
  check(opener===opening.opener,'Identidad de A incompatible');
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
  const registrationBytes=readFileSync(resolve(directory,'cofunding-commitment-2026-12-11T11-31-13-363Z.json'));
  record.registrationSha256=digest(registrationBytes);
  check(record.registrationSha256==='8bcb825e3809c500dc4b637853fd366bb613dd34735a65b1a7a37337c9fc0763','009A no coincide');
  const registered=JSON.parse(registrationBytes);
  const cofundingBytes=readFileSync(resolve(directory,'cofunding-settlement-2026-12-11T11-37-15-883Z.json'));
  record.cofundingSha256=digest(cofundingBytes);
  check(record.cofundingSha256==='3c7efd65a574211fa993490df740ea874ad3d41ea03705cc70d95eb18de10a12','009B no coincide');
  const cofunded=JSON.parse(cofundingBytes);
  check(cofunded.status==='observed_and_checked' && Object.values(cofunded.checks).every(Boolean) && cofunded.policyId===policy && cofunded.registrationSha256===record.registrationSha256 && cofunded.previousRunSha256===record.previousRunSha256,'009B incompatible');
  const vectors={"order":{"cbor":"d8799f524752414e54464c4f572f4f524445522f5631d8799f504752414e54464c4f572d4445564e4554494f524445522d303037ffff","hash":"676e98cbfbce666db248b787f55213980fd727d50076b20deb4967c9d3b4648f"},"receipt":{"cbor":"d8799f581a4752414e54464c4f572f4f524445522d524543454950542f56315820676e98cbfbce666db248b787f55213980fd727d50076b20deb4967c9d3b4648fff","hash":"71900c98801da2e7d3be7d2cef7a475c21a8888efe4515b84736bb44bbb3ee8f"},"content":{"cbor":"d8799f581a4752414e54464c4f572f4f524445522d434f4e54454e542f5631581c7475cde65a1a2baff104c2e2222c236794b2d1d762c7fc32951d9c42582062a946e161a48cdc536290f658847e1f1e384112683bf8f55528d29f92b1dcde434144415820676e98cbfbce666db248b787f55213980fd727d50076b20deb4967c9d3b4648f9fd8799f582006d9d23b66224d629ac281d5eaf9703cb5193ebc3420358793dc1df5ff9328c658200e1da0954f7c189b38e40601d9630fef132c82ba5cdd56096a772e0e8e84ea071a001e8480581c527f712e7ea7218e7a34fadc42b61ad816533e38f16f838cacf98989582089cd6acb716f5c6e33441005d9c09ac9ace8e84fa2f738d27b49d6a944b9c0ae4945515549504d454e54581caa7f32e6c5d26b483d4dc9d6904e3a41af56dd565c651b4f5a4a2d3958204481264b5c08b7a8563f3f85e0f76210efe0a6c2131fcf93345997d7a5d234271a002dc6c0ffd8799f582013d9e3bb5e36608f2229fab66f97531d801682f413057aa9128bccc19342417958200e1da0954f7c189b38e40601d9630fef132c82ba5cdd56096a772e0e8e84ea071a000f4240581cd31c1549956edac59b4bd4d52037fa84248b078fd88e64d0c02b96d0582036852ca212e9f92b1e7f0bce135c6ff90c98a6f1d8c7e6e2dcec1b6a27161ff74945515549504d454e54581caa7f32e6c5d26b483d4dc9d6904e3a41af56dd565c651b4f5a4a2d3958204481264b5c08b7a8563f3f85e0f76210efe0a6c2131fcf93345997d7a5d234271a002dc6c0ffffff","hash":"f8fd3595baf9853f85cd49b4f2046ef52fa8d0aeed55949b5e92097684fc02af"}};

  const thirdBytes=readFileSync(resolve(directory,'third-funder-commitment-2026-12-11T11-44-18-377Z.json'));
  record.thirdFunderSha256=digest(thirdBytes);
  check(record.thirdFunderSha256==='d55023e6a1113638100cbb87f16b23f34812b900a2bf6fc5575dd7f95625ff70','010A no coincide');
  const third=JSON.parse(thirdBytes);
  const lastBytes=readFileSync(resolve(directory,'multiple-needs-2026-12-11T11-50-52-584Z.json'));
  record.multipleNeedsSha256=digest(lastBytes);
  check(record.multipleNeedsSha256==='499065785c317997932296a5cf2e685cf20abb3c6f8bf98eb0dc31bb25c91086','010B no coincide');
  const last=JSON.parse(lastBytes);
  check(last.status==='observed_and_checked'&&last.thirdFunderSha256===record.thirdFunderSha256&&last.policyId===policy&&last.steps.length===4&&last.steps.every(x=>Object.values(x.checks).every(Boolean)),'010B incompatible');
  const same=(a,b)=>a.txHash===b.txHash&&a.outputIndex===b.outputIndex;
  const fingerprint=us=>digest(stringify(us.map(u=>({input:u.input,output:{address:u.output.address,amount:[...u.output.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),plutusData:u.output.plutusData??null,scriptRef:u.output.scriptRef??null}})).sort((a,b)=>a.input.txHash.localeCompare(b.input.txHash)||a.input.outputIndex-b.input.outputIndex)));
  const readProject=()=>provider.fetchAddressUTxOs(scriptAddress);
  const current=await timed('readProject',readProject);
  check(current.length===21&&fingerprint(current)===last.snapshots.after.project,'Estado diferente de 010B');
  const find=r=>{const u=current.find(x=>same(x.input,r));check(u,'Estado no disponible');return u;};
  const token=u=>u.output.amount.find(x=>x.unit!== 'lovelace').unit;
  const ada=u=>BigInt(u.output.amount.find(x=>x.unit==='lovelace').quantity);
  const refs=third.stateReferences,root=find(last.rootReference);
  const cLocal=JSON.parse(readFileSync(resolve(homedir(),'.local/state/grantflow/devnet',third.funderWalletId+'.json'),'utf8'));
  check(cLocal.networkMagic===42&&cLocal.address===third.funderAddress,'Wallet C incompatible');
  const c=new MeshWallet({networkId:0,fetcher:provider,submitter:provider,key:{type:'mnemonic',words:cLocal.words}});await c.init();
  const cAddress=await c.getChangeAddress();check(cAddress===third.funderAddress&&deserializeAddress(cAddress).pubKeyHash===third.funder,'Identidad C incompatible');
  const readWallets=async()=>Promise.all([provider.fetchAddressUTxOs(address),provider.fetchAddressUTxOs(registered.funderAddress),provider.fetchAddressUTxOs(cAddress)]);
  const wallets=await readWallets();
  const snap=(project,ws)=>({project:fingerprint(project),walletA:fingerprint(ws[0]),walletB:fingerprint(ws[1]),walletC:fingerprint(ws[2])});
  record.snapshots={before:snap(current,wallets)};
  check(record.snapshots.before.walletA===last.snapshots.before.walletA&&record.snapshots.before.walletB===last.snapshots.before.walletB&&record.snapshots.before.walletC===last.snapshots.after.walletC,'Billeteras diferentes de 010B');
  const funding=wallets[2].find(u=>same(u.input,{txHash:last.steps[3].txHash,outputIndex:3}));
  const collateral=wallets[2].find(u=>same(u.input,third.expectedCollateral));
  check(funding&&collateral&&ada(funding)===31_013_664n&&ada(collateral)===10_000_000n,'Saldo C incompatible');
  const publicationBytes=readFileSync(resolve(directory,'reference-script-publication-2026-12-11T12-32-42-449Z.json'));
  record.publicationSha256=digest(publicationBytes);
  check(record.publicationSha256==='060307d0e7adfa002c03be3890200737f4350800c5977aced6069360b35fa170','011A no coincide');
  const publication=JSON.parse(publicationBytes);
  check(publication.policyId===policy&&publication.appliedScriptCborSha256===record.appliedScriptCborSha256&&publication.stateUnchanged&&Object.values(publication.checks).every(Boolean),'Publicación incompatible');
  const baselineBytes=readFileSync(resolve(directory,'multi-party-evaluation-r2-2026-12-11T12-07-07-540Z.json'));
  record.baselineSha256=digest(baselineBytes);
  check(record.baselineSha256==='79a291802c5dcc880795e4e46c22189aa75b5f503e03ff1880d9878cc2dfdb8b'&&publication.baselineSha256===record.baselineSha256,'010C R2 incompatible');
  const readD=()=>provider.fetchAddressUTxOs(publication.infrastructureAddress);
  const dBefore=await readD();
  const holder=dBefore.find(u=>same(u.input,publication.reference));
  check(dBefore.length===2&&holder&&ada(holder)===49383980n&&holder.output.scriptRef===publication.reference.liveOutput.scriptRef,'Referencia no disponible o diferente');
  check(holder.output.scriptRef==='8203592bd4'+code.slice(6),'Referencia no contiene los bytes previstos');
  record.reference={input:holder.input,address:holder.output.address,scriptHash:policy,depositLovelace:ada(holder)};
  record.snapshots.before.walletD=fingerprint(dBefore);
  const verifyUnchanged=async()=>{const after=snap(await readProject(),await readWallets());after.walletD=fingerprint(await readD());check(stringify(after)===stringify(record.snapshots.before),'Estado cambió durante evaluación');return after;};
  const matrix=[[1],[2]];
  const commitments=[{label:'B',u:find(refs.COMMITMENT_B[0]),id:registered.commitmentId,funder:registered.funder,agreement:registered.commitmentAgreementHash,category:registered.category,principal:10n,paid:2n,balance:8n},{label:'C',u:find(refs.COMMITMENT_C[0]),id:third.commitmentId,funder:third.funder,agreement:third.commitmentAgreementHash,category:third.category,principal:20n,paid:0n,balance:20n}];
  const needs=last.newNeeds.slice(0,1).map(n=>({...n,u:find(n.ref)}));
  const id=vectors.order.hash,receiptName=vectors.receipt.hash,contentHash=vectors.content.hash;
  const historical=[{key:null,next:settlement.orderId,hash:null,u:find(refs.ORDERS[0])},{key:settlement.orderId,next:cofunded.definition.id,hash:settlement.contentHash,u:find(refs.PREVIOUS_RECEIPT[0])},{key:cofunded.definition.id,next:first.orderId,hash:cofunded.definition.contentHash,u:find(refs.NEW_RECEIPT[0])},{key:first.orderId,next:null,hash:first.contentHash,u:find(refs.RECEIPT[0])}];
  const candidates=historical.filter(x=>(x.key===null||x.key<id)&&(x.next===null||id<x.next));check(candidates.length===1,'Intervalo no único');const pred=candidates[0];
  const flat=r=>mConStr0([r.txHash,r.outputIndex]),opt=x=>x===null?mConStr1([]):mConStr0([x]);
  const ordered=[];for(let i=0;i<commitments.length;i++)for(let k=0;k<needs.length;k++)if(matrix[i][k])ordered.push({c:commitments[i],n:needs[k],amount:BigInt(matrix[i][k])*1_000_000n});
  ordered.sort((a,b)=>a.c.id.localeCompare(b.c.id)||a.n.key.localeCompare(b.n.key));
  check(ordered.length===2,'Matriz inesperada');const anchor=ordered[0].c.u;
  const terms=mConStr0([mConStr0([hex('GRANTFLOW-DEVNET'),hex('ORDER-007')]),flat(pred.u.input),deposit]);
  const lines=ordered.map(x=>mConStr0([flat(x.c.u.input),flat(x.n.u.input),x.amount]));
  const batch=mConStr2([terms,lines]),follow={alternative:3,fields:[flat(anchor.input)]};
  const stateOutput=(unit,value,data)=>output({address:scriptAddress,value:{lovelace:value,[unit]:1n},datum:{type:'inline',data}});
  const statesExpected=commitments.map((x,i)=>{const debit=BigInt(matrix[i].reduce((a,b)=>a+b,0));check(debit<=x.balance,'Saldo insuficiente');return [token(x.u),(x.balance-debit)*1_000_000n+deposit,mConStr0([policy,x.id,x.funder,x.agreement,x.category,x.principal*1_000_000n,(x.paid+debit)*1_000_000n,0,(x.balance-debit)*1_000_000n,deposit])];});
  const payments=[];for(let k=0;k<needs.length;k++){const n=needs[k],amount=BigInt(matrix.reduce((a,r)=>a+r[k],0))*1_000_000n;check(amount===BigInt(n.approved),'Importe distinto del aprobado');statesExpected.push([token(n.u),deposit,mConStr0([policy,n.key,hex('EQUIPMENT'),amount,amount,n.recipient,n.evidenceHash,deposit])]);payments.push({amount,data:mConStr0([hex('GRANTFLOW/PAYMENT/V1'),policy,flat(anchor.input),id,n.key])});}
  statesExpected.push([token(pred.u),deposit,mConStr0([policy,mConStr0([opt(pred.key),opt(id)]),opt(pred.hash),deposit])],[policy+receiptName,deposit,mConStr0([policy,mConStr0([opt(id),opt(pred.next)]),opt(contentHash),deposit])]);
  const paymentAddress=first.paymentAddress;check(needs.every(n=>n.recipient===deserializeAddress(paymentAddress).pubKeyHash),'Destinatario distinto');
  const participants=[...commitments.map(x=>x.u),...needs.map(x=>x.u),pred.u];
  const makeParts=(source,referenceMode)=>[referenceInput({utxo:root}),spend.pubKey({utxo:funding}),spend.plutus({utxo:anchor,script:source,redeemer:{data:batch}}),...participants.filter(u=>!same(u.input,anchor.input)).map(utxo=>spend.plutus({utxo,script:source,redeemer:{data:follow}})),...commitments.map(x=>guard.pubKey({keyHash:x.funder})),mint.plutus({script:source,...(referenceMode?{policyId:policy}:{}),redeemer:{data:follow},assets:{[receiptName]:1n}}),...statesExpected.map(x=>stateOutput(...x)),...payments.map(x=>output({address:paymentAddress,value:{lovelace:x.amount},datum:{type:'inline',data:x.data}}))];
  record.definition={name:"ORDER-007",funderLabels:["B","C"],needLabels:["EQUIPMENT-009"],matrix,vectors,id,receiptName,contentHash,anchor:anchor.input,predecessor:pred.u.input,root:root.input,funding:funding.input,collateral:collateral.input,participants:participants.map(u=>u.input),terms,lines,batch,follow,statesExpected,payments,requiredSigners:commitments.map(x=>x.funder),payer:cAddress,paymentAddress};
  record.expectedFinancial={contributed:'50000000',disbursed:'21000000',balance:'29000000',technicalLocked:'110000000',custody:'139000000'};
  const err=e=>e?{name:e.name,message:e.message,code:e.code,details:e.details,stack:e.stack,cause:e.cause?err(e.cause):null}:null;
  for(const mode of ['inline','reference']){
    const test={mode,status:'building',serializationCalls:[],evaluatorCalls:[]};record.cases[mode]=test;
    const evalBuilder=new TxBuilder({network,provider});
    const original=evalBuilder.evaluate, originalSerialize=evalBuilder.serialize;
    check(typeof original==='function'&&typeof originalSerialize==='function','Instrumentación no disponible');
    Object.defineProperty(evalBuilder,'serialize',{value:function(...args){const t=performance.now();const result=originalSerialize.apply(this,args);if(typeof result==='string'&&result.length%2===0&&/^[0-9a-f]+$/i.test(result))test.serializationCalls.push({index:test.serializationCalls.length,bytes:result.length/2,sha256:digest(Buffer.from(result,'hex')),elapsedMs:+(performance.now()-t).toFixed(3),cbor:result});return result;}});
    Object.defineProperty(evalBuilder,'evaluate',{value:async function(...args){const entry={status:'called',candidateCbors:[...new Set(args.flatMap(a=>typeof a==='string'?[a]:a&&typeof a==='object'?['tx','cbor','txHex','unsignedCbor'].map(k=>a[k]):[]).filter(v=>typeof v==='string'&&v.length>=100&&v.length%2===0&&/^[0-9a-f]+$/i.test(v)))]};test.evaluatorCalls.push(entry);save();const t=performance.now();try{const result=await original.apply(this,args);entry.status='returned';entry.result=result;return result;}catch(e){entry.status='threw';entry.error=err(e);throw e;}finally{entry.elapsedMs=+(performance.now()-t).toFixed(3);save();}}});
    record.status='building_'+mode;save();console.log('011B: evaluando '+mode+' (sin firma ni envío)');
    try{
      const refMode=mode==='reference';
      const source=refMode?{reference:holder.input}:script;
      const parts=makeParts(source,refMode);
      const built=await timed('build_'+mode,()=>evalBuilder.build(parts,{payer:c,topUpCollateral:false}));
      test.txHash=built.txHash;test.unsignedCbor=built.tx;test.unsignedBytes=built.tx.length/2;test.fee=String(built.fee);test.exUnits=built.exUnits;
      test.status=test.evaluatorCalls.some(x=>x.status==='returned')?'built_after_evaluation':'built_without_observed_evaluation';
    }catch(e){test.error=err(e);test.status='build_failed_pending_attribution';}
    test.after=await verifyUnchanged();save();
  }
  record.snapshots.after=await verifyUnchanged();record.stateUnchanged=true;
  record.status=Object.values(record.cases).every(x=>x.status==='built_after_evaluation')?'paired_built_pending_cbor_audit':'paired_evaluation_pending_attribution';
} catch(error){record.error={stage:record.status,name:error?.name,message:error?.message??String(error),code:error?.code??null};record.status='error';process.exitCode=1;}
finally{record.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:record.experiment,status:record.status,signed:record.signed,submitted:record.submitted,stateUnchanged:record.stateUnchanged,cases:Object.fromEntries(Object.entries(record.cases).map(([k,v])=>[k,{status:v.status,unsignedBytes:v.unsignedBytes,fee:v.fee,exUnits:v.exUnits,evaluatorCalls:v.evaluatorCalls.map(x=>({status:x.status,elapsedMs:x.elapsedMs})),error:v.error?.message}])),error:record.error,evidence:file}));}
