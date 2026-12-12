import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as mesh from '@meshsdk/core';
import { blake2b } from '@noble/hashes/blake2b';

import {
  modularScripts
} from './modular-size-check.mjs';

import {
  decode
} from './lib/preprod-cofunding-audit.mjs';

import {
  compareModularParameters,
  costModelFingerprints
} from './lib/modular-parameters.mjs';

import {
  minimumCoin
} from './lib/modular-publication-audit.mjs';

import {
  createPreprodReader
} from './lib/preprod-reader.mjs';

import {
  PREPROD_API_BASE,
  readPreprodProjectId,
  isPreprodProjectId,
  redactProjectId
} from './lib/preprod-context.mjs';

const id = readPreprodProjectId();
const reads = {};
let phase = 'preconditions';

const emit = (label, value) =>
  console.log(label + ' ' + JSON.stringify(
    value,
    (_, v) => typeof v === 'bigint' ? String(v) : v
  ));

try {
  const baseline = JSON.parse(readFileSync(
    '../spec/experiments/allocation/runs/GF-FIX-003F3C5G-local-summary.json',
    'utf8'
  ));

  assert.equal(
    baseline.status,
    'COMPUTATIONAL_PROFILE_SELECTED'
  );

  assert.equal(baseline.profile, 'dual-budget-paired');

  const bytes = readFileSync('../blueprint/plutus.json');
  const sha = createHash('sha256').update(bytes).digest('hex');

  assert.equal(sha, baseline.blueprint_sha256);

  const {core, specialist} = modularScripts(
    bytes, sha, baseline.profile
  );

  assert.equal(core.hash, baseline.core);
  assert.equal(specialist.hash, baseline.specialist);
  assert.equal(specialist.script.code.length / 2, 15934);

  assert.ok(isPreprodProjectId(id));

  phase = 'parameters';

  const reader = createPreprodReader({
    base: PREPROD_API_BASE,
    projectId: id,
    getReads: () => reads
  });

  assert.equal(
    Number((await reader.get('genesis')).network_magic),
    1
  );

  const raw = await reader.get('epochs/latest/parameters');

  const chain = await new mesh.TxBuilder({
    network: 'preprod',
    provider: new mesh.BlockfrostProvider(id)
  }).chain();

  const parameters = compareModularParameters(chain.params, raw);

  const models = costModelFingerprints(
    raw.cost_models,
    chain.costModels
  );

  assert.deepEqual(parameters, baseline.parameters);
  assert.deepEqual(models, baseline.cost_models);

  emit('PARAMETROS', parameters);
  emit('COST_MODELS', models);

  const builder = new mesh.TxBuilder({
    network: 'preprod',
    params: chain.params,
    costModels: chain.costModels
  });

  const payerHash = '33'.repeat(28);

  const address = mesh.serializeAddressObj(
    mesh.pubKeyAddress(payerHash), 0
  );

  const addressBytes = Buffer.from('60' + payerHash, 'hex');

  const ref = n => ({
    txHash: n.toString(16).padStart(64, '0'),
    outputIndex: 0
  });

  const utxo = (n, coin) => ({
    input: ref(n),
    output: {
      address,
      amount: [{unit: 'lovelace', quantity: String(coin)}]
    }
  });

  const fundingCoin = 500_000_000n;
  const collateralCoin = 20_000_000n;

  const funding = utxo(403, fundingCoin);
  const collateral = utxo(404, collateralCoin);

  const referenceCoin = minimumCoin(
    value => mesh.output({
      address,
      value,
      scriptRef: specialist.script
    }),
    mesh.minCoin,
    chain.params
  );

  const holder = utxo(405, referenceCoin);

  holder.output.scriptHash = specialist.hash;
  holder.output.scriptRef = mesh.resolveScriptRef(
    specialist.script
  );

  const deposit = BigInt(raw.key_deposit);

  const rewardAddress = mesh.serializeRewardAddress(
    specialist.hash, true, 0
  );

  emit('FIXTURE', {
    blueprint_sha256: sha,
    profile: baseline.profile,
    specialist: specialist.hash,
    reference: holder.input,
    reference_deposit: referenceCoin,
    stake_deposit: deposit,
    signed: false,
    submitted: false
  });

  phase = 'certificate/reference-witness';

  const cert = mesh.certificate.stakeRegistration({
    stake: rewardAddress,
    deposit,
    witness: {
      plutus: {reference: holder.input},
      redeemer: {data: mesh.mConStr0([])}
    }
  });

  console.log('PASS CONSTRUCCION CERTIFICADO');

  phase = 'build/evaluate';

  const built = await builder.build([
    mesh.spend.pubKey({utxo: funding}),
    mesh.collateral({utxo: collateral}),
    cert
  ], {
    payer: {
      changeAddress: address,
      utxos: [funding]
    },
    knownUtxos: [funding, collateral, holder],
    topUpCollateral: false
  });

  console.log('PASS BUILD/EVALUATE');

  phase = 'cbor/audit';

  const tx = decode(built.tx);

  const refData = r => [
    Buffer.from(r.txHash, 'hex'),
    BigInt(r.outputIndex)
  ];

  const bodyKeys = new Set(tx.body.keys());

  const required = [0n, 1n, 2n, 4n, 11n, 13n, 18n];
  const optional = [15n, 16n, 17n];

  assert.ok(required.every(k => bodyKeys.has(k)));

  assert.ok(
    [...bodyKeys].every(k =>
      required.includes(k) || optional.includes(k)
    ),
    'Campos inesperados en el cuerpo'
  );

  assert.deepEqual(
    tx.body.get(0n),
    [refData(funding.input)]
  );

  assert.deepEqual(
    tx.body.get(13n),
    [refData(collateral.input)]
  );

  assert.deepEqual(
    tx.body.get(18n),
    [refData(holder.input)]
  );

  assert.deepEqual(
    tx.body.get(4n),
    [[7n, [1n, Buffer.from(specialist.hash, 'hex')], deposit]]
  );

  assert.deepEqual(
    [...tx.witness.keys()],
    [5n],
    'Debe existir redeemer y ningún script inline ni firma'
  );

  assert.ok(Buffer.isBuffer(tx.body.get(11n)));
  assert.equal(tx.body.get(11n).length, 32);

  if (tx.body.has(15n)) {
    assert.equal(tx.body.get(15n), 0n);
  }

  const redeemers = tx.witness.get(5n);

  assert.ok(redeemers instanceof Map);
  assert.equal(redeemers.size, 1);

  const [[pointer, [datum, [mem, steps]]]] = [...redeemers];

  assert.deepEqual(pointer, [2n, 0n]);
  assert.deepEqual(datum, {tag: 121n, value: []});

  assert.ok(mem > 0n);
  assert.ok(steps > 0n);
  assert.ok(mem <= BigInt(raw.max_tx_ex_mem));
  assert.ok(steps <= BigInt(raw.max_tx_ex_steps));

  const fee = BigInt(built.fee);

  assert.equal(tx.body.get(2n), fee);

  const ordinary = out => {
    let addr, value;

    if (out instanceof Map) {
      assert.deepEqual([...out.keys()], [0n, 1n]);
      addr = out.get(0n);
      value = out.get(1n);
    } else {
      assert.ok(Array.isArray(out) && out.length === 2);
      [addr, value] = out;
    }

    assert.deepEqual(addr, addressBytes);
    assert.ok(typeof value === 'bigint' && value > 0n);

    return value;
  };

  const outputs = tx.body.get(1n);

  assert.equal(outputs.length, 1);

  const change = ordinary(outputs[0]);

  assert.equal(fundingCoin, change + fee + deposit);

  if (tx.body.has(16n)) {
    assert.ok(tx.body.has(17n));
  }

  const totalCollateral = tx.body.get(17n) ?? collateralCoin;

  assert.ok(totalCollateral > 0n);
  assert.ok(totalCollateral <= collateralCoin);

  assert.ok(
    totalCollateral * 100n >=
      fee * BigInt(raw.collateral_percent)
  );

  if (tx.body.has(16n)) {
    assert.equal(
      ordinary(tx.body.get(16n)) + totalCollateral,
      collateralCoin
    );
  } else {
    assert.equal(totalCollateral, collateralCoin);
  }

  const bodyHash = Buffer.from(
    blake2b(tx.bodyBytes, {dkLen: 32})
  ).toString('hex');

  assert.equal(bodyHash, built.txHash);

  const estimated = tx.bytes + 126;
  const maxBytes = Number(raw.max_tx_size);

  assert.ok(estimated <= maxBytes);

  const ledgerBytes = BigInt(
    decode(specialist.script.code, true).length
  );

  assert.equal(ledgerBytes, 15931n);

  const referenceFeeLowerBound =
    ledgerBytes * BigInt(raw.min_fee_ref_script_cost_per_byte);

  const linearFeeLowerBound =
    BigInt(raw.min_fee_b) +
    BigInt(raw.min_fee_a) * BigInt(tx.bytes);

  assert.ok(
    fee >= linearFeeLowerBound + referenceFeeLowerBound,
    'Fee inferior a cota de tamaño y referencia'
  );

  const inline = baseline.publication.inline_registration;

  emit('PASS REGISTRO POR REFERENCIA SINTETICO', {
    reward_address: rewardAddress,
    tx_hash: built.txHash,
    unsigned_bytes: tx.bytes,
    estimated_signed_upper_bytes: estimated,
    margin_bytes: maxBytes - estimated,
    bytes_saved_vs_inline:
      inline.estimated_signed_upper_bytes - estimated,
    fee_lovelace: fee,
    fee_delta_vs_inline: fee - BigInt(inline.fee_lovelace),
    reference_fee_lower_bound: referenceFeeLowerBound,
    mem,
    steps,
    collateral_lovelace: totalCollateral,
    change_lovelace: change,
    stake_deposit_lovelace: deposit,
    inline_script: false,
    signed: false,
    submitted: false,
    ledger_phase1: false
  });

} catch (e) {
  emit('FAIL', {
    phase,
    code: e.code ?? e.name ?? 'ERROR',
    message: redactProjectId(String(e.message), id)
  });

  process.exitCode = 1;
} finally {
  emit('LECTURAS', reads);
  console.log('SIN FIRMA. SIN ENVIO. NO DESPLEGAR.');
}
