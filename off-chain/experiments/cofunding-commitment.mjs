import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, TxBuilder, customNetwork, output, mint, spend, guard, applyParamsToScript, mConStr0, mConStr1, deserializeAddress, resolveScriptHash } from '@meshsdk/core';

// Laboratorio local magic 42: segundo financiador independiente, exclusivamente ADA de prueba.
const base = 'http://localhost:8080/api/v1/';
const admin = 'http://localhost:10000';
const provider = new YaciProvider(base, admin);
const deposit = 5_000_000n;
const directory = resolve('../spec/experiments/cardano/runs');
const paramsFile = resolve('../spec/experiments/cardano/devnet-protocol-parameters.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(directory, { recursive: true });
const file = resolve(directory, `cofunding-commitment-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-009A', instrumentationRevision: 1, startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'inline_witness', technicalDeposit: deposit.toString(), principalLovelace: '10000000', roleMode: 'distinct_new_funder', status: 'preparing', timingsMs: {}, submitted: false, signed: false, faucet: [] };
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
try {
  save();
  check(process.argv.length===3 && process.argv[2]==='--register-devnet', 'Se requiere --register-devnet para autorizar el faucet y registro de prueba');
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
  const root=current.find(u=>sameRef(u,rootRef));
  const fingerprint=utxos=>digest(stringify(utxos.map(u=>({input:u.input,output:{address:u.output.address,amount:[...u.output.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),plutusData:u.output.plutusData??null,scriptRef:u.output.scriptRef??null}})).sort((a,b)=>a.input.txHash.localeCompare(b.input.txHash)||a.input.outputIndex-b.input.outputIndex)));
  const walletBefore=await provider.fetchAddressUTxOs(address);
  record.snapshots={before:{project:fingerprint(current),wallet:fingerprint(walletBefore)}};
  check(record.snapshots.before.project===prior.snapshots.before.project && record.snapshots.before.wallet===prior.snapshots.before.wallet,'Snapshot distinto de 008');
  const rootDatum=commitment.indexedUtxos.outputs.find(o=>o.tx_hash===rootRef.txHash && o.output_index===rootRef.outputIndex)?.inline_datum_json;
  check(rootRef.txHash==='7ec25b44c790977cf73d5a33f171b54a992112cf52790a20b539aa81f0b09663' && rootRef.outputIndex===0 && rootDatum?.fields?.[3]?.int===1,'Raíz fuera del vector auditado');
  const name='13d9e3bb5e36608f2229fab66f97531d801682f413057aa9128bccc193424179';
  record.commitmentSeedCbor='d8799f574752414e54464c4f572f434f4d4d49544d454e542f5631d8799f5820'+rootRef.txHash+'00ffff';
  record.commitmentId=name;
  const principal=10_000_000n, category=hex('EQUIPMENT'), commitmentAgreement=digest('GRANTFLOW/DEVNET/COMMITMENT/002');
  record.commitmentAgreementHash=commitmentAgreement; record.category=category;
  const privateDir=resolve(homedir(),'.local/state/grantflow/devnet');
  mkdirSync(privateDir,{recursive:true,mode:0o700});
  // Identificador estable: si un intento anterior quedó incompleto, no crear ni fondear otra wallet.
  const funderWalletId='cofunding-009a-'+policy;
  const walletPath=resolve(privateDir,funderWalletId+'.json');
  record.funderWalletId=funderWalletId;
  const attemptPath=resolve(privateDir,funderWalletId+'.submission.json');
  check(!existsSync(attemptPath),'Existe un envío anterior o incierto. Conciliar su hash antes de continuar.');
  const isNew=!existsSync(walletPath);
  let bLocal;
  if(isNew){
    const brewed=MeshWallet.brew();
    bLocal={networkMagic:42,words:Array.isArray(brewed)?brewed:String(brewed).split(' ')};
  } else bLocal=JSON.parse(readFileSync(walletPath,'utf8'));
  check(bLocal.networkMagic===42,'Wallet B fuera del laboratorio');
  const b=new MeshWallet({networkId:0,fetcher:provider,submitter:provider,key:{type:'mnemonic',words:bLocal.words}});
  await b.init();
  const bAddress=await b.getChangeAddress(), funder=deserializeAddress(bAddress).pubKeyHash;
  check(bAddress.startsWith('addr_test1') && /^[0-9a-f]{56}$/.test(funder) && funder!==opener && funder!==need.recipient,'Roles no independientes');
  record.funder=funder; record.funderAddress=bAddress;
  if(isNew) writeFileSync(walletPath,stringify({...bLocal,address:bAddress})+'\n',{mode:0o600,flag:'wx'});
  else check(bLocal.address===bAddress,'Dirección de B no coincide');
  const coin=u=>u.output.amount.reduce((n,a)=>{check(a.unit==='lovelace','Wallet B contiene activos inesperados');return n+BigInt(a.quantity);},0n);
  const sum=us=>us.reduce((n,u)=>n+coin(u),0n);
  if(isNew){
    check((await provider.fetchAddressUTxOs(bAddress)).length===0,'Wallet nueva no vacía');
    record.status='funding'; save();
    for(const amount of ['100','10']){
      const entry={amountAda:amount,status:'started'};record.faucet.push(entry);save();
      await provider.addressTopup(bAddress,amount);entry.status='returned';save();
    }
  }
  const funded=await timed('faucetObservation',async()=>{
    const deadline=performance.now()+180000;
    do {
      const us=await provider.fetchAddressUTxOs(bAddress);
      if(sum(us)===110_000_000n && us.length===2) return us;
      if(!isNew) throw new Error('Fondeo previo no conciliado; no repetir faucet automáticamente');
      await new Promise(r=>setTimeout(r,1000));
    }while(performance.now()<deadline);
    throw new Error('Fondeo no observado; no repetir faucet automáticamente');
  });
  const fundingInput=funded.find(u=>coin(u)===100_000_000n), collateralInput=funded.find(u=>coin(u)===10_000_000n);
  check(fundingInput && collateralInput,'No hay capital y colateral separados');
  record.fundedUtxos=funded.map(u=>({input:u.input,amount:u.output.amount,address:u.output.address}));
  record.fundingInput=fundingInput.input;record.expectedCollateral=collateralInput.input;
  // Revalidar proyecto después del faucet; A no aporta fondos al registro.
  const unchanged=async()=>check(fingerprint(await provider.fetchAddressUTxOs(scriptAddress))===record.snapshots.before.project && fingerprint(await provider.fetchAddressUTxOs(address))===record.snapshots.before.wallet,'Estado inicial cambió; detener');
  await unchanged();
  const terms=mConStr0([funder,commitmentAgreement,category,principal,deposit]);
  const nextRoot=mConStr0([1,agreement,mConStr0([]),2,deposit]);
  const commitmentState=mConStr0([policy,name,funder,commitmentAgreement,category,principal,0,0,principal,deposit]);
  record.expectedDatums={nextRoot,commitmentState};
  const parts=[spend.pubKey({utxo:fundingInput}),spend.plutus({utxo:root,script,redeemer:{data:mConStr0([])}}),guard.pubKey({keyHash:opener}),guard.pubKey({keyHash:funder}),mint.plutus({script,redeemer:{data:mConStr1([terms])},assets:{[name]:1n}}),output({address:scriptAddress,value:{lovelace:deposit,[projectUnit]:1n},datum:{type:'inline',data:nextRoot}}),output({address:scriptAddress,value:{lovelace:principal+deposit,[policy+name]:1n},datum:{type:'inline',data:commitmentState}})];
  // No permitir top-up implícito en el builder.
  record.status='building';save();
  const built=await timed('build',()=>builder.build(parts,{payer:b,topUpCollateral:false}));
  const unsigned=built.tx;
  record.txHash=built.txHash;record.unsignedCbor=unsigned;record.unsignedBytes=unsigned.length/2;
  record.builderFeeLovelace=String(built.fee);record.builderExUnits=built.exUnits;
  check(BigInt(built.exUnits.mem)<=BigInt(params.max_tx_ex_mem) && BigInt(built.exUnits.steps)<=BigInt(params.max_tx_ex_steps),'Presupuesto supera límite');
  record.status='signing';save();
  check(typeof built.addWitnesses==='function','BuiltTx.addWitnesses no disponible');
  // Dos wallets firman exactamente el mismo cuerpo, cada una devuelve su witness set.
  const wa=await timed('signOpener',()=>w.signTx(unsigned,true,false));
  const wb=await timed('signFunder',()=>b.signTx(unsigned,true,false));
  check(typeof wa==='string' && typeof wb==='string' && wa!==wb,'Testigos parciales no independientes');
  await timed('mergeWitnesses',()=>built.addWitnesses(wa,wb));
  const signed=built.signedTx;
  check(typeof signed==='string' && /^(?:[0-9a-f]{2})+$/i.test(signed) && built.tx===unsigned && built.txHash===record.txHash,'No se obtuvo transacción firmada estable');
  record.signedBytes=signed.length/2;record.signedCborSha256=digest(Buffer.from(signed,'hex'));
  check(record.signedBytes<=Number(params.max_tx_size),'Tamaño firmado excede límite');
  record.signed=true;record.status='signed_not_submitted';save();
  await unchanged();
  // Se conserva una barrera persistente antes de llamar al submit, incluso si el proceso se interrumpe.
  writeFileSync(attemptPath,stringify({txHash:record.txHash,evidence:file,startedAt:new Date().toISOString()})+'\n',{mode:0o600,flag:'wx'});
  record.status='submission_started';save();
  const submitStart=performance.now();
  await timed('submit',()=>built.submit());record.submitted=true;record.status='submitted';save();
  const tx=await timed('indexerObservationAfterSubmit',async()=>{
    const deadline=performance.now()+180000;
    while(performance.now()<deadline){const t=await get(`txs/${record.txHash}`,true);if(t)return t;await new Promise(r=>setTimeout(r,1000));}
    throw new Error('No observado: resultado incierto; conciliar antes de repetir');
  });
  record.timingsMs.submitToIndexerObservation=+(performance.now()-submitStart).toFixed(3);
  record.indexedTransaction=tx;record.status='observed';save();
  const utxos=await get(`txs/${record.txHash}/utxos`);record.indexedUtxos=utxos;
  const ada=o=>o.amount.filter(a=>a.unit==='lovelace').reduce((n,a)=>n+BigInt(a.quantity),0n);
  const stateOutputs=utxos.outputs.filter(o=>o.address===scriptAddress);
  const locate=unit=>stateOutputs.filter(o=>o.amount.some(a=>a.unit===unit && BigInt(a.quantity)===1n));
  const roots=locate(projectUnit), commitments=locate(policy+name);
  const normalize=d=>'int'in d?{int:String(d.int)}:'bytes'in d?{bytes:d.bytes}:{constructor:d.constructor,fields:d.fields.map(normalize)};
  const expectedData=d=>typeof d==='bigint'||typeof d==='number'?{int:String(d)}:typeof d==='string'?{bytes:d}:{constructor:d.alternative,fields:d.fields.map(expectedData)};
  const exact=(o,value,data)=>!!o && o.amount.length===2 && ada(o)===value && !!o.inline_datum_json && stringify(normalize(o.inline_datum_json))===stringify(expectedData(data)) && !o.script_ref && !o.reference_script_hash;
  const refOf=o=>({txHash:o.tx_hash,outputIndex:o.output_index});
  const sameIndexed=(o,r)=>o.tx_hash===r.txHash && o.output_index===r.outputIndex;
  const after=await provider.fetchAddressUTxOs(scriptAddress), aAfter=await provider.fetchAddressUTxOs(address);
  const preserved=current.filter(u=>!sameRef(u,rootRef));
  const fee=BigInt(tx.fees);record.ledgerFeeLovelace=fee;
  record.stateReferences={...refs,PROJECT:roots.map(refOf),COMMITMENT_A:refs.COMMITMENT,COMMITMENT_B:commitments.map(refOf)};
  record.checks={valid:tx.invalid===false,rootConsumed:utxos.inputs.some(o=>sameIndexed(o,rootRef)),fundingInputConsumed:utxos.inputs.some(o=>sameIndexed(o,fundingInput.input)),onlyRootAndBInputs:utxos.inputs.every(o=>sameIndexed(o,rootRef)||o.address===bAddress),onlyProjectAndBOutputs:utxos.outputs.every(o=>o.address===scriptAddress||o.address===bAddress),twoSuccessorStates:stateOutputs.length===2&&roots.length===1&&commitments.length===1,rootExact:exact(roots[0],deposit,nextRoot),commitmentExact:exact(commitments[0],principal+deposit,commitmentState),conservation:utxos.inputs.reduce((n,o)=>n+ada(o),0n)===utxos.outputs.reduce((n,o)=>n+ada(o),0n)+fee,feeMatchesBuilder:fee===BigInt(built.fee),preservedStates:preserved.every(u=>{const found=after.find(x=>sameRef(x,u.input));return found&&fingerprint([found])===fingerprint([u]);}),projectStateCount:after.length===11,projectCustody:after.reduce((n,u)=>n+BigInt(u.output.amount.find(a=>a.unit==='lovelace').quantity),0n)===70_000_000n,openerWalletUnchanged:fingerprint(aAfter)===record.snapshots.before.wallet};
  try{record.indexedRedeemers=await get(`txs/${record.txHash}/redeemers`,true);}catch(e){record.redeemerObservationError=e.message;}
  record.financial={contributed:'30000000',disbursed:'15000000',refunded:'0',balance:'15000000',technicalLocked:'55000000',custody:'70000000'};
  check(Object.values(record.checks).every(Boolean),'Registro observado requiere auditoría');
  record.status='observed_and_checked';
} catch(error){
  record.error={stage:record.status,name:error?.name,message:error?.message??String(error),code:error?.code??null};
  record.status='error';process.exitCode=1;
} finally{
  record.finishedAt=new Date().toISOString();save();
  console.log(stringify({experiment:record.experiment,status:record.status,txHash:record.txHash,funder:record.funder,funderAddress:record.funderAddress,signed:record.signed,submitted:record.submitted,signedBytes:record.signedBytes,fee:record.ledgerFeeLovelace??record.builderFeeLovelace,exUnits:record.builderExUnits,checks:record.checks,error:record.error,evidence:file}));
}
