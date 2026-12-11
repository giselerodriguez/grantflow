import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { MeshWallet, YaciProvider, TxBuilder, customNetwork, output, mint, spend, guard, applyParamsToScript, mConStr0, mConStr1, mConStr2, referenceInput, deserializeAddress, resolveScriptHash } from '@meshsdk/core';

// Laboratorio local magic 42: cuatro necesidades; C cubre gastos externos.
const base = 'http://localhost:8080/api/v1/';
const admin = 'http://localhost:10000';
const provider = new YaciProvider(base, admin);
const deposit = 5_000_000n;
const directory = resolve('../spec/experiments/cardano/runs');
const paramsFile = resolve('../spec/experiments/cardano/devnet-protocol-parameters.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(directory, { recursive: true });
const file = resolve(directory, `multiple-needs-${stamp}.json`);
const stringify = (v) => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x.toString() : x instanceof Map ? Object.fromEntries(x) : x, 2);
const record = { experiment: 'GF-CARDANO-010B', instrumentationRevision: 1, startedAt: new Date().toISOString(), endpoint: base,
  scriptMode: 'inline_witness', technicalDeposit: deposit.toString(), roleMode: 'opener_approves_C_pays', steps: [], status: 'preparing', timingsMs: {}, submitted: false, signed: false };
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
  check(process.argv.length===3 && process.argv[2]==='--register-devnet', 'Se requiere --register-devnet para autorizar el registro de necesidades de prueba');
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
  const registrationBytes=readFileSync(resolve(directory,'cofunding-commitment-2026-12-11T11-31-13-363Z.json'));
  record.registrationSha256=digest(registrationBytes);
  check(record.registrationSha256==='8bcb825e3809c500dc4b637853fd366bb613dd34735a65b1a7a37337c9fc0763','009A no coincide');
  const registered=JSON.parse(registrationBytes);
  const cofundingBytes=readFileSync(resolve(directory,'cofunding-settlement-2026-12-11T11-37-15-883Z.json'));
  record.cofundingSha256=digest(cofundingBytes);
  check(record.cofundingSha256==='3c7efd65a574211fa993490df740ea874ad3d41ea03705cc70d95eb18de10a12','009B no coincide');
  const cofunded=JSON.parse(cofundingBytes);
  check(cofunded.status==='observed_and_checked' && Object.values(cofunded.checks).every(Boolean) && cofunded.policyId===policy && cofunded.registrationSha256===record.registrationSha256 && cofunded.previousRunSha256===record.previousRunSha256,'009B incompatible');
  const definitions=[
  {
    "name": "EQUIPMENT-009",
    "approved": "3000000",
    "key": "0e1da0954f7c189b38e40601d9630fef132c82ba5cdd56096a772e0e8e84ea07",
    "nodeName": "93b3cca8b97c5abb2dbbba75a614f87b7b3a07aaf4d8814a4c96536a07cc7c97",
    "needName": "30e21284abc2705e2f14bcfdf23e4ea1751db985b286975f1742e62c06a838f2",
    "vectors": {
      "obligation": {
        "cbor": "d8799f574752414e54464c4f572f4f424c49474154494f4e2f5631504752414e54464c4f572d4445564e45544d45515549504d454e542d303039ff",
        "hash": "0e1da0954f7c189b38e40601d9630fef132c82ba5cdd56096a772e0e8e84ea07"
      },
      "registry": {
        "cbor": "d8799f554752414e54464c4f572f52454749535452592f563158200e1da0954f7c189b38e40601d9630fef132c82ba5cdd56096a772e0e8e84ea07ff",
        "hash": "93b3cca8b97c5abb2dbbba75a614f87b7b3a07aaf4d8814a4c96536a07cc7c97"
      },
      "need": {
        "cbor": "d8799f514752414e54464c4f572f4e4545442f563158200e1da0954f7c189b38e40601d9630fef132c82ba5cdd56096a772e0e8e84ea07ff",
        "hash": "30e21284abc2705e2f14bcfdf23e4ea1751db985b286975f1742e62c06a838f2"
      }
    }
  },
  {
    "name": "EQUIPMENT-010",
    "approved": "4000000",
    "key": "4e0b8f5bc670bc01e4d8aaf3e97c81f0bdc57c5d88a38d9caf963cf47345e895",
    "nodeName": "852fae9e63b0349df2523dd135775a550c410bf7993eebbc7c3fc4e55ad961e6",
    "needName": "02f6709ab0e49eb679f3d87079da2ca890a57f5ad6ccac7542b65fbae79db46d",
    "vectors": {
      "obligation": {
        "cbor": "d8799f574752414e54464c4f572f4f424c49474154494f4e2f5631504752414e54464c4f572d4445564e45544d45515549504d454e542d303130ff",
        "hash": "4e0b8f5bc670bc01e4d8aaf3e97c81f0bdc57c5d88a38d9caf963cf47345e895"
      },
      "registry": {
        "cbor": "d8799f554752414e54464c4f572f52454749535452592f563158204e0b8f5bc670bc01e4d8aaf3e97c81f0bdc57c5d88a38d9caf963cf47345e895ff",
        "hash": "852fae9e63b0349df2523dd135775a550c410bf7993eebbc7c3fc4e55ad961e6"
      },
      "need": {
        "cbor": "d8799f514752414e54464c4f572f4e4545442f563158204e0b8f5bc670bc01e4d8aaf3e97c81f0bdc57c5d88a38d9caf963cf47345e895ff",
        "hash": "02f6709ab0e49eb679f3d87079da2ca890a57f5ad6ccac7542b65fbae79db46d"
      }
    }
  },
  {
    "name": "EQUIPMENT-011",
    "approved": "5000000",
    "key": "4dcaeb1e1915aa8798751454a84b7b8feb489a648142f74828a33258e55753cf",
    "nodeName": "55f9639bfb3ebd915c1ce9f11c3a99eb8715ce362adc40ca7894d7dcf6b3d725",
    "needName": "330326a856d7e7b2bc228d6bdd0ebb58e437494bf86d65653452e850349e426c",
    "vectors": {
      "obligation": {
        "cbor": "d8799f574752414e54464c4f572f4f424c49474154494f4e2f5631504752414e54464c4f572d4445564e45544d45515549504d454e542d303131ff",
        "hash": "4dcaeb1e1915aa8798751454a84b7b8feb489a648142f74828a33258e55753cf"
      },
      "registry": {
        "cbor": "d8799f554752414e54464c4f572f52454749535452592f563158204dcaeb1e1915aa8798751454a84b7b8feb489a648142f74828a33258e55753cfff",
        "hash": "55f9639bfb3ebd915c1ce9f11c3a99eb8715ce362adc40ca7894d7dcf6b3d725"
      },
      "need": {
        "cbor": "d8799f514752414e54464c4f572f4e4545442f563158204dcaeb1e1915aa8798751454a84b7b8feb489a648142f74828a33258e55753cfff",
        "hash": "330326a856d7e7b2bc228d6bdd0ebb58e437494bf86d65653452e850349e426c"
      }
    }
  },
  {
    "name": "EQUIPMENT-012",
    "approved": "6000000",
    "key": "b4a106957b4eeea6f10554d8b6bd134e5d74a4b57404315a0e782e4b509b5d77",
    "nodeName": "e25e52206631a7cb716323cefbe3cdf725e02d7e553f654a2e3f71f1ca7c2776",
    "needName": "dd3b6d3b19c1b5fdf4e57820c8ac4ca506ef16181f17d247e4fd5260d1bebb70",
    "vectors": {
      "obligation": {
        "cbor": "d8799f574752414e54464c4f572f4f424c49474154494f4e2f5631504752414e54464c4f572d4445564e45544d45515549504d454e542d303132ff",
        "hash": "b4a106957b4eeea6f10554d8b6bd134e5d74a4b57404315a0e782e4b509b5d77"
      },
      "registry": {
        "cbor": "d8799f554752414e54464c4f572f52454749535452592f56315820b4a106957b4eeea6f10554d8b6bd134e5d74a4b57404315a0e782e4b509b5d77ff",
        "hash": "e25e52206631a7cb716323cefbe3cdf725e02d7e553f654a2e3f71f1ca7c2776"
      },
      "need": {
        "cbor": "d8799f514752414e54464c4f572f4e4545442f56315820b4a106957b4eeea6f10554d8b6bd134e5d74a4b57404315a0e782e4b509b5d77ff",
        "hash": "dd3b6d3b19c1b5fdf4e57820c8ac4ca506ef16181f17d247e4fd5260d1bebb70"
      }
    }
  }
];
  const thirdBytes=readFileSync(resolve(directory,'third-funder-commitment-2026-12-11T11-44-18-377Z.json'));
  record.thirdFunderSha256=digest(thirdBytes);
  check(record.thirdFunderSha256==='d55023e6a1113638100cbb87f16b23f34812b900a2bf6fc5575dd7f95625ff70','010A no coincide');
  const third=JSON.parse(thirdBytes);
  check(third.status==='observed_and_checked'&&Object.values(third.checks).every(Boolean)&&third.policyId===policy&&third.cofundingSha256===record.cofundingSha256,'010A incompatible');
  const refs=third.stateReferences,rootRef=refs.PROJECT[0];
  const sameRef=(a,b)=>a.txHash===b.txHash&&a.outputIndex===b.outputIndex;
  const refOf=o=>({txHash:o.tx_hash,outputIndex:o.output_index});
  const ada=o=>o.amount.filter(a=>a.unit==='lovelace').reduce((n,a)=>n+BigInt(a.quantity),0n);
  const byUnit=(o,u)=>o.amount.some(a=>a.unit===u&&BigInt(a.quantity)===1n);
  const fingerprint=us=>digest(stringify(us.map(u=>({input:u.input,output:{address:u.output.address,amount:[...u.output.amount].sort((a,b)=>a.unit.localeCompare(b.unit)),plutusData:u.output.plutusData??null,scriptRef:u.output.scriptRef??null}})).sort((a,b)=>a.input.txHash.localeCompare(b.input.txHash)||a.input.outputIndex-b.input.outputIndex)));
  const normalized=d=>'int'in d?{int:String(d.int)}:'bytes'in d?{bytes:d.bytes}:{constructor:d.constructor,fields:d.fields.map(normalized)};
  const expectedData=d=>typeof d==='bigint'||typeof d==='number'?{int:String(d)}:typeof d==='string'?{bytes:d}:{constructor:d.alternative,fields:d.fields.map(expectedData)};
  const exact=(o,u,d)=>!!o&&o.address===scriptAddress&&o.amount.length===2&&byUnit(o,u)&&ada(o)===deposit&&!!o.inline_datum_json&&stringify(normalized(o.inline_datum_json))===stringify(expectedData(d))&&!o.script_ref&&!o.reference_script_hash;
  const verifyLive=(u,o)=>!!u&&!!o&&u.output.address===o.address&&u.output.plutusData===o.inline_datum&&stringify([...u.output.amount].map(a=>[a.unit,String(a.quantity)]).sort())===stringify([...o.amount].map(a=>[a.unit,String(a.quantity)]).sort());
  const sources=[third,cofunded,registered,first,need,settlement,oldNeed];
  const expected=Object.entries(refs).filter(([label])=>label!=='PAYMENT').map(([label,[r]])=>({label,r,o:sources.flatMap(e=>e.indexedUtxos.outputs).find(o=>sameRef(refOf(o),r))}));
  const readProject=()=>provider.fetchAddressUTxOs(scriptAddress);
  let current=await timed('readProject',readProject);
  check(expected.length===13&&current.length===13&&expected.every(e=>verifyLive(current.find(u=>sameRef(u.input,e.r)),e.o)),'Estado 010A no coincide; no repetir operaciones');
  const root=current.find(u=>sameRef(u.input,rootRef));
  const registryLabels=['REGISTRY','REGISTRY_NODE','PREVIOUS_REGISTRY_NODE'];
  const nodes=registryLabels.map(label=>{const e=expected.find(x=>x.label===label);const f=e.o.inline_datum_json.fields[1].fields;const opt=x=>x.constructor===1?null:x.fields[0].bytes;return {key:opt(f[0]),next:opt(f[1]),ref:e.r,unit:e.o.amount.find(a=>a.unit!=='lovelace').unit};});
  const validateChain=()=>{const seen=new Set();let n=nodes.find(x=>x.key===null);check(n,'Falta centinela');while(n){check(!seen.has(n.key),'Registro cíclico');seen.add(n.key);if(n.next===null)break;check(n.key===null||n.key<n.next,'Orden inválido');n=nodes.find(x=>x.key===n.next);check(n,'Enlace ausente');}check(seen.size===nodes.length,'Nodos desconectados');};
  validateChain();
  const cLocal=JSON.parse(readFileSync(resolve(homedir(),'.local/state/grantflow/devnet',third.funderWalletId+'.json'),'utf8'));
  check(cLocal.networkMagic===42&&cLocal.address===third.funderAddress,'Wallet C incompatible');
  const c=new MeshWallet({networkId:0,fetcher:provider,submitter:provider,key:{type:'mnemonic',words:cLocal.words}});await c.init();
  const cAddress=await c.getChangeAddress(),funderC=deserializeAddress(cAddress).pubKeyHash;
  check(cAddress===third.funderAddress&&funderC===third.funder&&cAddress.startsWith('addr_test1'),'Identidad C no coincide');
  const recipient=need.recipient;check(recipient===oldNeed.recipient&&recipient!==funderC&&recipient!==opener&&recipient!==registered.funder,'Destinatario incompatible');
  record.recipient=recipient;record.payer=cAddress;record.rootReference=rootRef;record.definitions=definitions;
  const walletA=await provider.fetchAddressUTxOs(address),walletB=await provider.fetchAddressUTxOs(registered.funderAddress);
  let walletC=await provider.fetchAddressUTxOs(cAddress);
  record.snapshots={before:{project:fingerprint(current),walletA:fingerprint(walletA),walletB:fingerprint(walletB),walletC:fingerprint(walletC)}};
  check(record.snapshots.before.walletA===third.snapshots.before.wallet&&record.snapshots.before.walletB===third.snapshots.before.walletB,'Billeteras A/B distintas de 010A');
  const cCoin=u=>{check(u.output.amount.length===1&&u.output.amount[0].unit==='lovelace','Activo inesperado en C');return BigInt(u.output.amount[0].quantity);};
  let funding=walletC.find(u=>sameRef(u.input,{txHash:third.txHash,outputIndex:2}));
  const coll=walletC.find(u=>sameRef(u.input,third.expectedCollateral));
  check(funding&&cCoin(funding)===74_249_708n&&coll&&cCoin(coll)===10_000_000n&&walletC.length===2,'Fondeo de C distinto de 010A');
  const lock=resolve(homedir(),'.local/state/grantflow/devnet',`multiple-needs-010b-${policy}.submission.json`);
  check(!existsSync(lock),'Existe una ejecución anterior; conciliar evidencia y estado antes de repetir');
  const option=x=>x===null?mConStr1([]):mConStr0([x]);
  const registryDatum=(k,n)=>mConStr0([policy,mConStr0([option(k),option(n)]),deposit]);
  let totalFees=0n;const newNeeds=[];
  for(const [i,d] of definitions.entries()){
    const step={name:d.name,approved:d.approved,key:d.key,nodeName:d.nodeName,needName:d.needName,timingsMs:{},status:'preparing',signed:false,submitted:false};record.steps.push(step);
    const stage=async(n,fn)=>{const t=performance.now();try{return await fn();}finally{step.timingsMs[n]=+(performance.now()-t).toFixed(3);}};
    record.status=`${d.name}:preparing`;save();console.log(`010B ${i+1}/4: ${d.name}, ${Number(d.approved)/1e6} ADA`);
    validateChain();check(!nodes.some(n=>n.key===d.key),'Clave ya registrada');
    const candidates=nodes.filter(n=>(n.key===null||n.key<d.key)&&(n.next===null||d.key<n.next));check(candidates.length===1,'Intervalo no único');
    const pred=candidates[0],predU=current.find(u=>sameRef(u.input,pred.ref));check(predU,'Predecesor no disponible');
    check(cCoin(funding)>=12_000_000n,'Saldo externo C insuficiente');
    const category=hex('EQUIPMENT'),namespace=hex('GRANTFLOW-DEVNET'),evidenceHash=digest('GRANTFLOW/DEVNET/'+d.name+'/EVIDENCE');
    const terms=mConStr0([namespace,hex(d.name),category,BigInt(d.approved),recipient,evidenceHash,deposit,deposit]);
    const nextPred=registryDatum(pred.key,d.key),nextNode=registryDatum(d.key,pred.next),nextNeed=mConStr0([policy,d.key,category,BigInt(d.approved),0,recipient,evidenceHash,deposit]);
    step.predecessor=pred.ref;step.fundingInput=funding.input;step.expectedDatums={nextPred,nextNode,nextNeed};step.evidenceHash=evidenceHash;
    const parts=[referenceInput({utxo:root}),spend.pubKey({utxo:funding}),spend.plutus({utxo:predU,script,redeemer:{data:mConStr1([d.key])}}),guard.pubKey({keyHash:opener}),guard.pubKey({keyHash:funderC}),mint.plutus({script,redeemer:{data:mConStr2([terms])},assets:{[d.nodeName]:1n,[d.needName]:1n}}),output({address:scriptAddress,value:{lovelace:deposit,[pred.unit]:1n},datum:{type:'inline',data:nextPred}}),output({address:scriptAddress,value:{lovelace:deposit,[policy+d.nodeName]:1n},datum:{type:'inline',data:nextNode}}),output({address:scriptAddress,value:{lovelace:deposit,[policy+d.needName]:1n},datum:{type:'inline',data:nextNeed}})];
    step.status='building';save();const built=await stage('build',()=>new TxBuilder({network,provider}).build(parts,{payer:c,topUpCollateral:false}));
    step.txHash=built.txHash;step.unsignedCbor=built.tx;step.unsignedBytes=built.tx.length/2;step.builderFeeLovelace=String(built.fee);step.builderExUnits=built.exUnits;
    check(BigInt(built.exUnits.mem)<=BigInt(params.max_tx_ex_mem)&&BigInt(built.exUnits.steps)<=BigInt(params.max_tx_ex_steps),'Presupuesto fuera de límite');
    const unsigned=built.tx;const wa=await stage('signOpener',()=>w.signTx(unsigned,true,false));const wc=await stage('signPayer',()=>c.signTx(unsigned,true,false));
    check(typeof wa==='string'&&typeof wc==='string'&&wa!==wc,'Testigos no independientes');await stage('mergeWitnesses',()=>built.addWitnesses(wa,wc));
    check(built.tx===unsigned&&built.txHash===step.txHash&&typeof built.signedTx==='string'&&/^(?:[0-9a-f]{2})+$/i.test(built.signedTx),'Firma no estable');step.signedBytes=built.signedTx.length/2;step.signedCborSha256=digest(Buffer.from(built.signedTx,'hex'));check(step.signedBytes<=Number(params.max_tx_size),'Tamaño excedido');step.signed=true;record.signed=true;step.status='signed_not_submitted';save();
    check(fingerprint(await readProject())===fingerprint(current)&&fingerprint(await provider.fetchAddressUTxOs(cAddress))===fingerprint(walletC),'Estado cambió durante construcción');
    writeFileSync(lock,stringify({evidence:file,step:d.name,txHash:step.txHash,startedAt:new Date().toISOString()})+'\n',{mode:0o600,flag:i===0?'wx':'w'});
    console.log(`010B: enviando ${step.txHash}`);step.status='submission_started';save();const t=performance.now();await stage('submit',()=>built.submit());step.submitted=true;record.submitted=true;step.status='submitted';save();
    const tx=await stage('indexerObservationAfterSubmit',async()=>{const end=performance.now()+180000;while(performance.now()<end){const x=await get(`txs/${step.txHash}`,true);if(x)return x;await new Promise(r=>setTimeout(r,1000));}throw new Error('Envío no observado; conciliar antes de repetir');});step.timingsMs.submitToIndexerObservation=+(performance.now()-t).toFixed(3);step.indexedTransaction=tx;step.status='observed';save();
    const u=await get(`txs/${step.txHash}/utxos`);step.indexedUtxos=u;
    const states=u.outputs.filter(o=>o.address===scriptAddress),locate=unit=>states.filter(o=>byUnit(o,unit));const ps=locate(pred.unit),ns=locate(policy+d.nodeName),ds=locate(policy+d.needName);const fee=BigInt(tx.fees);step.ledgerFeeLovelace=fee;
    const after=await readProject(),cAfter=await provider.fetchAddressUTxOs(cAddress);const change=u.outputs.filter(o=>o.address===cAddress);
    step.checks={valid:tx.invalid===false,inputsExact:u.inputs.length===2&&u.inputs.some(o=>sameRef(refOf(o),pred.ref))&&u.inputs.some(o=>sameRef(refOf(o),funding.input)),rootReadOnly:tx.reference_inputs?.length===1&&sameRef(refOf(tx.reference_inputs[0]),rootRef),collateralSeparate:tx.collateral_inputs?.length===1&&sameRef(refOf(tx.collateral_inputs[0]),coll.input),successorsExact:states.length===3&&ps.length===1&&ns.length===1&&ds.length===1&&exact(ps[0],pred.unit,nextPred)&&exact(ns[0],policy+d.nodeName,nextNode)&&exact(ds[0],policy+d.needName,nextNeed),onlyExpectedOutputs:change.length===1&&u.outputs.length===4,conservation:u.inputs.reduce((n,o)=>n+ada(o),0n)===u.outputs.reduce((n,o)=>n+ada(o),0n)+fee,feeMatchesBuilder:fee===BigInt(built.fee),preservedStates:current.filter(x=>!sameRef(x.input,pred.ref)).every(x=>{const y=after.find(z=>sameRef(z.input,x.input));return y&&fingerprint([x])===fingerprint([y]);}),newStatesObserved:states.every(o=>verifyLive(after.find(x=>sameRef(x.input,refOf(o))),o)),projectCount:after.length===13+2*(i+1),projectCustody:after.reduce((n,x)=>n+ada(x.output),0n)===97_000_000n+10_000_000n*BigInt(i+1),payerChange:change.length===1&&ada(change[0])===cCoin(funding)-2n*deposit-fee&&cAfter.length===2&&verifyWalletChange(cAfter,change[0],coll),walletAUnchanged:fingerprint(await provider.fetchAddressUTxOs(address))===record.snapshots.before.walletA,walletBUnchanged:fingerprint(await provider.fetchAddressUTxOs(registered.funderAddress))===record.snapshots.before.walletB};
    function verifyWalletChange(us,o,collateral){return us.some(x=>sameRef(x.input,refOf(o))&&cCoin(x)===ada(o))&&us.some(x=>sameRef(x.input,collateral.input)&&cCoin(x)===cCoin(collateral));}
    try{step.indexedRedeemers=await get(`txs/${step.txHash}/redeemers`,true);}catch(e){step.redeemerObservationError=e.message;}
    check(Object.values(step.checks).every(Boolean),'Comprobaciones de necesidad requieren revisión');
    const oldNext=pred.next;pred.next=d.key;pred.ref=refOf(ps[0]);nodes.push({key:d.key,next:oldNext,ref:refOf(ns[0]),unit:policy+d.nodeName});validateChain();
    step.stateReferences={predecessor:pred.ref,registryNode:refOf(ns[0]),need:refOf(ds[0])};newNeeds.push({name:d.name,key:d.key,approved:d.approved,needTokenName:d.needName,ref:refOf(ds[0]),recipient,evidenceHash});
    totalFees+=fee;current=after;walletC=cAfter;funding=cAfter.find(x=>sameRef(x.input,refOf(change[0])));step.status='observed_and_checked';save();console.log(`010B: ${d.name} verificada`);
  }
  record.registryNodes=nodes;record.newNeeds=newNeeds;record.totalFeesLovelace=totalFees;record.finalProject=current.map(u=>({input:u.input,address:u.output.address,amount:u.output.amount,plutusData:u.output.plutusData}));record.financial={contributed:'50000000',disbursed:'18000000',refunded:'0',balance:'32000000',technicalLocked:'105000000',custody:'137000000',newApproved:'18000000'};record.snapshots.after={project:fingerprint(current),walletC:fingerprint(walletC)};record.status='observed_and_checked';
} catch(error){record.error={stage:record.status,name:error?.name,message:error?.message??String(error),code:error?.code??null};record.status='error';process.exitCode=1;}
finally{record.finishedAt=new Date().toISOString();save();console.log(stringify({experiment:record.experiment,status:record.status,steps:record.steps.map(s=>({name:s.name,status:s.status,txHash:s.txHash,fee:s.ledgerFeeLovelace,signedBytes:s.signedBytes,checks:s.checks})),financial:record.financial,error:record.error,evidence:file}));}
